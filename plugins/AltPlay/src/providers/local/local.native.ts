/**
 * Local music files, running in Luna's NATIVE (Node/Electron main) context.
 *
 * - scanLocal():  walks the configured folders and reads tags + audio format of every
 *                 file (music-metadata), incrementally: unchanged files are skipped.
 * - HTTP server:  a localhost server the TIDAL renderer's <audio> element streams from.
 *                 It serves files bit for bit with Range support, rewrites AIFF to WAV
 *                 on the fly (lossless), and lets ffmpeg decode formats Chromium cannot
 *                 play (ALAC, WavPack, APE, DSD, ...) into PCM WAV, seekable as well.
 *
 * Security: the server only listens on 127.0.0.1, checks the Host header (no DNS
 * rebinding), requires a random per-session key and only serves audio files inside
 * the configured folders - never arbitrary paths.
 *
 * Luna's sandbox asks the user once per plugin version before a native module may use
 * the file system (fs), a server socket (http) or run programs (child_process). ffmpeg
 * is therefore only looked for once files that need it are found, so a FLAC/WAV-only
 * library never triggers the "execute" prompt.
 *
 * Every export becomes an async IPC call on the renderer side; args and return
 * values must be plain/serializable.
 */

import http from "node:http";
import type { AddressInfo } from "node:net";
import { createReadStream } from "node:fs";
import { open, readdir, readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { Readable } from "node:stream";
import { parseFile, type IAudioMetadata, type IPicture } from "music-metadata";
import type { FfmpegInfo, LocalEntry, PlayMode, ScanProgress, ScanResult, ServerInfo } from "./types";

// ---------------------------------------------------------------- constants

const AUDIO_EXT = new Set([".flac", ".wav", ".wave", ".aif", ".aiff", ".aifc", ".m4a", ".alac", ".mp3", ".ogg", ".oga", ".opus", ".wv", ".ape", ".dsf", ".dff", ".wma", ".aac"]);
const COVER_PRIORITY = ["cover", "folder", "front", "album", "albumart", "artwork"];
const COVER_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);
// NAS/OS housekeeping folders that never hold music (Synology thumbnails, recycle bins, ...).
const SKIP_DIRS = new Set(["@eadir", "#recycle", "#snapshot", "$recycle.bin", "system volume information", "lost+found"]);
const LOSSLESS_CODECS = new Set(["flac", "alac", "pcm", "wavpack", "ape", "dsd"]);
const MAX_FILES = 250_000;
/** Highest PCM rate we hand to Chromium untouched; above that ffmpeg resamples. */
const MAX_SAMPLE_RATE = 384_000;
/** DSD is converted to PCM at this rate (24-bit): the usual DSD64 -> PCM target. */
const DSD_PCM_RATE = 176_400;
const SCAN_CONCURRENCY = 6;

const MIME: Record<string, string> = {
	".flac": "audio/flac",
	".mp3": "audio/mpeg",
	".wav": "audio/wav",
	".wave": "audio/wav",
	".ogg": "audio/ogg",
	".oga": "audio/ogg",
	".opus": "audio/ogg",
	".m4a": "audio/mp4",
	".alac": "audio/mp4",
	".aac": "audio/aac",
};

/** Standard WAVE_FORMAT_EXTENSIBLE speaker masks (same order ffmpeg decodes to). */
const CHANNEL_MASK: Record<number, number> = { 1: 0x4, 2: 0x3, 3: 0x7, 4: 0x33, 5: 0x37, 6: 0x3f, 7: 0x13f, 8: 0x63f };

