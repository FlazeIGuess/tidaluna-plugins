import { ftch, Messager, ReactiveStore } from "@luna/core";
import { StyleTag } from "@luna/lib";
import { store as obyStore } from "oby";

import { liveAppearanceRuntime, setAppearanceRuntimeListener, syncAmbientAndMedia } from "../appearance/liveMedia";
import { DEFAULT_APPEARANCE, type AppearanceConfig } from "../appearance/schema";
import { unloads } from "../index.safe";
import { compileThemeStudioCss } from "./compileCss";
import { syncCustomBlocks } from "./customBlocksSync";
import { createHistoryStack, createSnapshot, pushHistory, redoHistory, restoreSnapshot, undoHistory } from "./history";
import { parseAndAdaptLegacyCss } from "./legacyAdapter";
import {
	BUILTIN_THEMES,
	THEME_STUDIO_SCHEMA_VERSION,
	clonePlain,
	createDefaultLibrary,
	resolveThemeDocument,
	sanitizeCustomBlock,
	sanitizeElementRule,
	sanitizeThemeDocument,
	sanitizeThemeLibrary,
	type CustomBlock,
	type DockState,
	type ElementRule,
	type ElementStylePatch,
	type ThemeDocument,
	type ThemeStudioLibrary,
} from "./schema";
import { importThemeInput } from "./serialization";

const STUDIO_KEY = "studio";
const studioStore = ReactiveStore.getStore("@flazeiguess/openluna");
// The OpenLuna client keeps its Theme Studio in this store, in the same TIDAL profile
const OPENLUNA_CLIENT_STORE = "@luna/appearance";

/** The saved library, else on first start the one the OpenLuna client left behind, else an empty one */
const loadInitialLibrary = async (): Promise<ThemeStudioLibrary> => {
	const saved = await studioStore.get<unknown>(STUDIO_KEY);
	if (saved !== undefined) return sanitizeThemeLibrary(saved);
	// Opening a store creates its database, so only look for the client's store if it already exists
	const databases = await indexedDB.databases();
	if (!databases.some(({ name }) => name === OPENLUNA_CLIENT_STORE)) return createDefaultLibrary();
	const clientLibrary = await ReactiveStore.getStore(OPENLUNA_CLIENT_STORE).get<unknown>(STUDIO_KEY);
	return clientLibrary === undefined ? createDefaultLibrary() : sanitizeThemeLibrary(clientLibrary);
};

const initialLibrary = await loadInitialLibrary();
export const studioLibrary = await studioStore.getReactive<ThemeStudioLibrary>(STUDIO_KEY, clonePlain(initialLibrary));
// getReactive restores the save as stored: bring it to the sanitized form, which also fills fields added since it was saved
obyStore.reconcile(studioLibrary, initialLibrary);

export interface InspectedElementInfo {
	label: string;
	archetype: string;
	route: string;
	pseudoSurface?: "after" | "before";
	selectors: {
		all: string;
		section: string;
		route: string;
		exact: string;
	};
	breadcrumbs: Array<{ label: string; selector: string }>;
	matchCount: number;
	baseline?: ElementStylePatch;
}

/** The two halves of the Themer tab in Luna Settings */
export type ThemerSection = "themes" | "design";

export interface StudioRuntimeState {
	settingsSection: ThemerSection;
	pickMode: boolean;
	inspectedElement?: InspectedElementInfo;
	selectedRuleId?: string;
	previewDoc?: ThemeDocument;
	previewLabel?: string;
	bypassTheme: boolean;
	canUndo: boolean;
	canRedo: boolean;
	undoLabel?: string;
	redoLabel?: string;
	lastCompiledCss: string;
	lastDiagnosticsMessage?: string;
}

export const studioRuntime = obyStore<StudioRuntimeState>({
	settingsSection: "themes",
	pickMode: false,
	bypassTheme: false,
	canUndo: false,
	canRedo: false,
	lastCompiledCss: "",
});

const styleTag = new StyleTag("openluna-appearance", unloads);
const showCustomBlocks = syncCustomBlocks(unloads);
let historyStack = createHistoryStack(50, 400);

