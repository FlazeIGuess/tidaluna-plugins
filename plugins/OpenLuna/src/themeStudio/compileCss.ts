import { SETTINGS_ISOLATION_CSS, buildAppearanceCss, type AppearanceRuntime } from "../appearance/buildCss";
import { DOCK_HOST_ID, INSPECTOR_OVERLAY_ID, SETTINGS_ROOT } from "../editorScope";
import { hexWithAlpha } from "../appearance/colorUtils";
import { splitTopLevel } from "./cssParser";
import {
	resolveThemeDocument,
	sanitizeSelector,
	type DockState,
	type ElementRule,
	type ElementStylePatch,
	type ThemeDocument,
	type ThemeStudioLibrary,
} from "./schema";

const ISOLATION_GUARD = `:not(${SETTINGS_ROOT}):not(${SETTINGS_ROOT} *):not(#${DOCK_HOST_ID}):not(#${DOCK_HOST_ID} *)`;

const DOCK_ISOLATION_AND_LAYOUT_CSS = `
#${DOCK_HOST_ID}, #${INSPECTOR_OVERLAY_ID} {
  font-family: "Square Sans Text VF", "Square Sans Text", Helvetica, Arial, sans-serif;
}`.trim();

const formatQuad = (q: [number, number, number, number]): string => `${q[0]}px ${q[1]}px ${q[2]}px ${q[3]}px`;

const scopeSelectorPart = (
	rawPart: string,
	rule: ElementRule,
	state: "rest" | "hover" | "active" | "playing",
	pseudoSuffix = "",
): string => {
	let sel = rawPart.trim();
	if (rule.scope === "route" && rule.route !== undefined && !sel.startsWith("#main[data-test-page-name")) {
		sel = `#main[data-test-page-name=${JSON.stringify(rule.route)}] ${sel}`;
	}

	let base = `:is(${sel})${ISOLATION_GUARD}`;
	if (state === "hover") base = `${base}:hover`;
	else if (state === "active") base = `${base}:active`;
	else if (state === "playing") {
		base = `:is(${sel}[data-test-is-playing="true"], ${sel}[class*="_tableRowIsPlaying_"], ${sel}[class*="_isPlaying_"])${ISOLATION_GUARD}`;
	}

	return `${base}${pseudoSuffix}`;
};

const buildRuleSelector = (rule: ElementRule, state: "rest" | "hover" | "active" | "playing", pseudoSuffix = ""): string => {
	const parts = splitTopLevel(rule.selector, ",");
	return parts.map((p) => scopeSelectorPart(p, rule, state, pseudoSuffix)).join(", ");
};

