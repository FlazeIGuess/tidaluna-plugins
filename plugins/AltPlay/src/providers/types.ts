import type { PlayMode } from "./local/types";

/** Minimal, provider-agnostic description of the TIDAL track we want to match. */
export type TrackMeta = {
	tidalId: string;
	isrc: string | null;
	title: string;
	artists: string[];
	album: string | null;
	durationSec: number;
};

/** A resolved match on a provider, ready to be streamed. */
export type ProviderMatch = {
	providerId: string;
	itemId: string; // provider-specific item id
	title: string;
	streamUrl: string; // directly playable in an <audio> element
	confidence: number; // 0..1
};

export type ConnectResult = { ok: true; userName: string } | { ok: false; error: string };

/** Audio quality of a provider stream (for the indicator). */
export type StreamQuality = {
	codec?: string;
	container?: string;
	bitrateKbps?: number;
	sampleRateHz?: number;
	bitDepth?: number;
	channels?: number;
};

/** File details of a track from the local-files provider. */
export type LocalInfo = {
	mode: PlayMode;
	/** Folder image path, or "embedded" (the file's own picture, if any). */
	cover: string;
	/** `${size}:${mtimeMs}` of the file when it was read. */
	sig: string;
	trackNo?: number;
	discNo?: number;
};

/** One track of a provider's library, as stored in the local AltPlay index. */
export type LibraryTrack = {
	providerId: string;
	itemId: string;
	title: string;
	artists: string[];
	albumArtist: string;
	album: string;
	durationSec: number;
	quality: StreamQuality | null;
	imageUrl: string | null;
	/** Only for local files (itemId is then the absolute file path). */
	local?: LocalInfo;
};

export type LibraryPage = { items: LibraryTrack[]; total: number };

/**
 * A playback source (Jellyfin and local files today; Plex/Navidrome/... later). The core
 * engine is written against this interface only - nothing source-specific lives outside
 * a provider's folder.
 */
export interface SourceProvider {
	id: string;
	label: string;

	// --- setup ---
	/** Signed in (servers) or set up (local folders configured). */
	isAuthenticated(): boolean;
	currentUser(): string | null;
	connect?(serverUrl: string, username: string, password: string): Promise<ConnectResult>;
	disconnect?(): void;

	// --- matching + streaming ---
	match?(track: TrackMeta): Promise<ProviderMatch | null>;
	streamUrl?(match: ProviderMatch): string;
	streamInfo?(match: ProviderMatch): Promise<StreamQuality | null>;
	/** URL the <audio> element plays. Default: streamUrl, piped through the native proxy. */
	playUrl?(match: ProviderMatch): Promise<string>;

	// --- library index (row markers + AltPlay library page) ---
	/** Paged library listing (media servers). */
	listLibrary?(startIndex: number, limit: number): Promise<LibraryPage>;
	/** Whole library at once (local folders); gets this provider's previous tracks for incremental scans. */
	scanLibrary?(previous: readonly LibraryTrack[]): Promise<LibraryTrack[]>;
	/** Artwork URL of a library track at roughly `size` px. Default: imageUrl. */
	coverUrl?(track: LibraryTrack, size: number): string | null;
}
