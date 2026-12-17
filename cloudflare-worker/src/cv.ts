/**
 * Pure-JS Computer Vision Quality Assessment, Deterministic Visual-Pattern Analyzer,
 * and Spatial Attention Heatmap / Overlay PNG Encoder for Cloudflare Workers.
 */
import * as jpeg from 'jpeg-js';
import { decode as decodePng, encode as encodePng } from 'fast-png';

export const MANDATORY_DISCLAIMER =
  'AI-generated information is educational and cannot confirm or exclude a medical condition. Consult a qualified dermatologist for professional assessment.';

export interface DecodedImage {
  width: number;
  height: number;
  format: 'JPEG' | 'PNG';
  rgba: Uint8Array;
}

export interface QualityResult {
  isValid: boolean;
  qualityStatus: 'suitable' | 'borderline' | 'unsuitable';
  mimeFormat: string;
  width: number;
  height: number;
  fileSizeBytes: number;
  blurScore: number;
  brightnessScore: number;
  contrastScore: number;
  framingScore: number;
  issues: string[];
  recommendations: string[];
  decoded?: DecodedImage;
}

export interface AnalysisResult {
  supportedTask: string;
  primaryPattern: string;
  confidenceScore: number | null;
  patternScores: Record<string, number>;
  visualDescriptors: Record<string, number>;
  uncertaintyScore: number;
  isUncertain: boolean;
  isOutOfDistribution: boolean;
  isDemoMode: boolean;
  explainabilityMethod: string;
  explainabilitySummary: string;
  educationalExplanation: string;
  modelLimitations: string;
  nextSteps: string[];
  disclaimer: string;
  heatmapPng: Uint8Array;
  overlayPng: Uint8Array;
}

function detectFormat(bytes: Uint8Array): 'JPEG' | 'PNG' | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'PNG';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'JPEG';
  }
  return null;
}

function decodeImage(bytes: Uint8Array): DecodedImage | null {
  const fmt = detectFormat(bytes);
  if (!fmt) return null;
  try {
    if (fmt === 'JPEG') {
      const raw = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true });
      return { width: raw.width, height: raw.height, format: 'JPEG', rgba: raw.data };
    }
    const png = decodePng(bytes);
    const { width, height, channels, data } = png;
    const rgba = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      if (channels === 4) {
        rgba[i * 4] = data[i * 4];
        rgba[i * 4 + 1] = data[i * 4 + 1];
        rgba[i * 4 + 2] = data[i * 4 + 2];
        rgba[i * 4 + 3] = data[i * 4 + 3];
      } else if (channels === 3) {
        rgba[i * 4] = data[i * 3];
        rgba[i * 4 + 1] = data[i * 3 + 1];
        rgba[i * 4 + 2] = data[i * 3 + 2];
        rgba[i * 4 + 3] = 255;
      } else {
        const g = data[i * channels];
        rgba[i * 4] = g;
        rgba[i * 4 + 1] = g;
        rgba[i * 4 + 2] = g;
        rgba[i * 4 + 3] = 255;
      }
    }
    return { width, height, format: 'PNG', rgba };
  } catch {
    return null;
  }
}

function downsampleRgba(img: DecodedImage, maxDim = 256): { w: number; h: number; rgba: Uint8Array } {
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  if (w === img.width && h === img.height) return { w, h, rgba: img.rgba };
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(img.height - 1, Math.floor((y * img.height) / h));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(img.width - 1, Math.floor((x * img.width) / w));
      const si = (sy * img.width + sx) * 4;
      const di = (y * w + x) * 4;
      out[di] = img.rgba[si];
      out[di + 1] = img.rgba[si + 1];
      out[di + 2] = img.rgba[si + 2];
      out[di + 3] = 255;
    }
  }
  return { w, h, rgba: out };
}