const compilePatchDeclarations = (
	patch: ElementStylePatch,
	options: { surfaceOnly?: boolean; skipSurfaceProps?: boolean } = {},
): string[] => {
	const decls: string[] = [];
	const push = (prop: string, value: string) => decls.push(`${prop}: ${value} !important;`);

	if (!options.skipSurfaceProps) {
		if (patch.backgroundType === "transparent") {
			push("background", "transparent");
			push("background-image", "none");
		} else if (patch.backgroundType === "linear" && patch.backgroundColor) {
			const c1 = hexWithAlpha(patch.backgroundColor, patch.backgroundAlpha ?? 1);
			const c2 = hexWithAlpha(patch.gradientTo ?? patch.backgroundColor, patch.backgroundAlpha ?? 1);
			push("background-color", "transparent");
			push("background-image", `linear-gradient(${patch.gradientAngle ?? 135}deg, ${c1} 0%, ${c2} 100%)`);
		} else if (patch.backgroundType === "radial" && patch.backgroundColor) {
			const c1 = hexWithAlpha(patch.backgroundColor, patch.backgroundAlpha ?? 1);
			const c2 = hexWithAlpha(patch.gradientTo ?? patch.backgroundColor, patch.backgroundAlpha ?? 1);
			push("background-color", "transparent");
			push("background-image", `radial-gradient(circle, ${c1} 0%, ${c2} 100%)`);
		} else if (patch.backgroundColor) {
			push("background-color", hexWithAlpha(patch.backgroundColor, patch.backgroundAlpha ?? 1));
			if (patch.backgroundImageUrl) {
				push("background-image", `url(${JSON.stringify(patch.backgroundImageUrl)})`);
				push("background-size", "cover");
				push("background-position", "center");
			}
		} else if (patch.backgroundImageUrl) {
			push("background-image", `url(${JSON.stringify(patch.backgroundImageUrl)})`);
			push("background-size", "cover");
			push("background-position", "center");
		}

		if (patch.backdropBlurPx !== undefined || patch.backdropSaturatePct !== undefined || patch.backdropBrightnessPct !== undefined) {
			const parts: string[] = [];
			if (patch.backdropBlurPx !== undefined) parts.push(`blur(${patch.backdropBlurPx}px)`);
			if (patch.backdropSaturatePct !== undefined) parts.push(`saturate(${patch.backdropSaturatePct}%)`);
			if (patch.backdropBrightnessPct !== undefined) parts.push(`brightness(${patch.backdropBrightnessPct}%)`);
			const val = parts.join(" ");
			push("backdrop-filter", val);
			push("-webkit-backdrop-filter", val);
		}

		if (patch.borderRadius !== undefined) {
			if (Array.isArray(patch.borderRadius)) {
				push("border-radius", formatQuad(patch.borderRadius));
			} else {
				push("border-radius", `${patch.borderRadius}px`);
			}
		}
	}

	if (options.surfaceOnly) return decls;

	if (patch.textColor) push("color", patch.textColor);
	if (patch.fontFamily) push("font-family", patch.fontFamily);
	if (patch.fontSizePx !== undefined) push("font-size", `${patch.fontSizePx}px`);
	if (patch.fontWeight !== undefined) push("font-weight", String(patch.fontWeight));
	if (patch.letterSpacingPx !== undefined) push("letter-spacing", `${patch.letterSpacingPx}px`);
	if (patch.lineHeight !== undefined) push("line-height", String(patch.lineHeight));
	if (patch.textTransform) push("text-transform", patch.textTransform);
	if (patch.textAlign) push("text-align", patch.textAlign);

	if (patch.padding) push("padding", formatQuad(patch.padding));
	if (patch.margin) push("margin", formatQuad(patch.margin));
	if (patch.gapPx !== undefined) push("gap", `${patch.gapPx}px`);
	if (patch.width) push("width", patch.width);
	if (patch.height) push("height", patch.height);
	if (patch.overflow) push("overflow", patch.overflow);

	if (patch.borderWidthPx !== undefined || patch.borderStyle || patch.borderColor) {
		const bw = patch.borderWidthPx ?? 1;
		const bs = patch.borderStyle ?? "solid";
		const bc = patch.borderColor ? hexWithAlpha(patch.borderColor, patch.borderAlpha ?? 1) : "rgba(255,255,255,0.16)";
		push("border", bw === 0 || bs === "none" ? "none" : `${bw}px ${bs} ${bc}`);
	}

	if (patch.shadowBlur !== undefined || patch.shadowColor || patch.shadowX !== undefined || patch.shadowY !== undefined) {
		const sx = patch.shadowX ?? 0;
		const sy = patch.shadowY ?? 8;
		const sb = patch.shadowBlur ?? 24;
		const ss = patch.shadowSpread ?? 0;
		const sc = patch.shadowColor ? hexWithAlpha(patch.shadowColor, patch.shadowAlpha ?? 0.45) : "rgba(0,0,0,0.45)";
		push("box-shadow", `${sx}px ${sy}px ${sb}px ${ss}px ${sc}`);
	}

	if (patch.hidden) {
		push("display", "none");
	} else if (patch.keepSpace) {
		push("visibility", "hidden");
	}

	if (patch.opacity !== undefined) push("opacity", String(patch.opacity));

	if (
		patch.blurFilterPx !== undefined ||
		patch.grayscalePct !== undefined ||
		patch.brightnessPct !== undefined ||
		patch.contrastPct !== undefined
	) {
		const filters: string[] = [];
		if (patch.blurFilterPx !== undefined && patch.blurFilterPx > 0) filters.push(`blur(${patch.blurFilterPx}px)`);
		if (patch.grayscalePct !== undefined && patch.grayscalePct > 0) filters.push(`grayscale(${patch.grayscalePct}%)`);
		if (patch.brightnessPct !== undefined && patch.brightnessPct !== 100) filters.push(`brightness(${patch.brightnessPct}%)`);
		if (patch.contrastPct !== undefined && patch.contrastPct !== 100) filters.push(`contrast(${patch.contrastPct}%)`);
		if (filters.length > 0) push("filter", filters.join(" "));
	}

	if (patch.transitionMs !== undefined) {
		push("transition", `all ${patch.transitionMs}ms cubic-bezier(0.2, 0, 0, 1)`);
	}

	if (patch.scale !== undefined || patch.translateYPx !== undefined) {
		const tf: string[] = [];
		if (patch.translateYPx !== undefined && patch.translateYPx !== 0) tf.push(`translateY(${patch.translateYPx}px)`);
		if (patch.scale !== undefined && patch.scale !== 1) tf.push(`scale(${patch.scale})`);
		if (tf.length > 0) push("transform", tf.join(" "));
	}

	if (patch.accentDividerColor) {
		push("border-bottom", `2px solid ${patch.accentDividerColor}`);
	}

	if (patch.extraDecls) {
		for (const [k, v] of Object.entries(patch.extraDecls)) {
			push(k, v);
		}
	}

	return decls;
};

