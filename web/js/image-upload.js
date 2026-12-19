export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB per image
const MAX_IMAGE_DIMENSION_INPUT_PX = 12000;
const IMAGE_DECODE_TIMEOUT_MS = 15000;

const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/bmp'
]);
const SUPPORTED_IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp']);
const HEIC_MIME_TYPES = new Set([
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence'
]);

export function validateImageUploadFile(file) {
  if (!file) {
    return 'Please select an image file (PNG, JPG, WebP, GIF, or BMP, up to 10 MB).';
  }
  const name = String(file.name || '').trim();
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  const mime = String(file.type || '').toLowerCase().trim();

  if (HEIC_MIME_TYPES.has(mime) || ext === 'heic' || ext === 'heif') {
    return 'HEIC/HEIF photos aren’t supported directly in this browser. Take a screenshot or export as PNG, JPG, or WebP, or use the Paste Schedule tab.';
  }
  if (typeof file.size === 'number') {
    if (file.size <= 0) {
      return `“${name || 'Selected file'}” is empty or unreadable.`;
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      return `“${name || 'Image'}” is ${mb} MB. Images must be 10 MB or smaller.`;
    }
  }
  const hasSupportedMime = mime && SUPPORTED_IMAGE_MIME_TYPES.has(mime);
  const hasSupportedExt = ext && SUPPORTED_IMAGE_EXTS.has(ext);
  if (!hasSupportedMime && !hasSupportedExt) {
    return 'Unsupported image format. Please choose a PNG, JPG, WebP, GIF, or BMP file (up to 10 MB).';
  }
  return null;
}

export function resizeImageFileToAttachment(file, maxPx = 1600, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const validationErr = validateImageUploadFile(file);
    if (validationErr) {
      reject(new Error(validationErr));
      return;
    }

    let settled = false;
    const reader = new FileReader();
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        reader.abort();
      } catch {
        // Ignore abort errors
      }
      reject(new Error('Reading this image timed out. Try a smaller PNG or JPG screenshot (under 10 MB).'));
    }, IMAGE_DECODE_TIMEOUT_MS);

    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(value);
    };

    reader.onerror = () => finish(new Error('Could not read the selected image. The file may be corrupted.'));
    reader.onload = () => {
      if (settled) return;
      const img = new Image();
      img.onerror = () =>
        finish(new Error('Could not decode this image. It may be corrupted or an unsupported format (try PNG, JPG, or WebP).'));
      img.onload = () => {
        if (settled) return;
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
            finish(new Error('This image appears corrupted or has empty dimensions.'));
            return;
          }
          if (w > MAX_IMAGE_DIMENSION_INPUT_PX || h > MAX_IMAGE_DIMENSION_INPUT_PX) {
            finish(new Error('Image resolution is too large to process safely (max 12,000 px per side).'));
            return;
          }
          const longest = Math.max(w, h);
          if (longest > maxPx && longest > 0) {
            const scale = maxPx / longest;
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            finish(new Error('Your browser could not allocate an image canvas for this file.'));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64 = dataUrl.split(',')[1] || '';
          if (!base64) {
            finish(new Error('Could not encode the selected image. Try a standard PNG or JPG screenshot.'));
            return;
          }
          finish(null, {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            kind: 'image',
            name: file.name || 'image.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: file.size || 0,
            base64,
            previewUrl: dataUrl
          });
        } catch (err) {
          finish(new Error(err?.message || 'Could not process the selected image.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
