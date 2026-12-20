import { clonePlain, sanitizeThemeDocument, type ThemeDocument, type ThemeSnapshot } from "./schema";

export interface HistoryEntry {
	label: string;
	timestamp: number;
	coalesceKey?: string;
	snapshot: ThemeDocument;
}

export interface HistoryStack {
	past: HistoryEntry[];
	future: HistoryEntry[];
	maxEntries: number;
	coalesceWindowMs: number;
}

const cloneDoc = (doc: ThemeDocument): ThemeDocument => clonePlain(doc);

export const createHistoryStack = (maxEntries = 50, coalesceWindowMs = 400): HistoryStack => ({
	past: [],
	future: [],
	maxEntries,
	coalesceWindowMs,
});

/**
 * Records the state *before* an edit on the undo stack. Continuous edits with the same `coalesceKey`
 * inside `coalesceWindowMs` keep the original pre-drag baseline instead of flooding history.
 */
export const pushHistory = (
	stack: HistoryStack,
	beforeDoc: ThemeDocument,
	label: string,
	options: { coalesceKey?: string; now?: number } = {},
): HistoryStack => {
	const now = options.now ?? Date.now();
	const last = stack.past[stack.past.length - 1];
	if (
		options.coalesceKey &&
		last &&
		last.coalesceKey === options.coalesceKey &&
		now - last.timestamp <= stack.coalesceWindowMs
	) {
		const updatedLast: HistoryEntry = { ...last, timestamp: now, label };
		return {
			...stack,
			past: [...stack.past.slice(0, -1), updatedLast],
			future: [],
		};
	}

	const nextPast = [...stack.past, { label, timestamp: now, coalesceKey: options.coalesceKey, snapshot: cloneDoc(beforeDoc) }];
	if (nextPast.length > stack.maxEntries) nextPast.splice(0, nextPast.length - stack.maxEntries);

	return {
		...stack,
		past: nextPast,
		future: [],
	};
};

export const undoHistory = (
	stack: HistoryStack,
	currentDoc: ThemeDocument,
): { stack: HistoryStack; document: ThemeDocument; entryLabel?: string } => {
	if (stack.past.length === 0) return { stack, document: currentDoc };
	const target = stack.past[stack.past.length - 1];
	const nextPast = stack.past.slice(0, -1);
	const nextFuture = [{ label: target.label, timestamp: Date.now(), snapshot: cloneDoc(currentDoc) }, ...stack.future].slice(
		0,
		stack.maxEntries,
	);
	return {
		stack: { ...stack, past: nextPast, future: nextFuture },
		document: cloneDoc(target.snapshot),
		entryLabel: target.label,
	};
};

export const redoHistory = (
	stack: HistoryStack,
	currentDoc: ThemeDocument,
): { stack: HistoryStack; document: ThemeDocument; entryLabel?: string } => {
	if (stack.future.length === 0) return { stack, document: currentDoc };
	const target = stack.future[0];
	const nextFuture = stack.future.slice(1);
	const nextPast = [...stack.past, { label: target.label, timestamp: Date.now(), snapshot: cloneDoc(currentDoc) }].slice(
		-stack.maxEntries,
	);
	return {
		stack: { ...stack, past: nextPast, future: nextFuture },
		document: cloneDoc(target.snapshot),
		entryLabel: target.label,
	};
};

export const createSnapshot = (doc: ThemeDocument, label: string): ThemeDocument => {
	const snap: ThemeSnapshot = {
		id: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
		label: label.trim().slice(0, 80) || "Snapshot",
		createdAt: new Date().toISOString(),
		appearance: clonePlain(doc.appearance),
		elementRules: clonePlain(doc.elementRules),
		customBlocks: clonePlain(doc.customBlocks),
		rawCss: doc.rawCss,
	};
	const snapshots = [snap, ...doc.snapshots].slice(0, 10);
	return sanitizeThemeDocument({ ...doc, updatedAt: new Date().toISOString(), snapshots }, doc.id);
};

export const restoreSnapshot = (doc: ThemeDocument, snapshotId: string): ThemeDocument => {
	const snap = doc.snapshots.find((s) => s.id === snapshotId);
	if (!snap) return doc;
	return sanitizeThemeDocument(
		{
			...doc,
			updatedAt: new Date().toISOString(),
			appearance: clonePlain(snap.appearance),
			elementRules: clonePlain(snap.elementRules),
			customBlocks: clonePlain(snap.customBlocks),
			rawCss: snap.rawCss,
			rawCssEnabled: snap.rawCss.trim().length > 0,
		},
		doc.id,
	);
};