export const compileElementRulesCss = (rulesList: ElementRule[]): string => {
	const out: string[] = [];

	for (const rule of rulesList) {
		if (!rule.enabled) continue;
		const cleanSel = sanitizeSelector(rule.selector);
		if (!cleanSel) continue;

		for (const state of ["rest", "hover", "active", "playing"] as const) {
			const patch = rule.states[state];
			if (!patch) continue;

			const hasSurface =
				patch.backgroundType !== undefined ||
				patch.backgroundColor !== undefined ||
				patch.backgroundImageUrl !== undefined ||
				patch.backdropBlurPx !== undefined ||
				patch.backdropSaturatePct !== undefined ||
				patch.borderRadius !== undefined;

			if (rule.pseudoSurface && hasSurface) {
				const surfDecls = compilePatchDeclarations(patch, { surfaceOnly: true });
				if (surfDecls.length > 0) {
					const pseudoSel = buildRuleSelector(rule, state, `::${rule.pseudoSurface}`);
					out.push(`/* ${rule.label} (${state} ::${rule.pseudoSurface}) */\n${pseudoSel} {\n  ${surfDecls.join("\n  ")}\n}`);
				}
				const restDecls = compilePatchDeclarations(patch, { skipSurfaceProps: true });
				if (restDecls.length > 0) {
					out.push(`/* ${rule.label} (${state}) */\n${buildRuleSelector(rule, state)} {\n  ${restDecls.join("\n  ")}\n}`);
				}
			} else {
				const decls = compilePatchDeclarations(patch);
				if (decls.length > 0) {
					out.push(`/* ${rule.label} (${state}) */\n${buildRuleSelector(rule, state)} {\n  ${decls.join("\n  ")}\n}`);
				}
			}

			if (patch.badgeText && patch.badgeText.trim()) {
				const pseudo = patch.badgePosition === "before" ? "::before" : "::after";
				const badgeBg = patch.badgeBg ?? "#33ffee";
				const badgeColor = patch.badgeColor ?? "#000000";
				const badgeSel = buildRuleSelector(rule, state, pseudo);
				out.push(
					`${badgeSel} {\n  content: ${JSON.stringify(patch.badgeText)} !important;\n  background-color: ${badgeBg} !important;\n  color: ${badgeColor} !important;\n  font-size: 11px !important;\n  font-weight: 600 !important;\n  padding: 2px 8px !important;\n  border-radius: 999px !important;\n  margin: 0 6px !important;\n  display: inline-flex !important;\n  align-items: center !important;\n}`,
				);
			}
		}
	}

	return out.join("\n\n");
};

const compileDockLayoutCss = (dockState: DockState): string => {
	if (dockState.mode !== "docked" || dockState.layout !== "push") return "";
	return `
:root { --openluna-dock-width: ${dockState.width}px; }
body[data-openluna-dock-layout="push"] [class*="_containerRow_"] {
  width: calc(100vw - var(--openluna-dock-width, 0px)) !important;
  transition: width 180ms cubic-bezier(0.32, 0.72, 0, 1);
}
body[data-openluna-dock-layout="push"] #mainHeader {
  width: calc(100vw - var(--sidebarWidth, 240px) - var(--openluna-dock-width, 0px)) !important;
}
body[data-openluna-dock-layout="push"] #footerPlayer {
  right: var(--openluna-dock-width, 0px) !important;
}
body[data-openluna-dock-layout="push"] [class*="_nowPlayingContainer_"] {
  width: calc(100vw - var(--openluna-dock-width, 0px)) !important;
}`.trim();
};

