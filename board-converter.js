// Capacity formula and image-to-board conversion helpers for Bloxd.io notice boards

const RENDER_MODES = [
  { id: 'braille', label: 'Braille', title: '8x Resolution Unicode Braille' },
  { id: 'blocks', label: 'Blocks', title: '4x Resolution Quadrant Blocks' },
  { id: 'edge', label: 'Edge+Shade', title: 'Sobel Edge + Shading ASCII' },
  { id: 'classic', label: 'Dense', title: 'High-Density ASCII Ramp' },
  { id: 'squares', label: 'Squares', title: 'Colored Square Emojis' },
  { id: 'emojis', label: 'Emojis', title: 'Emoji Shade & Color Mosaic' }
];

const DENSITY_SCALES = [0.5, 0.75, 1.0, 1.25];
const DENSITY_LABELS = { 0.5: 'Low', 0.75: 'Med', 1: 'High', 1.25: 'Ultra' };

const CONTRAST_LEVELS = ['soft', 'norm', 'high', 'max'];
const CONTRAST_LABELS = { soft: 'Soft', norm: 'Norm', high: 'High', max: 'Max' };

const QUADRANT_CHARS = [
  ' ', '▘', '▝', '▀',
  '▖', '▌', '▞', '▛',
  '▗', '▚', '▐', '▜',
  '▄', '▙', '▟', '█'
];

const DENSE_RAMP = '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^`\'. ';
const SHADE_RAMP = '@%#*+=-:. ';

const SQUARE_PALETTE = [
  { emoji: '⬛', r: 24, g: 24, b: 28 },
  { emoji: '🟫', r: 121, g: 85, b: 58 },
  { emoji: '🟥', r: 217, g: 56, b: 58 },
  { emoji: '🟧', r: 235, g: 125, b: 43 },
  { emoji: '🟨', r: 245, g: 205, b: 58 },
  { emoji: '🟩', r: 78, g: 175, b: 80 },
  { emoji: '🟦', r: 54, g: 126, b: 224 },
  { emoji: '🟪', r: 145, g: 79, b: 196 },
  { emoji: '⬜', r: 240, g: 240, b: 242 }
];

const EMOJI_PALETTE = [
  { emoji: '🌑', r: 28, g: 28, b: 34 },
  { emoji: '🌚', r: 46, g: 48, b: 58 },
  { emoji: '🪵', r: 132, g: 92, b: 54 },
  { emoji: '🧱', r: 168, g: 76, b: 56 },
  { emoji: '🍒', r: 206, g: 44, b: 64 },
  { emoji: '🍊', r: 236, g: 128, b: 36 },
  { emoji: '🌻', r: 244, g: 198, b: 48 },
  { emoji: '🌿', r: 76, g: 168, b: 84 },
  { emoji: '🌊', r: 52, g: 132, b: 218 },
  { emoji: '🪻', r: 152, g: 112, b: 216 },
  { emoji: '🌸', r: 236, g: 148, b: 176 },
  { emoji: '☁️', r: 236, g: 239, b: 244 }
];

const INACCURACY_POPUP_TEXT =
  'Note: Emoji & square art can look inaccurate because colors and brightness shades are matched to fixed emoji palettes that may not exist in your photo at all.';

// Measured linear capacity: (16W - 8) characters per row x round(8H - 4) lines
function getBoardCapacity(cols, rows) {
  const charsPerLine = Math.max(1, 16 * cols - 8);
  const maxLines = Math.max(1, Math.round(8 * rows - 4));
  return {
    charsPerLine,
    maxLines,
    totalChars: charsPerLine * maxLines
  };
}

