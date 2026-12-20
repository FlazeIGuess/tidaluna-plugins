import { isLightColor, mixHex, parseCssColor } from "../appearance/colorUtils";
import { DEFAULT_APPEARANCE, sanitizeAppearanceConfig, type AppearanceConfig, type AppearanceFont } from "../appearance/schema";
import { SETTINGS_ROOT } from "../editorScope";
import { parseCssAst, parseThemeManifest, sanitizeRawCssText, splitTopLevel, type CssAstNode } from "./cssParser";
import {
	THEME_STUDIO_SCHEMA_VERSION,
	type ElementRule,
	type ThemeDocument,
	type ThemeImportDiagnostics,
	type ThemeSource,
} from "./schema";

const SEMANTIC_STEM_MAP: Record<string, string> = {
	footerplayer: '[data-test="footer-player"], [class*="_footerContainer_"]',
	playerbar: '[data-test="footer-player"], [class*="_footerContainer_"]',
	footercontainer: '[data-test="footer-player"], [class*="_footerContainer_"]',
	sidebarwrapper: '[class*="_sidebarWrapper_"], [data-test="sidebar-navigation"]',
	navigationbar: '[class*="_sidebarWrapper_"], [data-test="sidebar-navigation"]',
	sidebar: 'aside#sidebar, [class*="_sidebarWrapper_"]',
	maincontainer: `[class*="_mainContainer_"]:not(:has(${SETTINGS_ROOT}))`,
	tracklistrow: '[data-test="tracklist-row"], [data-test="new-media-table-row"]',
	tablerow: '[data-test="tracklist-row"], [data-test="new-media-table-row"]',
	mediatablerow: '[data-test="tracklist-row"], [data-test="new-media-table-row"]',
	searchfield: '[data-test="search-input"], [class*="_searchField_"]',
	searchinput: '[data-test="search-input"], [class*="_searchField_"]',
	datacontainer: '#main [class*="_dataContainer_"]',
	smallheader: '#main [class*="_smallHeader_"]',
	solidcolor: '#main [class*="_solidColor_"]',
};

const MAPPED_CORE_VARS = new Set([
	"--wave-color-solid-base-fill",
	"--wave-color-solid-base-bright",
	"--wave-color-solid-base-brighter",
	"--wave-color-solid-base-brightest",
	"--wave-color-solid-accent-fill",
	"--wave-color-text-link",
	"--wave-color-text-main",
	"--wave-color-solid-contrast-fill",
	"--wave-border-radius--regular",
	"--wave-font-family",
	"--market-core-fill-black-dark-mode-color",
	"--market-core-surface-10-dark-mode-color",
	"--market-core-surface-20-dark-mode-color",
	"--market-core-surface-30-dark-mode-color",
	"--market-core-emphasis-fill-dark-mode-color",
	"--market-core-text-10-dark-mode-color",
	"--frosted-glass-blur",
	"--frosted-glass-floating-surface",
	"--sidebarWidth",
	"--responsiveSidebarWidth",
	"--footerHeight",
	"--accent",
	"--accent-color",
	"--primary-color",
	"--bg-color",
	"--background-color",
	"--canvas",
	"--surface",
	"--surface-color",
	"--sidebar-bg",
	"--text-color",
	"--glass-blur",
	"--glass-bg",
	"--glass-opacity",
	"--spice-main",
	"--spice-sidebar",
	"--spice-card",
	"--spice-player",
	"--spice-text",
	"--spice-button",
	"--spice-button-active",
	"--ctp-base",
	"--ctp-crust",
	"--ctp-mantle",
	"--ctp-surface0",
	"--ctp-surface1",
	"--ctp-text",
	"--ctp-mauve",
	"--ctp-blue",
	"--ctp-teal",
]);

const GLOBAL_VAR_SELECTOR_RE = /^(?::root|html|body|\*|\[data-market-theme[^\]]*\])$/i;