export function assessImageQuality(rawBytes: Uint8Array, filename = ''): QualityResult {
  const fileSizeBytes = rawBytes.length;
  if (fileSizeBytes === 0) {
    return {
      isValid: false,
      qualityStatus: 'unsuitable',
      mimeFormat: 'UNKNOWN',
      width: 0,
      height: 0,
      fileSizeBytes: 0,
      blurScore: 0,
      brightnessScore: 0,
      contrastScore: 0,
      framingScore: 0,
      issues: ['Uploaded file is empty.'],
      recommendations: ['Please select a valid JPG, JPEG, or PNG photograph.'],
    };
  }

  const decoded = decodeImage(rawBytes);
  if (!decoded) {
    return {
      isValid: false,
      qualityStatus: 'unsuitable',
      mimeFormat: 'UNSUPPORTED',
      width: 0,
      height: 0,
      fileSizeBytes,
      blurScore: 0,
      brightnessScore: 0,
      contrastScore: 0,
      framingScore: 0,
      issues: [`Unsupported or unreadable image format (${filename}). Only JPG, JPEG, and PNG are supported.`],
      recommendations: ['Upload a valid JPG, JPEG, or PNG photograph.'],
    };
  }

  const work = downsampleRgba(decoded, 256);
  const n = work.w * work.h;
  const gray = new Float32Array(n);
  let sumLum = 0;
  let darkCount = 0;
  let brightCount = 0;

  for (let i = 0; i < n; i++) {
    const l = 0.299 * work.rgba[i * 4] + 0.587 * work.rgba[i * 4 + 1] + 0.114 * work.rgba[i * 4 + 2];
    gray[i] = l;
    sumLum += l;
    if (l < 28) darkCount++;
    if (l > 235) brightCount++;
  }
  const brightness = sumLum / n;

  let varSum = 0;
  for (let i = 0; i < n; i++) varSum += (gray[i] - brightness) ** 2;
  const contrast = Math.sqrt(varSum / n);

  // Discrete 2D Laplacian variance
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  let totalGrad = 0;
  let centerGrad = 0;
  let centerCount = 0;
  const y0 = Math.floor(work.h * 0.2);
  const y1 = Math.floor(work.h * 0.8);
  const x0 = Math.floor(work.w * 0.2);
  const x1 = Math.floor(work.w * 0.8);

  for (let y = 1; y < work.h - 1; y++) {
    for (let x = 1; x < work.w - 1; x++) {
      const idx = y * work.w + x;
      const lap = gray[idx - work.w] + gray[idx + work.w] + gray[idx - 1] + gray[idx + 1] - 4 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount++;

      const g = Math.abs(gray[idx] - gray[idx - 1]) + Math.abs(gray[idx] - gray[idx - work.w]);
      totalGrad += g;
      if (y >= y0 && y < y1 && x >= x0 && x < x1) {
        centerGrad += g;
        centerCount++;
      }
    }
  }
  const lapMean = lapSum / Math.max(1, lapCount);
  const blurVar = lapSqSum / Math.max(1, lapCount) - lapMean * lapMean;
  const totalGradMean = totalGrad / Math.max(1, lapCount) + 1e-6;
  const centerGradMean = centerGrad / Math.max(1, centerCount);
  const framingScore = Math.min(100, Math.max(0, (centerGradMean / totalGradMean) * 65));

  const issues: string[] = [];
  const recommendations: string[] = [];
  let severeFail = false;

  if (decoded.width < 224 || decoded.height < 224) {
    severeFail = true;
    issues.push(`Low resolution (${decoded.width}x${decoded.height}px). Minimum required is 224x224px.`);
    recommendations.push('Capture or upload a sharper image at least 400x400px.');
  }
  if (blurVar < 18) {
    severeFail = true;
    issues.push(`Image appears noticeably blurry (sharpness score ${blurVar.toFixed(1)} < 18.0).`);
    recommendations.push('Hold the camera steady and tap to focus on the skin area.');
  }
  if (brightness < 45 || darkCount / n > 0.55) {
    severeFail = true;
    issues.push('Poor lighting: image is too dark or underexposed.');
    recommendations.push('Move to bright, indirect natural lighting without harsh shadows.');
  } else if (brightness > 225 || brightCount / n > 0.55) {
    severeFail = true;
    issues.push('Overexposed lighting: glare or flash washes out skin detail.');
    recommendations.push('Turn off direct camera flash and use soft, even daylight.');
  }
  if (contrast < 8) {
    severeFail = true;
    issues.push('Very low visual contrast; skin surface detail is not distinguishable.');
    recommendations.push('Ensure the camera lens is unobstructed and the skin area is clearly visible.');
  }
  if (framingScore < 28) {
    issues.push('Subject framing appears off-center or lacks central detail.');
    recommendations.push('Center the skin region within the middle 60% of the frame.');
  }

  let qualityStatus: 'suitable' | 'borderline' | 'unsuitable' = 'suitable';
  if (severeFail) {
    qualityStatus = 'unsuitable';
    recommendations.push('If you cannot capture a clear photo and are concerned, consult a qualified dermatologist directly.');
  } else if (issues.length > 0) {
    qualityStatus = 'borderline';
  } else {
    recommendations.push('Image quality meets requirements for educational visual-pattern analysis.');
  }

  return {
    isValid: true,
    qualityStatus,
    mimeFormat: decoded.format,
    width: decoded.width,
    height: decoded.height,
    fileSizeBytes,
    blurScore: Math.round(blurVar * 100) / 100,
    brightnessScore: Math.round(brightness * 100) / 100,
    contrastScore: Math.round(contrast * 100) / 100,
    framingScore: Math.round(framingScore * 100) / 100,
    issues,
    recommendations,
    decoded,
  };
}

