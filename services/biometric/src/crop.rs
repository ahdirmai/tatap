//! BIO-02 crop boundary: the only accepted input is a decodable JPEG whose
//! dimensions are exactly the 256x256 crop negotiated in 03 §4.8 / ADR-004.
//! Validation happens before any model work and never returns an embedding.

use image::{GenericImageView, RgbImage};

pub const MAX_CROP_BYTES: usize = 40 * 1024;
pub const CROP_EDGE: u32 = 256;
pub const JPEG_CONTENT_TYPE: &str = "image/jpeg";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CropError {
    UnsupportedMediaType,
    Empty,
    TooLarge,
    Decode,
    Dimensions { width: u32, height: u32 },
}

impl CropError {
    /// Stable machine-readable code for the internal error envelope.
    pub fn code(self) -> &'static str {
        match self {
            Self::UnsupportedMediaType => "unsupported_media_type",
            Self::Empty | Self::Decode => "invalid_crop",
            Self::TooLarge => "payload_too_large",
            Self::Dimensions { .. } => "invalid_dimensions",
        }
    }
}

pub fn is_jpeg(content_type: Option<&str>) -> bool {
    content_type
        .and_then(|value| value.split(';').next())
        .is_some_and(|value| value.trim().eq_ignore_ascii_case(JPEG_CONTENT_TYPE))
}

/// Validate content type, byte ceiling, JPEG decode, and exact crop dimensions,
/// returning the decoded 256x256 RGB image for downstream inference.
pub fn decode_crop(content_type: Option<&str>, bytes: &[u8]) -> Result<RgbImage, CropError> {
    if !is_jpeg(content_type) {
        return Err(CropError::UnsupportedMediaType);
    }
    if bytes.is_empty() {
        return Err(CropError::Empty);
    }
    if bytes.len() > MAX_CROP_BYTES {
        return Err(CropError::TooLarge);
    }

    let image = image::load_from_memory_with_format(bytes, image::ImageFormat::Jpeg)
        .map_err(|_| CropError::Decode)?;
    let (width, height) = image.dimensions();
    if width != CROP_EDGE || height != CROP_EDGE {
        return Err(CropError::Dimensions { width, height });
    }

    Ok(image.to_rgb8())
}

/// Validate content type, byte ceiling, JPEG decode, and exact crop dimensions.
#[cfg_attr(not(test), allow(dead_code))]
pub fn validate_crop(content_type: Option<&str>, bytes: &[u8]) -> Result<(), CropError> {
    decode_crop(content_type, bytes).map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageBuffer, Rgb, RgbImage};

    fn encode(image: &RgbImage, quality: u8) -> Vec<u8> {
        let mut bytes = Vec::new();
        let mut encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut bytes, quality);
        encoder.encode_image(image).unwrap();
        bytes
    }

    fn flat(width: u32, height: u32) -> Vec<u8> {
        encode(
            &ImageBuffer::from_pixel(width, height, Rgb([120, 120, 120])),
            80,
        )
    }

    #[test]
    fn accepts_exact_256_crop() {
        let bytes = flat(CROP_EDGE, CROP_EDGE);

        assert_eq!(validate_crop(Some("image/jpeg"), &bytes), Ok(()));
    }

    #[test]
    fn accepts_content_type_parameters() {
        let bytes = flat(CROP_EDGE, CROP_EDGE);

        assert_eq!(
            validate_crop(Some("image/jpeg; charset=binary"), &bytes),
            Ok(())
        );
    }

    #[test]
    fn rejects_non_jpeg_content_type() {
        let bytes = flat(CROP_EDGE, CROP_EDGE);

        assert_eq!(
            validate_crop(Some("image/png"), &bytes),
            Err(CropError::UnsupportedMediaType)
        );
        assert_eq!(
            validate_crop(None, &bytes),
            Err(CropError::UnsupportedMediaType)
        );
    }

    #[test]
    fn rejects_empty_body() {
        assert_eq!(
            validate_crop(Some("image/jpeg"), &[]),
            Err(CropError::Empty)
        );
    }

    #[test]
    fn rejects_bytes_over_the_40_kb_ceiling() {
        let mut bytes = flat(CROP_EDGE, CROP_EDGE);
        bytes.resize(MAX_CROP_BYTES + 1, 0);

        assert_eq!(
            validate_crop(Some("image/jpeg"), &bytes),
            Err(CropError::TooLarge)
        );
    }

    #[test]
    fn rejects_wrong_dimensions() {
        let bytes = flat(255, CROP_EDGE);

        assert_eq!(
            validate_crop(Some("image/jpeg"), &bytes),
            Err(CropError::Dimensions {
                width: 255,
                height: CROP_EDGE
            })
        );
    }

    #[test]
    fn rejects_non_jpeg_payload_even_with_jpeg_content_type() {
        // PNG signature plus IDAT-looking bytes: the JPEG decoder must reject it.
        let png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x01\x00\x00\x00\x01\x00\x08\x06\x00\x00\x00";

        assert_eq!(
            validate_crop(Some("image/jpeg"), png),
            Err(CropError::Decode)
        );
    }

    #[test]
    fn rejects_truncated_jpeg() {
        let bytes = flat(CROP_EDGE, CROP_EDGE);
        let truncated = &bytes[..bytes.len().min(64)];

        assert_eq!(
            validate_crop(Some("image/jpeg"), truncated),
            Err(CropError::Decode)
        );
    }
}