/** Resolves CSS `var(--name, fallback)` recursively up to 8 hops with cycle detection. */
export const resolveCssVariables = (raw: string, vars: Record<string, string>, depth = 0, seen = new Set<string>()): string => {
	if (depth > 8 || !raw.includes("var(")) return raw;
	return raw.replace(/var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)/g, (full, name: string, fallback?: string) => {
		if (seen.has(name)) return fallback ? resolveCssVariables(fallback.trim(), vars, depth + 1, seen) : full;
		const nextSeen = new Set(seen);
		nextSeen.add(name);
		const bound = vars[name];
		if (bound) return resolveCssVariables(bound, vars, depth + 1, nextSeen);
		if (fallback) return resolveCssVariables(fallback.trim(), vars, depth + 1, nextSeen);
		return full;
	});
};

const extractPx = (raw: string | undefined): number | undefined => {
	if (!raw) return undefined;
	const m = /(-?\d+(?:\.\d+)?)px/i.exec(raw);
	return m ? Number.parseFloat(m[1]) : undefined;
};

const extractBlurPx = (raw: string | undefined): number | undefined => {
	if (!raw) return undefined;
	const m = /blur\(\s*(\d+(?:\.\d+)?)px\s*\)/i.exec(raw);
	return m ? Number.parseFloat(m[1]) : undefined;
};