function applyContrastCurve(val, minL, maxL, contrastLevel) {
  let norm = val;
  if (contrastLevel !== 'soft' && maxL - minL > 8) {
    norm = ((val - minL) / (maxL - minL)) * 255;
  }
  const t = Math.max(0, Math.min(1, norm / 255));
  if (contrastLevel === 'soft') {
    return 0.25 * 255 + t * (0.5 * 255);
  }
  if (contrastLevel === 'high') {
    const s = t * t * (3 - 2 * t);
    return s * s * (3 - 2 * s) * 255;
  }
  if (contrastLevel === 'max') {
    return (t < 0.5 ? Math.pow(t * 2, 2.2) * 0.5 : 1 - Math.pow((1 - t) * 2, 2.2) * 0.5) * 255;
  }
  return t * t * (3 - 2 * t) * 255;
}

function sampleImageGrid(img, width, height, contrastLevel = 'norm', edgeBoost = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  const data = ctx.getImageData(0, 0, width, height).data;
  const total = width * height;
  const lum = new Float32Array(total);
  const rgb = new Uint8ClampedArray(total * 3);

  let minL = 255;
  let maxL = 0;

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const v = 0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2];
    lum[i] = v;
    rgb[i * 3] = data[idx];
    rgb[i * 3 + 1] = data[idx + 1];
    rgb[i * 3 + 2] = data[idx + 2];
    if (v < minL) minL = v;
    if (v > maxL) maxL = v;
  }

  for (let i = 0; i < total; i++) {
    lum[i] = applyContrastCurve(lum[i], minL, maxL, contrastLevel);
  }

  if (edgeBoost > 0 && width > 2 && height > 2) {
    const sharp = new Float32Array(lum);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        const blur = (lum[i - width] + lum[i + width] + lum[i - 1] + lum[i + 1]) * 0.25;
        sharp[i] = Math.max(0, Math.min(255, lum[i] + (lum[i] - blur) * edgeBoost));
      }
    }
    return { lum: sharp, rgb };
  }

  return { lum, rgb };
}

function applyFloydSteinberg(lum, width, height, levels = 2) {
  const buf = new Float32Array(lum);
  const step = 255 / Math.max(1, levels - 1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const oldVal = buf[i];
      const newVal = Math.round(oldVal / step) * step;
      buf[i] = newVal;
      const err = oldVal - newVal;
      if (x + 1 < width) buf[i + 1] += err * (7 / 16);
      if (y + 1 < height) {
        if (x > 0) buf[i + width - 1] += err * (3 / 16);
        buf[i + width] += err * (5 / 16);
        if (x + 1 < width) buf[i + width + 1] += err * (1 / 16);
      }
    }
  }
  return buf;
}

function nearestPaletteEmoji(r, g, b, palette, invert) {
  const sr = invert ? 255 - r : r;
  const sg = invert ? 255 - g : g;
  const sb = invert ? 255 - b : b;
  let best = palette[0].emoji;
  let bestDist = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const p = palette[i];
    const dr = sr - p.r;
    const dg = sg - p.g;
    const db = sb - p.b;
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = p.emoji;
    }
  }
  return best;
}

function renderBrailleAscii(img, charCols, charRows, opts) {
  const subW = charCols * 2;
  const subH = charRows * 4;
  let { lum } = sampleImageGrid(img, subW, subH, opts.contrastLevel, 0.65);

  let sum = 0;
  for (let i = 0; i < lum.length; i++) sum += lum[i];
  const threshold = (sum / lum.length) * 0.96;

  if (opts.dither) {
    lum = applyFloydSteinberg(lum, subW, subH, 2);
  }

  const dotMap = [
    [0x01, 0x08],
    [0x02, 0x10],
    [0x04, 0x20],
    [0x40, 0x80]
  ];

  const lines = [];
  for (let r = 0; r < charRows; r++) {
    let line = '';
    for (let c = 0; c < charCols; c++) {
      let mask = 0;
      for (let dy = 0; dy < 4; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const val = lum[(r * 4 + dy) * subW + (c * 2 + dx)];
          const isActive = opts.invert ? val > threshold : val < threshold;
          if (isActive) {
            mask |= dotMap[dy][dx];
          }
        }
      }
      line += String.fromCharCode(0x2800 + mask);
    }
    lines.push(line);
  }
  return lines.join('\n');
}

