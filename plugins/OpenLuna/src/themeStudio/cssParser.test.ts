import { describe, expect, test } from "vitest";

import { parseCssColor, isLightColor } from "../appearance/colorUtils";
import { parseCssAst, parseThemeManifest, sanitizeRawCssText, splitTopLevel } from "./cssParser";

describe("colorUtils extensions", () => {
	test("parses hex, rgba, CSS4 space rgb, hsl, bare triplets, and named colors", () => {
		expect(parseCssColor("#0af")).toEqual({ hex: "#00aaff", alpha: 1 });
		expect(parseCssColor("#0af8")).toEqual({ hex: "#00aaff", alpha: 0.53 });
		expect(parseCssColor("#1e1e2e")).toEqual({ hex: "#1e1e2e", alpha: 1 });
		expect(parseCssColor("#1e1e2e80")).toEqual({ hex: "#1e1e2e", alpha: 0.5 });
		expect(parseCssColor("rgba(51, 255, 238, 0.75)")).toEqual({ hex: "#33ffee", alpha: 0.75 });
		expect(parseCssColor("rgb(255 128 0 / 50%)")).toEqual({ hex: "#ff8000", alpha: 0.5 });
		expect(parseCssColor("hsl(180, 100%, 50%)")).toEqual({ hex: "#00ffff", alpha: 1 });
		expect(parseCssColor("203, 166, 247")).toEqual({ hex: "#cba6f7", alpha: 1 });
		expect(parseCssColor("transparent")).toEqual({ hex: "#000000", alpha: 0 });
		expect(parseCssColor("not-a-color")).toBeUndefined();
	});

	test("detects light vs dark hex luminance", () => {
		expect(isLightColor("#ffffff")).toBe(true);
		expect(isLightColor("#eff1f5")).toBe(true);
		expect(isLightColor("#11111b")).toBe(false);
		expect(isLightColor("#000000")).toBe(false);
	});
});

describe("cssParser", () => {
	test("parses Neptune JSON and UserCSS @tags manifests", () => {
		const neptune = parseThemeManifest(
			`/* { "name": "Catppuccin", "author": "Flaze", "description": "Mocha" } */\n:root { --bg: #1e1e2e; }`,
		);
		expect(neptune).toEqual({ name: "Catppuccin", author: "Flaze", description: "Mocha" });

		const userCss = parseThemeManifest(
			`/*\n * @name Nord Glass\n * @author Tester\n * @description Arctic blur\n * @version 1.2.0\n*/\nbody { color: #fff; }`,
		);
		expect(userCss).toEqual({
			name: "Nord Glass",
			author: "Tester",
			description: "Arctic blur",
			version: "1.2.0",
		});

		expect(parseThemeManifest(`body { color: red; }`, "my_cool-theme.css")).toEqual({
			name: "my cool theme",
		});
	});

	test("parses @import, @keyframes, rules, quoted strings, and sanitizes </style / javascript:", () => {
		const css = `
			@import url("https://fonts.googleapis.com/css2?family=Inter&display=swap");
			@keyframes pulse { 0% { opacity: 0.5; } 100% { opacity: 1; } }
			:root { --accent: #33ffee; --note: "a;b{c}"; }
			body, #main { background: linear-gradient(180deg, #000, #111) !important; color: #fff; }
			.bad { background: url("javascript:alert(1)"); }
			</style><script>alert(1)</script>
		`;
		const safe = sanitizeRawCssText(css);
		expect(safe).not.toMatch(/<\/style/i);
		expect(safe).not.toMatch(/javascript:/i);

		const ast = parseCssAst(css);
		expect(ast.some((n) => n.type === "atrule" && n.name === "import")).toBe(true);
		expect(ast.some((n) => n.type === "atrule" && n.name === "keyframes")).toBe(true);
		const bodyRule = ast.find((n) => n.type === "rule" && n.selectors.includes("body"));
		expect(bodyRule?.type).toBe("rule");
		if (bodyRule?.type === "rule") {
			expect(bodyRule.selectors).toEqual(["body", "#main"]);
			expect(bodyRule.declarations[0]).toEqual({
				prop: "background",
				value: "linear-gradient(180deg, #000, #111)",
				important: true,
			});
		}
		expect(splitTopLevel('a[title="x,y"], b:is(.c, .d)', ",")).toEqual(['a[title="x,y"]', "b:is(.c, .d)"]);
	});
});
