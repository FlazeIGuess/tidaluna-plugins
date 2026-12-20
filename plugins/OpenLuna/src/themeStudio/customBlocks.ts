import { isIgnoredInspectorNode } from "./selectorUtils";
import type { CustomBlock, CustomBlockKind, CustomBlockMountPosition } from "./schema";

export const BLOCK_ATTR = "data-openluna-block-id";

export interface CustomBlockAnchorOption {
	id: string;
	label: string;
	selector: string;
	defaultPosition: CustomBlockMountPosition;
}

export const CUSTOM_BLOCK_ANCHORS: CustomBlockAnchorOption[] = [
	{ id: "sidebar-top", label: "Sidebar Top", selector: "aside#sidebar", defaultPosition: "prepend" },
	{ id: "sidebar-bottom", label: "Sidebar Bottom", selector: "aside#sidebar", defaultPosition: "append" },
	{ id: "main-top", label: "Main Page Top", selector: "#main", defaultPosition: "prepend" },
	{ id: "player-bar", label: "Footer Player Bar", selector: "#footerPlayer", defaultPosition: "prepend" },
];

export interface CustomBlockTemplate {
	kind: CustomBlockKind;
	label: string;
	description: string;
	defaults: Omit<CustomBlock, "id">;
}

export const CUSTOM_BLOCK_TEMPLATES: CustomBlockTemplate[] = [
	{
		kind: "badge",
		label: "Status Badge",
		description: "Compact pill tag in the sidebar or header",
		defaults: {
			name: "OpenLuna Badge",
			kind: "badge",
			enabled: true,
			mountSelector: "aside#sidebar",
			position: "prepend",
			props: { text: "STUDIO", align: "left" },
			style: { color: "#000000", backgroundColor: "#33ffee", borderRadiusPx: 999, paddingX: 10, paddingY: 4, fontSizePx: 11, opacity: 1 },
		},
	},
	{
		kind: "banner",
		label: "Info Banner",
		description: "Glass banner strip at top of TIDAL pages",
		defaults: {
			name: "Custom Banner",
			kind: "banner",
			enabled: true,
			mountSelector: "#main",
			position: "prepend",
			props: { text: "Hi-Res Session", subtext: "Custom OpenLuna Workspace", align: "left" },
			style: { color: "#ffffff", backgroundColor: "#18181b", borderColor: "#33ffee", borderRadiusPx: 10, paddingX: 14, paddingY: 10, fontSizePx: 13, opacity: 0.95 },
		},
	},
	{
		kind: "clock",
		label: "Live Clock",
		description: "Minimal digital clock widget",
		defaults: {
			name: "Clock",
			kind: "clock",
			enabled: true,
			mountSelector: "aside#sidebar",
			position: "append",
			props: { align: "center" },
			style: { color: "#afafb6", backgroundColor: "#18181b", borderRadiusPx: 8, paddingX: 10, paddingY: 6, fontSizePx: 12, opacity: 0.9 },
		},
	},
	{
		kind: "now-playing-pill",
		label: "Listening Pill",
		description: "Highlighted pill showing live playback state",
		defaults: {
			name: "Session Pill",
			kind: "now-playing-pill",
			enabled: true,
			mountSelector: "aside#sidebar",
			position: "prepend",
			props: { text: "Lossless Mode", align: "left" },
			style: { color: "#33ffee", backgroundColor: "#141418", borderColor: "#33ffee", borderRadiusPx: 999, paddingX: 12, paddingY: 5, fontSizePx: 11, opacity: 1 },
		},
	},
	{
		kind: "text",
		label: "Text Note",
		description: "Clean text label or optional external link",
		defaults: {
			name: "Text Note",
			kind: "text",
			enabled: true,
			mountSelector: "aside#sidebar",
			position: "append",
			props: { text: "OpenLuna Theme", align: "left" },
			style: { color: "#afafb6", paddingX: 12, paddingY: 4, fontSizePx: 12, opacity: 0.85 },
		},
	},
	{
		kind: "divider",
		label: "Accent Divider",
		description: "Thin horizontal hairline separator",
		defaults: {
			name: "Divider",
			kind: "divider",
			enabled: true,
			mountSelector: "aside#sidebar",
			position: "append",
			props: { align: "center" },
			style: { backgroundColor: "#33ffee", opacity: 0.35, paddingY: 4 },
		},
	},
	{
		kind: "spacer",
		label: "Spacer",
		description: "Vertical breathing space between elements",
		defaults: {
			name: "Spacer",
			kind: "spacer",
			enabled: true,
			mountSelector: "aside#sidebar",
			position: "append",
			props: { heightPx: 20 },
			style: {},
		},
	},
];