/** 1x1 transparent GIF: answered when a track has no artwork, so <img> never shows a broken icon. */
const BLANK_GIF = { mime: "image/gif", data: Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64") };

// ---------------------------------------------------------------- state

const key = randomBytes(24).toString("hex");
const keyBuf = Buffer.from(key);
let roots: string[] = [];
let ffmpegSetting = "";
let ffmpegInfo: FfmpegInfo = { path: null, version: null, checked: false };
let ffmpegDetecting: Promise<FfmpegInfo> | null = null;

let server: http.Server | null = null;
let serverPort = 0;
let starting: Promise<number> | null = null;
const children = new Set<ChildProcess>();

let progress: ScanProgress = { running: false, found: 0, done: 0 };

// ---------------------------------------------------------------- helpers

const isInside = (root: string, file: string): boolean => {
	const rel = path.relative(root, file);
	return !!rel && rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
};

/** Only audio files inside one of the configured folders are ever served. */
function allowedFile(p: string): string | null {
	if (!p || !path.isAbsolute(p)) return null;
	const file = path.resolve(p);
	if (!AUDIO_EXT.has(path.extname(file).toLowerCase())) return null;
	return roots.some((r) => isInside(r, file)) ? file : null;
}

function keyOk(k: string | null): boolean {
	if (!k) return false;
	const b = Buffer.from(k);
	return b.length === keyBuf.length && timingSafeEqual(b, keyBuf);
}

function fail(res: http.ServerResponse, code: number) {
	try {
		if (!res.headersSent) res.writeHead(code);
		res.end();
	} catch {
		/* connection already gone */
	}
}

async function runPool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
	let next = 0;
	const worker = async () => {
		while (next < items.length) await fn(items[next++]);
	};
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

function pickCover(names: string[]): string | null {
	let best: string | null = null;
	let bestRank = Infinity;
	for (const n of names) {
		if (!COVER_EXT.has(path.extname(n).toLowerCase())) continue;
		const rank = COVER_PRIORITY.indexOf(path.basename(n, path.extname(n)).toLowerCase());
		if (rank >= 0 && rank < bestRank) {
			best = n;
			bestRank = rank;
		}
	}
	return best;
}

// ---------------------------------------------------------------- audio format

function normCodec(codec: string | undefined, container: string | undefined, ext: string): string {
	const c = (codec ?? "").toLowerCase();
	const ct = (container ?? "").toLowerCase();
	if (c.includes("flac")) return "flac";
	if (c.includes("alac")) return "alac";
	if (ct.includes("wavpack") || ext === ".wv") return "wavpack";
	if (ct.includes("monkey") || c.includes("monkey") || ext === ".ape") return "ape";
	if (ct.startsWith("dsf") || ct.includes("dsdiff") || c.includes("dsd") || ext === ".dsf" || ext === ".dff") return "dsd";
	if (c.includes("layer 3") || ext === ".mp3") return "mp3";
	if (c.includes("aac")) return "aac";
	if (c.includes("opus")) return "opus";
	if (c.includes("vorbis")) return "vorbis";
	if (c.includes("wma") || c.includes("windows media")) return "wma";
	if (c.includes("pcm") || c.includes("float") || c.includes("ieee")) return "pcm";
	if (!c && (ct.includes("wave") || ct.includes("aiff"))) return "pcm";
	return c.split(/[\s/]/)[0] || ext.slice(1);
}

function containerOf(ext: string): string {
	switch (ext) {
		case ".wave":
			return "wav";
		case ".aif":
		case ".aifc":
			return "aiff";
		case ".alac":
			return "m4a";
		case ".oga":
			return "ogg";
		default:
			return ext.slice(1);
	}
}

/**
 * ALAC above 65535 Hz: the MP4 sample entry's 16.16 rate field overflows (music-metadata
 * reports 0). The real values sit in the ALAC magic cookie inside 'moov' - read them there.
 */
async function alacCookie(file: string): Promise<{ sampleRate: number; bitDepth: number; channels: number } | null> {
	const fh = await open(file, "r");
	try {
		const size = (await fh.stat()).size;
		const hdr = Buffer.alloc(16);
		let pos = 0;
		while (pos + 8 <= size) {
			await fh.read(hdr, 0, 16, pos);
			let boxSize = hdr.readUInt32BE(0);
			const type = hdr.toString("latin1", 4, 8);
			let headerLen = 8;
			if (boxSize === 1) {
				boxSize = Number(hdr.readBigUInt64BE(8));
				headerLen = 16;
			} else if (boxSize === 0) boxSize = size - pos;
			if (boxSize < headerLen) return null;
			if (type === "moov") {
				const len = Math.min(boxSize - headerLen, 64 * 1024 * 1024);
				const moov = Buffer.alloc(len);
				await fh.read(moov, 0, len, pos + headerLen);
				// ALACSpecificConfig box: size 36, 'alac', version/flags, then the config.
				const sig = Buffer.from([0, 0, 0, 0x24, 0x61, 0x6c, 0x61, 0x63]);
				const at = moov.indexOf(sig);
				if (at < 0 || at + 36 > moov.length) return null;
				const cfg = at + 12;
				return { bitDepth: moov[cfg + 5], channels: moov[cfg + 9], sampleRate: moov.readUInt32BE(cfg + 20) };
			}
			pos += boxSize;
		}
		return null;
	} finally {
		await fh.close();
	}
}

type Fmt = { codec: string; sampleRate: number; bits: number; channels: number; duration: number; frames: number | null };

/** Audio format of a parsed file, with the ALAC hi-res fix applied. */
async function formatOf(file: string, meta: IAudioMetadata, ext: string): Promise<Fmt> {
	const f = meta.format;
	const codec = normCodec(f.codec, f.container, ext);
	let sampleRate = f.sampleRate ?? 0;
	let bits = f.bitsPerSample ?? 0;
	let channels = f.numberOfChannels ?? 0;
	if (codec === "alac" && (!sampleRate || !bits)) {
		const c = await alacCookie(file).catch(() => null);
		if (c?.sampleRate) {
			sampleRate = c.sampleRate;
			bits = c.bitDepth || bits;
			channels = c.channels || channels;
		}
	}
	return { codec, sampleRate, bits, channels, duration: f.duration ?? 0, frames: f.numberOfSamples ?? null };
}

// ---------------------------------------------------------------- AIFF -> WAV

type Pcm = { channels: number; sampleRate: number; bytesPerSample: number; validBits: number; float: boolean; frames: number };
type AiffLayout = Pcm & { dataOffset: number; swap: boolean; signed8: boolean };

/** IEEE 754 80-bit extended (AIFF sample rate) -> number. */
function ext80(b: Buffer, o: number): number {
	const exp = ((b[o] & 0x7f) << 8) | b[o + 1];
	const hi = b.readUInt32BE(o + 2);
	const lo = b.readUInt32BE(o + 6);
	if (exp === 0 && hi === 0 && lo === 0) return 0;
	return (b[o] & 0x80 ? -1 : 1) * (hi * 2 ** 32 + lo) * 2 ** (exp - 16383 - 63);
}

/** Parse an AIFF/AIFC header. null = not a plain PCM layout we can rewrite (ffmpeg handles those). */
async function readAiff(file: string): Promise<AiffLayout | null> {
	const fh = await open(file, "r");
	try {
		const size = (await fh.stat()).size;
		const head = Buffer.alloc(12);
		if ((await fh.read(head, 0, 12, 0)).bytesRead < 12 || head.toString("latin1", 0, 4) !== "FORM") return null;
		const form = head.toString("latin1", 8, 12);
		if (form !== "AIFF" && form !== "AIFC") return null;

		let pos = 12;
		let comm: Buffer | null = null;
		let ssnd: { offset: number; size: number } | null = null;
		const ch = Buffer.alloc(8);
		while (pos + 8 <= size && (!comm || !ssnd)) {
			if ((await fh.read(ch, 0, 8, pos)).bytesRead < 8) break;
			const id = ch.toString("latin1", 0, 4);
			const len = ch.readUInt32BE(4);
			if (id === "COMM") {
				comm = Buffer.alloc(Math.min(len, 64));
				await fh.read(comm, 0, comm.length, pos + 8);
			} else if (id === "SSND") {
				const b = Buffer.alloc(8);
				await fh.read(b, 0, 8, pos + 8);
				const offset = pos + 16 + b.readUInt32BE(0);
				ssnd = { offset, size: Math.min(len - 8 - b.readUInt32BE(0), size - offset) };
			}
			pos += 8 + len + (len & 1);
		}
		if (!comm || !ssnd || comm.length < 18) return null;

		const channels = comm.readUInt16BE(0);
		const frames = comm.readUInt32BE(2);
		const bits = comm.readUInt16BE(6);
		const sampleRate = Math.round(ext80(comm, 8));
		let swap = true;
		let float = false;
		if (form === "AIFC") {
			if (comm.length < 22) return null;
			switch (comm.toString("latin1", 18, 22)) {
				case "NONE":
				case "twos":
				case "in24":
				case "in32":
					break;
				case "sowt": // little-endian PCM: already WAV byte order
					swap = false;
					break;
				case "fl32":
				case "FL32":
					float = true;
					break;
				default:
					return null; // a-law, IMA ADPCM, fl64, ... -> ffmpeg
			}
		}
		// Mono/stereo only: multichannel AIFF uses another speaker order than WAV (ffmpeg maps it).
		if (channels < 1 || channels > 2 || bits < 1 || bits > 32 || (float && bits !== 32)) return null;
		if (!sampleRate || sampleRate > MAX_SAMPLE_RATE) return null;
		const bytesPerSample = Math.ceil(bits / 8);
		const usable = Math.min(frames, Math.floor(Math.max(0, ssnd.size) / (channels * bytesPerSample)));
		return {
			channels,
			sampleRate,
			bytesPerSample,
			validBits: bits,
			float,
			frames: usable,
			dataOffset: ssnd.offset,
			swap: swap && bytesPerSample > 1,
			signed8: bytesPerSample === 1, // AIFF 8-bit is signed, WAV 8-bit unsigned
		};
	} finally {
		await fh.close();
	}
}

/** RIFF/WAVE header for a PCM layout (WAVE_FORMAT_EXTENSIBLE for > 16 bit or > 2 channels). */
function wavHeader(p: Pcm): Buffer {
	const containerBits = p.bytesPerSample * 8;
	const blockAlign = p.channels * p.bytesPerSample;
	const dataBytes = p.frames * blockAlign;
	const extensible = p.channels > 2 || containerBits > 16 || p.validBits !== containerBits;
	const fmtSize = extensible ? 40 : 16;
	const h = Buffer.alloc(12 + 8 + fmtSize + 8);
	let o = 0;
	h.write("RIFF", o);
	h.writeUInt32LE(Math.min(0xffffffff, h.length - 8 + dataBytes), (o += 4));
	h.write("WAVE", (o += 4));
	h.write("fmt ", (o += 4));
	h.writeUInt32LE(fmtSize, (o += 4));
	h.writeUInt16LE(extensible ? 0xfffe : p.float ? 3 : 1, (o += 4));
	h.writeUInt16LE(p.channels, (o += 2));
	h.writeUInt32LE(p.sampleRate, (o += 2));
	h.writeUInt32LE(p.sampleRate * blockAlign, (o += 4));
	h.writeUInt16LE(blockAlign, (o += 4));
	h.writeUInt16LE(containerBits, (o += 2));
	o += 2;
	if (extensible) {
		h.writeUInt16LE(22, o);
		h.writeUInt16LE(p.validBits, (o += 2));
		h.writeUInt32LE(CHANNEL_MASK[p.channels] ?? 0, (o += 2));
		// SubFormat GUID 0000000X-0000-0010-8000-00aa00389b71 (X = 1 PCM, 3 float)
		h.writeUInt32LE(p.float ? 3 : 1, (o += 4));
		Buffer.from([0x00, 0x00, 0x10, 0x00, 0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71]).copy(h, (o += 4));
		o += 12;
	}
	h.write("data", o);
	h.writeUInt32LE(Math.min(0xffffffff, dataBytes), o + 4);
	return h;
}

function convertSamples(b: Buffer, l: AiffLayout) {
	if (l.signed8) {
		for (let i = 0; i < b.length; i++) b[i] ^= 0x80;
	} else if (l.swap) {
		if (l.bytesPerSample === 2) b.swap16();
		else if (l.bytesPerSample === 4) b.swap32();
		else
			for (let i = 0; i + 2 < b.length; i += 3) {
				const t = b[i];
				b[i] = b[i + 2];
				b[i + 2] = t;
			}
	}
}

// ---------------------------------------------------------------- virtual WAV streams

type DataSource = { source: AsyncIterable<Buffer>; skip: number; check?: () => Promise<void> };

/** Exactly `len` bytes of `source` after skipping `skip` - zero-padded if it ends early. */
async function* exact({ source, skip, check }: DataSource, len: number): AsyncGenerator<Buffer> {
	let toSkip = skip;
	let left = len;
	for await (const chunk of source) {
		let c = chunk;
		if (toSkip) {
			if (c.length <= toSkip) {
				toSkip -= c.length;
				continue;
			}
			c = c.subarray(toSkip);
			toSkip = 0;
		}
		if (c.length >= left) {
			yield c.subarray(0, left);
			return; // leaving the loop early closes the source (and stops ffmpeg)
		}
		left -= c.length;
		yield c;
	}
	if (left > 0 && check) await check(); // a real decoder failure must not turn into silence
	const zero = Buffer.alloc(64 * 1024);
	while (left > 0) {
		const n = Math.min(left, zero.length);
		left -= n;
		yield zero.subarray(0, n);
	}
}

/** Bytes start..end of "header + PCM data", with the data produced on demand. */
async function* virtualWav(header: Buffer, start: number, end: number, data: (x0: number, x1: number) => DataSource): AsyncGenerator<Buffer> {
	if (start < header.length) yield header.subarray(start, Math.min(end + 1, header.length));
	if (end < header.length) return;
	const x0 = Math.max(start, header.length) - header.length;
	const x1 = end - header.length;
	yield* exact(data(x0, x1), x1 - x0 + 1);
}

function aiffSource(file: string, l: AiffLayout, x0: number, x1: number): DataSource {
	const bps = l.bytesPerSample;
	const total = l.frames * l.channels * bps;
	const a0 = x0 - (x0 % bps);
	const a1 = Math.min(total, (Math.floor(x1 / bps) + 1) * bps) - 1;
	async function* source() {
		const rs = createReadStream(file, { start: l.dataOffset + a0, end: l.dataOffset + a1, highWaterMark: 256 * 1024 });
		let carry = Buffer.alloc(0);
		try {
			for await (const chunk of rs as AsyncIterable<Buffer>) {
				const buf = carry.length ? Buffer.concat([carry, chunk]) : Buffer.from(chunk);
				const usable = buf.length - (buf.length % bps);
				carry = buf.subarray(usable);
				const out = buf.subarray(0, usable);
				convertSamples(out, l);
				yield out;
			}
		} finally {
			rs.destroy();
		}
	}
	return { source: source(), skip: x0 - a0 };
}

type FfLayout = Pcm & { pcm: "s16le" | "s24le" | "s32le" | "f32le"; resample: boolean };
const ffLayouts = new Map<string, { sig: string; layout: FfLayout }>();

/** Output PCM layout of an ffmpeg-decoded file (cached per file signature). */
async function ffLayout(file: string): Promise<FfLayout | null> {
	const st = await stat(file);
	const sig = `${st.size}:${Math.round(st.mtimeMs)}`;
	const hit = ffLayouts.get(file);
	if (hit?.sig === sig) return hit.layout;

	const ext = path.extname(file).toLowerCase();
	const meta = await parseFile(file, { skipCovers: true, duration: true });
	const f = await formatOf(file, meta, ext);
	if (!f.duration || !f.channels) return null;
	const dsd = f.codec === "dsd";
	let sampleRate = dsd ? DSD_PCM_RATE : f.sampleRate || 44_100;
	const resample = dsd || sampleRate > MAX_SAMPLE_RATE;
	if (sampleRate > MAX_SAMPLE_RATE) sampleRate = MAX_SAMPLE_RATE;
	// Keep the source resolution: 16 -> s16, 17..24 -> s24, 32-bit int ALAC -> s32, other 32-bit -> float.
	const bits = dsd ? 24 : f.bits || 16;
	const pcm: FfLayout["pcm"] = bits <= 16 ? "s16le" : bits <= 24 ? "s24le" : f.codec === "alac" ? "s32le" : "f32le";
	const bytesPerSample = pcm === "s16le" ? 2 : pcm === "s24le" ? 3 : 4;
	const frames = !resample && f.frames && f.sampleRate === sampleRate ? f.frames : Math.round(f.duration * sampleRate);
	const layout: FfLayout = {
		channels: f.channels,
		sampleRate,
		bytesPerSample,
		validBits: bytesPerSample * 8,
		float: pcm === "f32le",
		frames,
		pcm,
		resample,
	};
	ffLayouts.set(file, { sig, layout });
	if (ffLayouts.size > 64) ffLayouts.delete(ffLayouts.keys().next().value as string);
	return layout;
}

function ffmpegSource(bin: string, file: string, l: FfLayout, x0: number): DataSource {
	const blockAlign = l.channels * l.bytesPerSample;
	const frame = Math.floor(x0 / blockAlign);
	const args = ["-nostdin", "-hide_banner", "-loglevel", "error"];
	if (frame > 0) args.push("-ss", (frame / l.sampleRate).toFixed(6));
	args.push("-i", file, "-map", "0:a:0", "-vn", "-sn", "-dn");
	if (l.resample) args.push("-ar", String(l.sampleRate));
	args.push("-c:a", `pcm_${l.pcm}`, "-f", l.pcm, "pipe:1");

	const proc = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
	children.add(proc);
	let stderr = "";
	proc.stderr.on("data", (d) => {
		if (stderr.length < 2000) stderr += String(d);
	});
	const exited = new Promise<number | null>((resolve) => {
		proc.once("close", (code) => resolve(code));
		proc.once("error", (e) => {
			stderr ||= String(e);
			resolve(-1);
		});
	}).finally(() => children.delete(proc));

	async function* source() {
		try {
			for await (const chunk of proc.stdout as AsyncIterable<Buffer>) yield chunk;
		} finally {
			if (proc.exitCode === null && !proc.killed) proc.kill("SIGKILL");
		}
	}
	const check = async () => {
		const code = await exited;
		if (code !== 0 && code !== null) throw new Error(`ffmpeg exited with ${code}: ${stderr.trim().slice(0, 300)}`);
	};
	return { source: source(), skip: x0 - frame * blockAlign, check };
}

// ---------------------------------------------------------------- HTTP serving

type Range = { start: number; end: number } | null | "invalid";

function parseRange(h: string | undefined, size: number): Range {
	if (!h) return null;
	const m = /^bytes=(\d*)-(\d*)$/.exec(h.trim());
	if (!m) return null; // multi-range or garbage: answer with the whole body
	let start: number;
	let end: number;
	if (m[1] === "") {
		const n = Number(m[2]);
		if (!n) return "invalid";
		start = Math.max(0, size - n);
		end = size - 1;
	} else {
		start = Number(m[1]);
		end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
	}
	if (start >= size || end < start) return "invalid";
	return { start, end };
}

function sendRanged(req: http.IncomingMessage, res: http.ServerResponse, size: number, type: string, body: (start: number, end: number) => Readable) {
	const r = parseRange(req.headers.range, size);
	if (r === "invalid") {
		res.writeHead(416, { "Content-Range": `bytes */${size}` });
		res.end();
		return;
	}
	const start = r?.start ?? 0;
	const end = r?.end ?? size - 1;
	const headers: Record<string, string> = {
		"Content-Type": type,
		"Accept-Ranges": "bytes",
		"Content-Length": String(Math.max(0, end - start + 1)),
		"Cache-Control": "no-store",
	};
	if (r) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
	res.writeHead(r ? 206 : 200, headers);
	if (req.method === "HEAD" || size === 0) {
		res.end();
		return;
	}
	const stream = body(start, end);
	res.on("close", () => stream.destroy()); // seek / track change: stop reading (and ffmpeg)
	stream.on("error", () => res.destroy());
	stream.pipe(res);
}

async function serveDirect(req: http.IncomingMessage, res: http.ServerResponse, file: string) {
	const st = await stat(file).catch(() => null);
	if (!st?.isFile()) return fail(res, 404);
	const type = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
	sendRanged(req, res, st.size, type, (start, end) => createReadStream(file, { start, end, highWaterMark: 256 * 1024 }));
}

async function serveAiff(req: http.IncomingMessage, res: http.ServerResponse, file: string) {
	const l = await readAiff(file).catch(() => null);
	if (!l) return fail(res, 415);
	const header = wavHeader(l);
	const size = header.length + l.frames * l.channels * l.bytesPerSample;
	sendRanged(req, res, size, "audio/wav", (start, end) => Readable.from(virtualWav(header, start, end, (x0, x1) => aiffSource(file, l, x0, x1))));
}

async function serveFfmpeg(req: http.IncomingMessage, res: http.ServerResponse, file: string) {
	const bin = (await ensureFfmpeg()).path;
	if (!bin) return fail(res, 501);
	const l = await ffLayout(file).catch(() => null);
	if (!l) return fail(res, 415);
	const header = wavHeader(l);
	const size = header.length + l.frames * l.channels * l.bytesPerSample;
	sendRanged(req, res, size, "audio/wav", (start, end) => Readable.from(virtualWav(header, start, end, (x0) => ffmpegSource(bin, file, l, x0))));
}

// --- artwork: folder image first (fast), then the file's embedded picture

type Img = { mime: string; data: Buffer };
const coverCache = new Map<string, Img>();
let coverBytes = 0;
const COVER_BUDGET = 48 * 1024 * 1024;
const dirCovers = new Map<string, string | null>();

async function folderImage(dir: string): Promise<string | null> {
	if (dirCovers.has(dir)) return dirCovers.get(dir)!;
	const names = await readdir(dir).catch(() => [] as string[]);
	const hit = pickCover(names);
	const p = hit ? path.join(dir, hit) : null;
	dirCovers.set(dir, p);
	return p;
}

function frontCover(pics: IPicture[] | undefined): IPicture | null {
	if (!pics?.length) return null;
	return pics.find((p) => /front/i.test(p.type ?? "")) ?? pics[0];
}

const imageMime = (fmt: string): string => {
	const f = fmt.toLowerCase();
	if (f.startsWith("image/")) return f === "image/jpg" ? "image/jpeg" : f;
	return f === "png" ? "image/png" : "image/jpeg";
};

async function loadCover(file: string): Promise<Img | null> {
	const folder = await folderImage(path.dirname(file));
	if (folder) {
		const data = await readFile(folder).catch(() => null);
		if (data) return { mime: imageMime(path.extname(folder).slice(1)), data };
	}
	const meta = await parseFile(file, { skipCovers: false, duration: false }).catch(() => null);
	const pic = frontCover(meta?.common.picture);
	return pic ? { mime: imageMime(pic.format ?? ""), data: Buffer.from(pic.data) } : null;
}

/**
 * Artwork is served at its original size: downscaling would need Electron's nativeImage,
 * which Luna only grants after an extra "system access" prompt. Chromium scales it.
 */
async function serveCover(res: http.ServerResponse, file: string) {
	const ck = file;
	let img = coverCache.get(ck);
	if (img) {
		coverCache.delete(ck); // LRU: refresh
		coverCache.set(ck, img);
	} else {
		img = (await loadCover(file).catch(() => null)) ?? BLANK_GIF;
		coverCache.set(ck, img);
		coverBytes += img.data.length;
		while (coverBytes > COVER_BUDGET && coverCache.size > 1) {
			const [oldKey, old] = coverCache.entries().next().value as [string, Img];
			coverCache.delete(oldKey);
			coverBytes -= old.data.length;
		}
	}
	res.writeHead(200, { "Content-Type": img.mime, "Content-Length": String(img.data.length), "Cache-Control": "private, max-age=86400" });
	res.end(img.data);
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse) {
	const host = String(req.headers.host ?? "");
	if (!serverPort || (host !== `localhost:${serverPort}` && host !== `127.0.0.1:${serverPort}` && host !== `[::1]:${serverPort}`)) return fail(res, 403);
	if (req.method !== "GET" && req.method !== "HEAD") return fail(res, 405);
	const url = new URL(req.url ?? "/", "http://localhost");
	if (!keyOk(url.searchParams.get("k"))) return fail(res, 403);
	const file = allowedFile(url.searchParams.get("p") ?? "");
	if (!file) return fail(res, 403);

	if (url.pathname === "/s") {
		const mode = url.searchParams.get("m") as PlayMode | null;
		if (mode === "direct") return serveDirect(req, res, file);
		if (mode === "aiff") return serveAiff(req, res, file);
		if (mode === "ffmpeg") return serveFfmpeg(req, res, file);
		return fail(res, 400);
	}
	if (url.pathname === "/c") return serveCover(res, file);
	return fail(res, 404);
}

function ensureServer(): Promise<number> {
	if (server && serverPort) return Promise.resolve(serverPort);
	starting ??= new Promise<number>((resolve, reject) => {
		const s = http.createServer((req, res) => void handle(req, res).catch(() => fail(res, 500)));
		s.on("error", (e) => {
			starting = null;
			reject(e);
		});
		s.listen(0, "127.0.0.1", () => {
			server = s;
			serverPort = (s.address() as AddressInfo).port;
			resolve(serverPort);
		});
	});
	return starting;
}

// ---------------------------------------------------------------- ffmpeg discovery

function ffmpegCandidates(custom: string): string[] {
	const exe = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
	const c = custom.trim().replace(/^"(.*)"$/, "$1");
	if (c) return [c, path.join(c, exe)]; // the binary itself, or the folder that holds it
	const list: (string | undefined)[] = [exe];
	if (process.platform === "darwin") {
		// GUI apps on macOS don't inherit the shell PATH: look where Homebrew/MacPorts install.
		list.push("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/opt/local/bin/ffmpeg");
	} else if (process.platform === "win32") {
		// Luna's sandbox only passes a few env vars (no LOCALAPPDATA / ProgramData).
		const home = process.env.USERPROFILE;
		list.push(
			home && path.join(home, "AppData", "Local", "Microsoft", "WinGet", "Links", exe),
			path.join("C:\\ProgramData", "chocolatey", "bin", exe),
			home && path.join(home, "scoop", "shims", exe),
			"C:\\ffmpeg\\bin\\ffmpeg.exe",
			"C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe",
		);
	} else {
		list.push("/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/snap/bin/ffmpeg");
	}
	return list.filter((x): x is string => !!x);
}

function ffmpegVersionOf(bin: string): Promise<string | null> {
	return new Promise((resolve) => {
		execFile(bin, ["-hide_banner", "-version"], { timeout: 5000, windowsHide: true }, (err, stdout) => {
			resolve(err ? null : String(stdout).split(/\r?\n/)[0]?.trim() || "ffmpeg");
		});
	});
}

/** Find ffmpeg once (per setting); runs only when a file actually needs it. */
function ensureFfmpeg(): Promise<FfmpegInfo> {
	if (ffmpegInfo.checked) return Promise.resolve(ffmpegInfo);
	ffmpegDetecting ??= (async () => {
		const setting = ffmpegSetting;
		let found: FfmpegInfo = { path: null, version: null, checked: true };
		for (const c of ffmpegCandidates(setting)) {
			const v = await ffmpegVersionOf(c).catch(() => null);
			if (v) {
				found = { path: c, version: v, checked: true };
				break;
			}
		}
		if (setting === ffmpegSetting) ffmpegInfo = found;
		return found;
	})().finally(() => (ffmpegDetecting = null));
	return ffmpegDetecting;
}

// ---------------------------------------------------------------- scanning

/** Collect audio files below `root` (folder image per directory). Returns true when truncated. */
async function walk(root: string, out: { path: string; cover: string }[], seenDirs: Set<string>): Promise<boolean> {
	const stack = [root];
	while (stack.length) {
		const dir = stack.pop()!;
		const real = await realpath(dir).catch(() => dir);
		if (seenDirs.has(real)) continue; // symlink loops, overlapping folders
		seenDirs.add(real);
		const entries = await readdir(dir, { withFileTypes: true }).catch(() => null);
		if (!entries) continue;
		const names: string[] = [];
		const audio: string[] = [];
		for (const e of entries) {
			if (e.name.startsWith(".")) continue; // hidden files and macOS "._" resource forks
			const full = path.join(dir, e.name);
			let isDir = e.isDirectory();
			let isFile = e.isFile();
			if (e.isSymbolicLink()) {
				const s = await stat(full).catch(() => null);
				isDir = !!s?.isDirectory();
				isFile = !!s?.isFile();
			}
			if (isDir) {
				if (!SKIP_DIRS.has(e.name.toLowerCase())) stack.push(full);
			} else if (isFile) {
				names.push(e.name);
				if (AUDIO_EXT.has(path.extname(e.name).toLowerCase())) audio.push(full);
			}
		}
		if (!audio.length) continue;
		const coverName = pickCover(names);
		dirCovers.set(dir, coverName ? path.join(dir, coverName) : null);
		const cover = coverName ? path.join(dir, coverName) : "embedded";
		for (const a of audio) {
			if (out.length >= MAX_FILES) return true;
			out.push({ path: a, cover });
		}
		progress.found = out.length;
	}
	return false;
}

const firstNumber = (n: number | null | undefined): number | undefined => (typeof n === "number" && n > 0 ? n : undefined);

/** "01 - Title.flac" -> "Title" (only used when a file has no title tag). */
const titleFromName = (file: string): string =>
	path
		.basename(file, path.extname(file))
		.replace(/^\s*\d{1,3}\s*[-._)]\s*/, "")
		.trim() || path.basename(file);

