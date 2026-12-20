import { SETTINGS_ROOT } from "../editorScope";
import { hexWithAlpha, isLightColor, mixHex } from "./colorUtils";
import { DEFAULT_APPEARANCE, sanitizeAppearanceConfig, type AppearanceConfig, type AppearanceFont } from "./schema";

export interface AppearanceRuntime {
	dynamicAccentHex?: string;
	ambientCoverUrl?: string;
}

const FONT_STACKS: Record<Exclude<AppearanceFont, "custom">, string> = {
	tidal: '"Square Sans Text VF", "Square Sans Text", Helvetica, Arial, sans-serif',
	system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, sans-serif',
	inter: '"Inter", "Segoe UI", system-ui, sans-serif',
	mono: '"JetBrains Mono", "Cascadia Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
};

const DENSITY_ROW_HEIGHT: Record<AppearanceConfig["density"], number> = {
	compact: 44,
	comfortable: 56,
	spacious: 68,
};

const resolveFontStack = (cfg: AppearanceConfig): string | undefined => {
	if (cfg.fontFamily === "tidal") return undefined;
	if (cfg.fontFamily === "custom") {
		const clean = cfg.customFontFamily.trim();
		return clean ? `${clean}, ${FONT_STACKS.system}` : undefined;
	}
	return FONT_STACKS[cfg.fontFamily];
};

export const SETTINGS_ISOLATION_CSS = `
/* Keep Luna Settings isolated from global TIDAL theming */
${SETTINGS_ROOT} {
  --wave-color-solid-base-fill: #000000;
  --wave-color-solid-base-bright: #18181b;
  --wave-color-solid-base-brighter: #242429;
  --wave-color-solid-base-brightest: #303036;
  --wave-color-solid-accent-fill: var(--openluna-studio-accent, #33ffee);
  --wave-color-text-link: var(--openluna-studio-accent, #33ffee);
  --wave-color-text-main: #ffffff;
  --wave-color-text-secondary: #afafb6;
  --wave-color-text-tertiary: #787887;
  --wave-border-radius--regular: 12px;
  --wave-border-radius--small: 8px;
  --wave-border-radius--extra-small: 4px;
  font-family: "Square Sans Text VF", "Square Sans Text", Helvetica, Arial, sans-serif;
  font-size: 16px;
}
${SETTINGS_ROOT} {
  position: relative;
  z-index: 2;
}`.trim();

