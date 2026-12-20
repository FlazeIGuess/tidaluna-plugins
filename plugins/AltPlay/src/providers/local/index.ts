import type { LibraryTrack, ProviderMatch, SourceProvider, StreamQuality } from "../types";
import type { FfmpegInfo, LocalEntry, PlayMode, ScanProgress, ScanResult, ServerInfo } from "./types";
import { configureLocal, localScanProgress, localServerInfo, pickLocalFolders, scanLocal } from "./local.native";
import { getLibraryItem } from "../../library";
import { settings } from "../../settings";
import { trace } from "../../trace";

/**
 * Local music folders as an AltPlay source. Files are read and served by the native
 * side (local.native.ts); here we turn scan results into library tracks and build the
 * localhost URLs TIDAL's <audio> element plays from.
 */

export const LOCAL_ID = "local";

let server: ServerInfo | null = null;
let ffmpeg: FfmpegInfo = { path: null, version: null, checked: false };
let lastScan: ScanResult | null = null;
let inflight: Promise<void> | null = null;

/** Folders from the settings text: one absolute path per line (quotes stripped, deduped). */
export function parseFolders(text: string): string[] {
	const seen = new Set<string>();
	for (const line of text.split(/\r?\n/)) {
		const p = line.trim().replace(/^"(.*)"$/, "$1").trim();
		if (p) seen.add(p);
	}
	return [...seen];
}

export const localFolders = (): string[] => parseFolders(settings.localFolders);

/** Push folders + ffmpeg setting to the native side and start the local server. */
export function applyLocalConfig(redetectFfmpeg = false): Promise<void> {
	const run = (async () => {
		const folders = localFolders();
		ffmpeg = await configureLocal(folders, settings.ffmpegPath, redetectFfmpeg);
		if (folders.length && !server) server = await localServerInfo();
	})()
		.catch((e) => trace.warn("Local files: setup failed:", String(e)))
		.finally(() => {
			if (inflight === run) inflight = null;
		});
	inflight = run;
	return run;
}

/** Server up (or setup in progress)? A failed setup is retried on the next use. */
const ensureReady = (): Promise<void> => (server ? Promise.resolve() : (inflight ?? applyLocalConfig()));

export type LocalStatus = { folders: string[]; ffmpeg: FfmpegInfo; lastScan: ScanResult | null };
export const localStatus = (): LocalStatus => ({ folders: localFolders(), ffmpeg, lastScan });
export const scanProgress = (): Promise<ScanProgress> => localScanProgress();
export const pickFolders = (): Promise<string[]> => pickLocalFolders();

function streamUrlFor(path: string, mode: PlayMode): string {
	if (!server) return "";
	// "localhost" (hostname), NOT 127.0.0.1: Chromium only treats the hostname as a
	// trustworthy origin - the raw IP gets flagged as mixed content on the HTTPS page.
	return `http://localhost:${server.port}/s?k=${server.key}&p=${encodeURIComponent(path)}&m=${mode}`;
}

function toTrack(e: LocalEntry): LibraryTrack {
	const quality: StreamQuality = {
		codec: e.codec,
		container: e.container,
		bitrateKbps: e.bitrateKbps,
		sampleRateHz: e.sampleRateHz,
		bitDepth: e.bitDepth,
		channels: e.channels,
	};
	return {
		providerId: LOCAL_ID,
		itemId: e.path,
		title: e.title,
		artists: e.artists,
		albumArtist: e.albumArtist,
		album: e.album,
		durationSec: e.durationSec,
		quality,
		imageUrl: null, // built at runtime: the server port changes on every start
		local: { mode: e.mode, cover: e.cover, sig: e.sig, trackNo: e.trackNo, discNo: e.discNo },
	};
}

const isWinPath = (p: string) => /^[a-z]:[\\/]|^\\\\/i.test(p);