async function playModeOf(file: string, ext: string, f: Fmt): Promise<PlayMode> {
	if (f.sampleRate > MAX_SAMPLE_RATE) return "ffmpeg";
	switch (ext) {
		case ".flac":
		case ".mp3":
			return "direct";
		case ".wav":
		case ".wave":
			return f.codec === "pcm" && f.bits > 0 && f.bits <= 32 ? "direct" : "ffmpeg";
		case ".aif":
		case ".aiff":
		case ".aifc":
			return (await readAiff(file).catch(() => null)) ? "aiff" : "ffmpeg";
		case ".m4a":
		case ".alac":
		case ".aac":
			return f.codec === "aac" || f.codec === "flac" || f.codec === "mp3" ? "direct" : "ffmpeg";
		case ".ogg":
		case ".oga":
		case ".opus":
			return f.codec === "vorbis" || f.codec === "opus" || f.codec === "flac" ? "direct" : "ffmpeg";
		default:
			return "ffmpeg"; // WavPack, APE, DSD, WMA
	}
}

/** null = unreadable, "no-length" = readable but without a known duration. */
async function parseEntry(file: string, cover: string, sig: string, size: number): Promise<LocalEntry | "no-length" | null> {
	const ext = path.extname(file).toLowerCase();
	let meta: IAudioMetadata;
	try {
		meta = await parseFile(file, { skipCovers: true, duration: false });
		// VBR MP3/AAC without a header: only a full pass tells the duration (needed for matching).
		if (!meta.format.duration) meta = await parseFile(file, { skipCovers: true, duration: true });
	} catch {
		return null;
	}
	const f = await formatOf(file, meta, ext);
	// Unknown length (e.g. a FLAC whose STREAMINFO has total_samples = 0): such a file can't
	// be matched to TIDAL tracks or seeked, and Chromium refuses some of them outright.
	if (!f.duration) return "no-length";
	const mode = await playModeOf(file, ext, f);
	const c = meta.common;
	const lossless = LOSSLESS_CODECS.has(f.codec);
	const artists = c.artists?.length ? c.artists : c.artist ? [c.artist] : c.albumArtist ? [c.albumArtist] : [];
	const bitrate = meta.format.bitrate ? meta.format.bitrate / 1000 : (size * 8) / f.duration / 1000;
	return {
		path: file,
		sig,
		title: c.title?.trim() || titleFromName(file),
		artists,
		albumArtist: c.albumArtist ?? "",
		album: c.album ?? "",
		trackNo: firstNumber(c.trackNumber),
		discNo: firstNumber(c.discNumber),
		durationSec: Math.round(f.duration * 1000) / 1000,
		codec: f.codec,
		container: containerOf(ext),
		sampleRateHz: f.sampleRate || undefined,
		bitDepth: lossless && f.bits ? f.bits : undefined, // a lossy codec has no real bit depth
		channels: f.channels || undefined,
		bitrateKbps: Math.round(bitrate),
		mode,
		cover,
	};
}