unloads.add(() => delete document.body.dataset.openlunaDockLayout);

export const getRenderTargetDocument = (): ThemeDocument =>
	studioRuntime.previewDoc ?? resolveThemeDocument(obyStore.unwrap(studioLibrary));

const syncHistoryFlags = () => {
	studioRuntime.canUndo = historyStack.past.length > 0;
	studioRuntime.canRedo = historyStack.future.length > 0;
	studioRuntime.undoLabel = historyStack.past[historyStack.past.length - 1]?.label;
	studioRuntime.redoLabel = historyStack.future[0]?.label;
};

const syncBodyDockDataset = (dock: DockState) => {
	if (dock.mode === "docked") {
		document.body.dataset.openlunaDockLayout = dock.layout;
	} else {
		delete document.body.dataset.openlunaDockLayout;
	}
};

export const renderThemeStudio = (): void => {
	const lib = obyStore.unwrap(studioLibrary);
	const effectiveDoc = getRenderTargetDocument();
	syncBodyDockDataset(lib.dockState);
	syncAmbientAndMedia(studioRuntime.bypassTheme ? DEFAULT_APPEARANCE : effectiveDoc.appearance);

	const css = compileThemeStudioCss(lib, obyStore.unwrap(liveAppearanceRuntime), {
		previewDoc: studioRuntime.previewDoc,
		bypassTheme: studioRuntime.bypassTheme,
	});
	styleTag.css = css || undefined;
	studioRuntime.lastCompiledCss = css;
	showCustomBlocks(studioRuntime.bypassTheme ? [] : effectiveDoc.customBlocks);
};

const ensureMutableActiveDoc = (reasonLabel: string): ThemeDocument => {
	const lib = obyStore.unwrap(studioLibrary);
	const current = resolveThemeDocument(lib);
	if (!current.readOnly && current.id in lib.themes) return clonePlain(current);

	const id = `custom-${current.id}-${Date.now().toString(36)}`;
	const now = new Date().toISOString();
	const forked: ThemeDocument = sanitizeThemeDocument(
		{
			...clonePlain(current),
			id,
			name: `${current.name} (Custom)`,
			readOnly: false,
			createdAt: now,
			updatedAt: now,
			source: { kind: "user" },
			appearance: { ...current.appearance, presetId: id },
		},
		id,
	);
	studioLibrary.themes[id] = forked;
	studioLibrary.activeThemeId = id;
	Messager.Info(`Created editable copy "${forked.name}" (${reasonLabel})`);
	return clonePlain(forked);
};

const commitDocumentEdit = (
	beforeDoc: ThemeDocument,
	nextDoc: ThemeDocument,
	label: string,
	options: { coalesceKey?: string } = {},
) => {
	historyStack = pushHistory(historyStack, beforeDoc, label, options);
	syncHistoryFlags();
	const stamped: ThemeDocument = {
		...sanitizeThemeDocument(nextDoc, nextDoc.id),
		readOnly: false,
		updatedAt: new Date().toISOString(),
	};
	studioLibrary.themes[stamped.id] = stamped;
	studioLibrary.activeThemeId = stamped.id;
	renderThemeStudio();
};

export const updateActiveAppearance = (patch: Partial<AppearanceConfig>, coalesceKey?: string): void => {
	const current = resolveThemeDocument(obyStore.unwrap(studioLibrary));
	const beforeDoc = current.readOnly ? ensureMutableActiveDoc("appearance edit") : clonePlain(current);
	const target = resolveThemeDocument(obyStore.unwrap(studioLibrary));
	const nextDoc: ThemeDocument = {
		...clonePlain(target),
		appearance: { ...target.appearance, ...patch },
	};
	commitDocumentEdit(beforeDoc, nextDoc, "Appearance update", { coalesceKey });
};

