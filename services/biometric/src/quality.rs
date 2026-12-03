//! BIO-03: Face crop quality assessment (sharpness, exposure, contrast, face size).
//!
//! Rejects severely blurry, dark/overexposed, low-contrast, or tiny faces before
//! SFace embedding extraction so poor samples do not pollute enrollment or matching.

use image::RgbImage;

/// Minimum acceptable combined quality score in `[0.0, 1.0]`.
pub const MIN_QUALITY_SCORE: f32 = 0.30;
/// Minimum face bounding-box side in pixels within the 256x256 crop.
pub const MIN_FACE_SIDE_PX: f32 = 36.0;
/// Minimum inter-ocular distance in pixels within the 256x256 crop.
pub const MIN_INTEROCULAR_PX: f32 = 14.0;
/// Hard floor for Laplacian variance (below this, image is heavily blurred/flat).
pub const MIN_LAPLACIAN_VARIANCE: f32 = 15.0;
/// Acceptable mean luminance bounds `[0, 255]` inside the face region.
pub const MIN_MEAN_LUMA: f32 = 28.0;
pub const MAX_MEAN_LUMA: f32 = 240.0;
/// Minimum luminance standard deviation inside the face region.
pub const MIN_LUMA_STD: f32 = 12.0;

#[derive(Debug, Clone, Copy)]
pub struct QualityAssessment {
    pub score: f32,
    pub acceptable: bool,
    #[allow(dead_code)]
    pub laplacian_var: f32,
    #[allow(dead_code)]
    pub mean_luma: f32,
    #[allow(dead_code)]
    pub luma_std: f32,
    #[allow(dead_code)]
    pub min_side: f32,
}

/// Evaluate face quality using the detected bounding box `[x, y, w, h]` and
/// 5 landmarks `[right_eye, left_eye, nose, right_mouth, left_mouth]`.
pub fn assess(image: &RgbImage, bbox: [f32; 4], landmarks: [[f32; 2]; 5]) -> QualityAssessment {
    let img_w = image.width() as i32;
    let img_h = image.height() as i32;

    let x0 = (bbox[0].floor() as i32).clamp(0, img_w.saturating_sub(1));
    let y0 = (bbox[1].floor() as i32).clamp(0, img_h.saturating_sub(1));
    let x1 = ((bbox[0] + bbox[2]).ceil() as i32).clamp(x0 + 1, img_w);
    let y1 = ((bbox[1] + bbox[3]).ceil() as i32).clamp(y0 + 1, img_h);

    let roi_w = (x1 - x0) as usize;
    let roi_h = (y1 - y0) as usize;

    let mut luma = Vec::with_capacity(roi_w * roi_h);
    let mut sum = 0.0f64;
    for y in y0..y1 {
        for x in x0..x1 {
            let p = image.get_pixel(x as u32, y as u32).0;
            // ITU-R BT.601 luma
            let y_val = 0.299 * f64::from(p[0]) + 0.587 * f64::from(p[1]) + 0.114 * f64::from(p[2]);
            sum += y_val;
            luma.push(y_val);
        }
    }

    let n = luma.len().max(1) as f64;
    let mean_luma = sum / n;
    let luma_var = luma
        .iter()
        .map(|&v| {
            let d = v - mean_luma;
            d * d
        })
        .sum::<f64>()
        / n;
    let luma_std = luma_var.sqrt();

    let laplacian_var = compute_laplacian_variance(&luma, roi_w, roi_h);

    let min_side = bbox[2].min(bbox[3]);
    let eye_dx = landmarks[1][0] - landmarks[0][0];
    let eye_dy = landmarks[1][1] - landmarks[0][1];
    let interocular = eye_dx.hypot(eye_dy);

    // Individual sub-scores in [0.0, 1.0]:
    // 1. Sharpness: saturates smoothly around Laplacian variance ~220 (sharp 256x256 JPEG).
    let sharpness_score = ((laplacian_var / 220.0).sqrt()).clamp(0.0, 1.0) as f32;

    // 2. Exposure: peak across [70, 195], gentle rolloff toward dark/bright extremes.
    let exposure_score = if (70.0..=195.0).contains(&mean_luma) {
        1.0f32
    } else if mean_luma < 70.0 {
        ((mean_luma - 15.0) / 55.0).clamp(0.0, 1.0) as f32
    } else {
        ((250.0 - mean_luma) / 55.0).clamp(0.0, 1.0) as f32
    };

    // 3. Contrast: healthy portrait face region has luma std >= 32.
    let contrast_score = (luma_std / 36.0).clamp(0.0, 1.0) as f32;

    // 4. Face size: 96px+ in 256x256 crop is ideal for 112x112 SFace input.
    let size_score = ((min_side - 24.0) / 72.0).clamp(0.0, 1.0);

    let score = (0.40 * sharpness_score
        + 0.25 * exposure_score
        + 0.15 * contrast_score
        + 0.20 * size_score)
        .clamp(0.0, 1.0);

    let hard_pass = min_side >= MIN_FACE_SIDE_PX
        && interocular >= MIN_INTEROCULAR_PX
        && (laplacian_var as f32) >= MIN_LAPLACIAN_VARIANCE
        && (mean_luma as f32) >= MIN_MEAN_LUMA
        && (mean_luma as f32) <= MAX_MEAN_LUMA
        && (luma_std as f32) >= MIN_LUMA_STD;

    QualityAssessment {
        score,
        acceptable: hard_pass && score >= MIN_QUALITY_SCORE,
        laplacian_var: laplacian_var as f32,
        mean_luma: mean_luma as f32,
        luma_std: luma_std as f32,
        min_side,
    }
}

