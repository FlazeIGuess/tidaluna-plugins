import { DEFAULT_APPEARANCE, sanitizeAppearanceConfig } from "../../appearance/schema";
import { sanitizeRawCssText } from "../cssParser";
import { sanitizeCustomBlock, sanitizeSelector, sanitizeStylePatch, type CustomBlock, type ElementRule } from "../schema";
import type { ThemePatch, ThemePatchBlockOp, ThemePatchRuleOp } from "./patchSchema";

export interface ValidatedThemePatchResult {
	ok: boolean;
	patch?: ThemePatch;
	warnings: string[];
	errors: string[];
}

const MAX_RULES_PER_PATCH = 24;
const MAX_BLOCKS_PER_PATCH = 12;
const MAX_RAW_CSS = 16_384;
const EDITOR_TARGET_RE = /#luna-page-LunaSettings|\[data-luna-settings-root\]|#openluna-studio-dock/i;
const EDITOR_TARGET_GLOBAL_RE = /#luna-page-LunaSettings|\[data-luna-settings-root\]|#openluna-studio-dock[a-z-]*/gi;

const parseRawInput = (raw: unknown): unknown => {
	if (typeof raw !== "string") return raw;
	const trimmed = raw.trim();
	try {
		return JSON.parse(trimmed);
	} catch {
		const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
		if (fence) return JSON.parse(fence[1].trim());
		const start = trimmed.indexOf("{");
		const end = trimmed.lastIndexOf("}");
		if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
		throw new Error("Response was not valid JSON");
	}
};

