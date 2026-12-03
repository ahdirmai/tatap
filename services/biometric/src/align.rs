//! BIO-03: Deterministic 5-point Umeyama similarity alignment to SFace's 112x112
//! canonical face frame, matching OpenCV `FaceRecognizerSF::alignCrop`.

use image::{Rgb, RgbImage};

pub const ALIGNED_EDGE: u32 = 112;

/// Canonical ArcFace / SFace 112x112 5-point landmark template
/// (right eye, left eye, nose tip, right mouth corner, left mouth corner).
pub const SFACE_REFERENCE_LANDMARKS: [[f64; 2]; 5] = [
    [38.2946, 51.6963],
    [73.5318, 51.5014],
    [56.0252, 71.7366],
    [41.5493, 92.3655],
    [70.7299, 92.2041],
];

/// Align a face crop into SFace's 112x112 RGB frame using YuNet's 5 landmarks.
/// Returns `None` if the landmarks are degenerate (zero variance or singular transform).
pub fn align_face_112x112(src: &RgbImage, landmarks: &[[f32; 2]; 5]) -> Option<RgbImage> {
    let src_pts = landmarks.map(|[x, y]| [f64::from(x), f64::from(y)]);
    let mat = estimate_similarity_transform(&src_pts, &SFACE_REFERENCE_LANDMARKS)?;
    warp_affine_bilinear(src, mat, ALIGNED_EDGE, ALIGNED_EDGE)
}

/// Estimate the 2x3 similarity transform matrix mapping `src` points to `dst` points
/// via Umeyama's least-squares method (identical to OpenCV `FaceRecognizerSFImpl`).
pub fn estimate_similarity_transform(
    src: &[[f64; 2]; 5],
    dst: &[[f64; 2]; 5],
) -> Option<[[f64; 3]; 2]> {
    let mut src_mean = [0.0f64; 2];
    let mut dst_mean = [0.0f64; 2];
    for i in 0..5 {
        src_mean[0] += src[i][0];
        src_mean[1] += src[i][1];
        dst_mean[0] += dst[i][0];
        dst_mean[1] += dst[i][1];
    }
    src_mean[0] /= 5.0;
    src_mean[1] /= 5.0;
    dst_mean[0] /= 5.0;
    dst_mean[1] /= 5.0;

    let mut src_demean = [[0.0f64; 2]; 5];
    let mut dst_demean = [[0.0f64; 2]; 5];
    let mut src_var = 0.0f64;
    for i in 0..5 {
        src_demean[i][0] = src[i][0] - src_mean[0];
        src_demean[i][1] = src[i][1] - src_mean[1];
        dst_demean[i][0] = dst[i][0] - dst_mean[0];
        dst_demean[i][1] = dst[i][1] - dst_mean[1];
        src_var += src_demean[i][0] * src_demean[i][0] + src_demean[i][1] * src_demean[i][1];
    }
    src_var /= 5.0;
    if !src_var.is_finite() || src_var < 1e-8 {
        return None;
    }

    // Covariance matrix A = (1/5) * dst_demean^T * src_demean
    let mut a = [[0.0f64; 2]; 2];
    for i in 0..5 {
        a[0][0] += dst_demean[i][0] * src_demean[i][0];
        a[0][1] += dst_demean[i][0] * src_demean[i][1];
        a[1][0] += dst_demean[i][1] * src_demean[i][0];
        a[1][1] += dst_demean[i][1] * src_demean[i][1];
    }
    for row in &mut a {
        for val in row {
            *val /= 5.0;
        }
    }

    let det_a = a[0][0] * a[1][1] - a[0][1] * a[1][0];
    let d = [1.0, if det_a < 0.0 { -1.0 } else { 1.0 }];

    let (u, s, vt) = svd_2x2(a);
    let tol = s[0].max(s[1]) * 2.0 * f64::from(f32::MIN_POSITIVE);
    let rank = usize::from(s[0] > tol) + usize::from(s[1] > tol);

    let det_u = u[0][0] * u[1][1] - u[0][1] * u[1][0];
    let det_vt = vt[0][0] * vt[1][1] - vt[0][1] * vt[1][0];

    let rot = if rank == 1 {
        if det_u * det_vt > 0.0 {
            mul_2x2(u, vt)
        } else {
            mul_2x2(u, mul_diag_2x2([1.0, -1.0], vt))
        }
    } else {
        mul_2x2(u, mul_diag_2x2(d, vt))
    };

    let scale = (s[0] * d[0] + s[1] * d[1]) / src_var;
    if !scale.is_finite() || scale <= 1e-8 {
        return None;
    }

    let ts0 = rot[0][0] * src_mean[0] + rot[0][1] * src_mean[1];
    let ts1 = rot[1][0] * src_mean[0] + rot[1][1] * src_mean[1];

    Some([
        [
            rot[0][0] * scale,
            rot[0][1] * scale,
            dst_mean[0] - scale * ts0,
        ],
        [
            rot[1][0] * scale,
            rot[1][1] * scale,
            dst_mean[1] - scale * ts1,
        ],
    ])
}

