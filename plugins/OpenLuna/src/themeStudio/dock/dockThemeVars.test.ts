import { describe, expect, it } from "vitest";

import { DEFAULT_APPEARANCE } from "../../appearance/schema";
import { computeDockThemeVars } from "./dockThemeVars";

describe("computeDockThemeVars", () => {
	it("computes default dark theme tokens with crisp cyan accent and black contrast text", () => {
		const res = computeDockThemeVars(DEFAULT_APPEARANCE);
		expect(res.mode).toBe("dark");
		expect(res.cssVars["--ol-accent"]).toBe("#33ffee");
		expect(res.cssVars["--ol-accent-contrast"]).toBe("#000000");
		expect(res.cssVars["--ol-text"]).toBe("#ffffff");
		expect(res.cssVars["--ol-radius-card"]).toBe("12px");
		expect(res.cssVars["--ol-radius-control"]).toBe("8px");
	});

	it("applies live dynamic album-art accent when dynamicCoverAccent is enabled", () => {
		const res = computeDockThemeVars(
			{ ...DEFAULT_APPEARANCE, dynamicCoverAccent: true, accentColor: "#ff6b8b" },
			{ dynamicAccentHex: "#ffb86c" },
		);
		expect(res.cssVars["--ol-accent"]).toBe("#ffb86c");
		expect(res.cssVars["--ol-accent-contrast"]).toBe("#000000");
	});

	it("flips accent contrast to white for dark saturated accents", () => {
		const res = computeDockThemeVars({ ...DEFAULT_APPEARANCE, accentColor: "#2563eb" });
		expect(res.cssVars["--ol-accent"]).toBe("#2563eb");
		expect(res.cssVars["--ol-accent-contrast"]).toBe("#ffffff");
	});

	it("switches to light mode and forces legible dark text on light theme surfaces", () => {
		const res = computeDockThemeVars({
			...DEFAULT_APPEARANCE,
			canvasColor: "#f5f5f7",
			surfaceColor: "#ffffff",
			surfaceRaisedColor: "#e8e8ee",
			textColor: "#ffffff",
		});
		expect(res.mode).toBe("light");
		expect(res.cssVars["--ol-text"]).toBe("#111116");
		expect(res.cssVars["--ol-border"]).toBe("rgba(0, 0, 0, 0.12)");
	});

	it("resets all tokens to DEFAULT_APPEARANCE when bypassTheme is true", () => {
		const res = computeDockThemeVars(
			{
				...DEFAULT_APPEARANCE,
				accentColor: "#ff6b8b",
				dynamicCoverAccent: true,
				radiusScale: 1.5,
				fontFamily: "mono",
			},
			{ dynamicAccentHex: "#a78bfa" },
			true,
		);
		expect(res.cssVars["--ol-accent"]).toBe("#33ffee");
		expect(res.cssVars["--ol-radius-card"]).toBe("12px");
		expect(res.cssVars["--ol-font-family"]).toContain("Square Sans Text");
	});

	it("scales radii and resolves selected font families cleanly", () => {
		const half = computeDockThemeVars({ ...DEFAULT_APPEARANCE, radiusScale: 0.5, fontFamily: "mono" });
		expect(half.cssVars["--ol-radius-card"]).toBe("6px");
		expect(half.cssVars["--ol-radius-control"]).toBe("4px");
		expect(half.cssVars["--ol-font-family"]).toContain("JetBrains Mono");

		const large = computeDockThemeVars({
			...DEFAULT_APPEARANCE,
			radiusScale: 1.5,
			fontFamily: "custom",
			customFontFamily: "Space Grotesk",
		});
		expect(large.cssVars["--ol-radius-card"]).toBe("18px");
		expect(large.cssVars["--ol-font-family"]).toContain("Space Grotesk");
	});
});