const sanitizeAiRawCss = (raw: string, warnings: string[]): string => {
	let css = sanitizeRawCssText(raw.slice(0, MAX_RAW_CSS));
	if (/@import\b/i.test(css)) {
		css = css.replace(/@import[^;]*;?/gi, "/* blocked-ai-import */");
		warnings.push("Blocked @import inside AI-generated CSS");
	}
	if (/url\(\s*['"]?\s*(?:https?:|data:|javascript:)/i.test(css)) {
		css = css.replace(/url\([^)]*\)/gi, "none");
		warnings.push("Blocked external/data url() inside AI-generated CSS");
	}
	if (EDITOR_TARGET_RE.test(css)) {
		css = css.replace(EDITOR_TARGET_GLOBAL_RE, ".blocked-editor-target");
		warnings.push("Blocked AI selector targeting Luna Settings/Dock");
	}
	return css.trim();
};

export const validateThemePatch = (rawInput: unknown): ValidatedThemePatchResult => {
	const warnings: string[] = [];
	const errors: string[] = [];

	let parsed: unknown;
	try {
		parsed = parseRawInput(rawInput);
	} catch (err) {
		return { ok: false, warnings, errors: [(err as Error).message] };
	}

	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		return { ok: false, warnings, errors: ["AI output must be a ThemePatch JSON object"] };
	}

	const obj = parsed as Record<string, unknown>;
	const explanation =
		typeof obj.explanation === "string" && obj.explanation.trim()
			? obj.explanation.trim().slice(0, 400)
			: "Applied AI theme updates.";

	let tokens: ThemePatch["tokens"] | undefined;
	if (obj.tokens && typeof obj.tokens === "object" && !Array.isArray(obj.tokens)) {
		const rawTokens = obj.tokens as Record<string, unknown>;
		const cleanFull = sanitizeAppearanceConfig({ ...DEFAULT_APPEARANCE, ...rawTokens });
		const picked: Record<string, unknown> = {};
		for (const key of Object.keys(rawTokens)) {
			if (key === "customCss" || key === "customCssEnabled" || key === "version") continue;
			if (key in DEFAULT_APPEARANCE) {
				picked[key] = cleanFull[key as keyof typeof cleanFull];
			} else {
				warnings.push(`Ignored unknown token "${key}"`);
			}
		}
		if (Object.keys(picked).length > 0) {
			tokens = picked as ThemePatch["tokens"];
		}
	}

	const elementRules: ThemePatchRuleOp[] = [];
	if (Array.isArray(obj.elementRules)) {
		for (const rawOp of obj.elementRules.slice(0, MAX_RULES_PER_PATCH)) {
			if (!rawOp || typeof rawOp !== "object") continue;
			const opObj = rawOp as Record<string, unknown>;
			const id = typeof opObj.id === "string" ? opObj.id.trim().slice(0, 64) : "";
			if (!id) continue;
			if (opObj.op === "delete") {
				elementRules.push({ op: "delete", id });
				continue;
			}
			let selector: string | undefined;
			if (opObj.selector !== undefined) {
				selector = sanitizeSelector(opObj.selector);
				if (!selector) {
					warnings.push(`Blocked unsafe selector for rule "${id}"`);
					continue;
				}
			}
			const style = sanitizeStylePatch(opObj.style, selector ?? "");
			const st = opObj.state;
			const state: ElementRule["states"] extends Partial<Record<infer S, unknown>> ? S : never =
				st === "hover" || st === "active" || st === "playing" ? st : "rest";
			elementRules.push({
				op: "upsert",
				id,
				label: typeof opObj.label === "string" ? opObj.label.trim().slice(0, 64) : undefined,
				selector,
				scope:
					opObj.scope === "all" || opObj.scope === "section" || opObj.scope === "route" || opObj.scope === "exact"
						? opObj.scope
						: undefined,
				route: typeof opObj.route === "string" ? opObj.route.trim().slice(0, 48) : undefined,
				pseudoSurface: opObj.pseudoSurface === "after" || opObj.pseudoSurface === "before" ? opObj.pseudoSurface : undefined,
				enabled: typeof opObj.enabled === "boolean" ? opObj.enabled : undefined,
				state,
				style,
			});
		}
	}

	const customBlocks: ThemePatchBlockOp[] = [];
	if (Array.isArray(obj.customBlocks)) {
		for (const rawOp of obj.customBlocks.slice(0, MAX_BLOCKS_PER_PATCH)) {
			if (!rawOp || typeof rawOp !== "object") continue;
			const opObj = rawOp as Record<string, unknown>;
			const id = typeof opObj.id === "string" ? opObj.id.trim().slice(0, 64) : "";
			if (!id) continue;
			if (opObj.op === "delete") {
				customBlocks.push({ op: "delete", id });
				continue;
			}
			let mountSelector: string | undefined;
			if (opObj.mountSelector !== undefined) {
				mountSelector = sanitizeSelector(opObj.mountSelector);
				if (!mountSelector) {
					warnings.push(`Blocked unsafe mountSelector for customBlock "${id}"`);
					continue;
				}
			}
			const clean: CustomBlock | undefined = sanitizeCustomBlock({
				id,
				name: opObj.name ?? id,
				kind: opObj.kind,
				enabled: opObj.enabled ?? true,
				mountSelector: mountSelector ?? "#sidebar",
				position: opObj.position,
				props: opObj.props,
				style: opObj.style,
			});
			if (!clean) {
				warnings.push(`Blocked invalid customBlock "${id}"`);
				continue;
			}
			customBlocks.push({
				op: "upsert",
				id: clean.id,
				name: typeof opObj.name === "string" ? clean.name : undefined,
				kind: opObj.kind !== undefined ? clean.kind : undefined,
				enabled: typeof opObj.enabled === "boolean" ? clean.enabled : undefined,
				mountSelector,
				position: opObj.position !== undefined ? clean.position : undefined,
				props: opObj.props && typeof opObj.props === "object" ? clean.props : undefined,
				style: opObj.style && typeof opObj.style === "object" ? clean.style : undefined,
			});
		}
	}

	let rawCss: ThemePatch["rawCss"] | undefined;
	if (obj.rawCss && typeof obj.rawCss === "object" && !Array.isArray(obj.rawCss)) {
		const rc = obj.rawCss as Record<string, unknown>;
		if ((rc.mode === "append" || rc.mode === "replace") && typeof rc.css === "string" && rc.css.trim()) {
			rawCss = { mode: rc.mode, css: sanitizeAiRawCss(rc.css, warnings) };
		}
	}

	return {
		ok: true,
		warnings,
		errors,
		patch: {
			schemaVersion: 1,
			explanation,
			tokens,
			elementRules: elementRules.length > 0 ? elementRules : undefined,
			customBlocks: customBlocks.length > 0 ? customBlocks : undefined,
			rawCss,
		},
	};
};
