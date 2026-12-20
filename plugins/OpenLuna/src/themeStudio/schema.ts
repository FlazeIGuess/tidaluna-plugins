import {
	APPEARANCE_PRESETS,
	DEFAULT_APPEARANCE,
	sanitizeAppearanceConfig,
	type AppearanceConfig,
} from "../appearance/schema";
import { sanitizeRawCssText } from "./cssParser";

export const THEME_STUDIO_SCHEMA_VERSION = 3;

export type ThemeSource =
	| { kind: "builtin"; presetId: string }
	| { kind: "user" }
	| { kind: "css-url"; url: string; lastFetchedAt?: string }
	| { kind: "css-file"; fileName?: string; importedAt: string }
	| { kind: "css-paste"; importedAt: string }
	| { kind: "imported-json"; originName?: string; importedAt: string }
	| { kind: "ai-generated"; prompt: string; provider?: string; generatedAt: string };

export type ElementRuleScope = "all" | "section" | "route" | "exact";
export type ElementRuleState = "rest" | "hover" | "active" | "playing";

export interface ElementStylePatch {
	// Colors & Background
	backgroundType?: "solid" | "linear" | "radial" | "transparent";
	backgroundColor?: string;
	backgroundAlpha?: number;
	gradientTo?: string;
	gradientAngle?: number;
	backgroundImageUrl?: string;
	textColor?: string;
	// Glass & Blur
	backdropBlurPx?: number;
	backdropSaturatePct?: number;
	backdropBrightnessPct?: number;
	// Typography
	fontFamily?: string;
	fontSizePx?: number;
	fontWeight?: number;
	letterSpacingPx?: number;
	lineHeight?: number;
	textTransform?: "none" | "uppercase" | "lowercase" | "capitalize";
	textAlign?: "left" | "center" | "right";
	// Spacing & Dimensions
	padding?: [number, number, number, number];
	margin?: [number, number, number, number];
	gapPx?: number;
	width?: string;
	height?: string;
	scale?: number;
	overflow?: "visible" | "hidden" | "auto";
	// Border & Radius
	borderRadius?: [number, number, number, number] | number;
	borderWidthPx?: number;
	borderStyle?: "solid" | "dashed" | "dotted" | "none";
	borderColor?: string;
	borderAlpha?: number;
	// Shadow & Glow
	shadowX?: number;
	shadowY?: number;
	shadowBlur?: number;
	shadowSpread?: number;
	shadowColor?: string;
	shadowAlpha?: number;
	// Visibility, Filters & Motion
	hidden?: boolean;
	keepSpace?: boolean;
	opacity?: number;
	blurFilterPx?: number;
	grayscalePct?: number;
	brightnessPct?: number;
	contrastPct?: number;
	transitionMs?: number;
	translateYPx?: number;
	// No-Code Badges & Accent Dividers
	badgeText?: string;
	badgePosition?: "before" | "after";
	badgeBg?: string;
	badgeColor?: string;
	accentDividerColor?: string;
	// Arbitrary sanitized extra CSS declarations (from imported CSS rules or AI patches)
	extraDecls?: Record<string, string>;
}

export interface ElementRule {
	id: string;
	label: string;
	selector: string;
	scope: ElementRuleScope;
	route?: string;
	pseudoSurface?: "after" | "before";
	enabled: boolean;
	adaptedFrom?: string;
	states: Partial<Record<ElementRuleState, ElementStylePatch>>;
}

export type CustomBlockKind = "banner" | "badge" | "spacer" | "clock" | "now-playing-pill" | "divider" | "text";
export type CustomBlockMountPosition = "prepend" | "append" | "before" | "after";

export interface CustomBlock {
	id: string;
	name: string;
	kind: CustomBlockKind;
	enabled: boolean;
	mountSelector: string;
	position: CustomBlockMountPosition;
	props: {
		text?: string;
		subtext?: string;
		href?: string;
		align?: "left" | "center" | "right";
		heightPx?: number;
	};
	style: {
		color?: string;
		backgroundColor?: string;
		borderColor?: string;
		borderRadiusPx?: number;
		paddingX?: number;
		paddingY?: number;
		fontSizePx?: number;
		opacity?: number;
	};
}

