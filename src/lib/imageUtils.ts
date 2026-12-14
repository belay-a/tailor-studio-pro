/**
 * Downscales large garment/body photographs on an offscreen canvas before upload
 * so multimodal AI analysis stays fast and well within payload limits.
 */
export async function optimizeImageForAnalysis(
  file: File,
  maxDimension = 1280,
  quality = 0.86
): Promise<{ dataUrl: string; mimeType: string }> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  // Skip re-encoding if already small and standard web format
  if (rawDataUrl.length < 350_000 && ['image/jpeg', 'image/webp', 'image/png'].includes(file.type.toLowerCase())) {
    return {
      dataUrl: rawDataUrl,
      mimeType: file.type.toLowerCase() === 'image/jpg' ? 'image/jpeg' : file.type.toLowerCase(),
    };
  }

  return new Promise<{ dataUrl: string; mimeType: string }>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h) {
        resolve({ dataUrl: rawDataUrl, mimeType: 'image/jpeg' });
        return;
      }
      const scale = Math.min(1, maxDimension / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: rawDataUrl, mimeType: 'image/jpeg' });
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const outUrl = canvas.toDataURL('image/jpeg', quality);
      resolve({ dataUrl: outUrl, mimeType: 'image/jpeg' });
    };
    img.onerror = () => {
      resolve({ dataUrl: rawDataUrl, mimeType: file.type || 'image/jpeg' });
    };
    img.src = rawDataUrl;
  });
}
