import { parseCssColor } from "../appearance/colorUtils";
import { DOCK_HOST_ID, INSPECTOR_OVERLAY_ID, SETTINGS_ROOT } from "../editorScope";
import type { ElementRuleScope, ElementStylePatch } from "./schema";

export type ElementArchetype =
	| "surface-pseudo-after"
	| "surface-pseudo-before"
	| "row"
	| "card"
	| "button"
	| "media"
	| "text"
	| "overlay"
	| "container";

export const TIDAL_LANDMARK_IDS = new Set([
	"main",
	"mainHeader",
	"sidebar",
	"footerPlayer",
	"playbackControlBar",
	"progressBar",
	"nowPlaying",
	"playQueueSidebar",
	"track-list-header",
]);

interface FriendlyEntry {
	label: string;
	archetype: ElementArchetype;
	pseudoSurface?: "after" | "before";
}

const FRIENDLY_LABELS: Record<string, FriendlyEntry> = {
	footerPlayer: { label: "Footer Player Bar", archetype: "surface-pseudo-after", pseudoSurface: "after" },
	"footer-player": { label: "Footer Player Bar", archetype: "surface-pseudo-after", pseudoSurface: "after" },
	mainHeader: { label: "Top Header Bar", archetype: "surface-pseudo-before", pseudoSurface: "before" },
	"main-layout-header": { label: "Top Header Bar", archetype: "surface-pseudo-before", pseudoSurface: "before" },
	sidebar: { label: "Sidebar Navigation", archetype: "container" },
	"main-layout-sidebar-wrapper": { label: "Sidebar Wrapper", archetype: "container" },
	_sidebarWrapper_: { label: "Sidebar Wrapper", archetype: "container" },
	"tracklist-row": { label: "Tracklist Row", archetype: "row" },
	"new-media-table-row": { label: "Tracklist Row", archetype: "row" },
	"media-table": { label: "Tracklist Table", archetype: "container" },
	"play-button": { label: "Play Button", archetype: "button" },
	"play-all": { label: "Play All Button", archetype: "button" },
	"shuffle-all": { label: "Shuffle Button", archetype: "button" },
	"nmt-play-button": { label: "Track Play Button", archetype: "button" },
	"cover-art": { label: "Album Cover", archetype: "media" },
	"cell-cover": { label: "Card Cover Art", archetype: "media" },
	"album-image": { label: "Album Image", archetype: "media" },
	"now-playing-artwork": { label: "Now Playing Artwork", archetype: "media" },
	"nmt-row-cover-image": { label: "Track Cover Thumbnail", archetype: "media" },
	"nmt-row-title": { label: "Track Title", archetype: "text" },
	"table-row-title": { label: "Track Title", archetype: "text" },
	"content-title": { label: "Page Header Title", archetype: "text" },
	"artist-name": { label: "Artist Name", archetype: "text" },
	"now-playing-lyrics": { label: "Lyrics Panel", archetype: "container" },
	"lyrics-line": { label: "Lyrics Line", archetype: "text" },
	"playqueue-item": { label: "Play Queue Item", archetype: "row" },
	playQueueSidebar: { label: "Play Queue Sidebar", archetype: "container" },
	nowPlaying: { label: "Now Playing View", archetype: "container" },
	"new-now-playing": { label: "Now Playing View", archetype: "container" },
	contextmenu: { label: "Context Menu", archetype: "overlay" },
	"search-popover-popover": { label: "Search Popover", archetype: "overlay" },
	"progress-bar": { label: "Playback Progress Bar", archetype: "container" },
	progressBar: { label: "Playback Progress Bar", archetype: "container" },
	"playlist-header-container": { label: "Playlist Header", archetype: "container" },
	"artist-profile-header": { label: "Artist Profile Header", archetype: "container" },
};

const GENERIC_CLASS_STEMS = new Set(["_container_", "_wrapper_", "_inner_", "_content_", "_text_", "_row_", "_column_", "_box_"]);

/** Strips Vite (`_name_7hex`) and Market (`_name_5base36_line`) CSS Module hashes -> `_name_`. */
export const stripTidalModuleHash = (className: string): string | undefined => {
	const m = /^(_[a-zA-Z0-9-]+_)(?:[0-9a-f]{5,}|[a-z0-9]{4,}_\d+)$/i.exec(className.trim());
	return m ? m[1] : undefined;
};

/** Returns true if an element belongs to OpenLuna's own Dock, Inspector, or Luna Settings. */
export const isIgnoredInspectorNode = (el: Element | null): boolean => {
	if (!el) return true;
	if (el.id === DOCK_HOST_ID || el.id === INSPECTOR_OVERLAY_ID) return true;
	return el.closest(`#${DOCK_HOST_ID}, #${INSPECTOR_OVERLAY_ID}, ${SETTINGS_ROOT}`) !== null;
};