export const buildAppearanceCss = (
	input: AppearanceConfig,
	runtime: AppearanceRuntime = {},
	includeIsolation = true,
): string => {
	const cfg = sanitizeAppearanceConfig(input);
	const rootDecls: string[] = [];
	const marketDecls: string[] = [];
	const rules: string[] = [];

	const effectiveAccent =
		cfg.dynamicCoverAccent && runtime.dynamicAccentHex ? runtime.dynamicAccentHex : cfg.accentColor;

	const canvasChanged = cfg.canvasColor !== DEFAULT_APPEARANCE.canvasColor;
	const surfaceChanged = cfg.surfaceColor !== DEFAULT_APPEARANCE.surfaceColor;
	const raisedChanged = cfg.surfaceRaisedColor !== DEFAULT_APPEARANCE.surfaceRaisedColor;
	const hoverChanged = cfg.surfaceHoverColor !== DEFAULT_APPEARANCE.surfaceHoverColor;
	const textChanged = cfg.textColor !== DEFAULT_APPEARANCE.textColor;
	const accentChanged = effectiveAccent !== DEFAULT_APPEARANCE.accentColor;

	// Layer A: TIDAL Wave Color Scale (:root)
	if (canvasChanged) {
		rootDecls.push(`--wave-color-solid-base-fill: ${cfg.canvasColor};`);
		rootDecls.push(`--wave-color-opacity-base-fill-regular: ${hexWithAlpha(cfg.canvasColor, 0.4)};`);
		rootDecls.push(`--wave-color-opacity-base-fill-thick: ${hexWithAlpha(cfg.canvasColor, 0.6)};`);
		rootDecls.push(`--wave-color-opacity-base-fill-thin: ${hexWithAlpha(cfg.canvasColor, 0.2)};`);
		rootDecls.push(`--wave-color-opacity-base-fill-ultra-thick: ${hexWithAlpha(cfg.canvasColor, 0.8)};`);
		rootDecls.push(`--wave-color-opacity-base-fill-ultra-thin: ${hexWithAlpha(cfg.canvasColor, 0.1)};`);
	}
	if (surfaceChanged) {
		rootDecls.push(`--wave-color-solid-base-bright: ${cfg.surfaceColor};`);
	}
	if (raisedChanged) {
		rootDecls.push(`--wave-color-solid-base-brighter: ${cfg.surfaceRaisedColor};`);
		rootDecls.push(`--wave-color-opacity-base-brighter-ultra-thick: ${hexWithAlpha(cfg.surfaceRaisedColor, 0.8)};`);
	}
	if (hoverChanged) {
		rootDecls.push(`--wave-color-solid-base-brightest: ${cfg.surfaceHoverColor};`);
		rootDecls.push(`--wave-color-opacity-base-brightest-regular: ${hexWithAlpha(cfg.surfaceHoverColor, 0.4)};`);
		rootDecls.push(`--wave-color-opacity-base-brightest-thin: ${hexWithAlpha(cfg.surfaceHoverColor, 0.2)};`);
		rootDecls.push(`--wave-color-opacity-base-brightest-ultra-thin: ${hexWithAlpha(cfg.surfaceHoverColor, 0.1)};`);
	}

	if (accentChanged) {
		rootDecls.push(`--wave-color-solid-accent-fill: ${effectiveAccent};`);
		rootDecls.push(`--wave-color-solid-accent-bright: ${mixHex(effectiveAccent, "#ffffff", 0.72)};`);
		rootDecls.push(`--wave-color-solid-accent-brighter: ${mixHex(effectiveAccent, "#ffffff", 0.45)};`);
		rootDecls.push(`--wave-color-solid-accent-dark: ${mixHex(effectiveAccent, "#000000", 0.65)};`);
		rootDecls.push(`--wave-color-solid-accent-darker: ${mixHex(effectiveAccent, "#000000", 0.35)};`);
		rootDecls.push(`--wave-color-solid-accent-darkest: ${mixHex(effectiveAccent, "#000000", 0.18)};`);
		rootDecls.push(`--wave-color-opacity-accent-fill-ultra-thick: ${hexWithAlpha(effectiveAccent, 0.8)};`);
		rootDecls.push(`--wave-color-opacity-accent-fill-regular: ${hexWithAlpha(effectiveAccent, 0.4)};`);
		rootDecls.push(`--wave-color-opacity-accent-fill-thin: ${hexWithAlpha(effectiveAccent, 0.2)};`);
		rootDecls.push(`--wave-color-opacity-accent-fill-ultra-thin: ${hexWithAlpha(effectiveAccent, 0.1)};`);
		rootDecls.push(`--wave-color-text-link: ${effectiveAccent};`);
		rootDecls.push(`--openluna-studio-accent: ${effectiveAccent};`);
		rootDecls.push(`--openluna-studio-accent-hover: ${mixHex(effectiveAccent, "#ffffff", 0.78)};`);
		rootDecls.push(`--openluna-studio-accent-contrast: ${isLightColor(effectiveAccent) ? "#000000" : "#ffffff"};`);
	}

	if (textChanged) {
		rootDecls.push(`--wave-color-solid-contrast-fill: ${cfg.textColor};`);
		rootDecls.push(`--wave-color-solid-contrast-dark: ${mixHex(cfg.textColor, cfg.canvasColor, 0.88)};`);
		rootDecls.push(`--wave-color-solid-contrast-darker: ${mixHex(cfg.textColor, cfg.canvasColor, 0.68)};`);
		rootDecls.push(`--wave-color-solid-contrast-darkest: ${mixHex(cfg.textColor, cfg.canvasColor, 0.48)};`);
		rootDecls.push(`--wave-color-text-main: ${cfg.textColor};`);
		rootDecls.push(`--wave-color-text-secondary: ${mixHex(cfg.textColor, cfg.canvasColor, 0.68)};`);
		rootDecls.push(`--wave-color-text-tertiary: ${mixHex(cfg.textColor, cfg.canvasColor, 0.48)};`);
	}

	// Layer B: Block/Square Market Design System ([data-market-theme*="dark-mode"])
	if (canvasChanged) {
		const s5 = mixHex(cfg.canvasColor, cfg.surfaceColor, 0.5);
		marketDecls.push(`--market-core-fill-black-color: ${hexWithAlpha(cfg.canvasColor, 0.92)};`);
		marketDecls.push(`--market-core-fill-black-dark-mode-color: ${hexWithAlpha(cfg.canvasColor, 0.92)};`);
		marketDecls.push(`--market-core-surface-5-color: ${s5};`);
		marketDecls.push(`--market-core-surface-5-dark-mode-color: ${s5};`);
		marketDecls.push(`--market-core-surface-overlay-dark-mode-color: ${hexWithAlpha(cfg.canvasColor, 0.82)};`);
	}
	if (surfaceChanged) {
		marketDecls.push(`--market-core-surface-10-color: ${cfg.surfaceColor};`);
		marketDecls.push(`--market-core-surface-10-dark-mode-color: ${cfg.surfaceColor};`);
	}
	if (raisedChanged) {
		marketDecls.push(`--market-core-surface-20-color: ${cfg.surfaceRaisedColor};`);
		marketDecls.push(`--market-core-surface-20-dark-mode-color: ${cfg.surfaceRaisedColor};`);
	}
	if (hoverChanged) {
		marketDecls.push(`--market-core-surface-30-color: ${cfg.surfaceHoverColor};`);
		marketDecls.push(`--market-core-surface-30-dark-mode-color: ${cfg.surfaceHoverColor};`);
	}
	if (textChanged) {
		marketDecls.push(`--market-core-text-white-dark-mode-color: ${cfg.textColor};`);
		marketDecls.push(`--market-core-text-10-color: ${hexWithAlpha(cfg.textColor, 0.95)};`);
		marketDecls.push(`--market-core-text-10-dark-mode-color: ${hexWithAlpha(cfg.textColor, 0.95)};`);
		marketDecls.push(`--market-core-text-20-color: ${hexWithAlpha(cfg.textColor, 0.62)};`);
		marketDecls.push(`--market-core-text-20-dark-mode-color: ${hexWithAlpha(cfg.textColor, 0.62)};`);
		marketDecls.push(`--market-core-text-30-color: ${hexWithAlpha(cfg.textColor, 0.36)};`);
		marketDecls.push(`--market-core-text-30-dark-mode-color: ${hexWithAlpha(cfg.textColor, 0.36)};`);
	}
	if (accentChanged) {
		marketDecls.push(`--market-core-emphasis-fill-dark-mode-color: ${effectiveAccent};`);
		marketDecls.push(`--market-core-emphasis-text-dark-mode-color: ${effectiveAccent};`);
		marketDecls.push(`--market-core-focus-dark-mode-color: ${effectiveAccent};`);
		marketDecls.push(`--market-core-focus-ring-dark-mode-color: ${effectiveAccent};`);
	}
	if (cfg.radiusScale !== DEFAULT_APPEARANCE.radiusScale) {
		const s = cfg.radiusScale;
		const px = (n: number) => `${Math.max(0, Math.round(n * s))}px`;
		rootDecls.push(`--wave-border-radius--regular: ${px(12)};`);
		rootDecls.push(`--wave-border-radius--small: ${px(8)};`);
		rootDecls.push(`--wave-border-radius--extra-small: ${px(4)};`);
		rootDecls.push(`--floating-panel-border-radius: ${px(16)};`);
		marketDecls.push(`--market-core-radius-6: ${px(4)};`);
		marketDecls.push(`--market-core-radius-10: ${px(6)};`);
		marketDecls.push(`--market-core-radius-100: ${px(6)};`);
		marketDecls.push(`--market-core-radius-20: ${px(12)};`);
		marketDecls.push(`--market-core-radius-200: ${px(12)};`);
		marketDecls.push(`--market-core-radius-266: ${px(16)};`);
		marketDecls.push(`--market-core-radius-400: ${px(24)};`);
	}

	// Layer C: Native TIDAL Frosted Glass & Layout Variables
	if (cfg.blurPx !== DEFAULT_APPEARANCE.blurPx || cfg.ambientBackdrop) {
		rootDecls.push(`--frosted-glass-blur: blur(${cfg.blurPx}px);`);
		rootDecls.push(`--frosted-glass-nav-blur: blur(${cfg.blurPx}px) saturate(180%);`);
	}
	if (cfg.glassOpacity !== DEFAULT_APPEARANCE.glassOpacity || raisedChanged || canvasChanged || cfg.ambientBackdrop) {
		const floatBg = hexWithAlpha(cfg.surfaceRaisedColor, cfg.glassOpacity);
		const navBg = hexWithAlpha(cfg.canvasColor, Math.min(0.92, Math.max(0.32, cfg.glassOpacity * 0.85)));
		const glassTop = hexWithAlpha(cfg.surfaceRaisedColor, Math.max(0.28, cfg.glassOpacity * 0.65));
		const glassBot = hexWithAlpha(cfg.surfaceColor, Math.max(0.28, cfg.glassOpacity * 0.78));
		rootDecls.push(`--frosted-glass-floating-surface: ${floatBg};`);
		rootDecls.push(`--frosted-glass-nav-surface: ${navBg};`);
		rootDecls.push(`--frosted-glass-surface: linear-gradient(0deg, ${glassTop} 0%, ${glassBot} 100%);`);
	}
	if (cfg.sidebarWidth !== DEFAULT_APPEARANCE.sidebarWidth) {
		rootDecls.push(`--sidebarWidth: ${cfg.sidebarWidth}px;`);
		rootDecls.push(`--responsiveSidebarWidth: ${cfg.sidebarWidth}px;`);
	}
	if (cfg.compactPlayerBar) {
		rootDecls.push(`--footerHeight: 72px;`);
		rootDecls.push(`--miniPlayerHeight: 68px;`);
	}

	if (rootDecls.length > 0) {
		rules.push(`:root {\n  ${rootDecls.join("\n  ")}\n}`);
	}
	if (marketDecls.length > 0) {
		rules.push(`:root, [data-market-theme*="dark-mode"] {\n  ${marketDecls.join("\n  ")}\n}`);
	}

	// Real TIDAL 2.48 app-wide styling rules (isolated away from Luna Settings)
	if (cfg.ambientBackdrop) {
		const backdropAlpha = Math.max(0.38, Math.min(0.84, cfg.glassOpacity * 0.88));
		const tintBg = hexWithAlpha(cfg.canvasColor, backdropAlpha);
		const sidebarBg = hexWithAlpha(cfg.surfaceColor, Math.max(0.35, Math.min(0.86, cfg.glassOpacity * 0.78)));
		rules.push(`#wimp { position: relative; z-index: 1; background-color: transparent !important; }`);
		rules.push(
			`#openluna-ambient-bg { position: fixed; inset: 0; z-index: 0; pointer-events: none; overflow: hidden; background-color: ${cfg.canvasColor}; }`,
		);
		rules.push(
			runtime.ambientCoverUrl
				? `#openluna-ambient-bg-layer { position: absolute; inset: -10%; background-image: url(${JSON.stringify(runtime.ambientCoverUrl)}); background-size: cover; background-position: center; filter: blur(${cfg.ambientBlurPx}px) saturate(1.35); opacity: ${cfg.ambientOpacity}; transform: scale(1.12); transition: background-image 400ms ease, opacity 240ms ease; }`
				: `#openluna-ambient-bg-layer { position: absolute; inset: -10%; background: radial-gradient(circle at 30% 25%, ${hexWithAlpha(effectiveAccent, 0.35)}, transparent 65%); filter: blur(${cfg.ambientBlurPx}px); opacity: ${cfg.ambientOpacity}; }`,
		);
		rules.push(
			`[class^="_sidebarWrapper_"] { background-color: ${sidebarBg} !important; backdrop-filter: blur(${cfg.blurPx}px) saturate(160%); -webkit-backdrop-filter: blur(${cfg.blurPx}px) saturate(160%); }`,
		);
		rules.push(`#main, [class^="_mainContainer_"]:not(:has(${SETTINGS_ROOT})) { background-color: ${tintBg} !important; }`);
	}

	if (cfg.hideColoredBackgrounds) {
		rules.push(
			`#main [class^="_solidColor_"], #main [class^="_dataContainer_"], #main [class^="_smallHeader_"], #main [class^="_glow_"] { --album-color: var(--wave-color-solid-base-fill) !important; --color: var(--wave-color-solid-base-fill) !important; --img: none !important; }`,
		);
		rules.push(
			`#main [class^="_solidColor_"], #main [class^="_solidColor_"] [class^="_smallHeader_"], #main [class^="_background_"] { background: var(--wave-color-solid-base-fill) !important; background-image: none !important; }`,
		);
		rules.push(
			`#main [class^="_dataContainer_"]::before, #main [class^="_smallHeader_"]::before, #main [class^="_glow_"]::before, #main [class^="_background_"] [class^="_image_"]::before, #main [class^="_background_"] [class^="_image_"]::after { background-image: none !important; opacity: 0 !important; }`,
		);
	}

	if (cfg.hideSettingsGradient) {
		rules.push(
			`*:has(> * > ${SETTINGS_ROOT}), #main:has(${SETTINGS_ROOT}), [class^="_mainContainer_"]:has(${SETTINGS_ROOT}) { background: #000000 !important; background-image: none !important; }`,
		);
	}

	if (cfg.transparentTitlebar || canvasChanged) {
		const barBg = cfg.transparentTitlebar ? "transparent" : cfg.canvasColor;
		rules.push(`div[class^="_mainContainer_"] > div[class^="_bar_"] { background-color: ${barBg} !important; border-bottom-color: transparent !important; }`);
	}

	const fontStack = resolveFontStack(cfg);
	if (fontStack !== undefined || cfg.fontScale !== DEFAULT_APPEARANCE.fontScale) {
		const htmlDecls: string[] = [];
		if (fontStack !== undefined) htmlDecls.push(`font-family: ${fontStack} !important;`);
		if (cfg.fontScale !== DEFAULT_APPEARANCE.fontScale) {
			htmlDecls.push(`font-size: calc(var(--baseFontSize, 14) * 1px * ${cfg.fontScale}) !important;`);
		}
		rules.push(`html, body {\n  ${htmlDecls.join("\n  ")}\n}`);
	}

	if (cfg.coverArtStyle === "square") {
		rules.push(
			`[data-test="album-image"]:not(${SETTINGS_ROOT} *), [data-test="cover-art"]:not(${SETTINGS_ROOT} *), [class^="_artwork_"]:not(${SETTINGS_ROOT} *) img, [class^="_coverArt_"]:not(${SETTINGS_ROOT} *), [class^="_albumImage_"]:not(${SETTINGS_ROOT} *), [class^="_cellImage_"]:not(${SETTINGS_ROOT} *), [class^="_compactArtwork_"]:not(${SETTINGS_ROOT} *) { border-radius: 0px !important; }`,
		);
	} else if (cfg.coverArtStyle === "vinyl") {
		rules.push(
			`[data-test="album-image"]:not(${SETTINGS_ROOT} *), [data-test="cover-art"]:not(${SETTINGS_ROOT} *), [class^="_artwork_"]:not(${SETTINGS_ROOT} *) img, [class^="_coverArt_"]:not(${SETTINGS_ROOT} *), [class^="_albumImage_"]:not(${SETTINGS_ROOT} *), [class^="_cellImage_"]:not(${SETTINGS_ROOT} *) { border-radius: 50% !important; }`,
		);
	}

	if (cfg.density !== DEFAULT_APPEARANCE.density) {
		const rowH = DENSITY_ROW_HEIGHT[cfg.density];
		const padY = cfg.density === "compact" ? 4 : 10;
		rules.push(
			`[data-test="tracklist-row"]:not(${SETTINGS_ROOT} *) { min-height: ${rowH}px !important; padding-top: ${padY}px !important; padding-bottom: ${padY}px !important; }`,
		);
	}

	if (cfg.compactPlayerBar) {
		rules.push(
			`[data-test="footer-player"], [class^="_footerContainer_"] { min-height: 72px !important; padding-top: 6px !important; padding-bottom: 6px !important; }`,
		);
	}
	if (cfg.hideUpgradeBanner) {
		rules.push(
			`[data-test="upgrade-button"], [data-test="subscription-banner"], [class^="_bannerLoggedInTrial_"] { display: none !important; }`,
		);
	}
	if (cfg.hideFeed) rules.push(`[data-test="sidebar-feed"] { display: none !important; }`);
	if (cfg.hideExplore) rules.push(`[data-test="sidebar-explore"] { display: none !important; }`);
	if (cfg.hideUploads) rules.push(`[data-test="sidebar-uploads"] { display: none !important; }`);
	if (cfg.hidePodcasts) rules.push(`[data-test="sidebar-podcasts"], a[href*="/podcasts"] { display: none !important; }`);
	if (cfg.hideTrackListThumbnails) {
		rules.push(
			`[data-test="tracklist-row"] [data-test="track-thumbnail"], [data-test="tracklist-row"] [class^="_cellCoverContainer_"] { display: none !important; }`,
		);
	}
	if (cfg.zenMode) {
		rules.push(
			`[class^="_sidebarWrapper_"], [data-test="sidebar-navigation"] { opacity: 0.35; transition: opacity 200ms ease; } [class^="_sidebarWrapper_"]:hover, [data-test="sidebar-navigation"]:hover { opacity: 1; }`,
		);
	}
	if (cfg.reducedMotion) {
		rules.push(
			`#wimp :not(${SETTINGS_ROOT}):not(${SETTINGS_ROOT} *), #wimp :not(${SETTINGS_ROOT}):not(${SETTINGS_ROOT} *)::before, #wimp :not(${SETTINGS_ROOT}):not(${SETTINGS_ROOT} *)::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }`,
		);
	}

	if (cfg.customCssEnabled && cfg.customCss.trim()) {
		rules.push(`/* Custom CSS */\n${cfg.customCss.trim()}`);
	}

	if (rules.length === 0) return "";
	if (includeIsolation) rules.push(SETTINGS_ISOLATION_CSS);
	return rules.join("\n\n");
};

export const exportAppearanceJson = (config: AppearanceConfig): string => JSON.stringify(sanitizeAppearanceConfig(config), null, 2);

export const importAppearanceJson = (raw: string): AppearanceConfig => {
	const parsed = JSON.parse(raw) as unknown;
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		throw new Error("Appearance profile must be a JSON object");
	}
	return sanitizeAppearanceConfig(parsed);
};
