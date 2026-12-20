export const APPEARANCE_SCHEMA_VERSION = 2;

export type AppearanceDensity = "compact" | "comfortable" | "spacious";
export type CoverArtStyle = "rounded" | "square" | "vinyl";
export type AppearanceFont = "tidal" | "system" | "inter" | "mono" | "custom";

export interface AppearanceConfig {
	version: number;
	presetId: string;
	canvasColor: string;
	accentColor: string;
	surfaceColor: string;
	surfaceRaisedColor: string;
	surfaceHoverColor: string;
	textColor: string;
	blurPx: number;
	glassOpacity: number;
	radiusScale: number;
	density: AppearanceDensity;
	fontScale: number;
	fontFamily: AppearanceFont;
	customFontFamily: string;
	sidebarWidth: number;
	coverArtStyle: CoverArtStyle;
	ambientBackdrop: boolean;
	ambientOpacity: number;
	ambientBlurPx: number;
	dynamicCoverAccent: boolean;
	hideColoredBackgrounds: boolean;
	hideSettingsGradient: boolean;
	transparentTitlebar: boolean;
	hideUpgradeBanner: boolean;
	hideFeed: boolean;
	hideExplore: boolean;
	hideUploads: boolean;
	hidePodcasts: boolean;
	hideTrackListThumbnails: boolean;
	compactPlayerBar: boolean;
	zenMode: boolean;
	reducedMotion: boolean;
	customCssEnabled: boolean;
	customCss: string;
}