export interface ThemeSnapshot {
	id: string;
	label: string;
	createdAt: string;
	appearance: AppearanceConfig;
	elementRules: ElementRule[];
	customBlocks: CustomBlock[];
	rawCss: string;
}

export interface ThemeImportDiagnostics {
	extractedTokenKeys: string[];
	derivedTokenKeys: string[];
	adaptedSelectorsCount: number;
	preservedRuleCount: number;
	importCount: number;
}

export interface ThemeDocument {
	schemaVersion: 3;
	id: string;
	name: string;
	description: string;
	author?: string;
	version?: string;
	tags: string[];
	createdAt: string;
	updatedAt: string;
	readOnly?: boolean;
	source: ThemeSource;
	appearance: AppearanceConfig;
	elementRules: ElementRule[];
	customBlocks: CustomBlock[];
	autoAdapt: boolean;
	hoistedImports: string[];
	extractedVariables: Record<string, string>;
	rawCssEnabled: boolean;
	rawCss: string;
	rawOriginalCss?: string;
	diagnostics?: ThemeImportDiagnostics;
	snapshots: ThemeSnapshot[];
}

export interface DockState {
	mode: "embedded" | "docked" | "collapsed";
	layout: "push" | "overlay";
	width: number;
	activeTab: "theme" | "inspect" | "add" | "ai" | "code";
}

