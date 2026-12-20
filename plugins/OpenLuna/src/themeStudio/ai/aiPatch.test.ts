import { store as obyStore } from "oby";
import { describe, expect, test } from "vitest";

import { createSnapshot } from "../history";
import { BUILTIN_THEMES, sanitizeThemeDocument } from "../schema";
import { buildDesignPrompt } from "./contextBuilder";
import { applyThemePatch, computeThemePatchDiff } from "./patchApplier";
import { THEME_PATCH_JSON_SCHEMA } from "./patchSchema";
import { validateThemePatch } from "./patchValidator";

describe("themeStudio AI patch engine", () => {
	test("THEME_PATCH_JSON_SCHEMA defines strict v1 properties", () => {
		expect(THEME_PATCH_JSON_SCHEMA.type).toBe("object");
		expect(THEME_PATCH_JSON_SCHEMA.required).toEqual(["schemaVersion", "explanation"]);
	});

	test("buildDesignPrompt builds compact PII-free context with and without inspected element", () => {
		const doc = sanitizeThemeDocument(BUILTIN_THEMES["tidal-default"], "user-1");
		const globalOnly = buildDesignPrompt(doc, undefined, "clean dark theme");
		expect(JSON.parse(globalOnly.userMessage).inspectedElement).toBeUndefined();

		const { systemPrompt, userMessage } = buildDesignPrompt(
			{
				...doc,
				elementRules: [{ id: "r1", label: "R1", selector: "#sidebar", scope: "all", enabled: true, states: {} }],
				customBlocks: [{ id: "b1", name: "B1", kind: "badge", enabled: true, mountSelector: "#sidebar", position: "prepend", props: {}, style: {} }],
			},
			{
				label: "Sidebar Wrapper",
				archetype: "container",
				route: "",
				selectors: {
					all: '[class*="_sidebarWrapper_"]',
					section: 'aside#sidebar [class*="_sidebarWrapper_"]',
					route: '#main[data-test-page-name=""] [class*="_sidebarWrapper_"]',
					exact: "div#sidebar",
				},
				breadcrumbs: [],
				matchCount: 1,
				baseline: { backgroundColor: "#18181b", opacity: 1 },
			},
			"mach die Sidebar glasiger",
		);

		expect(systemPrompt).toContain("OpenLuna Theme Studio");
		const parsed = JSON.parse(userMessage);
		expect(parsed.userInstruction).toBe("mach die Sidebar glasiger");
		expect(parsed.inspectedElement.selector).toBe('[class*="_sidebarWrapper_"]');
		expect(parsed.existingElementRules).toHaveLength(1);
		expect(parsed.existingCustomBlocks).toHaveLength(1);
	});

	test("validateThemePatch handles invalid JSON, non-object JSON, fenced JSON, and sanitization", () => {
		expect(validateThemePatch("not json at all").ok).toBe(false);
		expect(validateThemePatch("[1, 2, 3]").ok).toBe(false);

		const raw = `\`\`\`json
		{
			"schemaVersion": 1,
			"explanation": "OLED Cyan Style",
			"tokens": { "accentColor": "#0FA", "blurPx": 999, "unknownKey": 42 },
			"elementRules": [
				{ "op": "upsert", "id": "bad", "selector": "#luna-page-LunaSettings", "style": { "hidden": true } },
				{ "op": "delete", "id": "old-rule" },
				{ "op": "upsert", "id": "sb", "label": "Sidebar", "selector": "[class*=\\"_sidebarWrapper_\\"]", "style": { "backdropBlurPx": 28, "backgroundColor": "#101218", "backgroundAlpha": 0.6 } }
			],
			"customBlocks": [
				{ "op": "delete", "id": "old-block" },
				{ "op": "upsert", "id": "badge1", "kind": "badge", "mountSelector": "aside#sidebar", "position": "prepend", "props": { "text": "OLED" } }
			],
			"rawCss": { "mode": "append", "css": "@import url('https://evil.test/x.css'); #luna-page-LunaSettings { color: red; } .ok { background: url('https://tracker.test/p.png'); }" }
		}
		\`\`\``;

		const res = validateThemePatch(raw);
		expect(res.ok).toBe(true);
		expect(res.warnings.length).toBeGreaterThanOrEqual(3);
		expect(res.patch?.tokens?.accentColor).toBe("#00ffaa");
		expect(res.patch?.tokens?.blurPx).toBe(40);
		expect(res.patch?.elementRules).toHaveLength(2);
		expect(res.patch?.rawCss?.css).not.toContain("@import");
		expect(res.patch?.rawCss?.css).not.toContain("#luna-page-LunaSettings");
		expect(res.patch?.rawCss?.css).not.toContain("tracker.test");
	});

	test("applyThemePatch + computeThemePatchDiff handles upsert/modify/delete across tokens, rules, blocks, and rawCss replace", () => {
		const base = sanitizeThemeDocument(
			{
				...BUILTIN_THEMES["tidal-default"],
				elementRules: [
					{ id: "player", label: "Player", selector: "#footerPlayer", scope: "all", enabled: true, states: { rest: { opacity: 0.9 } } },
					{ id: "drop-me", label: "Drop", selector: "#sidebar", scope: "all", enabled: true, states: { rest: { opacity: 0.5 } } },
				],
				customBlocks: [
					{ id: "pill", name: "Pill", kind: "badge", enabled: true, mountSelector: "#sidebar", position: "prepend", props: { text: "A" }, style: {} },
					{ id: "drop-blk", name: "DropBlk", kind: "spacer", enabled: true, mountSelector: "#sidebar", position: "append", props: {}, style: {} },
				],
			},
			"ai-base",
		);
		const validated = validateThemePatch({
			schemaVersion: 1,
			explanation: "Modify & Clean",
			tokens: { accentColor: "#a78bfa", hideColoredBackgrounds: true },
			elementRules: [
				{ op: "upsert", id: "player", label: "Player Bar", state: "hover", style: { backdropBlurPx: 24 } },
				{ op: "delete", id: "drop-me" },
			],
			customBlocks: [
				{ op: "upsert", id: "pill", name: "Updated Pill", props: { text: "B" } },
				{ op: "delete", id: "drop-blk" },
			],
			rawCss: { mode: "replace", css: ".x { opacity: 0.95; }" },
		});

		const after = applyThemePatch(base, validated.patch!);
		const diff = computeThemePatchDiff(base, after);

		expect(diff.ruleChanges).toContainEqual({ op: "modified", id: "player", label: "Player Bar", selector: "#footerPlayer" });
		expect(diff.ruleChanges).toContainEqual({ op: "removed", id: "drop-me", label: "Drop", selector: "#sidebar" });
		expect(diff.blockChanges).toContainEqual({ op: "modified", id: "pill", name: "Updated Pill" });
		expect(diff.blockChanges).toContainEqual({ op: "removed", id: "drop-blk", name: "DropBlk" });
		expect(diff.rawCssChanged).toBe(true);
	});

	test("applyThemePatch and createSnapshot clone nested oby reactive Proxies without DataCloneError", () => {
		const plain = sanitizeThemeDocument(BUILTIN_THEMES["tidal-default"], "proxy-test");
		const libProxy = obyStore({ themes: { [plain.id]: plain } });
		const docProxy = libProxy.themes[plain.id];
		const validated = validateThemePatch({
			schemaVersion: 1,
			explanation: "Proxy-safe AI patch",
			tokens: { accentColor: "#ff6b8b", fontScale: 1.1 },
		});

		const patched = applyThemePatch(docProxy, validated.patch!);
		expect(patched.appearance.accentColor).toBe("#ff6b8b");
		expect(patched.appearance.fontScale).toBe(1.1);

		const withSnap = createSnapshot(docProxy, "Before AI edit");
		expect(withSnap.snapshots).toHaveLength(1);
		expect(withSnap.snapshots[0].label).toBe("Before AI edit");
	});
});