function turboColor(t: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, t));
  const r = Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * x - 3))));
  const g = Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * x - 2))));
  const b = Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * x - 1))));
  return [r, g, b];
}

const PATTERN_EXPLANATIONS: Record<string, { explanation: string; nextSteps: string[] }> = {
  'Erythematous / Redness-Dominant Visual Pattern': {
    explanation:
      'The visual analyzer observed elevated red-channel dominance and local color contrast relative to surrounding skin tones. Visually, redness can appear in mild irritation, sun exposure, sensitivity, acne, or inflammatory conditions.',
    nextSteps: [
      'Review educational articles on General Skin Irritation and Eczema Information.',
      'Avoid harsh scrubs or new fragranced products until evaluated.',
      'Consult a dermatologist if redness is spreading, warm, painful, or persistent.',
    ],
  },
  'Dry / Textured-Surface Visual Pattern': {
    explanation:
      'The visual analyzer detected higher fine-scale surface texture variation. Such visual surface texture often aligns with dry skin, mild flaking, or environmental barrier stress.',
    nextSteps: [
      'Explore educational guides on Dry Skin Barrier Care and Skin Hygiene.',
      'Document changes over time in your Skin Health Journal under consistent lighting.',
      'Book a dermatologist visit if flaking involves cracking, oozing, or intense itching.',
    ],
  },
  'Pigmented / High-Contrast Spot Visual Pattern': {
    explanation:
      'The visual analyzer measured a localized region of darker pigment contrast relative to background skin. Pigmented appearances range widely from harmless freckles to spots requiring in-person dermoscopic inspection.',
    nextSteps: [
      'Read Dermatologist Consultation Guidance and Sun Protection (SPF) resources.',
      'Important: Photographs and educational AI cannot evaluate pigmented spots or exclude serious conditions.',
      'Schedule an in-person dermatologist check—especially if a spot is new, changing, asymmetrical, or bleeding.',
    ],
  },
  'Uniform / Low-Contrast Visual Pattern': {
    explanation:
      'The visual analyzer measured relatively even tone distribution and low localized contrast. Subtle symptoms such as itching or tenderness may not appear in a 2D photograph.',
    nextSteps: [
      'Browse general Skin Hygiene and Sun Protection educational resources.',
      'If you experience physical symptoms despite a uniform photo, consult a clinician.',
    ],
  },
};

