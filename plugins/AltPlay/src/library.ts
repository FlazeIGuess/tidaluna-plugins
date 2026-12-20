import type { LunaUnload } from "@luna/core";
import { safeInterval } from "@luna/lib";
import type { LibraryTrack, SourceProvider, TrackMeta } from "./providers/types";
import { activeProviders } from "./providers/registry";
import { getLibraryCache, setLibraryCache } from "./store";
import { norm } from "./normalize";
import { bucketFor } from "./format";
import { trace } from "./trace";

/**
 * Local index of every connected source's music (Jellyfin, local folders, ...). Synced
 * per provider (then periodically), persisted, and used for: instant row markers in
 * track lists, fast hijack matching without per-song server searches, and the AltPlay
 * library page.
 */

type Indexed = LibraryTrack & { _t: string; _as: string[]; _al: string };

const PAGE_SIZE = 300;
const RESYNC_AFTER = 30 * 60_000; // background refresh when older than 30 min

let plain: LibraryTrack[] = []; // what gets persisted, in provider registration order
let tracks: Indexed[] = [];
let byKey = new Map<string, Indexed>();
let syncedAtBy: Record<string, number> = {};
let running: Promise<void> | null = null;
let queued: { only?: string[] } | null = null; // forced sync requested while another one ran

const listeners = new Set<() => void>();
const emit = () => {
	for (const l of listeners) {
		try {
			l();
		} catch {
			/* ignore listener errors */
		}
	}
};

/** Subscribe to index changes (sync started/finished). Returns an unsubscribe fn. */
export function onLibrary(cb: () => void): () => void {
	listeners.add(cb);
	return () => listeners.delete(cb);
}

const itemKey = (providerId: string, itemId: string) => `${providerId}\u0000${itemId}`;

export const libraryTracks = (): readonly LibraryTrack[] => tracks;
export const libraryCount = (): number => tracks.length;
/** Most recent successful sync of any provider. */
export const librarySyncedAt = (): number => Math.max(0, ...Object.values(syncedAtBy));
export const isSyncing = (): boolean => running !== null;
export const hasLibrary = (): boolean => tracks.length > 0;
export const getLibraryItem = (providerId: string, itemId: string): LibraryTrack | null => byKey.get(itemKey(providerId, itemId)) ?? null;

/** Indexed tracks per provider id, e.g. { jellyfin: 1200, local: 340 }. */
export function libraryCounts(): Record<string, number> {
	const out: Record<string, number> = {};
	for (const t of tracks) out[t.providerId] = (out[t.providerId] ?? 0) + 1;
	return out;
}

function buildIndex(list: LibraryTrack[]) {
	plain = list;
	tracks = list.map((t) => ({
		...t,
		_t: norm(t.title),
		_as: [t.albumArtist, ...t.artists].map(norm).filter(Boolean),
		_al: norm(t.album),
	}));
	byKey = new Map(tracks.map((t) => [itemKey(t.providerId, t.itemId), t]));
}

function persist() {
	setLibraryCache({ syncedAt: librarySyncedAt(), syncedAtBy: { ...syncedAtBy }, tracks: plain });
}

async function fetchProvider(p: SourceProvider, previous: LibraryTrack[]): Promise<LibraryTrack[]> {
	if (p.scanLibrary) return p.scanLibrary(previous);
	const all: LibraryTrack[] = [];
	let start = 0;
	let total = Infinity;
	while (start < total && start < 100_000) {
		const page = await p.listLibrary!(start, PAGE_SIZE);
		if (!page.items.length) break;
		all.push(...page.items);
		total = page.total || all.length;
		start += page.items.length;
	}
	// listLibrary swallows network errors into an empty page: a hiccup must not wipe the index.
	if (!all.length && previous.length) throw new Error("empty response - keeping the previous index");
	return all;
}

const sameList = (a: readonly LibraryTrack[], b: readonly LibraryTrack[]) => a.length === b.length && a.every((t, i) => t === b[i]);

/**
 * Sync the index. Each provider refreshes on its own schedule (or always with `force`);
 * `only` limits a sync to some providers (e.g. "scan local files now"). Tracks of
 * providers that are no longer set up (signed out, folders removed) are dropped.
 * A forced sync requested while another one runs is queued, not dropped.
 */
export function syncLibrary(force = false, only?: string[]): Promise<void> {
	if (running) {
		if (!force) return running; // periodic refresh: the running sync covers it
		queued = { only: queued && queued.only && only ? [...new Set([...queued.only, ...only])] : queued ? undefined : only };
		return running.then(drainQueue);
	}
	running = runSync(force, only).finally(() => {
		running = null;
		emit(); // sync finished
	});
	emit(); // sync started (isSyncing() is true from here)
	return running.then(drainQueue);
}