/** Walks out of inner SVG vector primitives (`path`, `circle`, etc.) to the meaningful UI element. */
export const resolveInspectableTarget = (el: Element | null): HTMLElement | null => {
	let curr: Element | null = el;
	while (curr && curr instanceof SVGElement && curr.tagName.toLowerCase() !== "svg") {
		curr = curr.parentElement;
	}
	if (curr && curr.tagName.toLowerCase() === "svg") {
		const host = curr.closest("button, a, [data-test]");
		if (host) curr = host;
	}
	return curr instanceof HTMLElement && !isIgnoredInspectorNode(curr) ? curr : null;
};

const normalizeDataTestSelector = (attr: string): string => {
	if (attr === "tracklist-row" || attr === "new-media-table-row") {
		return '[data-test="tracklist-row"], [data-test="new-media-table-row"]';
	}
	if (attr.startsWith("list-item-")) {
		return `[data-test=${JSON.stringify(attr)}]`;
	}
	if (/-\d+$/.test(attr) || /[0-9a-f]{8}-[0-9a-f]{4}/i.test(attr)) {
		const prefix = attr.replace(/(?:-[0-9a-f-]{6,}|-\d+)$/i, "-");
		return `[data-test^=${JSON.stringify(prefix)}]`;
	}
	return `[data-test=${JSON.stringify(attr)}]`;
};

const humanizeIdentifier = (raw: string): string =>
	raw
		.replace(/^_+|_+$/g, "")
		.replace(/[-_]+/g, " ")
		.replace(/([a-z])([A-Z])/g, "$1 $2")
		.replace(/\b\w/g, (c) => c.toUpperCase())
		.trim();

const inferTagArchetype = (el: HTMLElement): ElementArchetype => {
	const tag = el.tagName.toLowerCase();
	if (tag === "button" || el.getAttribute("role") === "button") return "button";
	if (tag === "img" || tag === "video") return "media";
	if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "p" || tag === "span" || tag === "a") return "text";
	return "container";
};

const buildPrimarySelectorForElement = (
	el: HTMLElement,
): { selector: string; friendly?: FriendlyEntry; semanticKey?: string } => {
	if (el.id && TIDAL_LANDMARK_IDS.has(el.id)) {
		return { selector: `#${el.id}`, friendly: FRIENDLY_LABELS[el.id], semanticKey: el.id };
	}

	const dt = el.getAttribute("data-test");
	if (dt) {
		return {
			selector: normalizeDataTestSelector(dt),
			friendly: FRIENDLY_LABELS[dt],
			semanticKey: dt,
		};
	}

	const prefixes: string[] = [];
	for (const cls of el.classList) {
		const stem = stripTidalModuleHash(cls);
		if (stem) prefixes.push(stem);
	}
	if (prefixes.length > 0) {
		const specific = prefixes.find((p) => !GENERIC_CLASS_STEMS.has(p)) ?? prefixes[0];
		return {
			selector: `[class*=${JSON.stringify(specific)}]`,
			friendly: FRIENDLY_LABELS[specific],
			semanticKey: specific,
		};
	}

	const role = el.getAttribute("role");
	if (role) return { selector: `${el.tagName.toLowerCase()}[role=${JSON.stringify(role)}]`, semanticKey: role };

	return { selector: el.tagName.toLowerCase(), semanticKey: el.tagName.toLowerCase() };
};

const buildNthChain = (el: HTMLElement): string => {
	const parts: string[] = [];
	let curr: HTMLElement | null = el;
	let depth = 0;

	while (curr && depth < 5) {
		if (curr.id && TIDAL_LANDMARK_IDS.has(curr.id)) {
			parts.unshift(`#${curr.id}`);
			break;
		}
		const dt = curr.getAttribute("data-test");
		if (dt && depth > 0) {
			parts.unshift(`[data-test=${JSON.stringify(dt)}]`);
			break;
		}
		const parent: HTMLElement | null = curr.parentElement;
		const tag = curr.tagName.toLowerCase();
		if (parent) {
			const sameTagSiblings = [...parent.children].filter((c) => c.tagName === curr!.tagName);
			if (sameTagSiblings.length > 1) {
				const idx = sameTagSiblings.indexOf(curr) + 1;
				parts.unshift(`${tag}:nth-of-type(${idx})`);
			} else {
				parts.unshift(tag);
			}
		} else {
			parts.unshift(tag);
		}
		curr = parent;
		depth++;
	}

	return parts.join(" > ");
};

const findNearestSectionAnchor = (el: HTMLElement): string | undefined => {
	let curr = el.parentElement;
	let steps = 0;
	while (curr && steps < 8) {
		if (curr.id && TIDAL_LANDMARK_IDS.has(curr.id)) return `#${curr.id}`;
		const dt = curr.getAttribute("data-test");
		if (dt && dt !== "main") return `[data-test=${JSON.stringify(dt)}]`;
		curr = curr.parentElement;
		steps++;
	}
	return undefined;
};

export interface GeneratedElementTargets {
	label: string;
	archetype: ElementArchetype;
	pseudoSurface?: "after" | "before";
	route: string;
	breadcrumbs: Array<{ label: string; selector: string }>;
	selectors: Record<ElementRuleScope, string>;
}