export const activateTheme = (themeId: string): void => {
	const lib = obyStore.unwrap(studioLibrary);
	if (!(themeId in lib.themes) && !(themeId in BUILTIN_THEMES)) return;
	studioLibrary.activeThemeId = themeId;
	studioRuntime.previewDoc = undefined;
	studioRuntime.previewLabel = undefined;
	renderThemeStudio();
};

export const createBlankTheme = (name = "New Custom Theme"): ThemeDocument => {
	const id = `theme-${Date.now().toString(36)}`;
	const now = new Date().toISOString();
	const doc = sanitizeThemeDocument(
		{
			schemaVersion: THEME_STUDIO_SCHEMA_VERSION,
			id,
			name,
			description: "Custom OpenLuna Theme Studio creation",
			readOnly: false,
			source: { kind: "user" },
			createdAt: now,
			updatedAt: now,
			appearance: { ...DEFAULT_APPEARANCE, presetId: id },
		},
		id,
	);
	studioLibrary.themes[id] = doc;
	studioLibrary.activeThemeId = id;
	renderThemeStudio();
	return doc;
};

export const forkTheme = (themeId: string): ThemeDocument => {
	const src = resolveThemeDocument(obyStore.unwrap(studioLibrary), themeId);
	const id = `copy-${src.id}-${Date.now().toString(36)}`;
	const now = new Date().toISOString();
	const copy = sanitizeThemeDocument(
		{
			...clonePlain(src),
			id,
			name: `${src.name} Copy`,
			readOnly: false,
			createdAt: now,
			updatedAt: now,
			source: { kind: "user" },
			appearance: { ...src.appearance, presetId: id },
		},
		id,
	);
	studioLibrary.themes[id] = copy;
	studioLibrary.activeThemeId = id;
	renderThemeStudio();
	return copy;
};

export const deleteTheme = (themeId: string): boolean => {
	if (themeId in BUILTIN_THEMES) return false;
	if (!(themeId in studioLibrary.themes)) return false;
	delete studioLibrary.themes[themeId];
	studioLibrary.enabledOverlayIds = studioLibrary.enabledOverlayIds.filter((id) => id !== themeId);
	if (studioLibrary.activeThemeId === themeId) {
		studioLibrary.activeThemeId = "tidal-default";
	}
	renderThemeStudio();
	return true;
};

export const toggleOverlayTheme = (themeId: string, enabled?: boolean): void => {
	if (!(themeId in studioLibrary.themes)) return;
	const exists = studioLibrary.enabledOverlayIds.includes(themeId);
	const nextState = enabled ?? !exists;
	if (nextState && !exists) {
		studioLibrary.enabledOverlayIds = [...studioLibrary.enabledOverlayIds, themeId];
	} else if (!nextState && exists) {
		studioLibrary.enabledOverlayIds = studioLibrary.enabledOverlayIds.filter((id) => id !== themeId);
	}
	renderThemeStudio();
};

export const registerImportedTheme = (doc: ThemeDocument, activate = true, diagnosticsSummary?: string): ThemeDocument => {
	const clean = sanitizeThemeDocument(doc, doc.id);
	studioLibrary.themes[clean.id] = clean;
	if (activate) studioLibrary.activeThemeId = clean.id;
	if (diagnosticsSummary) studioRuntime.lastDiagnosticsMessage = diagnosticsSummary;
	renderThemeStudio();
	return clean;
};

export const importFromRawInput = (raw: string, fileName?: string): ThemeDocument => {
	const res = importThemeInput(raw, { fileName, sourceType: fileName ? "file" : "paste" });
	const diag = res.diagnostics
		? `Imported "${res.theme.name}": ${res.diagnostics.extractedTokenKeys.length} tokens extracted, ${res.diagnostics.adaptedSelectorsCount} selectors adapted, ${res.diagnostics.preservedRuleCount} rules preserved`
		: `Imported "${res.theme.name}" (${res.format})`;
	return registerImportedTheme(res.theme, true, diag);
};