function drainQueue(): Promise<void> {
	if (running) return running.then(drainQueue);
	if (!queued) return Promise.resolve();
	const { only } = queued;
	queued = null;
	return syncLibrary(true, only);
}

async function runSync(force: boolean, only?: string[]): Promise<void> {
	const providers = activeProviders().filter((p) => p.listLibrary || p.scanLibrary);
	const byProvider = new Map<string, LibraryTrack[]>(providers.map((p) => [p.id, []]));
	for (const t of plain) byProvider.get(t.providerId)?.push(t);
	const ordered = () => providers.flatMap((p) => byProvider.get(p.id) ?? []);

	const kept = ordered();
	let dropped = false;
	for (const id of Object.keys(syncedAtBy))
		if (!byProvider.has(id)) {
			delete syncedAtBy[id];
			dropped = true;
		}
	if (dropped || kept.length !== plain.length) {
		buildIndex(kept);
		persist();
		emit();
	}

	for (const p of providers) {
		if (only && !only.includes(p.id)) continue;
		if (!force && Date.now() - (syncedAtBy[p.id] ?? 0) < RESYNC_AFTER) continue;
		try {
			const previous = byProvider.get(p.id) ?? [];
			const fresh = await fetchProvider(p, previous);
			syncedAtBy[p.id] = Date.now();
			if (sameList(fresh, previous)) continue; // nothing changed: skip the rebuild + rewrite
			byProvider.set(p.id, fresh);
			buildIndex(ordered());
			persist();
			emit();
			trace.log(`Library index synced: ${fresh.length} tracks from ${p.label}`);
		} catch (e) {
			trace.warn(`Library sync failed (${p.label}):`, String(e));
		}
	}
}

// --- matching: the strict rules of normalize.ts's scoreCandidate, against precomputed fields

type Candidate = { t: Indexed; core: number; album: number; tier: number; fine: number };

const tierOf = (t: LibraryTrack): number => {
	if (!t.quality) return 0;
	const b = bucketFor(t.quality);
	return b === "max" ? 2 : b === "high" ? 1 : 0;
};
const fineOf = (t: LibraryTrack): number => (t.quality ? (t.quality.sampleRateHz ?? 0) * (t.quality.bitDepth ?? 0) + (t.quality.bitrateKbps ?? 0) : 0);

/** Same song in several places: better match first, then the higher quality tier, then local over network. */
function better(a: Candidate, b: Candidate): boolean {
	if (a.core !== b.core) return a.core > b.core;
	if (a.tier !== b.tier) return a.tier > b.tier;
	if (a.album !== b.album) return a.album > b.album;
	if (a.fine !== b.fine) return a.fine > b.fine;
	return a.t.providerId === "local" && b.t.providerId !== "local";
}

/** Match a TIDAL track against the index (all providers). */
export function findInLibrary(track: TrackMeta): { item: LibraryTrack; confidence: number } | null {
	if (!tracks.length) return null;
	const t1 = norm(track.title);
	if (!t1) return null;
	const tArtists = track.artists.map(norm).filter(Boolean);
	const tAlbum = norm(track.album);

	let best: Candidate | null = null;
	for (const c of tracks) {
		const t2 = c._t;
		if (!t2) continue;
		if (!(t1 === t2 || t2.includes(t1) || t1.includes(t2))) continue;
		if (!(tArtists.length && c._as.length && tArtists.some((a) => c._as.some((b) => a === b || a.includes(b) || b.includes(a))))) continue;
		const durDiff = track.durationSec && c.durationSec ? Math.abs(track.durationSec - c.durationSec) : 99;
		if (durDiff > 7) continue; // strict tolerance
		const cand: Candidate = {
			t: c,
			core: 0.6 + (t1 === t2 ? 0.2 : 0) + (durDiff <= 2 ? 0.15 : 0),
			album: tAlbum && tAlbum === c._al ? 0.05 : 0,
			tier: tierOf(c),
			fine: fineOf(c),
		};
		if (!best || better(cand, best)) best = cand;
	}
	return best ? { item: best.t, confidence: Math.min(1, best.core + best.album) } : null;
}

export function initLibrary(unloads: Set<LunaUnload>) {
	const cached = getLibraryCache();
	if (cached?.tracks?.length) {
		buildIndex(cached.tracks);
		if (cached.syncedAtBy) syncedAtBy = { ...cached.syncedAtBy };
		else for (const t of cached.tracks) syncedAtBy[t.providerId] = cached.syncedAt ?? 0; // pre-multi-provider cache
		emit();
	}
	void syncLibrary();
	safeInterval(unloads, () => void syncLibrary(), 10 * 60_000);
}