export interface ThemeStudioLibrary {
	schemaVersion: 3;
	migratedFromLegacy: boolean;
	activeThemeId: string;
	enabledOverlayIds: string[];
	dockState: DockState;
	themes: Record<string, ThemeDocument>;
}

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SAFE_CSS_LENGTH_RE = /^(?:auto|0|\d+(?:\.\d+)?(?:px|%|rem|em|vw|vh|dvh))$/;
const SAFE_FONT_RE = /[^a-zA-Z0-9\s,"'_-]/g;
const MAX_IMPORTED_CSS_LENGTH = 262_144;
const MAX_RULES = 64;
const MAX_BLOCKS = 24;
const MAX_SNAPSHOTS = 10;

const normalizeHexOr = (value: unknown, fallback?: string): string | undefined => {
	if (typeof value !== "string") return fallback;
	const trimmed = value.trim();
	if (!HEX_COLOR_RE.test(trimmed)) return fallback;
	if (trimmed.length === 4) {
		const [, r, g, b] = trimmed;
		return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
	}
	return trimmed.toLowerCase();
};

const clampNum = (value: unknown, min: number, max: number): number | undefined => {
	if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
	return Math.min(max, Math.max(min, value));
};

const sanitizeQuad = (value: unknown, min: number, max: number): [number, number, number, number] | undefined => {
	if (!Array.isArray(value) || value.length !== 4) return undefined;
	const nums = value.map((v) => clampNum(v, min, max));
	if (nums.some((n) => n === undefined)) return undefined;
	return nums.map((n) => Math.round(n!)) as [number, number, number, number];
};

const sanitizeSafeHref = (value: unknown): string | undefined => {
	if (typeof value !== "string" || !value.trim()) return undefined;
	try {
		const url = new URL(value.trim());
		return url.protocol === "https:" || url.protocol === "openluna:" ? url.href : undefined;
	} catch {
		return undefined;
	}
};

const sanitizeSafeImageUrl = (value: unknown): string | undefined => {
	if (typeof value !== "string" || !value.trim()) return undefined;
	const s = value.trim();
	if (/^javascript:/i.test(s) || s.includes("</style")) return undefined;
	try {
		const url = new URL(s);
		return url.protocol === "https:" ? url.href : undefined;
	} catch {
		return undefined;
	}
};

/** Luna Settings and the Studio dock stay out of reach of every theme, so a theme can never lock the user out of fixing it */
const EDITOR_TARGET_RE = /#luna-page-LunaSettings\b|data-luna-settings-root|#openluna-studio-dock/i;

export const sanitizeSelector = (raw: unknown): string | undefined => {
	if (typeof raw !== "string") return undefined;
	const trimmed = raw.trim().slice(0, 400);
	if (!trimmed) return undefined;
	if (
		trimmed.includes("{") ||
		trimmed.includes("}") ||
		trimmed.includes(";") ||
		/<\/?style/i.test(trimmed) ||
		EDITOR_TARGET_RE.test(trimmed)
	) {
		return undefined;
	}
	return trimmed;
};

const isUnsafeRootSelector = (selector: string): boolean => /^(?:html|body|\*|#wimp|:root)$/i.test(selector.trim());

export const sanitizeStylePatch = (input: unknown, selector = ""): ElementStylePatch => {
	const raw = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
	const patch: ElementStylePatch = {};

	if (raw.backgroundType === "solid" || raw.backgroundType === "linear" || raw.backgroundType === "radial" || raw.backgroundType === "transparent") {
		patch.backgroundType = raw.backgroundType;
	}
	const bgCol = normalizeHexOr(raw.backgroundColor);
	if (bgCol) patch.backgroundColor = bgCol;
	const bgAlpha = clampNum(raw.backgroundAlpha, 0, 1);
	if (bgAlpha !== undefined) patch.backgroundAlpha = Number(bgAlpha.toFixed(2));
	const gradTo = normalizeHexOr(raw.gradientTo);
	if (gradTo) patch.gradientTo = gradTo;
	const gradAngle = clampNum(raw.gradientAngle, 0, 360);
	if (gradAngle !== undefined) patch.gradientAngle = Math.round(gradAngle);
	const bgImg = sanitizeSafeImageUrl(raw.backgroundImageUrl);
	if (bgImg) patch.backgroundImageUrl = bgImg;
	const textCol = normalizeHexOr(raw.textColor);
	if (textCol) patch.textColor = textCol;

	const blur = clampNum(raw.backdropBlurPx, 0, 64);
	if (blur !== undefined) patch.backdropBlurPx = Math.round(blur);
	const sat = clampNum(raw.backdropSaturatePct, 50, 250);
	if (sat !== undefined) patch.backdropSaturatePct = Math.round(sat);
	const brightBg = clampNum(raw.backdropBrightnessPct, 40, 180);
	if (brightBg !== undefined) patch.backdropBrightnessPct = Math.round(brightBg);

	if (typeof raw.fontFamily === "string" && raw.fontFamily.trim()) {
		patch.fontFamily = raw.fontFamily.replace(SAFE_FONT_RE, "").slice(0, 120);
	}
	const fSize = clampNum(raw.fontSizePx, 8, 64);
	if (fSize !== undefined) patch.fontSizePx = Math.round(fSize);
	const fWeight = clampNum(raw.fontWeight, 100, 900);
	if (fWeight !== undefined) patch.fontWeight = Math.round(fWeight / 100) * 100;
	const ls = clampNum(raw.letterSpacingPx, -2, 8);
	if (ls !== undefined) patch.letterSpacingPx = Number(ls.toFixed(1));
	const lh = clampNum(raw.lineHeight, 0.9, 2.5);
	if (lh !== undefined) patch.lineHeight = Number(lh.toFixed(2));
	if (raw.textTransform === "none" || raw.textTransform === "uppercase" || raw.textTransform === "lowercase" || raw.textTransform === "capitalize") {
		patch.textTransform = raw.textTransform;
	}
	if (raw.textAlign === "left" || raw.textAlign === "center" || raw.textAlign === "right") {
		patch.textAlign = raw.textAlign;
	}

	const padding = sanitizeQuad(raw.padding, 0, 96);
	if (padding) patch.padding = padding;
	const margin = sanitizeQuad(raw.margin, -32, 96);
	if (margin) patch.margin = margin;
	const gap = clampNum(raw.gapPx, 0, 64);
	if (gap !== undefined) patch.gapPx = Math.round(gap);
	if (typeof raw.width === "string" && SAFE_CSS_LENGTH_RE.test(raw.width.trim())) patch.width = raw.width.trim();
	if (typeof raw.height === "string" && SAFE_CSS_LENGTH_RE.test(raw.height.trim())) patch.height = raw.height.trim();
	const scale = clampNum(raw.scale, 0.5, 1.8);
	if (scale !== undefined) patch.scale = Number(scale.toFixed(2));
	if (raw.overflow === "visible" || raw.overflow === "hidden" || raw.overflow === "auto") patch.overflow = raw.overflow;

	const radNum = clampNum(raw.borderRadius, 0, 999);
	const radQuad = sanitizeQuad(raw.borderRadius, 0, 999);
	if (radQuad) patch.borderRadius = radQuad;
	else if (radNum !== undefined) patch.borderRadius = Math.round(radNum);

	const bw = clampNum(raw.borderWidthPx, 0, 12);
	if (bw !== undefined) patch.borderWidthPx = Math.round(bw);
	if (raw.borderStyle === "solid" || raw.borderStyle === "dashed" || raw.borderStyle === "dotted" || raw.borderStyle === "none") {
		patch.borderStyle = raw.borderStyle;
	}
	const bc = normalizeHexOr(raw.borderColor);
	if (bc) patch.borderColor = bc;
	const ba = clampNum(raw.borderAlpha, 0, 1);
	if (ba !== undefined) patch.borderAlpha = Number(ba.toFixed(2));

	const sx = clampNum(raw.shadowX, -40, 40);
	if (sx !== undefined) patch.shadowX = Math.round(sx);
	const sy = clampNum(raw.shadowY, -40, 40);
	if (sy !== undefined) patch.shadowY = Math.round(sy);
	const sBlur = clampNum(raw.shadowBlur, 0, 80);
	if (sBlur !== undefined) patch.shadowBlur = Math.round(sBlur);
	const sSpread = clampNum(raw.shadowSpread, -20, 40);
	if (sSpread !== undefined) patch.shadowSpread = Math.round(sSpread);
	const sc = normalizeHexOr(raw.shadowColor);
	if (sc) patch.shadowColor = sc;
	const sa = clampNum(raw.shadowAlpha, 0, 1);
	if (sa !== undefined) patch.shadowAlpha = Number(sa.toFixed(2));

	if (raw.hidden === true && !isUnsafeRootSelector(selector)) patch.hidden = true;
	else if (raw.hidden === false) patch.hidden = false;
	if (typeof raw.keepSpace === "boolean") patch.keepSpace = raw.keepSpace;
	const op = clampNum(raw.opacity, 0, 1);
	if (op !== undefined) patch.opacity = Number(op.toFixed(2));
	const bf = clampNum(raw.blurFilterPx, 0, 24);
	if (bf !== undefined) patch.blurFilterPx = Math.round(bf);
	const gs = clampNum(raw.grayscalePct, 0, 100);
	if (gs !== undefined) patch.grayscalePct = Math.round(gs);
	const br = clampNum(raw.brightnessPct, 30, 200);
	if (br !== undefined) patch.brightnessPct = Math.round(br);
	const ct = clampNum(raw.contrastPct, 50, 200);
	if (ct !== undefined) patch.contrastPct = Math.round(ct);
	const tr = clampNum(raw.transitionMs, 0, 1000);
	if (tr !== undefined) patch.transitionMs = Math.round(tr);
	const ty = clampNum(raw.translateYPx, -24, 24);
	if (ty !== undefined) patch.translateYPx = Math.round(ty);

	if (typeof raw.badgeText === "string") patch.badgeText = raw.badgeText.replace(/["\\]/g, "").slice(0, 40);
	if (raw.badgePosition === "before" || raw.badgePosition === "after") patch.badgePosition = raw.badgePosition;
	const bBg = normalizeHexOr(raw.badgeBg);
	if (bBg) patch.badgeBg = bBg;
	const bCol = normalizeHexOr(raw.badgeColor);
	if (bCol) patch.badgeColor = bCol;
	const divCol = normalizeHexOr(raw.accentDividerColor);
	if (divCol) patch.accentDividerColor = divCol;

	if (raw.extraDecls && typeof raw.extraDecls === "object" && !Array.isArray(raw.extraDecls)) {
		const extra: Record<string, string> = {};
		for (const [k, v] of Object.entries(raw.extraDecls as Record<string, unknown>)) {
			if (!/^[a-z-]{2,48}$/i.test(k) || typeof v !== "string") continue;
			const cleanVal = v.replace(/<\/style|;|[{}]/gi, "").trim().slice(0, 240);
			if (!cleanVal || /javascript:/i.test(cleanVal)) continue;
			extra[k.toLowerCase()] = cleanVal;
		}
		if (Object.keys(extra).length > 0) patch.extraDecls = extra;
	}

	return patch;
};

export const sanitizeElementRule = (input: unknown): ElementRule | undefined => {
	const raw = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
	const selector = sanitizeSelector(raw.selector);
	if (!selector) return undefined;
	const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim().slice(0, 80) : `rule-${Date.now()}`;
	const label = typeof raw.label === "string" && raw.label.trim() ? raw.label.trim().slice(0, 80) : selector;
	const scope: ElementRuleScope =
		raw.scope === "all" || raw.scope === "section" || raw.scope === "route" || raw.scope === "exact" ? raw.scope : "all";

	const statesRaw = raw.states && typeof raw.states === "object" && !Array.isArray(raw.states) ? (raw.states as Record<string, unknown>) : {};
	const states: Partial<Record<ElementRuleState, ElementStylePatch>> = {};
	for (const st of ["rest", "hover", "active", "playing"] as const) {
		if (statesRaw[st]) {
			const cleaned = sanitizeStylePatch(statesRaw[st], selector);
			if (Object.keys(cleaned).length > 0) states[st] = cleaned;
		}
	}

	return {
		id,
		label,
		selector,
		scope,
		route: typeof raw.route === "string" && raw.route.trim() ? raw.route.trim().slice(0, 48) : undefined,
		pseudoSurface: raw.pseudoSurface === "after" || raw.pseudoSurface === "before" ? raw.pseudoSurface : undefined,
		enabled: typeof raw.enabled === "boolean" ? raw.enabled : true,
		adaptedFrom: typeof raw.adaptedFrom === "string" ? raw.adaptedFrom.slice(0, 200) : undefined,
		states,
	};
};

export const sanitizeCustomBlock = (input: unknown): CustomBlock | undefined => {
	const raw = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
	const mountSelector = sanitizeSelector(raw.mountSelector);
	if (!mountSelector) return undefined;
	const kind: CustomBlockKind =
		raw.kind === "banner" ||
		raw.kind === "badge" ||
		raw.kind === "spacer" ||
		raw.kind === "clock" ||
		raw.kind === "now-playing-pill" ||
		raw.kind === "divider" ||
		raw.kind === "text"
			? raw.kind
			: "badge";
	const position: CustomBlockMountPosition =
		raw.position === "prepend" || raw.position === "append" || raw.position === "before" || raw.position === "after"
			? raw.position
			: "append";

	const propsRaw = raw.props && typeof raw.props === "object" && !Array.isArray(raw.props) ? (raw.props as Record<string, unknown>) : {};
	const styleRaw = raw.style && typeof raw.style === "object" && !Array.isArray(raw.style) ? (raw.style as Record<string, unknown>) : {};

	return {
		id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim().slice(0, 80) : `block-${Date.now()}`,
		name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 64) : "Custom Block",
		kind,
		enabled: typeof raw.enabled === "boolean" ? raw.enabled : true,
		mountSelector,
		position,
		props: {
			text: typeof propsRaw.text === "string" ? propsRaw.text.slice(0, 160) : undefined,
			subtext: typeof propsRaw.subtext === "string" ? propsRaw.subtext.slice(0, 200) : undefined,
			href: sanitizeSafeHref(propsRaw.href),
			align: propsRaw.align === "left" || propsRaw.align === "center" || propsRaw.align === "right" ? propsRaw.align : "left",
			heightPx: clampNum(propsRaw.heightPx, 4, 160),
		},
		style: {
			color: normalizeHexOr(styleRaw.color),
			backgroundColor: normalizeHexOr(styleRaw.backgroundColor),
			borderColor: normalizeHexOr(styleRaw.borderColor),
			borderRadiusPx: clampNum(styleRaw.borderRadiusPx, 0, 999),
			paddingX: clampNum(styleRaw.paddingX, 0, 48),
			paddingY: clampNum(styleRaw.paddingY, 0, 32),
			fontSizePx: clampNum(styleRaw.fontSizePx, 10, 32),
			opacity: clampNum(styleRaw.opacity, 0.1, 1),
		},
	};
};

export const BUILTIN_THEMES: Record<string, ThemeDocument> = Object.fromEntries(
	APPEARANCE_PRESETS.map((preset) => {
		const appearance = sanitizeAppearanceConfig({
			...DEFAULT_APPEARANCE,
			presetId: preset.id,
			...preset.config,
		});
		const doc: ThemeDocument = {
			schemaVersion: THEME_STUDIO_SCHEMA_VERSION,
			id: preset.id,
			name: preset.name,
			description: preset.description,
			author: "OpenLuna",
			tags: ["preset"],
			createdAt: "2026-01-01T00:00:00.000Z",
			updatedAt: "2026-01-01T00:00:00.000Z",
			readOnly: true,
			source: { kind: "builtin", presetId: preset.id },
			appearance,
			elementRules: [],
			customBlocks: [],
			autoAdapt: true,
			hoistedImports: [],
			extractedVariables: {},
			rawCssEnabled: false,
			rawCss: "",
			snapshots: [],
		};
		return [preset.id, doc];
	}),
);

export const sanitizeThemeDocument = (input: unknown, fallbackId?: string): ThemeDocument => {
	const raw = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
	const now = new Date().toISOString();
	const id =
		typeof raw.id === "string" && raw.id.trim()
			? raw.id.trim().slice(0, 120)
			: fallbackId ?? `theme-${Date.now()}`;

	const rawRules = Array.isArray(raw.elementRules) ? raw.elementRules : [];
	const elementRules = rawRules
		.map((r) => sanitizeElementRule(r))
		.filter((r): r is ElementRule => r !== undefined)
		.slice(0, MAX_RULES);

	const rawBlocks = Array.isArray(raw.customBlocks) ? raw.customBlocks : [];
	const customBlocks = rawBlocks
		.map((b) => sanitizeCustomBlock(b))
		.filter((b): b is CustomBlock => b !== undefined)
		.slice(0, MAX_BLOCKS);

	const hoistedImports = Array.isArray(raw.hoistedImports)
		? raw.hoistedImports
				.filter((s): s is string => typeof s === "string" && s.trim().startsWith("@import") && !/javascript:/i.test(s))
				.map((s) => sanitizeRawCssText(s.trim()).slice(0, 512))
				.slice(0, 16)
		: [];

	const extractedVariables: Record<string, string> = {};
	if (raw.extractedVariables && typeof raw.extractedVariables === "object" && !Array.isArray(raw.extractedVariables)) {
		for (const [k, v] of Object.entries(raw.extractedVariables as Record<string, unknown>)) {
			if (!k.startsWith("--") || typeof v !== "string") continue;
			const cleanV = sanitizeRawCssText(v).slice(0, 300);
			if (!/javascript:/i.test(cleanV)) extractedVariables[k.slice(0, 80)] = cleanV;
		}
	}

	const rawCss = typeof raw.rawCss === "string" ? sanitizeRawCssText(raw.rawCss.slice(0, MAX_IMPORTED_CSS_LENGTH)) : "";
	const rawOriginalCss =
		typeof raw.rawOriginalCss === "string" ? sanitizeRawCssText(raw.rawOriginalCss.slice(0, MAX_IMPORTED_CSS_LENGTH)) : undefined;

	const appearance = sanitizeAppearanceConfig(raw.appearance);

	const rawSnapshots = Array.isArray(raw.snapshots) ? raw.snapshots : [];
	const snapshots: ThemeSnapshot[] = rawSnapshots
		.filter((s): s is Record<string, unknown> => typeof s === "object" && s !== null && !Array.isArray(s))
		.slice(0, MAX_SNAPSHOTS)
		.map((s, idx) => ({
			id: typeof s.id === "string" ? s.id.slice(0, 64) : `snap-${idx}`,
			label: typeof s.label === "string" ? s.label.slice(0, 80) : `Snapshot ${idx + 1}`,
			createdAt: typeof s.createdAt === "string" ? s.createdAt : now,
			appearance: sanitizeAppearanceConfig(s.appearance),
			elementRules: Array.isArray(s.elementRules)
				? s.elementRules.map((r) => sanitizeElementRule(r)).filter((r): r is ElementRule => r !== undefined)
				: [],
			customBlocks: Array.isArray(s.customBlocks)
				? s.customBlocks.map((b) => sanitizeCustomBlock(b)).filter((b): b is CustomBlock => b !== undefined)
				: [],
			rawCss: typeof s.rawCss === "string" ? sanitizeRawCssText(s.rawCss.slice(0, MAX_IMPORTED_CSS_LENGTH)) : "",
		}));

	const sourceRaw = raw.source && typeof raw.source === "object" && !Array.isArray(raw.source) ? (raw.source as Record<string, unknown>) : {};
	const sourceKind = sourceRaw.kind;
	let source: ThemeSource = { kind: "user" };
	if (sourceKind === "builtin" && typeof sourceRaw.presetId === "string") {
		source = { kind: "builtin", presetId: sourceRaw.presetId };
	} else if (sourceKind === "css-url" && typeof sourceRaw.url === "string") {
		source = {
			kind: "css-url",
			url: sourceRaw.url,
			lastFetchedAt: typeof sourceRaw.lastFetchedAt === "string" ? sourceRaw.lastFetchedAt : undefined,
		};
	} else if (sourceKind === "css-file") {
		source = {
			kind: "css-file",
			fileName: typeof sourceRaw.fileName === "string" ? sourceRaw.fileName : undefined,
			importedAt: typeof sourceRaw.importedAt === "string" ? sourceRaw.importedAt : now,
		};
	} else if (sourceKind === "css-paste") {
		source = { kind: "css-paste", importedAt: typeof sourceRaw.importedAt === "string" ? sourceRaw.importedAt : now };
	} else if (sourceKind === "imported-json") {
		source = {
			kind: "imported-json",
			originName: typeof sourceRaw.originName === "string" ? sourceRaw.originName : undefined,
			importedAt: typeof sourceRaw.importedAt === "string" ? sourceRaw.importedAt : now,
		};
	} else if (sourceKind === "ai-generated" && typeof sourceRaw.prompt === "string") {
		source = {
			kind: "ai-generated",
			prompt: sourceRaw.prompt.slice(0, 400),
			provider: typeof sourceRaw.provider === "string" ? sourceRaw.provider : undefined,
			generatedAt: typeof sourceRaw.generatedAt === "string" ? sourceRaw.generatedAt : now,
		};
	}

	return {
		schemaVersion: THEME_STUDIO_SCHEMA_VERSION,
		id,
		name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 80) : "Untitled Theme",
		description: typeof raw.description === "string" ? raw.description.trim().slice(0, 240) : "",
		author: typeof raw.author === "string" && raw.author.trim() ? raw.author.trim().slice(0, 64) : undefined,
		version: typeof raw.version === "string" && raw.version.trim() ? raw.version.trim().slice(0, 24) : undefined,
		tags: Array.isArray(raw.tags)
			? raw.tags.filter((t): t is string => typeof t === "string" && t.trim().length > 0).map((t) => t.trim().slice(0, 24)).slice(0, 8)
			: [],
		createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now,
		updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now,
		readOnly: typeof raw.readOnly === "boolean" ? raw.readOnly : source.kind === "builtin",
		source,
		appearance,
		elementRules,
		customBlocks,
		autoAdapt: typeof raw.autoAdapt === "boolean" ? raw.autoAdapt : true,
		hoistedImports,
		extractedVariables,
		rawCssEnabled: typeof raw.rawCssEnabled === "boolean" ? raw.rawCssEnabled : rawCss.trim().length > 0,
		rawCss,
		rawOriginalCss,
		snapshots,
	};
};

export const createDefaultDockState = (): DockState => ({
	mode: "embedded",
	layout: "push",
	width: 404,
	activeTab: "theme",
});

export const createDefaultLibrary = (): ThemeStudioLibrary => ({
	schemaVersion: THEME_STUDIO_SCHEMA_VERSION,
	migratedFromLegacy: false,
	activeThemeId: "tidal-default",
	enabledOverlayIds: [],
	dockState: createDefaultDockState(),
	themes: {},
});

export const sanitizeThemeLibrary = (input: unknown): ThemeStudioLibrary => {
	const raw = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
	const themes: Record<string, ThemeDocument> = {};

	if (raw.themes && typeof raw.themes === "object" && !Array.isArray(raw.themes)) {
		for (const [id, doc] of Object.entries(raw.themes as Record<string, unknown>)) {
			if (!id || id in BUILTIN_THEMES) continue;
			themes[id] = sanitizeThemeDocument(doc, id);
		}
	}

	const dockRaw = raw.dockState && typeof raw.dockState === "object" && !Array.isArray(raw.dockState) ? (raw.dockState as Record<string, unknown>) : {};
	const dockState: DockState = {
		mode: dockRaw.mode === "embedded" || dockRaw.mode === "docked" || dockRaw.mode === "collapsed" ? dockRaw.mode : "embedded",
		layout: dockRaw.layout === "push" || dockRaw.layout === "overlay" ? dockRaw.layout : "push",
		width: Math.round(clampNum(dockRaw.width, 320, 560) ?? 404),
		activeTab:
			dockRaw.activeTab === "theme" ||
			dockRaw.activeTab === "inspect" ||
			dockRaw.activeTab === "add" ||
			dockRaw.activeTab === "ai" ||
			dockRaw.activeTab === "code"
				? dockRaw.activeTab
				: "theme",
	};

	const rawActiveId = typeof raw.activeThemeId === "string" ? raw.activeThemeId : "tidal-default";
	const activeThemeId = rawActiveId in BUILTIN_THEMES || rawActiveId in themes ? rawActiveId : "tidal-default";

	const enabledOverlayIds = Array.isArray(raw.enabledOverlayIds)
		? [...new Set(raw.enabledOverlayIds.filter((id): id is string => typeof id === "string" && id in themes))]
		: [];

	return {
		schemaVersion: THEME_STUDIO_SCHEMA_VERSION,
		migratedFromLegacy: typeof raw.migratedFromLegacy === "boolean" ? raw.migratedFromLegacy : false,
		activeThemeId,
		enabledOverlayIds,
		dockState,
		themes,
	};
};

/** Deep-clones JSON-serializable Theme Studio state, safely stripping nested `oby` Proxy wrappers. */
export const clonePlain = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));

/** Resolves any active theme ID against custom/imported themes first, then built-in presets. */
export const resolveThemeDocument = (library: ThemeStudioLibrary, themeId = library.activeThemeId): ThemeDocument =>
	library.themes[themeId] ?? BUILTIN_THEMES[themeId] ?? BUILTIN_THEMES["tidal-default"];
