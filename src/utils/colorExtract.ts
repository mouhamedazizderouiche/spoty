export interface AmbientPalette {
  primary: string;
  secondary: string;
  glow: string;
}

const DEFAULT_PALETTE: AmbientPalette = {
  primary: '#1d4d2f',
  secondary: '#122938',
  glow: '#1ed760',
};

const paletteCache = new Map<string, AmbientPalette>();

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0'))
    .join('')}`;
}

function boostSaturation(r: number, g: number, b: number, boost = 1.28, scale = 0.78): [number, number, number] {
  const avg = (r + g + b) / 3;
  const sr = avg + (r - avg) * boost;
  const sg = avg + (g - avg) * boost;
  const sb = avg + (b - avg) * boost;
  return [
    Math.max(22, Math.min(185, sr * scale)),
    Math.max(22, Math.min(185, sg * scale)),
    Math.max(22, Math.min(185, sb * scale)),
  ];
}

export async function extractColorPalette(imageUrl: string): Promise<AmbientPalette> {
  if (!imageUrl || imageUrl.startsWith('data:image/svg+xml')) {
    return DEFAULT_PALETTE;
  }
  const cached = paletteCache.get(imageUrl);
  if (cached) return cached;

  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      resolve(DEFAULT_PALETTE);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(DEFAULT_PALETTE);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // Sample upper-left quadrant (primary), lower-right quadrant (secondary), and most vibrant pixel (glow)
        let r1 = 0, g1 = 0, b1 = 0, c1 = 0;
        let r2 = 0, g2 = 0, b2 = 0, c2 = 0;
        let bestSat = -1;
        let gr = 30, gg = 215, gb = 96;

        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const idx = (y * size + x) * 4;
            if (data[idx + 3] < 128) continue;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];

            if (x < size / 2 && y < size / 2) {
              r1 += r; g1 += g; b1 += b; c1++;
            } else {
              r2 += r; g2 += g; b2 += b; c2++;
            }

            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const sat = max > 40 && max < 245 ? (max - min) : 0;
            if (sat > bestSat) {
              bestSat = sat;
              gr = r; gg = g; gb = b;
            }
          }
        }

        if (c1 === 0 || c2 === 0) {
          resolve(DEFAULT_PALETTE);
          return;
        }

        const p = boostSaturation(r1 / c1, g1 / c1, b1 / c1, 1.32, 0.72);
        const s = boostSaturation(r2 / c2, g2 / c2, b2 / c2, 1.25, 0.58);
        const gBoost = boostSaturation(gr, gg, gb, 1.45, 0.98);

        const palette: AmbientPalette = {
          primary: toHex(p[0], p[1], p[2]),
          secondary: toHex(s[0], s[1], s[2]),
          glow: toHex(gBoost[0], gBoost[1], gBoost[2]),
        };

        paletteCache.set(imageUrl, palette);
        resolve(palette);
      } catch {
        resolve(DEFAULT_PALETTE);
      }
    };
    img.onerror = () => resolve(DEFAULT_PALETTE);
    img.src = imageUrl;
  });
}

export async function extractDominantColor(imageUrl: string): Promise<string> {
  const pal = await extractColorPalette(imageUrl);
  return pal.primary;
}