/// Compute variance of the discrete 4-neighbor Laplacian kernel over a grayscale ROI.
pub fn compute_laplacian_variance(luma: &[f64], width: usize, height: usize) -> f64 {
    if width < 3 || height < 3 {
        return 0.0;
    }

    let mut sum = 0.0f64;
    let mut sum_sq = 0.0f64;
    let mut count = 0usize;

    for y in 1..(height - 1) {
        let row = y * width;
        let up = (y - 1) * width;
        let down = (y + 1) * width;
        for x in 1..(width - 1) {
            let lap = luma[up + x] + luma[down + x] + luma[row + x - 1] + luma[row + x + 1]
                - 4.0 * luma[row + x];
            sum += lap;
            sum_sq += lap * lap;
            count += 1;
        }
    }

    if count == 0 {
        return 0.0;
    }
    let mean = sum / (count as f64);
    (sum_sq / (count as f64) - mean * mean).max(0.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgb;

    fn sample_landmarks() -> [[f32; 2]; 5] {
        [
            [95.0, 105.0],
            [160.0, 105.0],
            [128.0, 138.0],
            [102.0, 175.0],
            [154.0, 175.0],
        ]
    }

    #[test]
    fn dark_image_is_rejected_as_low_quality() {
        let img = RgbImage::from_pixel(256, 256, Rgb([5, 5, 5]));
        let q = assess(&img, [48.0, 48.0, 160.0, 160.0], sample_landmarks());
        assert!(!q.acceptable);
        assert!(q.mean_luma < MIN_MEAN_LUMA);
    }

    #[test]
    fn tiny_face_is_rejected_as_low_quality() {
        let mut img = RgbImage::new(256, 256);
        for y in 0..256 {
            for x in 0..256 {
                let v = (((x * 13 + y * 29) % 180) + 40) as u8;
                img.put_pixel(x, y, Rgb([v, v, v]));
            }
        }
        let tiny_lm = [
            [108.0, 110.0],
            [116.0, 110.0],
            [112.0, 116.0],
            [109.0, 121.0],
            [115.0, 121.0],
        ];
        let q = assess(&img, [100.0, 100.0, 24.0, 24.0], tiny_lm);
        assert!(!q.acceptable);
    }

    #[test]
    fn sharp_well_exposed_textured_face_passes_quality() {
        let mut img = RgbImage::new(256, 256);
        for y in 0..256 {
            for x in 0..256 {
                let pattern = ((x % 4) * 35 + (y % 4) * 30 + 40) as u8;
                img.put_pixel(
                    x,
                    y,
                    Rgb([
                        pattern,
                        pattern.saturating_sub(10),
                        pattern.saturating_sub(20),
                    ]),
                );
            }
        }
        let q = assess(&img, [48.0, 48.0, 160.0, 160.0], sample_landmarks());
        assert!(q.acceptable, "expected acceptable quality, got {q:?}");
        assert!(q.score > 0.7);
    }
}
