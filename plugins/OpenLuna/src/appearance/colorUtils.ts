const clampByte = (value: number): number => Math.max(0, Math.min(255, Math.round(value)));
const toHex2 = (value: number): string => clampByte(value).toString(16).padStart(2, "0");

export const hexToRgb = (hex: string): [number, number, number] => {
	const clean = hex.replace("#", "").trim();
	if (clean.length === 3) {
		return [
			Number.parseInt(clean[0] + clean[0], 16),
			Number.parseInt(clean[1] + clean[1], 16),
			Number.parseInt(clean[2] + clean[2], 16),
		];
	}
	return [
		Number.parseInt(clean.slice(0, 2), 16),
		Number.parseInt(clean.slice(2, 4), 16),
		Number.parseInt(clean.slice(4, 6), 16),
	];
};

export const rgbToHex = (r: number, g: number, b: number): string => `#${toHex2(r)}${toHex2(g)}${toHex2(b)}`;

export const hexWithAlpha = (hex: string, alpha: number): string => {
	const [r, g, b] = hexToRgb(hex);
	const clampedAlpha = Math.max(0, Math.min(1, alpha));
	return `${rgbToHex(r, g, b)}${toHex2(clampedAlpha * 255)}`;
};

export const mixHex = (hexA: string, hexB: string, weightA: number): string => {
	const w = Math.max(0, Math.min(1, weightA));
	const [ar, ag, ab] = hexToRgb(hexA);
	const [br, bg, bb] = hexToRgb(hexB);
	return rgbToHex(ar * w + br * (1 - w), ag * w + bg * (1 - w), ab * w + bb * (1 - w));
};

const rgbToHsl = (r: number, g: number, b: number): [number, number, number] => {
	const rn = r / 255;
	const gn = g / 255;
	const bn = b / 255;
	const max = Math.max(rn, gn, bn);
	const min = Math.min(rn, gn, bn);
	const l = (max + min) / 2;
	if (max === min) return [0, 0, l];
	const d = max - min;
	const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
	let h = 0;
	if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
	else if (max === gn) h = (bn - rn) / d + 2;
	else h = (rn - gn) / d + 4;
	return [h / 6, s, l];
};

const hueToRgb = (p: number, q: number, t: number): number => {
	let n = t;
	if (n < 0) n += 1;
	if (n > 1) n -= 1;
	if (n < 1 / 6) return p + (q - p) * 6 * n;
	if (n < 1 / 2) return q;
	if (n < 2 / 3) return p + (q - p) * (2 / 3 - n) * 6;
	return p;
};

const hslToHex = (h: number, s: number, l: number): string => {
	if (s === 0) return rgbToHex(l * 255, l * 255, l * 255);
	const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
	const p = 2 * l - q;
	return rgbToHex(hueToRgb(p, q, h + 1 / 3) * 255, hueToRgb(p, q, h) * 255, hueToRgb(p, q, h - 1 / 3) * 255);
};

/**
 * Picks a vivid, dark-theme-legible accent hex from a sampled RGBA pixel buffer.
 * Returns undefined when the image contains no meaningful chromatic pixels (pure black/white/grayscale).
 */
export const extractDominantAccentHex = (rgba: ArrayLike<number>): string | undefined => {
	let bestScore = 0;
	let bestH = 0;
	let bestS = 0;
	let bestL = 0;

	// 12 hue buckets smooth noise so an isolated spark pixel cannot beat a large cover wash
	const bucketWeights = new Float64Array(12);
	const bucketR = new Float64Array(12);
	const bucketG = new Float64Array(12);
	const bucketB = new Float64Array(12);

	for (let i = 0; i + 3 < rgba.length; i += 4) {
		const a = rgba[i + 3];
		if (a < 128) continue;
		const r = rgba[i];
		const g = rgba[i + 1];
		const b = rgba[i + 2];
		const [h, s, l] = rgbToHsl(r, g, b);
		if (s < 0.22 || l < 0.14 || l > 0.88) continue;

		const lScore = 1 - Math.abs(l - 0.55) * 1.3;
		const weight = s * s * Math.max(0.2, lScore);
		const bucket = Math.min(11, Math.floor(h * 12));
		bucketWeights[bucket] += weight;
		bucketR[bucket] += r * weight;
		bucketG[bucket] += g * weight;
		bucketB[bucket] += b * weight;
	}

	let bestBucket = -1;
	for (let b = 0; b < 12; b++) {
		if (bucketWeights[b] > bestScore) {
			bestScore = bucketWeights[b];
			bestBucket = b;
		}
	}

	if (bestBucket === -1 || bestScore <= 0) return undefined;

	const w = bucketWeights[bestBucket];
	[bestH, bestS, bestL] = rgbToHsl(bucketR[bestBucket] / w, bucketG[bestBucket] / w, bucketB[bestBucket] / w);

	// Guarantee crisp legibility against dark TIDAL backgrounds
	const liftedL = Math.max(0.56, Math.min(0.74, bestL));
	const boostedS = Math.max(0.58, bestS);
	return hslToHex(bestH, boostedS, liftedL);
};

const NAMED_COLORS: Record<string, { hex: string; alpha: number }> = {
	black: { hex: "#000000", alpha: 1 },
	white: { hex: "#ffffff", alpha: 1 },
	transparent: { hex: "#000000", alpha: 0 },
	red: { hex: "#ff0000", alpha: 1 },
	green: { hex: "#008000", alpha: 1 },
	blue: { hex: "#0000ff", alpha: 1 },
	cyan: { hex: "#00ffff", alpha: 1 },
	aqua: { hex: "#00ffff", alpha: 1 },
	magenta: { hex: "#ff00ff", alpha: 1 },
	yellow: { hex: "#ffff00", alpha: 1 },
	orange: { hex: "#ffa500", alpha: 1 },
	purple: { hex: "#800080", alpha: 1 },
	pink: { hex: "#ffc0cb", alpha: 1 },
	gray: { hex: "#808080", alpha: 1 },
	grey: { hex: "#808080", alpha: 1 },
};