const formatClock = (): string => {
	const d = new Date();
	return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const populateBlockElement = (el: HTMLElement, block: CustomBlock): void => {
	el.setAttribute(BLOCK_ATTR, block.id);
	el.setAttribute("data-openluna-block-kind", block.kind);

	// Reset content cleanly via DOM APIs (never innerHTML)
	while (el.firstChild) el.removeChild(el.firstChild);

	const s = block.style;
	const p = block.props;
	const padX = s.paddingX ?? (block.kind === "badge" || block.kind === "now-playing-pill" ? 10 : 12);
	const padY = s.paddingY ?? (block.kind === "badge" || block.kind === "now-playing-pill" ? 4 : 8);

	el.style.cssText = "";
	el.style.boxSizing = "border-box";
	el.style.display = block.kind === "badge" || block.kind === "now-playing-pill" ? "inline-flex" : "flex";
	el.style.flexDirection = block.kind === "banner" ? "column" : "row";
	el.style.alignItems = p.align === "center" ? "center" : p.align === "right" ? "flex-end" : "flex-start";
	el.style.justifyContent = p.align === "center" ? "center" : p.align === "right" ? "flex-end" : "flex-start";
	el.style.gap = "4px";
	el.style.opacity = String(s.opacity ?? 1);
	el.style.margin = "6px 10px";
	el.style.position = "relative";
	el.style.zIndex = "2";

	if (block.kind === "spacer") {
		el.style.height = `${p.heightPx ?? 20}px`;
		el.style.width = "100%";
		return;
	}

	if (block.kind === "divider") {
		el.style.height = "1px";
		el.style.width = "calc(100% - 20px)";
		el.style.backgroundColor = s.backgroundColor ?? "rgba(255,255,255,0.16)";
		el.style.margin = `${padY}px 10px`;
		return;
	}

	el.style.color = s.color ?? "#ffffff";
	if (s.backgroundColor) el.style.backgroundColor = s.backgroundColor;
	if (s.borderColor) el.style.border = `1px solid ${s.borderColor}`;
	if (s.borderRadiusPx !== undefined) el.style.borderRadius = `${s.borderRadiusPx}px`;
	el.style.padding = `${padY}px ${padX}px`;
	el.style.fontSize = `${s.fontSizePx ?? 12}px`;
	el.style.fontWeight = block.kind === "badge" || block.kind === "now-playing-pill" ? "600" : "500";
	el.style.lineHeight = "1.35";

	const primaryText = block.kind === "clock" ? formatClock() : p.text ?? block.name;

	if (p.href) {
		const link = el.ownerDocument.createElement("a");
		link.href = p.href;
		link.target = "_blank";
		link.rel = "noopener noreferrer";
		link.textContent = primaryText;
		link.style.color = "inherit";
		link.style.textDecoration = "underline";
		el.appendChild(link);
	} else {
		const title = el.ownerDocument.createElement("span");
		title.textContent = primaryText;
		el.appendChild(title);
	}

	if (p.subtext && block.kind === "banner") {
		const sub = el.ownerDocument.createElement("span");
		sub.textContent = p.subtext;
		sub.style.fontSize = "11px";
		sub.style.opacity = "0.75";
		el.appendChild(sub);
	}
};

const placeBlockElement = (anchor: Element, el: HTMLElement, position: CustomBlockMountPosition): void => {
	if (position === "prepend") {
		if (anchor.firstChild !== el) anchor.prepend(el);
	} else if (position === "append") {
		if (anchor.lastChild !== el) anchor.append(el);
	} else if (position === "before") {
		if (anchor.previousElementSibling !== el) anchor.before(el);
	} else {
		if (anchor.nextElementSibling !== el) anchor.after(el);
	}
};

/**
 * Declaratively reconciles `CustomBlock[]` into TIDAL's live DOM (`document`).
 * Never executes HTML or scripts, never mounts inside OpenLuna Settings or Dock.
 */
export const reconcileCustomBlocks = (blocks: CustomBlock[], doc: Document = document): void => {
	const enabledBlocks = blocks.filter((b) => b.enabled);
	const activeIds = new Set(enabledBlocks.map((b) => b.id));

	// Remove blocks no longer present or disabled
	for (const existing of [...doc.querySelectorAll<HTMLElement>(`[${BLOCK_ATTR}]`)]) {
		const id = existing.getAttribute(BLOCK_ATTR);
		if (!id || !activeIds.has(id)) existing.remove();
	}

	for (const block of enabledBlocks) {
		let anchor: Element | null = null;
		try {
			anchor = doc.querySelector(block.mountSelector);
		} catch {
			anchor = null;
		}
		if (!anchor || isIgnoredInspectorNode(anchor)) continue;

		const existing = doc.querySelector<HTMLElement>(`[${BLOCK_ATTR}=${JSON.stringify(block.id)}]`);
		const el = existing ?? doc.createElement("div");
		populateBlockElement(el, block);
		placeBlockElement(anchor, el, block.position);
	}
};

export const cleanupCustomBlocks = (doc: Document = document): void => {
	for (const el of [...doc.querySelectorAll(`[${BLOCK_ATTR}]`)]) {
		el.remove();
	}
};