export function analyzeSkinImage(decoded: DecodedImage): AnalysisResult {
  const work = downsampleRgba(decoded, 224);
  const w = work.w;
  const h = work.h;
  const n = w * h;

  const rArr = new Float32Array(n);
  const gArr = new Float32Array(n);
  const bArr = new Float32Array(n);
  const lum = new Float32Array(n);
  const erythema = new Float32Array(n);

  const y0 = Math.floor(h * 0.2);
  const y1 = Math.floor(h * 0.8);
  const x0 = Math.floor(w * 0.2);
  const x1 = Math.floor(w * 0.8);

  const centerErythema: number[] = [];
  const centerLum: number[] = [];
  let sumRedExcess = 0;
  let sumTexture = 0;
  let sumSat = 0;
  let sumCoolRatio = 0;
  let centerN = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const r = work.rgba[i * 4] / 255;
      const g = work.rgba[i * 4 + 1] / 255;
      const b = work.rgba[i * 4 + 2] / 255;
      rArr[i] = r;
      gArr[i] = g;
      bArr[i] = b;
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[i] = l;
      const ery = Math.max(0, r - 0.5 * (g + b));
      erythema[i] = ery;

      if (y >= y0 && y < y1 && x >= x0 && x < x1) {
        centerErythema.push(ery);
        centerLum.push(l);
        sumRedExcess += ery;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        sumSat += maxC > 1e-5 ? (maxC - minC) / (maxC + 1e-5) : 0;
        sumCoolRatio += Math.max(0, Math.max(g, b) - r);
        if (x > x0 && y > y0) {
          sumTexture += Math.abs(l - lum[i - 1]) + Math.abs(l - lum[i - w]);
        }
        centerN++;
      }
    }
  }

  centerErythema.sort((a, b) => a - b);
  centerLum.sort((a, b) => a - b);
  const pct = (arr: number[], p: number) => arr[Math.min(arr.length - 1, Math.floor((arr.length - 1) * p))] ?? 0;

  const erythemaIndex = pct(centerErythema, 0.85) - pct(centerErythema, 0.2);
  const meanRedExcess = sumRedExcess / Math.max(1, centerN);
  const textureRoughness = sumTexture / Math.max(1, centerN);
  const pigmentContrast = pct(centerLum, 0.9) - pct(centerLum, 0.1);
  const meanSat = sumSat / Math.max(1, centerN);
  const coolRatio = sumCoolRatio / Math.max(1, centerN);

  const descriptors = {
    erythema_index: Number(erythemaIndex.toFixed(4)),
    mean_red_excess: Number(meanRedExcess.toFixed(4)),
    texture_roughness: Number(textureRoughness.toFixed(4)),
    pigment_contrast: Number(pigmentContrast.toFixed(4)),
    mean_saturation: Number(meanSat.toFixed(4)),
    non_skin_cool_tone_ratio: Number(coolRatio.toFixed(4)),
  };

  const isOod = coolRatio > 0.08 || meanSat > 0.78;
  const logits: Record<string, number> = {
    'Erythematous / Redness-Dominant Visual Pattern': 8.5 * erythemaIndex + 6.0 * meanRedExcess,
    'Dry / Textured-Surface Visual Pattern': 18.0 * textureRoughness + 1.5 * pigmentContrast,
    'Pigmented / High-Contrast Spot Visual Pattern': 5.5 * pigmentContrast + 2.5 * textureRoughness,
    'Uniform / Low-Contrast Visual Pattern': 1.6 - 4.0 * erythemaIndex - 8.0 * textureRoughness,
  };

  const keys = Object.keys(logits);
  const maxLogit = Math.max(...keys.map((k) => logits[k] / 0.85));
  const exps = keys.map((k) => Math.exp(logits[k] / 0.85 - maxLogit));
  const sumExp = exps.reduce((a, b) => a + b, 0);
  const patternScores: Record<string, number> = {};
  keys.forEach((k, idx) => {
    patternScores[k] = Number((exps[idx] / sumExp).toFixed(4));
  });

  const sorted = Object.entries(patternScores).sort((a, b) => b[1] - a[1]);
  const [topPattern, topScore] = sorted[0];
  const entropy =
    -sorted.reduce((acc, [, p]) => acc + p * Math.log(Math.max(p, 1e-12)), 0) / Math.log(keys.length);
  const uncertaintyScore = Number(Math.min(1, Math.max(0, entropy)).toFixed(4));
  const isUncertain = isOod || uncertaintyScore > 0.88 || topScore < 0.36;

  // Build Spatial Attention Heatmap & Overlay PNG at working resolution
  const medEry = pct(centerErythema, 0.5);
  const medLum = pct(centerLum, 0.5);
  const rawMap = new Float32Array(n);
  let maxAtt = 1e-6;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const redDev = Math.abs(erythema[i] - medEry);
      const lumDev = Math.abs(lum[i] - medLum);
      const tex =
        x > 0 && y > 0 ? Math.abs(lum[i] - lum[i - 1]) + Math.abs(lum[i] - lum[i - w]) : 0;
      const dy = (y - h / 2) / (0.65 * h);
      const dx = (x - w / 2) / (0.65 * w);
      const radial = Math.exp(-(dy * dy + dx * dx));
      const v = (0.45 * redDev + 0.35 * lumDev + 0.2 * tex) * (0.45 + 0.55 * radial);
      rawMap[i] = v;
      if (v > maxAtt) maxAtt = v;
    }
  }

  const heatmapRgba = new Uint8Array(n * 4);
  const overlayRgba = new Uint8Array(n * 4);
  const alpha = 0.45;
  for (let i = 0; i < n; i++) {
    const [hr, hg, hb] = turboColor(rawMap[i] / maxAtt);
    heatmapRgba[i * 4] = hr;
    heatmapRgba[i * 4 + 1] = hg;
    heatmapRgba[i * 4 + 2] = hb;
    heatmapRgba[i * 4 + 3] = 255;

    overlayRgba[i * 4] = Math.round((1 - alpha) * work.rgba[i * 4] + alpha * hr);
    overlayRgba[i * 4 + 1] = Math.round((1 - alpha) * work.rgba[i * 4 + 1] + alpha * hg);
    overlayRgba[i * 4 + 2] = Math.round((1 - alpha) * work.rgba[i * 4 + 2] + alpha * hb);
    overlayRgba[i * 4 + 3] = 255;
  }

  const heatmapPng = encodePng({ width: w, height: h, data: heatmapRgba, channels: 4 });
  const overlayPng = encodePng({ width: w, height: h, data: overlayRgba, channels: 4 });

  let primaryPattern = topPattern;
  let confidenceScore: number | null = Number(topScore.toFixed(4));
  let educationalExplanation = PATTERN_EXPLANATIONS[topPattern].explanation;
  let nextSteps = PATTERN_EXPLANATIONS[topPattern].nextSteps;

  if (isOod) {
    primaryPattern = 'Out-of-Distribution / Non-Standard Skin Visual Input';
    confidenceScore = null;
    educationalExplanation =
      'The uploaded image exhibits color or saturation characteristics outside expected skin-photography bounds. Rather than forcing a misleading classification, the analyzer flagged this input as out-of-distribution.';
    nextSteps = [
      'Retake the photograph in neutral white daylight showing only the skin area.',
      'If you have a skin concern, consult a qualified dermatologist for direct examination.',
    ];
  } else if (isUncertain) {
    primaryPattern = `Uncertain Visual Pattern (Closest: ${topPattern})`;
    educationalExplanation =
      'Multiple visual appearance patterns scored similarly, indicating high model uncertainty. ' + educationalExplanation;
  }

  return {
    supportedTask: 'Educational Visual Appearance Categorization (Demonstration Mode)',
    primaryPattern,
    confidenceScore,
    patternScores,
    visualDescriptors: descriptors,
    uncertaintyScore,
    isUncertain,
    isOutOfDistribution: isOod,
    isDemoMode: true,
    explainabilityMethod: 'Spatial Visual-Attention Saliency (Demonstration Mode)',
    explainabilitySummary:
      "This visualization highlights the visual regions of the uploaded photograph that contributed most strongly to the model's mathematical color, texture, and contrast calculations. IMPORTANT: A heatmap represents model attention only—it is NOT a confirmed disease location or medical diagnosis.",
    educationalExplanation,
    modelLimitations:
      'DEMONSTRATION MODE: No clinically validated or regulator-approved diagnostic model weights are active. Scores reflect deterministic mathematical visual descriptors for educational demonstration only.',
    nextSteps,
    disclaimer: MANDATORY_DISCLAIMER,
    heatmapPng,
    overlayPng,
  };
}
