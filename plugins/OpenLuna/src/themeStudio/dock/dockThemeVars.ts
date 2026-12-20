import type { AppearanceRuntime } from "../../appearance/buildCss";
import { hexWithAlpha, isLightColor, mixHex } from "../../appearance/colorUtils";
import { DEFAULT_APPEARANCE, type AppearanceConfig, type AppearanceFont } from "../../appearance/schema";

const FONT_STACKS: Record<Exclude<AppearanceFont, "custom">, string> = {
	tidal: '"Square Sans Text VF", "Square Sans Text", Helvetica, Arial, sans-serif',
	system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, sans-serif',
	inter: '"Inter", "Segoe UI", system-ui, sans-serif',
	mono: '"JetBrains Mono", "Cascadia Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
};

const resolveDockFontStack = (cfg: AppearanceConfig): string => {
	if (cfg.fontFamily === "custom") {
		const clean = cfg.customFontFamily.trim();
		return clean ? `${clean}, ${FONT_STACKS.system}` : FONT_STACKS.tidal;
	}
	return FONT_STACKS[cfg.fontFamily] ?? FONT_STACKS.tidal;
};

export interface DockThemeTokens {
	mode: "dark" | "light";
	cssVars: Record<string, string>;
}

/**
 * Maps the active theme's AppearanceConfig + live album-art runtime into contrast-safe
 * Shadow-DOM CSS custom properties for the OpenLuna Studio Floating Dock and Inspector Overlay.
 */
export const computeDockThemeVars = (
	cfg: AppearanceConfig,
	runtime?: AppearanceRuntime,
	bypassTheme?: boolean,
): DockThemeTokens => {
	const effectiveCfg = bypassTheme ? DEFAULT_APPEARANCE : cfg;
	const effectiveAccent =
		!bypassTheme && effectiveCfg.dynamicCoverAccent && runtime?.dynamicAccentHex
			? runtime.dynamicAccentHex
			: effectiveCfg.accentColor;

	const dockBase = mixHex(effectiveCfg.canvasColor, effectiveCfg.surfaceColor, 0.45);
	const lightDock = isLightColor(dockBase);
	const mode: "dark" | "light" = lightDock ? "light" : "dark";

	const dockAlpha = Math.max(0.76, Math.min(0.96, effectiveCfg.glassOpacity + 0.16));
	const cardAlpha = Math.max(0.56, Math.min(0.88, effectiveCfg.glassOpacity));

	const effectiveText = lightDock
		? isLightColor(effectiveCfg.textColor)
			? "#111116"
			: effectiveCfg.textColor
		: !isLightColor(effectiveCfg.textColor)
			? "#ffffff"
			: effectiveCfg.textColor;

	const accentContrast = isLightColor(effectiveAccent) ? "#000000" : "#ffffff";
	const accentHover = isLightColor(effectiveAccent)
		? mixHex(effectiveAccent, "#ffffff", 0.78)
		: mixHex(effectiveAccent, "#ffffff", 0.84);

	const cssVars: Record<string, string> = {
		"--ol-accent": effectiveAccent,
		"--ol-accent-hover": accentHover,
		"--ol-accent-soft": hexWithAlpha(effectiveAccent, lightDock ? 0.14 : 0.16),
		"--ol-accent-border": hexWithAlpha(effectiveAccent, 0.72),
		"--ol-accent-glow": hexWithAlpha(effectiveAccent, 0.35),
		"--ol-accent-contrast": accentContrast,
		"--ol-dock-bg": hexWithAlpha(dockBase, dockAlpha),
		"--ol-dock-solid": dockBase,
		"--ol-card-bg": hexWithAlpha(effectiveCfg.surfaceRaisedColor, cardAlpha),
		"--ol-control-bg": mixHex(effectiveCfg.surfaceRaisedColor, lightDock ? "#000000" : "#ffffff", 0.92),
		"--ol-control-hover": mixHex(effectiveCfg.surfaceRaisedColor, lightDock ? "#000000" : "#ffffff", 0.84),
		"--ol-input-bg": mixHex(effectiveCfg.canvasColor, effectiveCfg.surfaceColor, 0.55),
		"--ol-dock-blur": `${Math.max(0, Math.min(40, Math.round(effectiveCfg.blurPx)))}px`,
		"--ol-text": effectiveText,
		"--ol-text-muted": mixHex(effectiveText, dockBase, 0.68),
		"--ol-text-subtle": mixHex(effectiveText, dockBase, 0.54),
		"--ol-border": lightDock ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.11)",
		"--ol-border-subtle": lightDock ? "rgba(0, 0, 0, 0.07)" : "rgba(255, 255, 255, 0.07)",
		"--ol-border-strong": lightDock ? "rgba(0, 0, 0, 0.22)" : "rgba(255, 255, 255, 0.2)",
		"--ol-surface-tint": lightDock ? "rgba(0, 0, 0, 0.04)" : "rgba(255, 255, 255, 0.05)",
		"--ol-surface-tint-hover": lightDock ? "rgba(0, 0, 0, 0.09)" : "rgba(255, 255, 255, 0.12)",
		"--ol-radius-card": `${Math.round(12 * effectiveCfg.radiusScale)}px`,
		"--ol-radius-control": `${Math.round(8 * effectiveCfg.radiusScale)}px`,
		"--ol-font-family": resolveDockFontStack(effectiveCfg),
	};

	return { mode, cssVars };
};