export interface AppearancePreset {
	id: string;
	name: string;
	description: string;
	config: Partial<AppearanceConfig>;
}

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const MAX_CUSTOM_CSS_LENGTH = 65_536;
const SAFE_FONT_RE = /[^a-zA-Z0-9\s,"'_-]/g;

export const DEFAULT_APPEARANCE: AppearanceConfig = {
	version: APPEARANCE_SCHEMA_VERSION,
	presetId: "tidal-default",
	canvasColor: "#000000",
	accentColor: "#33ffee",
	surfaceColor: "#18181b",
	surfaceRaisedColor: "#242429",
	surfaceHoverColor: "#303036",
	textColor: "#ffffff",
	blurPx: 20,
	glassOpacity: 0.75,
	radiusScale: 1,
	density: "comfortable",
	fontScale: 1,
	fontFamily: "tidal",
	customFontFamily: "",
	sidebarWidth: 240,
	coverArtStyle: "rounded",
	ambientBackdrop: false,
	ambientOpacity: 0.28,
	ambientBlurPx: 48,
	dynamicCoverAccent: false,
	hideColoredBackgrounds: false,
	hideSettingsGradient: false,
	transparentTitlebar: false,
	hideUpgradeBanner: false,
	hideFeed: false,
	hideExplore: false,
	hideUploads: false,
	hidePodcasts: false,
	hideTrackListThumbnails: false,
	compactPlayerBar: false,
	zenMode: false,
	reducedMotion: false,
	customCssEnabled: false,
	customCss: "",
};

export const APPEARANCE_PRESETS: AppearancePreset[] = [
	{
		id: "tidal-default",
		name: "TIDAL Default",
		description: "Stock TIDAL dark colors, frosted glass, and spacing.",
		config: {
			canvasColor: "#000000",
			accentColor: "#33ffee",
			surfaceColor: "#18181b",
			surfaceRaisedColor: "#242429",
			surfaceHoverColor: "#303036",
			textColor: "#ffffff",
			blurPx: 20,
			glassOpacity: 0.75,
			radiusScale: 1,
			density: "comfortable",
			coverArtStyle: "rounded",
			ambientBackdrop: false,
			dynamicCoverAccent: false,
			hideColoredBackgrounds: false,
			hideSettingsGradient: false,
			transparentTitlebar: false,
		},
	},
	{
		id: "midnight-glass",
		name: "Midnight Glass",
		description: "Deep indigo canvas, ambient cover glow, and cool cyan highlights.",
		config: {
			canvasColor: "#07090f",
			accentColor: "#58e6ff",
			surfaceColor: "#0e111a",
			surfaceRaisedColor: "#171c2b",
			surfaceHoverColor: "#22293e",
			textColor: "#f3f6ff",
			blurPx: 28,
			glassOpacity: 0.66,
			radiusScale: 1.15,
			density: "comfortable",
			coverArtStyle: "rounded",
			ambientBackdrop: true,
			ambientOpacity: 0.3,
			ambientBlurPx: 52,
			transparentTitlebar: true,
		},
	},
	{
		id: "oled-pure-black",
		name: "OLED Pure Black",
		description: "True black canvas & sharp corners for high-contrast displays.",
		config: {
			canvasColor: "#000000",
			accentColor: "#33ffee",
			surfaceColor: "#060608",
			surfaceRaisedColor: "#101014",
			surfaceHoverColor: "#1a1a22",
			textColor: "#ffffff",
			blurPx: 14,
			glassOpacity: 0.9,
			radiusScale: 0.75,
			density: "compact",
			coverArtStyle: "square",
			ambientBackdrop: false,
			hideColoredBackgrounds: true,
			transparentTitlebar: true,
		},
	},
	{
		id: "nord-frost",
		name: "Nord Frost",
		description: "Muted Arctic slate canvas and glacier blue highlights.",
		config: {
			canvasColor: "#242933",
			accentColor: "#88c0d0",
			surfaceColor: "#2e3440",
			surfaceRaisedColor: "#3b4252",
			surfaceHoverColor: "#434c5e",
			textColor: "#eceff4",
			blurPx: 20,
			glassOpacity: 0.78,
			radiusScale: 1,
			density: "comfortable",
			coverArtStyle: "rounded",
			ambientBackdrop: false,
			hideColoredBackgrounds: true,
			transparentTitlebar: true,
		},
	},
	{
		id: "warm-vinyl",
		name: "Warm Vinyl",
		description: "Analog amber accents, charcoal canvas, dynamic cover backdrop & vinyl discs.",
		config: {
			canvasColor: "#120f0d",
			accentColor: "#ffb86c",
			surfaceColor: "#1a1715",
			surfaceRaisedColor: "#26211d",
			surfaceHoverColor: "#332c26",
			textColor: "#faf4ed",
			blurPx: 24,
			glassOpacity: 0.78,
			radiusScale: 1.1,
			density: "spacious",
			coverArtStyle: "vinyl",
			ambientBackdrop: true,
			ambientOpacity: 0.34,
			ambientBlurPx: 44,
			transparentTitlebar: true,
		},
	},
];

const clampNum = (value: unknown, fallback: number, min: number, max: number): number => {
	if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
	return Math.min(max, Math.max(min, value));
};

const normalizeHex = (value: unknown, fallback: string): string => {
	if (typeof value !== "string") return fallback;
	const trimmed = value.trim();
	if (!HEX_COLOR_RE.test(trimmed)) return fallback;
	if (trimmed.length === 4) {
		const [, r, g, b] = trimmed;
		return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
	}
	return trimmed.toLowerCase();
};

const normalizeBool = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);