export const importFromUrl = async (url: string): Promise<ThemeDocument | false> => {
	const existing = Object.values(obyStore.unwrap(studioLibrary).themes).find(
		(t) => t.source.kind === "css-url" && t.source.url === url,
	);
	if (existing) return false;
	const text = await ftch.text(url);
	if (url.trim().toLowerCase().endsWith(".json")) {
		const res = importThemeInput(text, { url });
		return registerImportedTheme(res.theme, true, `Imported JSON theme "${res.theme.name}"`);
	}
	const { theme, diagnostics } = parseAndAdaptLegacyCss(text, { url, sourceType: "url" });
	const diag = `Imported "${theme.name}": ${diagnostics.extractedTokenKeys.length} tokens, ${diagnostics.adaptedSelectorsCount} selectors adapted for TIDAL 2.48`;
	return registerImportedTheme(theme, true, diag);
};

export const reloadUrlTheme = async (themeId: string): Promise<void> => {
	const existing = obyStore.unwrap(studioLibrary).themes[themeId];
	if (!existing || existing.source.kind !== "css-url" || !existing.source.url) return;
	const text = await ftch.text(existing.source.url);
	const { theme, diagnostics } = parseAndAdaptLegacyCss(text, {
		url: existing.source.url,
		sourceType: "url",
		id: themeId,
	});
	// Preserve user-added ElementRules & CustomBlocks across URL CSS refresh
	const merged: ThemeDocument = {
		...theme,
		elementRules: existing.elementRules,
		customBlocks: existing.customBlocks,
		snapshots: existing.snapshots,
		autoAdapt: existing.autoAdapt,
	};
	registerImportedTheme(
		merged,
		false,
		`Reloaded "${merged.name}" (${diagnostics.adaptedSelectorsCount} adapted selectors)`,
	);
};

export const updateActiveRawCss = (patch: Partial<Pick<ThemeDocument, "rawCss" | "rawCssEnabled" | "autoAdapt" | "name" | "description">>): void => {
	const beforeDoc = ensureMutableActiveDoc("CSS edit");
	const nextDoc: ThemeDocument = { ...clonePlain(beforeDoc), ...patch };
	commitDocumentEdit(beforeDoc, nextDoc, "Edit CSS / Metadata", { coalesceKey: patch.rawCss !== undefined ? "rawCss" : undefined });
};

export const upsertElementRule = (rule: ElementRule, coalesceKey?: string): void => {
	const clean = sanitizeElementRule(rule);
	if (!clean) return;
	const beforeDoc = ensureMutableActiveDoc(`style "${clean.label}"`);
	const idx = beforeDoc.elementRules.findIndex((r) => r.id === clean.id);
	const nextRules = [...beforeDoc.elementRules];
	if (idx >= 0) nextRules[idx] = clean;
	else nextRules.push(clean);
	commitDocumentEdit(beforeDoc, { ...beforeDoc, elementRules: nextRules }, `Style ${clean.label}`, { coalesceKey });
};

export const updateRuleStatePatch = (
	ruleId: string,
	state: "rest" | "hover" | "active" | "playing",
	patch: Partial<ElementStylePatch>,
	coalesceKey?: string,
): void => {
	const current = resolveThemeDocument(obyStore.unwrap(studioLibrary));
	const existing = current.elementRules.find((r) => r.id === ruleId);
	if (!existing) return;
	const mergedPatch = { ...(existing.states[state] ?? {}), ...patch };
	const nextRule: ElementRule = {
		...clonePlain(existing),
		states: { ...existing.states, [state]: mergedPatch },
	};
	upsertElementRule(nextRule, coalesceKey);
};

export const deleteElementRule = (ruleId: string): void => {
	const beforeDoc = ensureMutableActiveDoc("delete element rule");
	const nextRules = beforeDoc.elementRules.filter((r) => r.id !== ruleId);
	commitDocumentEdit(beforeDoc, { ...beforeDoc, elementRules: nextRules }, "Delete element rule");
	if (studioRuntime.selectedRuleId === ruleId) studioRuntime.selectedRuleId = undefined;
};