const parseAlphaPart = (raw: string | undefined): number => {
	if (!raw) return 1;
	const s = raw.trim();
	if (s.endsWith("%")) {
		const n = Number.parseFloat(s.slice(0, -1));
		return Number.isFinite(n) ? Math.max(0, Math.min(1, n / 100)) : 1;
	}
	const n = Number.parseFloat(s);
	return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 1;
};

const parseChannel = (raw: string): number | undefined => {
	const s = raw.trim();
	if (s.endsWith("%")) {
		const n = Number.parseFloat(s.slice(0, -1));
		return Number.isFinite(n) ? clampByte((n / 100) * 255) : undefined;
	}
	const n = Number.parseFloat(s);
	return Number.isFinite(n) ? clampByte(n) : undefined;
};

/**
 * Parses common CSS color syntaxes (#rgb, #rgba, #rrggbb, #rrggbbaa, rgb/rgba, CSS4 space syntax,
 * hsl/hsla, bare RGB triplets "r, g, b", and basic named colors) into normalized `#rrggbb` + alpha.
 */
export const parseCssColor = (raw: string): { hex: string; alpha: number } | undefined => {
	const s = raw.trim().toLowerCase();
	if (!s) return undefined;
	if (NAMED_COLORS[s]) return NAMED_COLORS[s];

	if (s.startsWith("#")) {
		const body = s.slice(1);
		if (/^[0-9a-f]{3}$/.test(body)) {
			return { hex: `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`, alpha: 1 };
		}
		if (/^[0-9a-f]{4}$/.test(body)) {
			const a = Number.parseInt(body[3] + body[3], 16) / 255;
			return { hex: `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`, alpha: Number(a.toFixed(2)) };
		}
		if (/^[0-9a-f]{6}$/.test(body)) {
			return { hex: `#${body}`, alpha: 1 };
		}
		if (/^[0-9a-f]{8}$/.test(body)) {
			const a = Number.parseInt(body.slice(6, 8), 16) / 255;
			return { hex: `#${body.slice(0, 6)}`, alpha: Number(a.toFixed(2)) };
		}
		return undefined;
	}

	const rgbMatch = /^rgba?\(([^)]+)\)$/.exec(s);
	if (rgbMatch) {
		const inner = rgbMatch[1].trim();
		const slashParts = inner.split("/");
		const alpha = slashParts.length === 2 ? parseAlphaPart(slashParts[1]) : undefined;
		const comps = slashParts[0].includes(",") ? slashParts[0].split(",") : slashParts[0].trim().split(/\s+/);
		if (comps.length < 3 || comps.length > 4) return undefined;
		const r = parseChannel(comps[0]);
		const g = parseChannel(comps[1]);
		const b = parseChannel(comps[2]);
		if (r === undefined || g === undefined || b === undefined) return undefined;
		const finalAlpha = alpha ?? (comps.length === 4 ? parseAlphaPart(comps[3]) : 1);
		return { hex: rgbToHex(r, g, b), alpha: Number(finalAlpha.toFixed(2)) };
	}

	const hslMatch = /^hsla?\(([^)]+)\)$/.exec(s);
	if (hslMatch) {
		const inner = hslMatch[1].trim();
		const slashParts = inner.split("/");
		const alpha = slashParts.length === 2 ? parseAlphaPart(slashParts[1]) : undefined;
		const comps = slashParts[0].includes(",") ? slashParts[0].split(",") : slashParts[0].trim().split(/\s+/);
		if (comps.length < 3 || comps.length > 4) return undefined;
		const hDeg = Number.parseFloat(comps[0].replace(/deg|turn|rad/g, ""));
		const sat = Number.parseFloat(comps[1].replace("%", ""));
		const lit = Number.parseFloat(comps[2].replace("%", ""));
		if (![hDeg, sat, lit].every(Number.isFinite)) return undefined;
		const hNorm = ((((comps[0].includes("turn") ? hDeg * 360 : hDeg) % 360) + 360) % 360) / 360;
		const sNorm = Math.max(0, Math.min(1, sat / 100));
		const lNorm = Math.max(0, Math.min(1, lit / 100));
		const finalAlpha = alpha ?? (comps.length === 4 ? parseAlphaPart(comps[3]) : 1);
		return { hex: hslToHex(hNorm, sNorm, lNorm), alpha: Number(finalAlpha.toFixed(2)) };
	}

	// Bare RGB triplet: "203, 166, 247"
	const triplet = /^\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*$/.exec(s);
	if (triplet) {
		const r = Number.parseInt(triplet[1], 10);
		const g = Number.parseInt(triplet[2], 10);
		const b = Number.parseInt(triplet[3], 10);
		if (r <= 255 && g <= 255 && b <= 255) return { hex: rgbToHex(r, g, b), alpha: 1 };
	}

	return undefined;
};

/** Returns true when a hex color is perceptually light (relative luminance > 0.5). */
export const isLightColor = (hex: string): boolean => {
	const [r, g, b] = hexToRgb(hex);
	const lin = (c: number) => {
		const srgb = c / 255;
		return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
	};
	const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
	return lum > 0.5;
};
