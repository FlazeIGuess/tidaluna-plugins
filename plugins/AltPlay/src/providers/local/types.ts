/**
 * Types shared by the renderer and the NATIVE side of the local-files provider.
 * Everything here must stay plain and serializable: it crosses Luna's IPC bridge.
 */

/**
 * How a file reaches TIDAL's <audio> element:
 * - direct: the file is served as is (FLAC, WAV, MP3, AAC, Ogg Vorbis/Opus/FLAC).
 * - aiff:   AIFF/AIFC is rewritten to WAV on the fly (lossless, byte for byte the same samples).
 * - ffmpeg: decoded to PCM WAV by ffmpeg on the fly (ALAC, WavPack, APE, DSD, WMA, ...).
 */
export type PlayMode = "direct" | "aiff" | "ffmpeg";

/** One scanned file, as the native scanner reports it. */
export type LocalEntry = {
	path: string;
	/** `${size}:${mtimeMs}`: unchanged files are not parsed again on the next scan. */
	sig: string;
	title: string;
	artists: string[];
	albumArtist: string;
	album: string;
	trackNo?: number;
	discNo?: number;
	durationSec: number;
	codec: string;
	container: string;
	sampleRateHz?: number;
	bitDepth?: number;
	channels?: number;
	bitrateKbps?: number;
	mode: PlayMode;
	/** Absolute path of a folder image (cover.jpg, ...), or "embedded" to try the file's own picture. */
	cover: string;
};

export type ScanResult = {
	/** New or changed files, fully parsed. */
	entries: LocalEntry[];
	/** Files whose signature matched the `known` map: keep the previous entry (cover refreshed). */
	unchanged: { path: string; cover: string }[];
	/** Audio files found on disk (parsed + unchanged + skipped + failed). */
	files: number;
	/** Files that need ffmpeg (ALAC, DSD, ...) while no ffmpeg is available. */
	skippedNeedsFfmpeg: number;
	/** Files without a known duration (can't be matched, seeked, or always played). */
	skippedNoLength: number;
	/** Files that could not be read or parsed. */
	failed: number;
	/** Configured folders that do not exist or are not reachable right now. */
	missingRoots: string[];
	/** True when the scan stopped at the safety limit of files. */
	truncated: boolean;
	tookMs: number;
	/** ffmpeg as of the end of the scan (only looked for when a file needs it). */
	ffmpeg: FfmpegInfo;
};

export type ScanProgress = { running: boolean; found: number; done: number };

export type ServerInfo = { port: number; key: string };

/** `checked: false` = not looked for yet (no file needed it so far). */
export type FfmpegInfo = { path: string | null; version: string | null; checked: boolean };