export const generateElementTargets = (el: HTMLElement): GeneratedElementTargets => {
	const primary = buildPrimarySelectorForElement(el);
	const friendly = primary.friendly;
	const label = friendly?.label ?? humanizeIdentifier(primary.semanticKey ?? el.tagName.toLowerCase()) ?? el.tagName;
	const archetype = friendly?.archetype ?? inferTagArchetype(el);

	const mainEl = document.getElementById("main");
	const route = mainEl?.getAttribute("data-test-page-name") ?? "";
	const sectionAnchor = findNearestSectionAnchor(el);

	const allSelector = primary.selector;
	const sectionSelector = sectionAnchor ? `${sectionAnchor} ${allSelector.split(",")[0].trim()}` : allSelector;
	const routeSelector = `#main[data-test-page-name=${JSON.stringify(route)}] ${allSelector.split(",")[0].trim()}`;

	let exactSelector = allSelector;
	const trackId = el.getAttribute("data-track-id");
	const href = el.getAttribute("href");
	if (trackId) exactSelector = `[data-track-id=${JSON.stringify(trackId)}]`;
	else if (href && href.startsWith("/")) exactSelector = `${el.tagName.toLowerCase()}[href=${JSON.stringify(href)}]`;
	else if (el.id && TIDAL_LANDMARK_IDS.has(el.id)) exactSelector = `#${el.id}`;
	else exactSelector = buildNthChain(el);

	const breadcrumbs: Array<{ label: string; selector: string }> = [];
	let walker: HTMLElement | null = el;
	let count = 0;
	while (walker && count < 5 && !isIgnoredInspectorNode(walker)) {
		if (walker.id === "wimp" || walker.tagName === "BODY" || walker.tagName === "HTML") break;
		const info = buildPrimarySelectorForElement(walker);
		const crumbLabel = info.friendly?.label ?? humanizeIdentifier(info.semanticKey ?? walker.tagName);
		breadcrumbs.unshift({ label: crumbLabel || walker.tagName.toLowerCase(), selector: info.selector });
		walker = walker.parentElement;
		count++;
	}

	return {
		label,
		archetype,
		pseudoSurface: friendly?.pseudoSurface,
		route,
		breadcrumbs,
		selectors: {
			all: allSelector,
			section: sectionSelector,
			route: routeSelector,
			exact: exactSelector,
		},
	};
};

const parsePx = (raw: string | undefined): number | undefined => {
	if (!raw) return undefined;
	const m = /^(-?\d+(?:\.\d+)?)px/.exec(raw.trim());
	return m ? Math.round(Number.parseFloat(m[1])) : undefined;
};

/** Reads computed CSS properties (including pseudo-surface ::after/::before) to pre-fill inspector sliders cleanly. */
export const readComputedStyleBaseline = (el: HTMLElement, pseudoSurface?: "after" | "before"): ElementStylePatch => {
	const cs = window.getComputedStyle(el);
	const surf = pseudoSurface ? window.getComputedStyle(el, `::${pseudoSurface}`) : cs;
	const baseline: ElementStylePatch = {};

	const bg = parseCssColor(surf.backgroundColor || cs.backgroundColor);
	if (bg) {
		baseline.backgroundColor = bg.hex;
		baseline.backgroundAlpha = bg.alpha;
	}
	const fg = parseCssColor(cs.color);
	if (fg) baseline.textColor = fg.hex;

	const bf = surf.backdropFilter || cs.backdropFilter;
	if (bf && bf !== "none") {
		const bMatch = /blur\(\s*(\d+(?:\.\d+)?)px\s*\)/.exec(bf);
		if (bMatch) baseline.backdropBlurPx = Math.round(Number.parseFloat(bMatch[1]));
		const sMatch = /saturate\(\s*(\d+(?:\.\d+)?)%\s*\)/.exec(bf);
		if (sMatch) baseline.backdropSaturatePct = Math.round(Number.parseFloat(sMatch[1]));
	}

	const fSize = parsePx(cs.fontSize);
	if (fSize !== undefined) baseline.fontSizePx = fSize;
	const fWeight = Number.parseInt(cs.fontWeight, 10);
	if (Number.isFinite(fWeight)) baseline.fontWeight = fWeight;

	const pt = parsePx(cs.paddingTop) ?? 0;
	const pr = parsePx(cs.paddingRight) ?? 0;
	const pb = parsePx(cs.paddingBottom) ?? 0;
	const pl = parsePx(cs.paddingLeft) ?? 0;
	baseline.padding = [pt, pr, pb, pl];

	const rad = parsePx(surf.borderTopLeftRadius || cs.borderTopLeftRadius);
	if (rad !== undefined) baseline.borderRadius = rad;

	const bw = parsePx(cs.borderTopWidth);
	if (bw !== undefined) baseline.borderWidthPx = bw;
	const bc = parseCssColor(cs.borderTopColor);
	if (bc) {
		baseline.borderColor = bc.hex;
		baseline.borderAlpha = bc.alpha;
	}

	const op = Number.parseFloat(cs.opacity);
	if (Number.isFinite(op)) baseline.opacity = Number(op.toFixed(2));

	return baseline;
};

export const countSelectorMatches = (selector: string): number => {
	try {
		return document.querySelectorAll(selector).length;
	} catch {
		return 0;
	}
};
