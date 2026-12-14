/**
 * Reliable browser file download helper that avoids detached-anchor cancellations,
 * data-URI size truncation on large canvases, and premature Object URL revocation.
 */
export function downloadBlob(blob: Blob, filename: string): boolean {
  if (!blob || blob.size === 0) return false;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
  return true;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType = 'image/png',
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0) {
          resolve(blob);
        } else {
          reject(new Error('Failed to encode canvas image'));
        }
      },
      mimeType,
      quality
    );
  });
}
