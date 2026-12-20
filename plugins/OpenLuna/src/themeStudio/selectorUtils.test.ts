import { afterEach, describe, expect, test } from "vitest";

import {
	generateElementTargets,
	isIgnoredInspectorNode,
	readComputedStyleBaseline,
	resolveInspectableTarget,
	stripTidalModuleHash,
} from "./selectorUtils";

describe("selectorUtils", () => {
	afterEach(() => {
		document.body.innerHTML = "";
	});

	test("strips both Vite 7-hex and Market 5-base36+line module hashes", () => {
		expect(stripTidalModuleHash("_sidebarWrapper_2f256ce")).toBe("_sidebarWrapper_");
		expect(stripTidalModuleHash("_cardInteractiveTrigger_hl8bs_52")).toBe("_cardInteractiveTrigger_");
		expect(stripTidalModuleHash("plain-class")).toBeUndefined();
	});

	test("ignores studio dock, overlay, and OpenLuna Settings nodes", () => {
		const dock = document.createElement("div");
		dock.id = "openluna-studio-dock-host";
		const btn = document.createElement("button");
		dock.appendChild(btn);

		const settings = document.createElement("div");
		settings.setAttribute("data-luna-settings-root", "");
		const row = document.createElement("div");
		settings.appendChild(row);

		document.body.append(dock, settings);
		expect(isIgnoredInspectorNode(btn)).toBe(true);
		expect(isIgnoredInspectorNode(row)).toBe(true);
		expect(resolveInspectableTarget(btn)).toBeNull();
	});

	test("walks out of SVG geometry to hosting button and generates friendly targets & all 4 scopes", () => {
		const main = document.createElement("main");
		main.id = "main";
		main.setAttribute("data-test-page-name", "album");

		const header = document.createElement("div");
		header.setAttribute("data-test", "playlist-header-container");

		const playBtn = document.createElement("button");
		playBtn.setAttribute("data-test", "play-all");
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
		svg.appendChild(path);
		playBtn.appendChild(svg);
		header.appendChild(playBtn);
		main.appendChild(header);
		document.body.appendChild(main);

		const resolved = resolveInspectableTarget(path);
		expect(resolved).toBe(playBtn);

		const targets = generateElementTargets(playBtn);
		expect(targets.label).toBe("Play All Button");
		expect(targets.archetype).toBe("button");
		expect(targets.route).toBe("album");
		expect(targets.selectors.all).toBe('[data-test="play-all"]');
		expect(targets.selectors.section).toBe('[data-test="playlist-header-container"] [data-test="play-all"]');
		expect(targets.selectors.route).toBe('#main[data-test-page-name="album"] [data-test="play-all"]');
		expect(targets.breadcrumbs.length).toBeGreaterThanOrEqual(2);
	});

	test("unifies TIDAL dual tracklist rows and detects pseudoSurface on footerPlayer", () => {
		const row = document.createElement("tr");
		row.setAttribute("data-test", "new-media-table-row");
		const footer = document.createElement("div");
		footer.id = "footerPlayer";
		footer.style.backgroundColor = "rgba(18, 20, 26, 0.8)";
		footer.style.color = "rgb(255, 255, 255)";
		footer.style.padding = "8px 16px";
		document.body.append(row, footer);

		const rowTargets = generateElementTargets(row);
		expect(rowTargets.label).toBe("Tracklist Row");
		expect(rowTargets.selectors.all).toContain("tracklist-row");
		expect(rowTargets.selectors.all).toContain("new-media-table-row");

		const footerTargets = generateElementTargets(footer);
		expect(footerTargets.pseudoSurface).toBe("after");
		const baseline = readComputedStyleBaseline(footer);
		expect(baseline.textColor).toBe("#ffffff");
		expect(baseline.padding).toEqual([8, 16, 8, 16]);
	});
});
