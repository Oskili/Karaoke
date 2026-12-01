export type ColorPalette = [string, string, string, string];

export const DEFAULT_PALETTE: ColorPalette = [
  '#fa2d6d', // Apple Music pink
  '#7c3aed', // Deep violet
  '#2563eb', // Cobalt blue
  '#ec4899', // Magenta glow
];

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

function boostSaturation(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const avg = (r + g + b) / 3;
  const factor = max - min < 30 ? 1.1 : 1.38;
  return [
    Math.min(255, Math.max(24, avg + (r - avg) * factor)),
    Math.min(255, Math.max(24, avg + (g - avg) * factor)),
    Math.min(255, Math.max(24, avg + (b - avg) * factor)),
  ];
}

export async function extractPaletteFromImage(url?: string): Promise<ColorPalette> {
  if (!url) return DEFAULT_PALETTE;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = setTimeout(() => resolve(DEFAULT_PALETTE), 3500);

    img.onload = () => {
      clearTimeout(timeout);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(DEFAULT_PALETTE);
        ctx.drawImage(img, 0, 0, 32, 32);
        const data = ctx.getImageData(0, 0, 32, 32).data;

        // Sample 4 quadrants for rich multi-orb fluid gradients
        const quadrants = [
          [0, 0, 16, 16],
          [16, 0, 32, 16],
          [0, 16, 16, 32],
          [16, 16, 32, 32],
        ];
        const colors: string[] = [];

        for (const [x0, y0, x1, y1] of quadrants) {
          let r = 0;
          let g = 0;
          let b = 0;
          let count = 0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const idx = (y * 32 + x) * 4;
              const pr = data[idx];
              const pg = data[idx + 1];
              const pb = data[idx + 2];
              const lum = 0.2126 * pr + 0.7152 * pg + 0.0722 * pb;
              if (lum < 25 || lum > 235) continue;
              r += pr;
              g += pg;
              b += pb;
              count++;
            }
          }
          if (count === 0) {
            colors.push(DEFAULT_PALETTE[colors.length]);
          } else {
            const [br, bg, bb] = boostSaturation(r / count, g / count, b / count);
            colors.push(rgbToHex(br, bg, bb));
          }
        }

        resolve([colors[0], colors[1], colors[2], colors[3]]);
      } catch {
        resolve(DEFAULT_PALETTE);
      }
    };

    img.onerror = () => {
      clearTimeout(timeout);
      resolve(DEFAULT_PALETTE);
    };

    img.src = url;
  });
}
