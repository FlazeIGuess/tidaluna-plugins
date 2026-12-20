import { describe, expect, test } from "vitest";

import { buildAppearanceCss, exportAppearanceJson, importAppearanceJson } from "./buildCss";
import { extractDominantAccentHex, hexToRgb, hexWithAlpha, mixHex } from "./colorUtils";
import { APPEARANCE_PRESETS, DEFAULT_APPEARANCE, sanitizeAppearanceConfig } from "./schema";

describe("colorUtils", () => {
	test("converts hex colors, attaches alpha, and mixes in linear sRGB", () => {
		expect(hexToRgb("#0af")).toEqual([0, 170, 255]);
		expect(hexToRgb("#18181b")).toEqual([24, 24, 27]);
		expect(hexWithAlpha("#33ffee", 0.5)).toBe("#33ffee80");
		expect(mixHex("#ffffff", "#000000", 0.5)).toBe("#808080");
	});

	test("extracts vivid legible accent colors and ignores pure grayscale pixels", () => {
		// Pure neutral dark gray (should return undefined)
		const gray = new Uint8ClampedArray([20, 20, 20, 255, 200, 200, 200, 255]);
		expect(extractDominantAccentHex(gray)).toBeUndefined();

		// Deep saturated blue/violet cover
		const blue = new Uint8ClampedArray([30, 110, 235, 255, 40, 120, 240, 255, 10, 10, 10, 255]);
		const accent = extractDominantAccentHex(blue);
		expect(accent).toMatch(/^#[0-9a-f]{6}$/);
	});
});

describe("OpenLuna Appearance Engine (Full TIDAL App)", () => {
	test("default config produces empty CSS so stock TIDAL stays unchanged", () => {
		expect(buildAppearanceCss(DEFAULT_APPEARANCE)).toBe("");
	});

	test("all curated presets sanitize cleanly and emit Wave + Market + Settings isolation rules", () => {
		for (const preset of APPEARANCE_PRESETS) {
			const merged = sanitizeAppearanceConfig({ ...DEFAULT_APPEARANCE, presetId: preset.id, ...preset.config });
			expect(merged.presetId).toBe(preset.id);
			const css = buildAppearanceCss(merged);
			if (preset.id === "tidal-default") {
				expect(css).toBe("");
			} else {
				expect(css).toContain(":root");
				expect(css).toContain("[data-luna-settings-root]");
			}
		}
	});

	test("clamps out-of-range numbers, strips invalid font chars, and neutralizes </style> tags", () => {
		const dirty = sanitizeAppearanceConfig({
			canvasColor: "#123",
			accentColor: "#0FA",
			surfaceColor: "not-a-color",
			blurPx: 999,
			glassOpacity: -5,
			radiusScale: 4,
			fontScale: Number.NaN,
			fontFamily: "custom",
			customFontFamily: 'Geist; } body { display:none',
			ambientOpacity: 5,
			ambientBlurPx: 1,
			sidebarWidth: 50,
			density: "extreme",
			coverArtStyle: "hexagon",
			customCssEnabled: true,
			customCss: "body { color: red; } </STYLE><script>alert(1)</script>",
		});

		expect(dirty.canvasColor).toBe("#112233");
		expect(dirty.accentColor).toBe("#00ffaa");
		expect(dirty.surfaceColor).toBe(DEFAULT_APPEARANCE.surfaceColor);
		expect(dirty.blurPx).toBe(40);
		expect(dirty.glassOpacity).toBe(0.25);
		expect(dirty.radiusScale).toBe(1.5);
		expect(dirty.fontScale).toBe(1);
		expect(dirty.customFontFamily).not.toContain(";");
		expect(dirty.ambientOpacity).toBe(0.6);
		expect(dirty.ambientBlurPx).toBe(12);
		expect(dirty.sidebarWidth).toBe(180);
		expect(dirty.density).toBe("comfortable");
		expect(dirty.coverArtStyle).toBe("rounded");
		expect(dirty.customCss).not.toMatch(/<\/style/i);
	});

	test("emits Wave, Market, Frosted-Glass, Ambient Backdrop, Dynamic Accent, Layout, and Isolation rules", () => {
		const css = buildAppearanceCss(
			sanitizeAppearanceConfig({
				canvasColor: "#05070e",
				accentColor: "#ff5500",
				dynamicCoverAccent: true,
				surfaceColor: "#111111",
				surfaceRaisedColor: "#222222",
				surfaceHoverColor: "#333333",
				textColor: "#eeeeee",
				blurPx: 12,
				glassOpacity: 0.6,
				radiusScale: 0.75,
				density: "compact",
				fontScale: 1.1,
				fontFamily: "inter",
				sidebarWidth: 280,
				coverArtStyle: "vinyl",
				ambientBackdrop: true,
				hideColoredBackgrounds: true,
				hideSettingsGradient: true,
				transparentTitlebar: true,
				hideUpgradeBanner: true,
				hideFeed: true,
				hideExplore: true,
				hideUploads: true,
				hidePodcasts: true,
				hideTrackListThumbnails: true,
				compactPlayerBar: true,
				zenMode: true,
				reducedMotion: true,
				customCssEnabled: true,
				customCss: ".x { opacity: 0.9; }",
			}),
			{ dynamicAccentHex: "#77ddff", ambientCoverUrl: "https://resources.tidal.com/images/test/320x320.jpg" },
		);

		expect(css).toContain("--wave-color-solid-base-fill: #05070e");
		expect(css).toContain("--wave-color-solid-accent-fill: #77ddff");
		expect(css).toContain("--market-core-surface-10-dark-mode-color: #111111");
		expect(css).toContain("--market-core-emphasis-fill-dark-mode-color: #77ddff");
		expect(css).toContain("--frosted-glass-blur: blur(12px)");
		expect(css).toContain("--sidebarWidth: 280px");
		expect(css).toContain("--footerHeight: 72px");
		expect(css).toContain("--baseFontSize, 14");
		expect(css).toContain("--album-color: var(--wave-color-solid-base-fill)");
		expect(css).toContain("_solidColor_");
		expect(css).toContain("_dataContainer_");
		expect(css).toContain("_glow_");
		expect(css).toContain("_background_");
		expect(css).toContain("*:has(> * > [data-luna-settings-root])");
		expect(css).toContain('[class^="_mainContainer_"]:has([data-luna-settings-root])');
		expect(css).toContain("#openluna-ambient-bg-layer");
		expect(css).toContain("320x320.jpg");
		expect(css).toContain("border-radius: 50%");
		expect(css).toContain('[data-test="sidebar-feed"]');
		expect(css).toContain("[data-luna-settings-root]");
		expect(css).toContain(".x { opacity: 0.9; }");

		const squareCss = buildAppearanceCss(sanitizeAppearanceConfig({ coverArtStyle: "square", fontFamily: "custom", customFontFamily: "JetBrains Mono" }));
		expect(squareCss).toContain("border-radius: 0px !important");
		expect(squareCss).toContain("JetBrains Mono");
	});

	test("migrates v1 JSON profiles cleanly and rejects non-object JSON", () => {
		const v1Profile = JSON.stringify({
			version: 1,
			presetId: "nord-frost",
			accentColor: "#88c0d0",
			compactPlayerBar: true,
		});
		const migrated = importAppearanceJson(v1Profile);
		expect(migrated.version).toBe(2);
		expect(migrated.canvasColor).toBe("#000000");
		expect(migrated.compactPlayerBar).toBe(true);
		expect(exportAppearanceJson(migrated)).toContain('"presetId": "nord-frost"');
		expect(() => importAppearanceJson("[]")).toThrow(/JSON object/);
	});
});