const compileSingleThemeRaw = (doc: ThemeDocument): { imports: string[]; varsCss: string; bodyCss: string } => {
	if (!doc.rawCssEnabled && doc.autoAdapt) return { imports: [], varsCss: "", bodyCss: "" };
	const imports = doc.hoistedImports;
	if (!doc.autoAdapt && doc.rawOriginalCss?.trim()) {
		return { imports, varsCss: "", bodyCss: doc.rawOriginalCss.trim() };
	}
	const varEntries = Object.entries(doc.extractedVariables);
	const varsCss =
		varEntries.length > 0 ? `:root {\n  ${varEntries.map(([k, v]) => `${k}: ${v};`).join("\n  ")}\n}` : "";
	const bodyCss = doc.rawCssEnabled ? doc.rawCss.trim() : "";
	return { imports, varsCss, bodyCss };
};

/** Compiles one standalone ThemeDocument (without library overlays or dock layout). */
export const compileThemeDocumentCss = (doc: ThemeDocument, runtime: AppearanceRuntime = {}): string => {
	const imports: string[] = [];
	const chunks: string[] = [];

	const appearanceCss = buildAppearanceCss(doc.appearance, runtime, false);
	if (appearanceCss) chunks.push(appearanceCss);

	const rawLayer = compileSingleThemeRaw(doc);
	imports.push(...rawLayer.imports);
	if (rawLayer.varsCss) chunks.push(rawLayer.varsCss);

	const rulesCss = compileElementRulesCss(doc.elementRules);
	if (rulesCss) chunks.push(rulesCss);

	if (rawLayer.bodyCss) chunks.push(rawLayer.bodyCss);

	if (chunks.length === 0 && imports.length === 0) return "";

	chunks.push(SETTINGS_ISOLATION_CSS);
	return [...new Set(imports), ...chunks].join("\n\n");
};

/**
 * Compiles the active ThemeDocument, any enabled overlay CSS themes, Settings isolation,
 * and Push-mode Dock layout coordination into one deterministic CSS stylesheet.
 */
export const compileThemeStudioCss = (
	library: ThemeStudioLibrary,
	runtime: AppearanceRuntime = {},
	options: { previewDoc?: ThemeDocument; bypassTheme?: boolean } = {},
): string => {
	const chunks: string[] = [];
	const imports: string[] = [];

	if (!options.bypassTheme) {
		const activeDoc = options.previewDoc ?? resolveThemeDocument(library);
		const appearanceCss = buildAppearanceCss(activeDoc.appearance, runtime, false);
		if (appearanceCss) chunks.push(appearanceCss);

		const activeRaw = compileSingleThemeRaw(activeDoc);
		imports.push(...activeRaw.imports);
		if (activeRaw.varsCss) chunks.push(activeRaw.varsCss);

		const activeRules = compileElementRulesCss(activeDoc.elementRules);
		if (activeRules) chunks.push(activeRules);
		if (activeRaw.bodyCss) chunks.push(activeRaw.bodyCss);

		for (const overlayId of library.enabledOverlayIds) {
			if (overlayId === activeDoc.id) continue;
			const overlay = library.themes[overlayId];
			if (!overlay) continue;
			const oRaw = compileSingleThemeRaw(overlay);
			imports.push(...oRaw.imports);
			if (oRaw.varsCss) chunks.push(oRaw.varsCss);
			const oRules = compileElementRulesCss(overlay.elementRules);
			if (oRules) chunks.push(oRules);
			if (oRaw.bodyCss) chunks.push(oRaw.bodyCss);
		}
	}

	const dockCss = compileDockLayoutCss(library.dockState);
	if (dockCss) chunks.push(dockCss);

	if (chunks.length === 0 && imports.length === 0) return "";

	chunks.push(SETTINGS_ISOLATION_CSS);
	chunks.push(DOCK_ISOLATION_AND_LAYOUT_CSS);
	return [...new Set(imports), ...chunks].join("\n\n");
};
