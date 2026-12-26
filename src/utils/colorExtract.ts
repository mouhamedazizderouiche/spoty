const FALLBACK_COLOR = '#2a2a2a';
const cache = new Map<string, string>();

export async function extractDominantColor(imageUrl: string): Promise<string> {
  if (!imageUrl || imageUrl.startsWith('data:image/svg+xml')) {
    return '#1d4d2f';
  }
  const cached = cache.get(imageUrl);
  if (cached) return cached;

  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      resolve(FALLBACK_COLOR);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(FALLBACK_COLOR);
          return;
        }
        ctx.drawImage(img, 0, 0, 16, 16);
        const { data } = ctx.getImageData(0, 0, 16, 16);
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;

        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          count++;
        }

        if (count === 0) {
          resolve(FALLBACK_COLOR);
          return;
        }

        // Clamp brightness so white text always stays legible on Spotify gradients
        const clamp = (v: number) => Math.max(24, Math.min(135, Math.round(v * 0.72)));
        const hex = `#${[clamp(r / count), clamp(g / count), clamp(b / count)]
          .map((n) => n.toString(16).padStart(2, '0'))
          .join('')}`;
        cache.set(imageUrl, hex);
        resolve(hex);
      } catch {
        resolve(FALLBACK_COLOR);
      }
    };
    img.onerror = () => resolve(FALLBACK_COLOR);
    img.src = imageUrl;
  });
}
