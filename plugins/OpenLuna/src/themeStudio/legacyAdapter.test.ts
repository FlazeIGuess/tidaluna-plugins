import { describe, expect, test } from "vitest";

import { adaptLegacySelector, parseAndAdaptLegacyCss, resolveCssVariables } from "./legacyAdapter";

describe("legacyAdapter", () => {
	test("resolves nested CSS variables cleanly without infinite recursion on cycles", () => {
		const vars = {
			"--a": "var(--b)",
			"--b": "#ff5500",
			"--cycle1": "var(--cycle2)",
			"--cycle2": "var(--cycle1, #123456)",
		};
		expect(resolveCssVariables("var(--a)", vars)).toBe("#ff5500");
		expect(resolveCssVariables("var(--cycle1)", vars)).toBe("#123456");
	});

	test("adapts legacy webpack/JSS and hashed Vite/Market selectors to resilient TIDAL 2.48 selectors", () => {
		expect(adaptLegacySelector(".sidebarWrapper--x9k2p")).toEqual({
			selector: '[class*="_sidebarWrapper_"], [data-test="sidebar-navigation"]',
			adapted: true,
		});
		expect(adaptLegacySelector("._footerContainer_a1b2c3d")).toEqual({
			selector: '[data-test="footer-player"], [class*="_footerContainer_"]',
			adapted: true,
		});
		expect(adaptLegacySelector("._trackListRow_1a2b3_14")).toEqual({
			selector: '[data-test="tracklist-row"], [data-test="new-media-table-row"]',
			adapted: true,
		});
		expect(adaptLegacySelector("#main > .card")).toEqual({
			selector: "#main:not(:has([data-luna-settings-root])) > .card",
			adapted: true,
		});
	});

	test("extracts tokens from Catppuccin/Spicetify/Wave CSS, derives missing surfaces, and hoists @import", () => {
		const css = `
			/* { "name": "Catppuccin Mocha", "author": "Community", "description": "Soothing pastel theme" } */
			@import url("https://fonts.googleapis.com/css2?family=Inter&display=swap");
			:root {
				--ctp-mauve: #cba6f7;
				--wave-color-solid-base-fill: #1e1e2e;
				--wave-color-solid-accent-fill: var(--ctp-mauve);
				--frosted-glass-blur: blur(24px);
				--glass-opacity: 0.65;
				--wave-border-radius--regular: 18px;
				--sidebarWidth: 260px;
				--footerHeight: 72px;
				--custom-glow: rgba(203, 166, 247, 0.3);
			}
			.sidebarWrapper--abc12 { backdrop-filter: blur(24px); }
			[class*="solidColor"] { --album-color: #1e1e2e; background: #1e1e2e; }
			@keyframes float { from { opacity: 0.8; } to { opacity: 1; } }
		`;

		const { theme, diagnostics } = parseAndAdaptLegacyCss(css, {
			url: "https://example.com/mocha.css",
			sourceType: "url",
		});

		expect(theme.name).toBe("Catppuccin Mocha");
		expect(theme.author).toBe("Community");
		expect(theme.appearance.canvasColor).toBe("#1e1e2e");
		expect(theme.appearance.accentColor).toBe("#cba6f7");
		expect(theme.appearance.blurPx).toBe(24);
		expect(theme.appearance.glassOpacity).toBe(0.65);
		expect(theme.appearance.radiusScale).toBe(1.5);
		expect(theme.appearance.sidebarWidth).toBe(260);
		expect(theme.appearance.compactPlayerBar).toBe(true);
		expect(theme.appearance.hideColoredBackgrounds).toBe(true);
		expect(diagnostics.derivedTokenKeys).toContain("surfaceColor");
		expect(diagnostics.importCount).toBe(1);
		expect(theme.hoistedImports[0]).toContain("fonts.googleapis.com");
		expect(theme.extractedVariables["--custom-glow"]).toBe("rgba(203, 166, 247, 0.3)");
		expect(theme.rawCss).toContain('[class*="_sidebarWrapper_"]');
		expect(theme.rawCss).toContain("@keyframes float");
	});
});