// ---------------------------------------------------------------- exports

/** Port + per-session key of the local server (started on first use). */
export async function localServerInfo(): Promise<ServerInfo> {
	return { port: await ensureServer(), key };
}

/**
 * Set the folders the server may serve from and the ffmpeg setting. ffmpeg is not run
 * here; `redetect` forgets an earlier result so the next file that needs it looks again.
 */
export async function configureLocal(folders: string[], ffmpeg: string, redetect = false): Promise<FfmpegInfo> {
	roots = folders.filter((f) => path.isAbsolute(f)).map((f) => path.resolve(f));
	dirCovers.clear();
	const setting = (ffmpeg ?? "").trim();
	if (redetect || setting !== ffmpegSetting) {
		ffmpegSetting = setting;
		ffmpegInfo = { path: null, version: null, checked: false };
	}
	return ffmpegInfo;
}

export async function localScanProgress(): Promise<ScanProgress> {
	return progress;
}

/**
 * Scan the folders. `known` maps path -> signature of the previous scan: those files
 * are only stat'ed, not parsed again.
 */
export async function scanLocal(folders: string[], known: Record<string, string>, opts: { knownNeedFfmpeg: boolean }): Promise<ScanResult> {
	const t0 = Date.now();
	// An empty result would read as "all files gone" - refuse instead.
	if (progress.running) throw new Error("A local scan is already running");
	const result: ScanResult = {
		entries: [],
		unchanged: [],
		files: 0,
		skippedNeedsFfmpeg: 0,
		skippedNoLength: 0,
		failed: 0,
		missingRoots: [],
		truncated: false,
		tookMs: 0,
		ffmpeg: ffmpegInfo,
	};
	progress = { running: true, found: 0, done: 0 };
	dirCovers.clear();
	ffLayouts.clear();
	try {
		// Indexed ALAC/DSD/... tracks stay playable only with ffmpeg: check it for them too.
		if (opts.knownNeedFfmpeg) await ensureFfmpeg();
		const files: { path: string; cover: string }[] = [];
		const seenDirs = new Set<string>();
		for (const folder of folders) {
			const root = path.resolve(folder);
			const st = await stat(root).catch(() => null);
			if (!st?.isDirectory()) {
				result.missingRoots.push(folder);
				continue;
			}
			if (await walk(root, files, seenDirs)) result.truncated = true;
		}
		result.files = files.length;
		progress.found = files.length;

		await runPool(files, SCAN_CONCURRENCY, async ({ path: file, cover }) => {
			try {
				const st = await stat(file);
				const sig = `${st.size}:${Math.round(st.mtimeMs)}`;
				if (known[file] === sig) {
					result.unchanged.push({ path: file, cover });
					return;
				}
				const entry = await parseEntry(file, cover, sig, st.size);
				if (!entry) result.failed++;
				else if (entry === "no-length") result.skippedNoLength++;
				else if (entry.mode === "ffmpeg" && !(await ensureFfmpeg()).path) result.skippedNeedsFfmpeg++;
				else result.entries.push(entry);
			} catch {
				result.failed++;
			} finally {
				progress.done++;
			}
		});
	} finally {
		progress = { ...progress, running: false };
	}
	result.ffmpeg = ffmpegInfo;
	result.tookMs = Date.now() - t0;
	return result;
}

/** Native folder picker (multi-select). Empty when cancelled. Uses the dialog Luna exposes (no extra prompt). */
export async function pickLocalFolders(): Promise<string[]> {
	try {
		const show = (globalThis as any).luna?.showOpenDialog;
		if (typeof show !== "function") return [];
		const r = await show({ title: "Add music folder", properties: ["openDirectory", "multiSelections", "dontAddToRecent"] });
		return r?.canceled ? [] : ((r?.filePaths ?? []) as string[]);
	} catch {
		return [];
	}
}

/** Stop the server and every running ffmpeg (plugin unload). */
export async function stopLocal(): Promise<void> {
	for (const c of children) {
		try {
			c.kill("SIGKILL");
		} catch {
			/* already gone */
		}
	}
	children.clear();
	const s = server;
	await new Promise<void>((resolve) => {
		if (!s) return resolve();
		s.close(() => resolve());
		s.closeAllConnections?.(); // keep-alive sockets would hold close() open
	});
	server = null;
	serverPort = 0;
	starting = null;
}