function renderBlocksAscii(img, charCols, charRows, opts) {
  const subW = charCols * 2;
  const subH = charRows * 2;
  let { lum } = sampleImageGrid(img, subW, subH, opts.contrastLevel, 0.55);

  let sum = 0;
  for (let i = 0; i < lum.length; i++) sum += lum[i];
  const threshold = (sum / lum.length) * 0.96;

  if (opts.dither) {
    lum = applyFloydSteinberg(lum, subW, subH, 2);
  }

  const lines = [];
  for (let r = 0; r < charRows; r++) {
    let line = '';
    for (let c = 0; c < charCols; c++) {
      const y0 = r * 2;
      const x0 = c * 2;
      const tl = lum[y0 * subW + x0];
      const tr = lum[y0 * subW + x0 + 1];
      const bl = lum[(y0 + 1) * subW + x0];
      const br = lum[(y0 + 1) * subW + x0 + 1];

      const b0 = (opts.invert ? tl > threshold : tl < threshold) ? 1 : 0;
      const b1 = (opts.invert ? tr > threshold : tr < threshold) ? 2 : 0;
      const b2 = (opts.invert ? bl > threshold : bl < threshold) ? 4 : 0;
      const b3 = (opts.invert ? br > threshold : br < threshold) ? 8 : 0;

      line += QUADRANT_CHARS[b0 | b1 | b2 | b3];
    }
    lines.push(line);
  }
  return lines.join('\n');
}

function renderEdgeShadeAscii(img, charCols, charRows, opts) {
  const subW = charCols * 2;
  const subH = charRows * 2;
  const { lum } = sampleImageGrid(img, subW, subH, opts.contrastLevel, 0.5);

  const lines = [];
  for (let r = 0; r < charRows; r++) {
    let line = '';
    for (let c = 0; c < charCols; c++) {
      const y0 = r * 2;
      const x0 = c * 2;
      const avg =
        (lum[y0 * subW + x0] +
          lum[y0 * subW + x0 + 1] +
          lum[(y0 + 1) * subW + x0] +
          lum[(y0 + 1) * subW + x0 + 1]) *
        0.25;

      let gx = 0;
      let gy = 0;
      if (x0 > 0 && x0 + 2 < subW && y0 > 0 && y0 + 2 < subH) {
        const left = (lum[y0 * subW + x0 - 1] + lum[(y0 + 1) * subW + x0 - 1]) * 0.5;
        const right = (lum[y0 * subW + x0 + 2] + lum[(y0 + 1) * subW + x0 + 2]) * 0.5;
        const top = (lum[(y0 - 1) * subW + x0] + lum[(y0 - 1) * subW + x0 + 1]) * 0.5;
        const bot = (lum[(y0 + 2) * subW + x0] + lum[(y0 + 2) * subW + x0 + 1]) * 0.5;
        gx = right - left;
        gy = bot - top;
      }

      const mag = Math.hypot(gx, gy);
      if (mag > 68) {
        const angle = Math.abs(Math.atan2(gy, gx) * (180 / Math.PI));
        if (angle < 22.5 || angle > 157.5) {
          line += '|';
        } else if (angle > 67.5 && angle < 112.5) {
          line += '-';
        } else {
          line += gx * gy > 0 ? '\\' : '/';
        }
      } else {
        let norm = avg / 255;
        if (opts.invert) norm = 1 - norm;
        const idx = Math.min(SHADE_RAMP.length - 1, Math.max(0, Math.floor(norm * SHADE_RAMP.length)));
        line += SHADE_RAMP[idx];
      }
    }
    lines.push(line);
  }
  return lines.join('\n');
}

