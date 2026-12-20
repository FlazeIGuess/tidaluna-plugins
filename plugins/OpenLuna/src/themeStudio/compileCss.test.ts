import { describe, expect, test } from "vitest";

import { compileThemeDocumentCss, compileThemeStudioCss } from "./compileCss";
import { createHistoryStack, createSnapshot, pushHistory, redoHistory, restoreSnapshot, undoHistory } from "./history";
import { BUILTIN_THEMES, createDefaultLibrary, sanitizeThemeDocument } from "./schema";
import { exportStandaloneCss, exportThemeJson, exportThemeShareCode, importThemeInput } from "./serialization";

describe("history, serialization, and compileThemeStudioCss", () => {
	test("coalesces slider edits within window and supports undo/redo + snapshots", () => {
		const base = sanitizeThemeDocument(BUILTIN_THEMES["midnight-glass"], "custom-1");
		let stack = createHistoryStack(5, 400);

		const step1 = { ...base, appearance: { ...base.appearance, blurPx: 10 } };
		stack = pushHistory(stack, base, "Blur", { coalesceKey: "blur", now: 1000 });
		const step2 = { ...base, appearance: { ...base.appearance, blurPx: 18 } };
		stack = pushHistory(stack, step1, "Blur", { coalesceKey: "blur", now: 1150 });
		expect(stack.past).toHaveLength(1);
		expect(stack.past[0].snapshot.appearance.blurPx).toBe(28);

		const undone = undoHistory(stack, step2);
		expect(undone.document.appearance.blurPx).toBe(28);
		const redone = redoHistory(undone.stack, undone.document);
		expect(redone.document.appearance.blurPx).toBe(18);

		const withSnap = createSnapshot(step2, "Before bold change");
		const snapId = withSnap.snapshots[0].id;
		const modified = { ...withSnap, appearance: { ...withSnap.appearance, blurPx: 0 } };
		const restored = restoreSnapshot(modified, snapId);
		expect(restored.appearance.blurPx).toBe(18);
	});

	test("imports and exports OpenLuna v3 JSON, share codes, legacy profiles, and standalone CSS", () => {
		const doc = sanitizeThemeDocument(
			{
				...BUILTIN_THEMES["warm-vinyl"],
				id: "my-vinyl",
				name: "My Warm Vinyl",
				elementRules: [
					{
						id: "player",
						label: "Footer Player",
						selector: "#footerPlayer",
						scope: "all",
						pseudoSurface: "after",
						enabled: true,
						states: {
							rest: { backgroundColor: "#14100d", backgroundAlpha: 0.72, backdropBlurPx: 28, textColor: "#fff8ee" },
							hover: { translateYPx: -2, transitionMs: 180 },
						},
					},
				],
			},
			"my-vinyl",
		);

		const json = exportThemeJson(doc);
		const importedJson = importThemeInput(json);
		expect(importedJson.format).toBe("openluna-v3");
		expect(importedJson.theme.name).toBe("My Warm Vinyl");
		expect(importedJson.theme.elementRules).toHaveLength(1);

		const share = exportThemeShareCode(doc);
		const fromShare = importThemeInput(share);
		expect(fromShare.format).toBe("share-code");
		expect(fromShare.theme.appearance.accentColor).toBe(doc.appearance.accentColor);

		const fromLegacy = importThemeInput(JSON.stringify({ version: 2, accentColor: "#a78bfa", compactPlayerBar: true }));
		expect(fromLegacy.format).toBe("appearance-legacy");
		expect(fromLegacy.theme.appearance.accentColor).toBe("#a78bfa");

		const standalone = exportStandaloneCss(doc);
		expect(standalone).toContain('/* {"name":"My Warm Vinyl"');
		expect(standalone).toContain("#footerPlayer):not([data-luna-settings-root])");
	});

	test("compiles deterministic CSS with gradients, filters, borders, overlays, rawOriginalCss, and push dock layout", () => {
		const lib = createDefaultLibrary();
		lib.dockState = { mode: "docked", layout: "push", width: 400, activeTab: "inspect" };
		lib.themes["custom"] = sanitizeThemeDocument(
			{
				id: "custom",
				name: "Custom",
				hoistedImports: ['@import url("https://fonts.googleapis.com/css2?family=Inter&display=swap");'],
				extractedVariables: { "--my-glow": "#33ffee" },
				appearance: { ...BUILTIN_THEMES["tidal-default"].appearance, accentColor: "#ff6b8b" },
				elementRules: [
					{
						id: "footer",
						label: "Footer",
						selector: "#footerPlayer",
						scope: "all",
						pseudoSurface: "after",
						enabled: true,
						states: {
							rest: {
								backgroundType: "linear",
								backgroundColor: "#101218",
								gradientTo: "#182030",
								gradientAngle: 90,
								backdropBlurPx: 24,
								backdropSaturatePct: 160,
								borderRadius: [12, 12, 0, 0],
								borderWidthPx: 1,
								borderColor: "#33ffee",
								shadowBlur: 20,
								shadowColor: "#000000",
								padding: [6, 12, 6, 12],
								gapPx: 8,
								fontSizePx: 14,
								fontWeight: 600,
								grayscalePct: 10,
								accentDividerColor: "#33ffee",
								badgeText: "HI-RES",
								badgeBg: "#33ffee",
								badgeColor: "#000000",
							},
							hover: { scale: 1.02, translateYPx: -2, transitionMs: 160 },
							active: { opacity: 0.85 },
						},
					},
					{
						id: "route-row",
						label: "Album Row",
						selector: '[data-test="tracklist-row"]',
						scope: "route",
						route: "album",
						enabled: true,
						states: {
							rest: { backgroundType: "transparent" },
							playing: { backgroundType: "radial", backgroundColor: "#1a2230", gradientTo: "#101218" },
						},
					},
				],
				rawCssEnabled: true,
				rawCss: ".extra { opacity: 0.9; }",
			},
			"custom",
		);
		lib.themes["overlay"] = sanitizeThemeDocument(
			{
				id: "overlay",
				name: "Overlay",
				autoAdapt: false,
				rawCssEnabled: true,
				rawOriginalCss: ".from-overlay { letter-spacing: 0.5px; }",
			},
			"overlay",
		);
		lib.enabledOverlayIds = ["overlay"];
		lib.activeThemeId = "custom";

		const css = compileThemeStudioCss(lib);
		expect(css.startsWith("@import")).toBe(true);
		expect(css).toContain(":is(#footerPlayer):not([data-luna-settings-root])");
		expect(css).toContain("::after");
		expect(css).toContain("linear-gradient(90deg");
		expect(css).toContain("radial-gradient(circle");
		expect(css).toContain("grayscale(10%)");
		expect(css).toContain('content: "HI-RES"');
		expect(css).toContain('#main[data-test-page-name="album"]');
		expect(css).toContain(".from-overlay");
		expect(css).toContain("--openluna-dock-width: 400px");
		expect(css).toContain('body[data-openluna-dock-layout="push"] #footerPlayer');
		expect(css.lastIndexOf("[data-luna-settings-root]")).toBeGreaterThan(css.indexOf(".extra"));

		// Default untouched builtin returns empty standalone CSS
		expect(compileThemeDocumentCss(BUILTIN_THEMES["tidal-default"])).toBe("");
	});
});