/// Exact analytical SVD of a real 2x2 matrix: `A = U * diag(s) * V^T` with `s[0] >= s[1] >= 0`.
fn svd_2x2(a: [[f64; 2]; 2]) -> ([[f64; 2]; 2], [f64; 2], [[f64; 2]; 2]) {
    let e = 0.5 * (a[0][0] + a[1][1]);
    let f = 0.5 * (a[0][0] - a[1][1]);
    let g = 0.5 * (a[1][0] + a[0][1]);
    let h = 0.5 * (a[1][0] - a[0][1]);

    let q = e.hypot(h);
    let r = f.hypot(g);
    let s1 = q + r;
    let s2_signed = q - r;

    let alpha = h.atan2(e);
    let beta = g.atan2(f);
    let phi = 0.5 * (alpha + beta);
    let psi = 0.5 * (beta - alpha);

    let (sp, cp) = phi.sin_cos();
    let (sq, cq) = psi.sin_cos();

    let u = [[cp, -sp], [sp, cp]];
    let mut vt = [[cq, sq], [-sq, cq]];
    let s2 = if s2_signed < 0.0 {
        vt[1][0] = -vt[1][0];
        vt[1][1] = -vt[1][1];
        -s2_signed
    } else {
        s2_signed
    };

    (u, [s1, s2], vt)
}

fn mul_2x2(a: [[f64; 2]; 2], b: [[f64; 2]; 2]) -> [[f64; 2]; 2] {
    [
        [
            a[0][0] * b[0][0] + a[0][1] * b[1][0],
            a[0][0] * b[0][1] + a[0][1] * b[1][1],
        ],
        [
            a[1][0] * b[0][0] + a[1][1] * b[1][0],
            a[1][0] * b[0][1] + a[1][1] * b[1][1],
        ],
    ]
}

fn mul_diag_2x2(d: [f64; 2], b: [[f64; 2]; 2]) -> [[f64; 2]; 2] {
    [
        [d[0] * b[0][0], d[0] * b[0][1]],
        [d[1] * b[1][0], d[1] * b[1][1]],
    ]
}

/// Bilinear inverse-mapped affine warp matching OpenCV `warpAffine(INTER_LINEAR, BORDER_CONSTANT=0)`.
fn warp_affine_bilinear(
    src: &RgbImage,
    mat: [[f64; 3]; 2],
    dst_w: u32,
    dst_h: u32,
) -> Option<RgbImage> {
    let m00 = mat[0][0];
    let m01 = mat[0][1];
    let m02 = mat[0][2];
    let m10 = mat[1][0];
    let m11 = mat[1][1];
    let m12 = mat[1][2];

    let det = m00 * m11 - m01 * m10;
    if !det.is_finite() || det.abs() < 1e-12 {
        return None;
    }

    let inv00 = m11 / det;
    let inv01 = -m01 / det;
    let inv10 = -m10 / det;
    let inv11 = m00 / det;

    let src_w = src.width() as i32;
    let src_h = src.height() as i32;
    let mut dst = RgbImage::new(dst_w, dst_h);

    for dy in 0..dst_h {
        let yf = f64::from(dy) - m12;
        for dx in 0..dst_w {
            let xf = f64::from(dx) - m02;
            let sx = inv00 * xf + inv01 * yf;
            let sy = inv10 * xf + inv11 * yf;

            let x0 = sx.floor() as i32;
            let y0 = sy.floor() as i32;
            let fx = sx - f64::from(x0);
            let fy = sy - f64::from(y0);

            let p00 = sample_constant_zero(src, src_w, src_h, x0, y0);
            let p10 = sample_constant_zero(src, src_w, src_h, x0 + 1, y0);
            let p01 = sample_constant_zero(src, src_w, src_h, x0, y0 + 1);
            let p11 = sample_constant_zero(src, src_w, src_h, x0 + 1, y0 + 1);

            let w00 = (1.0 - fx) * (1.0 - fy);
            let w10 = fx * (1.0 - fy);
            let w01 = (1.0 - fx) * fy;
            let w11 = fx * fy;

            let mut out = [0u8; 3];
            for c in 0..3 {
                let v = w00 * p00[c] + w10 * p10[c] + w01 * p01[c] + w11 * p11[c];
                out[c] = v.round().clamp(0.0, 255.0) as u8;
            }
            dst.put_pixel(dx, dy, Rgb(out));
        }
    }

    Some(dst)
}

