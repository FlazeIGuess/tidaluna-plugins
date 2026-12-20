import type { AppearanceConfig } from "../../appearance/schema";
import type { CustomBlock, ElementRule, ElementRuleState, ElementStylePatch } from "../schema";

export interface ThemePatchRuleOp {
	op: "upsert" | "delete";
	id: string;
	label?: string;
	selector?: string;
	scope?: ElementRule["scope"];
	route?: string;
	pseudoSurface?: "after" | "before";
	enabled?: boolean;
	state?: ElementRuleState;
	style?: ElementStylePatch;
}

export interface ThemePatchBlockOp {
	op: "upsert" | "delete";
	id: string;
	name?: string;
	kind?: CustomBlock["kind"];
	enabled?: boolean;
	mountSelector?: string;
	position?: CustomBlock["position"];
	props?: CustomBlock["props"];
	style?: CustomBlock["style"];
}

export interface ThemePatch {
	schemaVersion: 1;
	explanation: string;
	tokens?: Partial<Omit<AppearanceConfig, "version" | "customCss" | "customCssEnabled">>;
	elementRules?: ThemePatchRuleOp[];
	customBlocks?: ThemePatchBlockOp[];
	rawCss?: {
		mode: "none" | "append" | "replace";
		css: string;
	};
}

export const THEME_PATCH_JSON_SCHEMA: Record<string, unknown> = {
	type: "object",
	required: ["schemaVersion", "explanation"],
	additionalProperties: false,
	properties: {
		schemaVersion: { type: "number", enum: [1] },
		explanation: { type: "string" },
		tokens: {
			type: "object",
			properties: {
				canvasColor: { type: "string" },
				accentColor: { type: "string" },
				surfaceColor: { type: "string" },
				surfaceRaisedColor: { type: "string" },
				surfaceHoverColor: { type: "string" },
				textColor: { type: "string" },
				blurPx: { type: "number" },
				glassOpacity: { type: "number" },
				radiusScale: { type: "number" },
				density: { type: "string", enum: ["compact", "comfortable", "spacious"] },
				fontScale: { type: "number" },
				fontFamily: { type: "string", enum: ["tidal", "system", "inter", "mono", "custom"] },
				customFontFamily: { type: "string" },
				sidebarWidth: { type: "number" },
				coverArtStyle: { type: "string", enum: ["rounded", "square", "vinyl"] },
				ambientBackdrop: { type: "boolean" },
				ambientOpacity: { type: "number" },
				ambientBlurPx: { type: "number" },
				dynamicCoverAccent: { type: "boolean" },
				hideColoredBackgrounds: { type: "boolean" },
				hideSettingsGradient: { type: "boolean" },
				transparentTitlebar: { type: "boolean" },
				hideUpgradeBanner: { type: "boolean" },
				hideFeed: { type: "boolean" },
				hideExplore: { type: "boolean" },
				hideUploads: { type: "boolean" },
				hidePodcasts: { type: "boolean" },
				hideTrackListThumbnails: { type: "boolean" },
				compactPlayerBar: { type: "boolean" },
				zenMode: { type: "boolean" },
				reducedMotion: { type: "boolean" },
			},
		},
		elementRules: {
			type: "array",
			items: {
				type: "object",
				required: ["op", "id"],
				properties: {
					op: { type: "string", enum: ["upsert", "delete"] },
					id: { type: "string" },
					label: { type: "string" },
					selector: { type: "string" },
					scope: { type: "string", enum: ["all", "section", "route", "exact"] },
					route: { type: "string" },
					pseudoSurface: { type: "string", enum: ["after", "before"] },
					enabled: { type: "boolean" },
					state: { type: "string", enum: ["rest", "hover", "active", "playing"] },
					style: { type: "object" },
				},
			},
		},
		customBlocks: {
			type: "array",
			items: {
				type: "object",
				required: ["op", "id"],
				properties: {
					op: { type: "string", enum: ["upsert", "delete"] },
					id: { type: "string" },
					name: { type: "string" },
					kind: { type: "string", enum: ["banner", "badge", "spacer", "clock", "now-playing-pill", "divider", "text"] },
					enabled: { type: "boolean" },
					mountSelector: { type: "string" },
					position: { type: "string", enum: ["prepend", "append", "before", "after"] },
					props: { type: "object" },
					style: { type: "object" },
				},
			},
		},
		rawCss: {
			type: "object",
			properties: {
				mode: { type: "string", enum: ["none", "append", "replace"] },
				css: { type: "string" },
			},
		},
	},
};