const mapFontFamily = (raw: string): { fontFamily: AppearanceFont; customFontFamily?: string } | undefined => {
	const clean = raw.trim();
	if (!clean) return undefined;
	const lower = clean.toLowerCase();
	if (lower.includes("square sans")) return { fontFamily: "tidal" };
	if (lower.includes("jetbrains") || lower.includes("monospace") || lower.includes("consolas") || lower.includes("fira code")) {
		return { fontFamily: "mono" };
	}
	if (lower.startsWith('"inter"') || lower.startsWith("'inter'") || /^inter\b/i.test(clean)) {
		return { fontFamily: "inter" };
	}
	if (lower.includes("-apple-system") || lower.includes("system-ui")) return { fontFamily: "system" };
	const first = clean.split(",")[0]?.replace(/["']/g, "").trim();
	if (!first) return undefined;
	return { fontFamily: "custom", customFontFamily: first };
};

/** Adapts legacy/hashed TIDAL CSS selectors to resilient TIDAL 2.48 selectors. */
export const adaptLegacySelector = (selector: string): { selector: string; adapted: boolean } => {
	let adapted = false;
	let out = selector.trim();

	// 1. Vite / LightningCSS hashed class: ._sidebarWrapper_2f256ce or Market ._card_hl8bs_52 -> [class*="_semantic_"]
	out = out.replace(/\._([a-zA-Z][a-zA-Z0-9-]+)_(?:[0-9a-f]{5,}|[a-z0-9]{4,}_\d+)\b/gi, (_, stem: string) => {
		adapted = true;
		const mapped = SEMANTIC_STEM_MAP[stem.toLowerCase()];
		return mapped ?? `[class*="_${stem}_"]`;
	});

	// 2. Legacy JSS/Webpack double-dash hash: .sidebarWrapper--abc12 -> semantic or [class*="_stem_"]
	out = out.replace(/\.([a-zA-Z][a-zA-Z0-9]+)--[a-zA-Z0-9_-]{3,}\b/g, (_, stem: string) => {
		adapted = true;
		const mapped = SEMANTIC_STEM_MAP[stem.toLowerCase()];
		return mapped ?? `[class*="_${stem}_"]`;
	});

	// 3. Attribute selectors missing TIDAL's leading underscore: [class^="sidebarWrapper"] -> [class*="_sidebarWrapper_"]
	out = out.replace(/\[class(\^|\*)=["']([a-zA-Z][a-zA-Z0-9]+)["']\]/g, (_, _op: string, stem: string) => {
		adapted = true;
		const mapped = SEMANTIC_STEM_MAP[stem.toLowerCase()];
		return mapped ?? `[class*="_${stem}_"]`;
	});

	// 4. Protect #main and [class*="_mainContainer_"] from bleeding into Luna Settings
	if (
		(/(?:^|[\s>~+])#main(?=\s|$|>|\.|:|\[)/.test(out) || /\[class\*=["']_mainContainer_["']\]/.test(out)) &&
		!out.includes(SETTINGS_ROOT) &&
		!out.includes("has(")
	) {
		out = out
			.replace(/\[class\*="_mainContainer_"\]/g, `[class*="_mainContainer_"]:not(:has(${SETTINGS_ROOT}))`)
			.replace(/(^|[\s>~+])#main(?=\s|$|>|\.|:|\[)/g, `$1#main:not(:has(${SETTINGS_ROOT}))`);
		adapted = true;
	}

	return { selector: out, adapted };
};

const hashString = (input: string): string => {
	let h = 2166136261;
	for (let i = 0; i < input.length; i++) {
		h ^= input.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return (h >>> 0).toString(16).padStart(8, "0");
};

const pickColorVar = (vars: Record<string, string>, keys: string[]): { hex: string; alpha: number } | undefined => {
	for (const k of keys) {
		const raw = vars[k];
		if (!raw) continue;
		const resolved = resolveCssVariables(raw, vars);
		const parsed = parseCssColor(resolved);
		if (parsed && parsed.alpha > 0) return parsed;
	}
	return undefined;
};

const isColorRuleTarget = (selectors: string[], pattern: RegExp): boolean => selectors.some((s) => pattern.test(s));

/**
 * Parses any `.css` theme (Neptune JSON, Spicetify, Catppuccin, legacy TIDAL CSS, raw CSS) into:
 * - structured Appearance tokens + smart derived surfaces,
 * - TIDAL 2.48 Market/Wave bridge compatibility,
 * - adapted selectors + preserved unmapped `:root` vars & fallback CSS so nothing is lost.
 */
export const parseAndAdaptLegacyCss = (
	rawCss: string,
	opts: { url?: string; fileName?: string; sourceType?: "url" | "file" | "paste"; id?: string } = {},
): { theme: ThemeDocument; diagnostics: ThemeImportDiagnostics } => {
	const safeOriginal = sanitizeRawCssText(rawCss);
	const fallbackName = opts.fileName ?? (opts.url ? opts.url.split("/").pop()?.split("?")[0] : undefined) ?? "Imported Theme";
	const manifest = parseThemeManifest(safeOriginal, fallbackName);
	const ast = parseCssAst(safeOriginal);

	const vars: Record<string, string> = {};
	const hoistedImports: string[] = [];
	const fallbackChunks: string[] = [];
	let adaptedSelectorsCount = 0;
	let preservedRuleCount = 0;

	let bodyBgRaw: string | undefined;
	let bodyColorRaw: string | undefined;
	let bodyFontRaw: string | undefined;
	let sidebarBgRaw: string | undefined;
	let glassBlurFallback: number | undefined;
	let glassAlphaFallback: number | undefined;
	let flatBgDetected = false;
	let transparentTitlebarDetected = false;

	const processRuleNode = (node: Extract<CssAstNode, { type: "rule" }>) => {
		const isGlobalVarBlock = node.selectors.every((s) => GLOBAL_VAR_SELECTOR_RE.test(s.trim()));
		const remainingDecls: typeof node.declarations = [];

		for (const decl of node.declarations) {
			if (decl.prop.startsWith("--")) {
				if (isGlobalVarBlock) vars[decl.prop] = decl.value;
				if (decl.prop === "--album-color") flatBgDetected = true;
				if (!MAPPED_CORE_VARS.has(decl.prop) || !isGlobalVarBlock) {
					remainingDecls.push(decl);
				}
				continue;
			}

			// Inspect standard CSS properties for token extraction
			if (isColorRuleTarget(node.selectors, /^(?:html|body|#wimp|#main)$/i)) {
				if ((decl.prop === "background-color" || decl.prop === "background") && !bodyBgRaw && !decl.value.includes("gradient")) {
					bodyBgRaw = decl.value;
				}
				if (decl.prop === "color" && !bodyColorRaw) bodyColorRaw = decl.value;
				if (decl.prop === "font-family" && !bodyFontRaw) bodyFontRaw = decl.value;
			}
			if (isColorRuleTarget(node.selectors, /sidebar/i) && (decl.prop === "background" || decl.prop === "background-color") && !sidebarBgRaw) {
				sidebarBgRaw = decl.value;
			}
			if ((decl.prop === "backdrop-filter" || decl.prop === "-webkit-backdrop-filter") && glassBlurFallback === undefined) {
				glassBlurFallback = extractBlurPx(decl.value);
			}
			if (isColorRuleTarget(node.selectors, /(?:solidColor|dataContainer|background_)/i) && decl.prop.startsWith("background")) {
				flatBgDetected = true;
			}
			if (isColorRuleTarget(node.selectors, /(?:_bar_|titlebar|topBar)/i) && decl.prop.startsWith("background") && decl.value === "transparent") {
				transparentTitlebarDetected = true;
			}
			remainingDecls.push(decl);
		}

		if (remainingDecls.length === 0) return;

		const adaptedSels = node.selectors.map((sel) => {
			const res = adaptLegacySelector(sel);
			if (res.adapted) adaptedSelectorsCount++;
			return res.selector;
		});

		const body = remainingDecls.map((d) => `  ${d.prop}: ${d.value}${d.important ? " !important" : ""};`).join("\n");
		fallbackChunks.push(`${adaptedSels.join(", ")} {\n${body}\n}`);
		preservedRuleCount++;
	};

	for (const node of ast) {
		if (node.type === "atrule") {
			if (node.name === "import") {
				if (!/javascript:/i.test(node.params)) hoistedImports.push(node.raw);
			} else {
				fallbackChunks.push(node.raw);
				preservedRuleCount++;
			}
		} else {
			processRuleNode(node);
		}
	}

	const extractedTokenKeys: string[] = [];
	const derivedTokenKeys: string[] = [];
	const patch: Record<string, unknown> = {};

	const canvasParsed =
		pickColorVar(vars, [
			"--wave-color-solid-base-fill",
			"--market-core-fill-black-dark-mode-color",
			"--spice-main",
			"--ctp-base",
			"--ctp-crust",
			"--nord0",
			"--canvas",
			"--bg-color",
			"--background-color",
			"--bg",
			"--background",
		]) ?? (bodyBgRaw ? parseCssColor(resolveCssVariables(bodyBgRaw, vars)) : undefined);
	if (canvasParsed && canvasParsed.alpha > 0) {
		patch.canvasColor = canvasParsed.hex;
		extractedTokenKeys.push("canvasColor");
	}

	const canvasBase = (patch.canvasColor as string | undefined) ?? DEFAULT_APPEARANCE.canvasColor;
	const lightTheme = isLightColor(canvasBase);

	const sidebarColor = sidebarBgRaw ? parseCssColor(resolveCssVariables(sidebarBgRaw, vars)) : undefined;
	if (sidebarColor && sidebarColor.alpha < 1 && sidebarColor.alpha >= 0.25) {
		glassAlphaFallback = sidebarColor.alpha;
	}

	const surfaceParsed =
		pickColorVar(vars, [
			"--wave-color-solid-base-bright",
			"--market-core-surface-10-dark-mode-color",
			"--spice-sidebar",
			"--ctp-mantle",
			"--nord1",
			"--surface-color",
			"--surface",
			"--sidebar-bg",
		]) ?? (sidebarColor && sidebarColor.alpha > 0 ? sidebarColor : undefined);
	if (surfaceParsed) {
		patch.surfaceColor = surfaceParsed.hex;
		extractedTokenKeys.push("surfaceColor");
	} else if (patch.canvasColor) {
		patch.surfaceColor = mixHex(canvasBase, lightTheme ? "#000000" : "#ffffff", 0.91);
		derivedTokenKeys.push("surfaceColor");
	}

	const surfaceBase = (patch.surfaceColor as string | undefined) ?? DEFAULT_APPEARANCE.surfaceColor;

	const raisedParsed = pickColorVar(vars, [
		"--wave-color-solid-base-brighter",
		"--market-core-surface-20-dark-mode-color",
		"--spice-card",
		"--spice-player",
		"--ctp-surface0",
		"--nord2",
		"--glass-bg",
		"--card-bg",
	]);
	if (raisedParsed) {
		patch.surfaceRaisedColor = raisedParsed.hex;
		extractedTokenKeys.push("surfaceRaisedColor");
		if (raisedParsed.alpha < 1 && raisedParsed.alpha >= 0.25) glassAlphaFallback ??= raisedParsed.alpha;
	} else if (patch.canvasColor || patch.surfaceColor) {
		patch.surfaceRaisedColor = mixHex(surfaceBase, lightTheme ? "#000000" : "#ffffff", 0.92);
		derivedTokenKeys.push("surfaceRaisedColor");
	}

	const raisedBase = (patch.surfaceRaisedColor as string | undefined) ?? DEFAULT_APPEARANCE.surfaceRaisedColor;

	const hoverParsed = pickColorVar(vars, [
		"--wave-color-solid-base-brightest",
		"--market-core-surface-30-dark-mode-color",
		"--ctp-surface1",
		"--nord3",
	]);
	if (hoverParsed) {
		patch.surfaceHoverColor = hoverParsed.hex;
		extractedTokenKeys.push("surfaceHoverColor");
	} else if (patch.canvasColor || patch.surfaceColor) {
		patch.surfaceHoverColor = mixHex(raisedBase, lightTheme ? "#000000" : "#ffffff", 0.9);
		derivedTokenKeys.push("surfaceHoverColor");
	}

	const accentParsed = pickColorVar(vars, [
		"--wave-color-solid-accent-fill",
		"--market-core-emphasis-fill-dark-mode-color",
		"--wave-color-text-link",
		"--accent",
		"--accent-color",
		"--primary",
		"--primary-color",
		"--spice-button-active",
		"--spice-button",
		"--ctp-mauve",
		"--ctp-blue",
		"--ctp-teal",
		"--nord8",
	]);
	if (accentParsed) {
		patch.accentColor = accentParsed.hex;
		extractedTokenKeys.push("accentColor");
	}

	const textParsed =
		pickColorVar(vars, [
			"--wave-color-text-main",
			"--wave-color-solid-contrast-fill",
			"--market-core-text-10-dark-mode-color",
			"--text-color",
			"--text",
			"--foreground",
			"--fg",
			"--spice-text",
			"--ctp-text",
			"--nord6",
		]) ?? (bodyColorRaw ? parseCssColor(resolveCssVariables(bodyColorRaw, vars)) : undefined);
	if (textParsed) {
		patch.textColor = textParsed.hex;
		extractedTokenKeys.push("textColor");
	}

	const blurRaw = vars["--frosted-glass-blur"] ?? vars["--glass-blur"] ?? vars["--blur"] ?? vars["--bg-blur"];
	const blurPx = (blurRaw ? extractBlurPx(resolveCssVariables(blurRaw, vars)) ?? extractPx(blurRaw) : undefined) ?? glassBlurFallback;
	if (blurPx !== undefined) {
		patch.blurPx = blurPx;
		extractedTokenKeys.push("blurPx");
	}

	const glassSurfaceRaw = vars["--frosted-glass-floating-surface"] ?? vars["--glass-bg"];
	const glassSurfaceColor = glassSurfaceRaw ? parseCssColor(resolveCssVariables(glassSurfaceRaw, vars)) : undefined;
	const rawGlassOpacity = vars["--glass-opacity"] ? Number.parseFloat(vars["--glass-opacity"]) : undefined;
	const resolvedOpacity =
		(Number.isFinite(rawGlassOpacity) ? rawGlassOpacity : undefined) ??
		(glassSurfaceColor && glassSurfaceColor.alpha < 1 ? glassSurfaceColor.alpha : undefined) ??
		glassAlphaFallback;
	if (resolvedOpacity !== undefined) {
		patch.glassOpacity = resolvedOpacity;
		extractedTokenKeys.push("glassOpacity");
	}

	const radiusPx = extractPx(resolveCssVariables(vars["--wave-border-radius--regular"] ?? vars["--border-radius"] ?? vars["--radius"] ?? "", vars));
	if (radiusPx !== undefined && radiusPx >= 0) {
		patch.radiusScale = Number((radiusPx / 12).toFixed(2));
		extractedTokenKeys.push("radiusScale");
	}

	const sidebarPx = extractPx(resolveCssVariables(vars["--sidebarWidth"] ?? vars["--responsiveSidebarWidth"] ?? "", vars));
	if (sidebarPx !== undefined) {
		patch.sidebarWidth = sidebarPx;
		extractedTokenKeys.push("sidebarWidth");
	}

	const footerPx = extractPx(resolveCssVariables(vars["--footerHeight"] ?? "", vars));
	if (footerPx !== undefined && footerPx <= 78) {
		patch.compactPlayerBar = true;
		extractedTokenKeys.push("compactPlayerBar");
	}

	const rawFont = vars["--wave-font-family"] ?? vars["--font-family"] ?? bodyFontRaw;
	if (rawFont) {
		const mappedFont = mapFontFamily(resolveCssVariables(rawFont, vars));
		if (mappedFont) {
			patch.fontFamily = mappedFont.fontFamily;
			if (mappedFont.customFontFamily) patch.customFontFamily = mappedFont.customFontFamily;
			extractedTokenKeys.push("fontFamily");
		}
	}

	if (flatBgDetected) {
		patch.hideColoredBackgrounds = true;
		extractedTokenKeys.push("hideColoredBackgrounds");
	}
	if (transparentTitlebarDetected) {
		patch.transparentTitlebar = true;
		extractedTokenKeys.push("transparentTitlebar");
	}

	const now = new Date().toISOString();
	const id = opts.id ?? (opts.url ? `css-${hashString(opts.url)}` : `css-${hashString(safeOriginal)}-${Date.now().toString(36)}`);
	let source: ThemeSource = { kind: "css-paste", importedAt: now };
	if (opts.sourceType === "url" || opts.url) {
		source = { kind: "css-url", url: opts.url ?? "", lastFetchedAt: now };
	} else if (opts.sourceType === "file" || opts.fileName) {
		source = { kind: "css-file", fileName: opts.fileName, importedAt: now };
	}

	const extractedVariables: Record<string, string> = {};
	for (const [k, v] of Object.entries(vars)) {
		if (!MAPPED_CORE_VARS.has(k)) extractedVariables[k] = v;
	}

	const appearance = sanitizeAppearanceConfig({
		...DEFAULT_APPEARANCE,
		presetId: id,
		...patch,
	});

	const diagnostics: ThemeImportDiagnostics = {
		extractedTokenKeys,
		derivedTokenKeys,
		adaptedSelectorsCount,
		preservedRuleCount,
		importCount: hoistedImports.length,
	};

	const theme: ThemeDocument = {
		schemaVersion: THEME_STUDIO_SCHEMA_VERSION,
		id,
		name: manifest.name || fallbackName,
		description: manifest.description ?? (opts.url ? `Imported from ${opts.url}` : "Imported CSS theme"),
		author: manifest.author,
		version: manifest.version,
		tags: ["imported", "css"],
		createdAt: now,
		updatedAt: now,
		readOnly: false,
		source,
		appearance,
		elementRules: [],
		customBlocks: [],
		autoAdapt: true,
		hoistedImports,
		extractedVariables,
		rawCssEnabled: fallbackChunks.length > 0 || hoistedImports.length > 0 || Object.keys(extractedVariables).length > 0,
		rawCss: fallbackChunks.join("\n\n"),
		rawOriginalCss: safeOriginal,
		diagnostics,
		snapshots: [],
	};

	// Keep unused ast split helper reference safe
	void splitTopLevel;

	return { theme, diagnostics };
};