#[inline]
fn sample_constant_zero(src: &RgbImage, w: i32, h: i32, x: i32, y: i32) -> [f64; 3] {
    if x < 0 || y < 0 || x >= w || y >= h {
        [0.0, 0.0, 0.0]
    } else {
        let p = src.get_pixel(x as u32, y as u32).0;
        [f64::from(p[0]), f64::from(p[1]), f64::from(p[2])]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn svd_2x2_reconstructs_general_and_negative_det_matrices() {
        let cases = [
            [[3.0, 0.0], [0.0, -2.0]],
            [[1.2, -3.4], [5.6, 2.1]],
            [[-4.0, 1.5], [2.5, -0.7]],
            [[0.0, 1.0], [1.0, 0.0]],
            [[2.0, 4.0], [1.0, 2.0]], // rank-1
            [[0.0, 0.0], [0.0, 0.0]], // zero
        ];

        for a in cases {
            let (u, s, vt) = svd_2x2(a);
            assert!(s[0] >= s[1] && s[1] >= 0.0);
            let recon = mul_2x2(u, mul_diag_2x2(s, vt));
            for r in 0..2 {
                for c in 0..2 {
                    assert!(
                        (recon[r][c] - a[r][c]).abs() < 1e-11,
                        "mismatch for {a:?}: got {recon:?}"
                    );
                }
            }
            // Orthogonality check: U^T U = I and V^T V = I
            let ut = [[u[0][0], u[1][0]], [u[0][1], u[1][1]]];
            let utu = mul_2x2(ut, u);
            assert!((utu[0][0] - 1.0).abs() < 1e-12);
            assert!((utu[1][1] - 1.0).abs() < 1e-12);
            assert!(utu[0][1].abs() < 1e-12);
        }
    }

    #[test]
    fn umeyama_recovers_exact_similarity_transform() {
        // Transform the canonical SFace landmarks by scale=1.8, rot=17 deg, shift=(42, 31)
        let angle = 17.0_f64.to_radians();
        let scale = 1.8;
        let (sa, ca) = angle.sin_cos();
        let mut src = [[0.0f64; 2]; 5];
        for i in 0..5 {
            let [x, y] = SFACE_REFERENCE_LANDMARKS[i];
            src[i][0] = scale * (ca * x - sa * y) + 42.0;
            src[i][1] = scale * (sa * x + ca * y) + 31.0;
        }

        let mat = estimate_similarity_transform(&src, &SFACE_REFERENCE_LANDMARKS).unwrap();
        for i in 0..5 {
            let tx = mat[0][0] * src[i][0] + mat[0][1] * src[i][1] + mat[0][2];
            let ty = mat[1][0] * src[i][0] + mat[1][1] * src[i][1] + mat[1][2];
            assert!((tx - SFACE_REFERENCE_LANDMARKS[i][0]).abs() < 1e-5);
            assert!((ty - SFACE_REFERENCE_LANDMARKS[i][1]).abs() < 1e-5);
        }
    }

    #[test]
    fn degenerate_landmarks_return_none() {
        let collapsed = [[100.0f32, 100.0]; 5];
        let img = RgbImage::new(256, 256);
        assert!(align_face_112x112(&img, &collapsed).is_none());
    }
}