export const upsertCustomBlock = (block: CustomBlock, coalesceKey?: string): void => {
	const clean = sanitizeCustomBlock(block);
	if (!clean) return;
	const beforeDoc = ensureMutableActiveDoc(`block "${clean.name}"`);
	const idx = beforeDoc.customBlocks.findIndex((b) => b.id === clean.id);
	const nextBlocks = [...beforeDoc.customBlocks];
	if (idx >= 0) nextBlocks[idx] = clean;
	else nextBlocks.push(clean);
	commitDocumentEdit(beforeDoc, { ...beforeDoc, customBlocks: nextBlocks }, `Block ${clean.name}`, { coalesceKey });
};

export const deleteCustomBlock = (blockId: string): void => {
	const beforeDoc = ensureMutableActiveDoc("delete block");
	const nextBlocks = beforeDoc.customBlocks.filter((b) => b.id !== blockId);
	commitDocumentEdit(beforeDoc, { ...beforeDoc, customBlocks: nextBlocks }, "Delete custom block");
};

export const undoStudio = (): void => {
	const current = resolveThemeDocument(obyStore.unwrap(studioLibrary));
	const res = undoHistory(historyStack, current);
	if (!res.entryLabel) return;
	historyStack = res.stack;
	syncHistoryFlags();
	studioLibrary.themes[res.document.id] = res.document;
	studioLibrary.activeThemeId = res.document.id;
	renderThemeStudio();
};

export const redoStudio = (): void => {
	const current = resolveThemeDocument(obyStore.unwrap(studioLibrary));
	const res = redoHistory(historyStack, current);
	if (!res.entryLabel) return;
	historyStack = res.stack;
	syncHistoryFlags();
	studioLibrary.themes[res.document.id] = res.document;
	studioLibrary.activeThemeId = res.document.id;
	renderThemeStudio();
};

export const saveThemeSnapshot = (label: string): void => {
	const doc = ensureMutableActiveDoc("save snapshot");
	const nextDoc = createSnapshot(doc, label);
	studioLibrary.themes[nextDoc.id] = nextDoc;
	renderThemeStudio();
};

export const restoreThemeSnapshot = (snapshotId: string): void => {
	const doc = ensureMutableActiveDoc("restore snapshot");
	const restored = restoreSnapshot(doc, snapshotId);
	commitDocumentEdit(doc, restored, "Restore snapshot");
};

export const deleteThemeSnapshot = (snapshotId: string): void => {
	const doc = resolveThemeDocument(obyStore.unwrap(studioLibrary));
	if (doc.readOnly) return;
	studioLibrary.themes[doc.id] = {
		...clonePlain(doc),
		snapshots: doc.snapshots.filter((s) => s.id !== snapshotId),
	};
};

/** Shows stock TIDAL instead of the theme, to compare the two */
export const setBypassTheme = (bypassTheme: boolean): void => {
	studioRuntime.bypassTheme = bypassTheme;
	renderThemeStudio();
};

export const setDockState = (patch: Partial<DockState>): void => {
	Object.assign(studioLibrary.dockState, patch);
	if (patch.mode && patch.mode !== "docked") {
		studioRuntime.pickMode = false;
	}
	renderThemeStudio();
};

export const resetAllStudioToDefault = (): void => {
	const clean = createDefaultLibrary();
	studioLibrary.activeThemeId = clean.activeThemeId;
	studioLibrary.enabledOverlayIds = [];
	studioRuntime.previewDoc = undefined;
	studioRuntime.previewLabel = undefined;
	studioRuntime.bypassTheme = false;
	studioRuntime.pickMode = false;
	renderThemeStudio();
};

export const emergencyDisableAllThemes = (): void => {
	studioLibrary.activeThemeId = "tidal-default";
	studioLibrary.enabledOverlayIds = [];
	studioRuntime.previewDoc = undefined;
	studioRuntime.bypassTheme = false;
	studioRuntime.pickMode = false;
	renderThemeStudio();
	Messager.Info("Emergency theme disable: reset to TIDAL Default (Ctrl+Shift+T)");
};

setAppearanceRuntimeListener(() => renderThemeStudio());
renderThemeStudio();