function renderClassicDenseAscii(img, charCols, charRows, opts) {
  let { lum } = sampleImageGrid(img, charCols, charRows, opts.contrastLevel, 0.35);
  if (opts.dither) {
    lum = applyFloydSteinberg(lum, charCols, charRows, 16);
  }

  const lines = [];
  for (let r = 0; r < charRows; r++) {
    let line = '';
    for (let c = 0; c < charCols; c++) {
      let norm = Math.max(0, Math.min(1, lum[r * charCols + c] / 255));
      if (opts.invert) norm = 1 - norm;
      const idx = Math.min(DENSE_RAMP.length - 1, Math.max(0, Math.floor(norm * DENSE_RAMP.length)));
      line += DENSE_RAMP[idx];
    }
    lines.push(line);
  }
  return lines.join('\n');
}

function renderEmojiGrid(img, charCols, charRows, opts, palette) {
  const { rgb } = sampleImageGrid(img, charCols, charRows, opts.contrastLevel, 0.25);
  const lines = [];
  for (let r = 0; r < charRows; r++) {
    let line = '';
    for (let c = 0; c < charCols; c++) {
      const idx = (r * charCols + c) * 3;
      line += nearestPaletteEmoji(rgb[idx], rgb[idx + 1], rgb[idx + 2], palette, opts.invert);
    }
    lines.push(line);
  }
  return lines.join('\n');
}

function renderImageToText(img, charCols, charRows, opts) {
  switch (opts.mode) {
    case 'blocks':
      return renderBlocksAscii(img, charCols, charRows, opts);
    case 'edge':
      return renderEdgeShadeAscii(img, charCols, charRows, opts);
    case 'classic':
      return renderClassicDenseAscii(img, charCols, charRows, opts);
    case 'squares':
      return renderEmojiGrid(img, charCols, charRows, opts, SQUARE_PALETTE);
    case 'emojis':
      return renderEmojiGrid(img, charCols, charRows, opts, EMOJI_PALETTE);
    case 'braille':
    default:
      return renderBrailleAscii(img, charCols, charRows, opts);
  }
}

function computeGridPlan(imgW, imgH, board, locked) {
  const cap = getBoardCapacity(board.cols, board.rows);
  const isEmojiMode = board.asciiMode === 'squares' || board.asciiMode === 'emojis';
  const aspect = imgW / Math.max(1, imgH);
  const cellAspect = isEmojiMode ? 1.0 : 0.55;

  let charCols;
  let charRows;

  if (!locked) {
    const targetCells = Math.max(120, Math.min(cap.totalChars, Math.round(cap.totalChars * board.densityScale)));
    charCols = Math.max(6, Math.min(cap.charsPerLine, Math.round(Math.sqrt((targetCells * aspect) / cellAspect))));
    charRows = Math.max(4, Math.min(cap.maxLines, Math.round(charCols / (aspect / cellAspect))));
    if (charCols * charRows > cap.totalChars) {
      const scale = Math.sqrt(cap.totalChars / (charCols * charRows));
      charCols = Math.max(4, Math.floor(charCols * scale));
      charRows = Math.max(3, Math.floor(charRows * scale));
    }
  } else {
    const maxColsByArea = Math.max(4, Math.min(cap.charsPerLine, Math.round(cap.charsPerLine * Math.sqrt(board.densityScale))));
    const maxRowsByArea = Math.max(3, Math.min(cap.maxLines, Math.round(cap.maxLines * Math.sqrt(board.densityScale))));
    charCols = maxColsByArea;
    charRows = Math.round(charCols / (aspect / cellAspect));
    if (charRows > maxRowsByArea) {
      charRows = maxRowsByArea;
      charCols = Math.max(4, Math.min(maxColsByArea, Math.round(charRows * (aspect / cellAspect))));
    }
    if (charCols * charRows > cap.totalChars) {
      const scale = Math.sqrt(cap.totalChars / (charCols * charRows));
      charCols = Math.max(4, Math.floor(charCols * scale));
      charRows = Math.max(3, Math.floor(charRows * scale));
    }
  }

  return { charCols, charRows, capacity: cap.totalChars };
}
