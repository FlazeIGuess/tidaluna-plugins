import { clonePlain, sanitizeCustomBlock, sanitizeElementRule, sanitizeThemeDocument, type ElementRule, type ThemeDocument } from "../schema";
import type { ThemePatch } from "./patchSchema";

export interface TokenDiffEntry {
	key: string;
	before: unknown;
	after: unknown;
}

export interface RuleDiffEntry {
	op: "added" | "modified" | "removed";
	id: string;
	label: string;
	selector?: string;
}

export interface ThemePatchDiff {
	tokenChanges: TokenDiffEntry[];
	ruleChanges: RuleDiffEntry[];
	blockChanges: Array<{ op: "added" | "modified" | "removed"; id: string; name: string }>;
	rawCssChanged: boolean;
}

/** Purely applies a validated ThemePatch onto a cloned ThemeDocument. */
export const applyThemePatch = (baseDoc: ThemeDocument, patch: ThemePatch): ThemeDocument => {
	const next = clonePlain(baseDoc);
	next.readOnly = false;
	next.updatedAt = new Date().toISOString();

	if (patch.tokens) {
		next.appearance = { ...next.appearance, ...patch.tokens };
	}

	if (patch.elementRules) {
		for (const op of patch.elementRules) {
			if (op.op === "delete") {
				next.elementRules = next.elementRules.filter((r) => r.id !== op.id);
				continue;
			}
			const existingIdx = next.elementRules.findIndex((r) => r.id === op.id);
			const existing = existingIdx >= 0 ? next.elementRules[existingIdx] : undefined;
			const stateKey = op.state ?? "rest";
			const mergedRule: ElementRule | undefined = sanitizeElementRule({
				id: op.id,
				label: op.label ?? existing?.label ?? op.id,
				selector: op.selector ?? existing?.selector,
				scope: op.scope ?? existing?.scope ?? "all",
				route: op.route ?? existing?.route,
				pseudoSurface: op.pseudoSurface ?? existing?.pseudoSurface,
				enabled: op.enabled ?? existing?.enabled ?? true,
				states: {
					...(existing?.states ?? {}),
					[stateKey]: { ...(existing?.states[stateKey] ?? {}), ...(op.style ?? {}) },
				},
			});
			if (!mergedRule) continue;
			if (existingIdx >= 0) next.elementRules[existingIdx] = mergedRule;
			else next.elementRules.push(mergedRule);
		}
	}

	if (patch.customBlocks) {
		for (const op of patch.customBlocks) {
			if (op.op === "delete") {
				next.customBlocks = next.customBlocks.filter((b) => b.id !== op.id);
				continue;
			}
			const existingIdx = next.customBlocks.findIndex((b) => b.id === op.id);
			const existing = existingIdx >= 0 ? next.customBlocks[existingIdx] : undefined;
			const mergedBlock = sanitizeCustomBlock({
				id: op.id,
				name: op.name ?? existing?.name ?? op.id,
				kind: op.kind ?? existing?.kind ?? "badge",
				enabled: op.enabled ?? existing?.enabled ?? true,
				mountSelector: op.mountSelector ?? existing?.mountSelector,
				position: op.position ?? existing?.position ?? "append",
				props: { ...(existing?.props ?? {}), ...(op.props ?? {}) },
				style: { ...(existing?.style ?? {}), ...(op.style ?? {}) },
			});
			if (!mergedBlock) continue;
			if (existingIdx >= 0) next.customBlocks[existingIdx] = mergedBlock;
			else next.customBlocks.push(mergedBlock);
		}
	}

	if (patch.rawCss && patch.rawCss.mode !== "none") {
		if (patch.rawCss.mode === "replace") {
			next.rawCss = patch.rawCss.css;
			next.rawCssEnabled = patch.rawCss.css.trim().length > 0;
		} else if (patch.rawCss.mode === "append" && patch.rawCss.css.trim()) {
			next.rawCss = next.rawCss.trim() ? `${next.rawCss.trim()}\n\n${patch.rawCss.css}` : patch.rawCss.css;
			next.rawCssEnabled = true;
		}
	}

	return sanitizeThemeDocument(next, next.id);
};

export const computeThemePatchDiff = (before: ThemeDocument, after: ThemeDocument): ThemePatchDiff => {
	const tokenChanges: TokenDiffEntry[] = [];
	const aBefore = before.appearance as unknown as Record<string, unknown>;
	const aAfter = after.appearance as unknown as Record<string, unknown>;
	for (const key of Object.keys(aAfter)) {
		if (key === "presetId" || key === "version") continue;
		if (aBefore[key] !== aAfter[key]) {
			tokenChanges.push({ key, before: aBefore[key], after: aAfter[key] });
		}
	}

	const ruleChanges: RuleDiffEntry[] = [];
	const beforeRules = new Map(before.elementRules.map((r) => [r.id, r]));
	const afterRules = new Map(after.elementRules.map((r) => [r.id, r]));
	for (const [id, r] of afterRules) {
		const prev = beforeRules.get(id);
		if (!prev) ruleChanges.push({ op: "added", id, label: r.label, selector: r.selector });
		else if (JSON.stringify(prev) !== JSON.stringify(r)) ruleChanges.push({ op: "modified", id, label: r.label, selector: r.selector });
	}
	for (const [id, r] of beforeRules) {
		if (!afterRules.has(id)) ruleChanges.push({ op: "removed", id, label: r.label, selector: r.selector });
	}

	const blockChanges: ThemePatchDiff["blockChanges"] = [];
	const beforeBlocks = new Map(before.customBlocks.map((b) => [b.id, b]));
	const afterBlocks = new Map(after.customBlocks.map((b) => [b.id, b]));
	for (const [id, b] of afterBlocks) {
		const prev = beforeBlocks.get(id);
		if (!prev) blockChanges.push({ op: "added", id, name: b.name });
		else if (JSON.stringify(prev) !== JSON.stringify(b)) blockChanges.push({ op: "modified", id, name: b.name });
	}
	for (const [id, b] of beforeBlocks) {
		if (!afterBlocks.has(id)) blockChanges.push({ op: "removed", id, name: b.name });
	}

	const rawCssChanged = before.rawCss !== after.rawCss || before.rawCssEnabled !== after.rawCssEnabled;

	return { tokenChanges, ruleChanges, blockChanges, rawCssChanged };
};
