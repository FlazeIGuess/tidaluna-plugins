import type { InspectedElementInfo } from "../runtime";
import type { ThemeDocument } from "../schema";

export interface DesignContextPayload {
	activeTokens: Record<string, unknown>;
	existingElementRules: Array<{ id: string; label: string; selector: string; enabled: boolean }>;
	existingCustomBlocks: Array<{ id: string; name: string; kind: string; mountSelector: string }>;
	inspectedElement?: {
		label: string;
		archetype: string;
		selector: string;
		sectionSelector: string;
		routeSelector: string;
		pseudoSurface?: "after" | "before";
		baseline?: Record<string, unknown>;
	};
	userInstruction: string;
}

const SYSTEM_PROMPT = `You are OpenLuna Theme Studio's UI designer for TIDAL Desktop 2.48.
Return ONLY valid JSON matching schemaVersion=1 (ThemePatch):
{
  "schemaVersion": 1,
  "explanation": "<short summary in the user's language>",
  "tokens": { ...optional global AppearanceConfig fields... },
  "elementRules": [ { "op": "upsert"|"delete", "id": "<slug>", "label": "<name>", "selector": "<css>", "scope": "all"|"section"|"route"|"exact", "pseudoSurface": "after"|"before" (optional), "state": "rest"|"hover"|"active"|"playing", "style": { backgroundType, backgroundColor, backgroundAlpha, gradientTo, gradientAngle, textColor, backdropBlurPx, backdropSaturatePct, borderRadius, borderWidthPx, borderColor, borderAlpha, padding, shadowBlur, shadowColor, shadowAlpha, opacity, hidden, transitionMs, translateYPx, badgeText } } ],
  "customBlocks": [ { "op": "upsert"|"delete", "id": "<slug>", "name": "<name>", "kind": "badge"|"banner"|"clock"|"now-playing-pill"|"divider"|"spacer"|"text", "mountSelector": "aside#sidebar"|"#main"|"#footerPlayer", "position": "prepend"|"append"|"before"|"after", "props": { "text": "...", "subtext": "...", "align": "left"|"center"|"right" }, "style": { "color": "#...", "backgroundColor": "#...", "borderColor": "#...", "borderRadiusPx": 10, "fontSizePx": 12 } } ],
  "rawCss": { "mode": "none"|"append"|"replace", "css": "" }
}
Verified TIDAL 2.48 selectors:
- Sidebar: [class*="_sidebarWrapper_"], aside#sidebar
- Footer Player (glass surface is ::after!): #footerPlayer (use pseudoSurface: "after")
- Top Header (scrim is ::before!): #mainHeader (use pseudoSurface: "before")
- Tracklist rows: [data-test="tracklist-row"], [data-test="new-media-table-row"]
- Main content: #main:not(:has([data-luna-settings-root]))
Rules:
1. Prefer "tokens" for palette/glass/layout changes and "elementRules" for targeted areas. Use "rawCss" only for pseudo/animation effects when tokens + elementRules cannot express it.
2. NEVER target [data-luna-settings-root] (Luna Settings), #openluna-studio-dock-host, or use @import / external tracking url() / </style>.
3. Output clean 6-digit #rrggbb hex colors in token/style color fields.`;

/** Builds a compact, PII-free design request containing zero track titles, playlists, or user info. */
export const buildDesignPrompt = (
	doc: ThemeDocument,
	inspected: InspectedElementInfo | undefined,
	instruction: string,
): { systemPrompt: string; userMessage: string } => {
	const { customCss: _ignoredCss, customCssEnabled: _ignoredEnabled, version: _ignoredVer, ...tokens } = doc.appearance;
	const payload: DesignContextPayload = {
		activeTokens: tokens,
		existingElementRules: doc.elementRules.map((r) => ({
			id: r.id,
			label: r.label,
			selector: r.selector,
			enabled: r.enabled,
		})),
		existingCustomBlocks: doc.customBlocks.map((b) => ({
			id: b.id,
			name: b.name,
			kind: b.kind,
			mountSelector: b.mountSelector,
		})),
		inspectedElement: inspected
			? {
					label: inspected.label,
					archetype: inspected.archetype,
					selector: inspected.selectors.all,
					sectionSelector: inspected.selectors.section,
					routeSelector: inspected.selectors.route,
					pseudoSurface: inspected.pseudoSurface,
					baseline: inspected.baseline as Record<string, unknown> | undefined,
				}
			: undefined,
		userInstruction: instruction.trim().slice(0, 1500),
	};

	return {
		systemPrompt: SYSTEM_PROMPT,
		userMessage: JSON.stringify(payload),
	};
};