function isUnder(file: string, root: string): boolean {
	const r = root.replace(/[\\/]+$/, "");
	const [f, rr] = isWinPath(r) ? [file.toLowerCase(), r.toLowerCase()] : [file, r];
	return f.startsWith(rr + "/") || f.startsWith(rr + "\\");
}

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/** Album order: album artist, album, disc, track, title. */
function byAlbum(a: LibraryTrack, b: LibraryTrack): number {
	return (
		collator.compare(a.albumArtist || a.artists[0] || "", b.albumArtist || b.artists[0] || "") ||
		collator.compare(a.album, b.album) ||
		(a.local?.discNo ?? 0) - (b.local?.discNo ?? 0) ||
		(a.local?.trackNo ?? 0) - (b.local?.trackNo ?? 0) ||
		collator.compare(a.title, b.title) ||
		collator.compare(a.itemId, b.itemId)
	);
}

export const localProvider = {
	id: LOCAL_ID,
	label: "Local files",

	isAuthenticated: () => localFolders().length > 0,
	currentUser: () => null,

	async scanLibrary(previous: readonly LibraryTrack[]): Promise<LibraryTrack[]> {
		// Always hand the current folders to the native side first: they may have been
		// edited in the settings without "Save & scan", and the server only serves files
		// inside the folders it knows.
		await applyLocalConfig();
		const folders = localFolders();
		if (!folders.length) return [];
		const known: Record<string, string> = {};
		for (const t of previous) if (t.local) known[t.itemId] = t.local.sig;

		const r = await scanLocal(folders, known, { knownNeedFfmpeg: previous.some((t) => t.local?.mode === "ffmpeg") });
		lastScan = r;
		ffmpeg = r.ffmpeg;
		const prev = new Map(previous.map((t) => [t.itemId, t]));
		const out: LibraryTrack[] = [];
		for (const u of r.unchanged) {
			const t = prev.get(u.path);
			if (t?.local) out.push(t.local.cover === u.cover ? t : { ...t, local: { ...t.local, cover: u.cover } });
		}
		for (const e of r.entries) out.push(toTrack(e));
		// A folder that is offline right now (NAS asleep, drive unplugged) keeps its tracks,
		// so they don't have to be read again from scratch once it is back.
		if (r.missingRoots.length) {
			const seen = new Set(out.map((t) => t.itemId));
			for (const t of previous) if (!seen.has(t.itemId) && r.missingRoots.some((root) => isUnder(t.itemId, root))) out.push(t);
		}
		// Without ffmpeg, files that need it (ALAC, DSD, ...) can't play - leave them out.
		const playable = r.ffmpeg.path ? out : out.filter((t) => t.local?.mode !== "ffmpeg");
		playable.sort(byAlbum);
		trace.log(
			`Local scan: ${r.files} files, ${r.entries.length} read, ${r.unchanged.length} unchanged, ${r.failed} unreadable, ${r.skippedNoLength} without length, ${r.skippedNeedsFfmpeg} need ffmpeg, ${r.tookMs} ms`,
			r.missingRoots.length ? `- not reachable: ${r.missingRoots.join(", ")}` : "",
		);
		return playable;
	},

	streamUrl(match: ProviderMatch): string {
		const t = getLibraryItem(LOCAL_ID, match.itemId);
		return t?.local ? streamUrlFor(match.itemId, t.local.mode) : "";
	},

	async playUrl(match: ProviderMatch): Promise<string> {
		await ensureReady();
		return localProvider.streamUrl(match);
	},

	async streamInfo(match: ProviderMatch): Promise<StreamQuality | null> {
		return getLibraryItem(LOCAL_ID, match.itemId)?.quality ?? null;
	},

	/** Original-size artwork (one URL per file, so the browser cache serves every size). */
	coverUrl(t: LibraryTrack): string | null {
		if (!server || !t.local) return null;
		return `http://localhost:${server.port}/c?k=${server.key}&p=${encodeURIComponent(t.itemId)}`;
	},
} satisfies SourceProvider;