export const sanitizeAppearanceConfig = (input: unknown): AppearanceConfig => {
	const raw = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
	const density =
		raw.density === "compact" || raw.density === "comfortable" || raw.density === "spacious"
			? raw.density
			: DEFAULT_APPEARANCE.density;
	const coverArtStyle =
		raw.coverArtStyle === "rounded" || raw.coverArtStyle === "square" || raw.coverArtStyle === "vinyl"
			? raw.coverArtStyle
			: DEFAULT_APPEARANCE.coverArtStyle;
	const fontFamily =
		raw.fontFamily === "tidal" ||
		raw.fontFamily === "system" ||
		raw.fontFamily === "inter" ||
		raw.fontFamily === "mono" ||
		raw.fontFamily === "custom"
			? raw.fontFamily
			: DEFAULT_APPEARANCE.fontFamily;

	const rawCss = typeof raw.customCss === "string" ? raw.customCss.slice(0, MAX_CUSTOM_CSS_LENGTH) : "";
	const rawCustomFont = typeof raw.customFontFamily === "string" ? raw.customFontFamily.replace(SAFE_FONT_RE, "").slice(0, 120) : "";

	return {
		version: APPEARANCE_SCHEMA_VERSION,
		presetId: typeof raw.presetId === "string" && raw.presetId.trim() ? raw.presetId.trim().slice(0, 64) : DEFAULT_APPEARANCE.presetId,
		canvasColor: normalizeHex(raw.canvasColor, DEFAULT_APPEARANCE.canvasColor),
		accentColor: normalizeHex(raw.accentColor, DEFAULT_APPEARANCE.accentColor),
		surfaceColor: normalizeHex(raw.surfaceColor, DEFAULT_APPEARANCE.surfaceColor),
		surfaceRaisedColor: normalizeHex(raw.surfaceRaisedColor, DEFAULT_APPEARANCE.surfaceRaisedColor),
		surfaceHoverColor: normalizeHex(raw.surfaceHoverColor, DEFAULT_APPEARANCE.surfaceHoverColor),
		textColor: normalizeHex(raw.textColor, DEFAULT_APPEARANCE.textColor),
		blurPx: Math.round(clampNum(raw.blurPx, DEFAULT_APPEARANCE.blurPx, 0, 40)),
		glassOpacity: Number(clampNum(raw.glassOpacity, DEFAULT_APPEARANCE.glassOpacity, 0.25, 1).toFixed(2)),
		radiusScale: Number(clampNum(raw.radiusScale, DEFAULT_APPEARANCE.radiusScale, 0.5, 1.5).toFixed(2)),
		density,
		fontScale: Number(clampNum(raw.fontScale, DEFAULT_APPEARANCE.fontScale, 0.85, 1.2).toFixed(2)),
		fontFamily,
		customFontFamily: rawCustomFont,
		sidebarWidth: Math.round(clampNum(raw.sidebarWidth, DEFAULT_APPEARANCE.sidebarWidth, 180, 340)),
		coverArtStyle,
		ambientBackdrop: normalizeBool(raw.ambientBackdrop, false),
		ambientOpacity: Number(clampNum(raw.ambientOpacity, DEFAULT_APPEARANCE.ambientOpacity, 0.05, 0.6).toFixed(2)),
		ambientBlurPx: Math.round(clampNum(raw.ambientBlurPx, DEFAULT_APPEARANCE.ambientBlurPx, 12, 90)),
		dynamicCoverAccent: normalizeBool(raw.dynamicCoverAccent, false),
		hideColoredBackgrounds: normalizeBool(raw.hideColoredBackgrounds, false),
		hideSettingsGradient: normalizeBool(raw.hideSettingsGradient, false),
		transparentTitlebar: normalizeBool(raw.transparentTitlebar, false),
		hideUpgradeBanner: normalizeBool(raw.hideUpgradeBanner, false),
		hideFeed: normalizeBool(raw.hideFeed, false),
		hideExplore: normalizeBool(raw.hideExplore, false),
		hideUploads: normalizeBool(raw.hideUploads, false),
		hidePodcasts: normalizeBool(raw.hidePodcasts, false),
		hideTrackListThumbnails: normalizeBool(raw.hideTrackListThumbnails, false),
		compactPlayerBar: normalizeBool(raw.compactPlayerBar, false),
		zenMode: normalizeBool(raw.zenMode, false),
		reducedMotion: normalizeBool(raw.reducedMotion, false),
		customCssEnabled: normalizeBool(raw.customCssEnabled, false),
		customCss: rawCss.replace(/<\/style/gi, "/* blocked-style-close */"),
	};
};
