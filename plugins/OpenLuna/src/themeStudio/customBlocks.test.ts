import { afterEach, describe, expect, test } from "vitest";

import { BLOCK_ATTR, CUSTOM_BLOCK_TEMPLATES, cleanupCustomBlocks, reconcileCustomBlocks } from "./customBlocks";
import type { CustomBlock } from "./schema";

describe("customBlocks", () => {
	afterEach(() => {
		cleanupCustomBlocks();
		document.body.innerHTML = "";
	});

	test("mounts declarative blocks via textContent without executing HTML and respects prepend/append", () => {
		const sidebar = document.createElement("aside");
		sidebar.id = "sidebar";
		const existingNav = document.createElement("nav");
		sidebar.appendChild(existingNav);
		document.body.appendChild(sidebar);

		const blocks: CustomBlock[] = [
			{
				id: "b-badge",
				name: "Badge",
				kind: "badge",
				enabled: true,
				mountSelector: "aside#sidebar",
				position: "prepend",
				props: { text: "<img src=x onerror=alert(1)>STUDIO", align: "left", href: "https://tidal.com" },
				style: { color: "#000000", backgroundColor: "#33ffee", borderRadiusPx: 999 },
			},
			{
				id: "b-clock",
				name: "Clock",
				kind: "clock",
				enabled: true,
				mountSelector: "aside#sidebar",
				position: "append",
				props: { align: "center" },
				style: { color: "#ffffff" },
			},
			{
				id: "b-banner",
				name: "Banner",
				kind: "banner",
				enabled: true,
				mountSelector: "aside#sidebar nav",
				position: "before",
				props: { text: "Top Note", subtext: "Subtitle", align: "right" },
				style: { color: "#ffffff", backgroundColor: "#18181b", borderColor: "#33ffee", borderRadiusPx: 8 },
			},
			{
				id: "b-divider",
				name: "Divider",
				kind: "divider",
				enabled: true,
				mountSelector: "aside#sidebar nav",
				position: "after",
				props: {},
				style: { backgroundColor: "#33ffee", opacity: 0.4 },
			},
			{
				id: "b-spacer",
				name: "Spacer",
				kind: "spacer",
				enabled: true,
				mountSelector: "aside#sidebar",
				position: "append",
				props: { heightPx: 18 },
				style: {},
			},
		];

		reconcileCustomBlocks(blocks);
		expect(sidebar.firstElementChild?.getAttribute(BLOCK_ATTR)).toBe("b-badge");
		expect(sidebar.lastElementChild?.getAttribute(BLOCK_ATTR)).toBe("b-spacer");
		expect(CUSTOM_BLOCK_TEMPLATES.length).toBeGreaterThanOrEqual(5);
		// XSS attempt rendered strictly as inert text
		expect(sidebar.firstElementChild?.querySelector("img")).toBeNull();
		expect(sidebar.firstElementChild?.textContent).toContain("<img src=x onerror=alert(1)>STUDIO");

		// Disabling removes the DOM element cleanly
		reconcileCustomBlocks([{ ...blocks[0], enabled: false }, blocks[1]]);
		expect(document.querySelectorAll(`[${BLOCK_ATTR}]`)).toHaveLength(1);
	});

	test("never mounts a block inside Luna Settings, even when its anchor matches there first", () => {
		const settings = document.createElement("div");
		settings.setAttribute("data-luna-settings-root", "");
		const settingsSidebar = document.createElement("aside");
		settingsSidebar.id = "sidebar";
		settings.appendChild(settingsSidebar);
		const sidebar = document.createElement("aside");
		sidebar.id = "sidebar";
		document.body.append(settings, sidebar);

		const block: CustomBlock = {
			id: "live-1",
			name: "Live",
			kind: "now-playing-pill",
			enabled: true,
			mountSelector: "aside#sidebar",
			position: "prepend",
			props: { text: "FLAC" },
			style: { color: "#33ffee" },
		};
		reconcileCustomBlocks([block]);

		expect(document.querySelectorAll(`[${BLOCK_ATTR}]`)).toHaveLength(0);
	});
});
