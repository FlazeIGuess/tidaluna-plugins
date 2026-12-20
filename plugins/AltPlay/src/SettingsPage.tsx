import React from "react";
import { LunaSettings, LunaTextSetting, LunaButtonSetting, LunaSwitchSetting } from "@luna/ui";
import { finishQuickConnect, jellyfinProvider, pollQuickConnect, startQuickConnect } from "./providers/jellyfin";
import { applyLocalConfig, LOCAL_ID, localStatus, type LocalStatus, parseFolders, pickFolders, scanProgress } from "./providers/local";
import { getProviderConfig } from "./store";
import { settings } from "./settings";
import { isSyncing, libraryCount, libraryCounts, syncLibrary } from "./library";

const Section = ({ children }: { children: React.ReactNode }) => (
	<div
		style={{
			margin: "20px 0 4px",
			fontSize: "12px",
			fontWeight: 700,
			letterSpacing: "0.08em",
			textTransform: "uppercase",
			color: "rgba(255,255,255,0.6)",
		}}
	>
		{children}
	</div>
);

const NEEDS_FFMPEG = "ALAC, DSD, WavPack and APE";

function ffmpegDesc(s: LocalStatus): string {
	if (s.ffmpeg.path) return `Found: ${s.ffmpeg.version ?? "ffmpeg"} (${s.ffmpeg.path}). Used to decode ${NEEDS_FFMPEG} losslessly.`;
	if (!s.ffmpeg.checked)
		return `Only needed for ${NEEDS_FFMPEG}; FLAC, WAV, AIFF, MP3, AAC and Ogg play without it. Looked for automatically once such files are found. Leave empty to auto-detect, or enter the path to ffmpeg.`;
	return `Not found, so ${NEEDS_FFMPEG} files are skipped. Install ffmpeg or enter its path, then Save & scan.`;
}

function localSummary(s: LocalStatus): string {
	const count = libraryCounts()[LOCAL_ID] ?? 0;
	if (!s.folders.length) return "Add a folder to play your own files, up to hi-res (24-bit/192kHz and beyond).";
	const r = s.lastScan;
	if (!r) return `${count} tracks indexed from ${s.folders.length} folder${s.folders.length === 1 ? "" : "s"}.`;
	const parts = [`${count} tracks indexed (${r.files} files, ${(r.tookMs / 1000).toFixed(1)} s)`];
	if (r.skippedNeedsFfmpeg) parts.push(`${r.skippedNeedsFfmpeg} skipped: need ffmpeg`);
	if (r.skippedNoLength) parts.push(`${r.skippedNoLength} skipped: no length info`);
	if (r.failed) parts.push(`${r.failed} unreadable`);
	if (r.missingRoots.length) parts.push(`not reachable: ${r.missingRoots.join(", ")}`);
	if (r.truncated) parts.push("stopped at 250,000 files");
	return parts.join(" · ");
}

export const Settings = () => {
	const cfg = getProviderConfig("jellyfin");
	const [serverUrl, setServerUrl] = React.useState(cfg?.serverUrl ?? "");
	const [username, setUsername] = React.useState(cfg?.userName ?? "");
	const [password, setPassword] = React.useState("");
	const [busy, setBusy] = React.useState(false);
	const [autoPlay, setAutoPlay] = React.useState(settings.autoPlay);
	const [onlyBetter, setOnlyBetter] = React.useState(settings.onlyBetterQuality);
	const [status, setStatus] = React.useState(
		jellyfinProvider.isAuthenticated() ? `Connected as ${jellyfinProvider.currentUser()}` : "Not connected",
	);

	const [qcCode, setQcCode] = React.useState<string | null>(null);
	const qcTimer = React.useRef<ReturnType<typeof setInterval> | null>(null);

	// --- local files
	const [folders, setFolders] = React.useState(settings.localFolders);
	const [ffmpegPath, setFfmpegPath] = React.useState(settings.ffmpegPath);
	const [local, setLocal] = React.useState<LocalStatus>(localStatus());
	const [scanText, setScanText] = React.useState<string | null>(null);
	const scanTimer = React.useRef<ReturnType<typeof setInterval> | null>(null);
	const stopScanTimer = () => {
		if (scanTimer.current) clearInterval(scanTimer.current);
		scanTimer.current = null;
	};
	React.useEffect(() => stopScanTimer, []);

	/** Save folders + ffmpeg setting, apply them natively and rescan the local library. */
	const scanLocalNow = async (folderText = folders) => {
		if (scanTimer.current) return;
		settings.localFolders = folderText;
		settings.ffmpegPath = ffmpegPath;
		setScanText("Preparing…");
		await applyLocalConfig(true);
		setLocal(localStatus());
		scanTimer.current = setInterval(async () => {
			const p = await scanProgress().catch(() => null);
			if (p?.running) setScanText(p.found ? `Scanning… ${p.done} / ${p.found} files` : "Looking for files…");
		}, 500);
		try {
			await syncLibrary(true, [LOCAL_ID]); // also drops local tracks when no folder is left
		} finally {
			stopScanTimer();
			setScanText(null);
			setLocal(localStatus());
		}
	};

	const addFolders = async () => {
		const picked = await pickFolders();
		if (!picked.length) return;
		const next = parseFolders([folders, ...picked].join("\n")).join("\n");
		setFolders(next);
		await scanLocalNow(next);
	};

	const stopQuickConnect = () => {
		if (qcTimer.current) {
			clearInterval(qcTimer.current);
			qcTimer.current = null;
		}
		setQcCode(null);
	};
	React.useEffect(() => stopQuickConnect, []);

	const connect = async () => {
		setBusy(true);
		setStatus("Connecting…");
		try {
			const r = await jellyfinProvider.connect(serverUrl, username, password);
			if (r.ok) {
				setStatus(`Connected as ${r.userName}`);
				setPassword("");
				void syncLibrary(true);
			} else {
				setStatus(`Failed: ${r.error}`);
			}
		} finally {
			setBusy(false);
		}
	};

	const quickConnect = async () => {
		if (qcCode) {
			stopQuickConnect();
			setStatus("Quick Connect cancelled");
			return;
		}
		setStatus("Starting Quick Connect…");
		const r = await startQuickConnect(serverUrl);
		if (!r.ok) {
			setStatus(`Quick Connect failed: ${r.error}`);
			return;
		}
		setQcCode(r.code);
		setStatus(`Code: ${r.code} - enter it in Jellyfin (Settings → Quick Connect)`);
		const secret = r.secret;
		const startedAt = Date.now();
		qcTimer.current = setInterval(async () => {
			if (Date.now() - startedAt > 120_000) {
				stopQuickConnect();
				setStatus("Quick Connect timed out - try again");
				return;
			}
			const s = await pollQuickConnect(serverUrl, secret);
			if (!s.authenticated) return;
			stopQuickConnect();
			const c = await finishQuickConnect(serverUrl, secret);
			if (c.ok) {
				setStatus(`Connected as ${c.userName}`);
				setUsername(c.userName);
				void syncLibrary(true);
			} else {
				setStatus(`Failed: ${c.error}`);
			}
		}, 2500);
	};

	const disconnect = () => {
		stopQuickConnect();
		jellyfinProvider.disconnect();
		setStatus("Not connected");
	};

	return (
		<LunaSettings>
			<div
				style={{
					margin: "0 0 12px",
					padding: "10px 14px",
					borderRadius: "8px",
					border: "1px solid rgba(255,207,92,0.4)",
					background: "rgba(255,207,92,0.10)",
					color: "rgba(255,255,255,0.85)",
					fontSize: "13px",
					lineHeight: "1.45",
				}}
			>
				<strong style={{ color: "var(--altplay-gold, #ffcf5c)" }}>AltPlay is in BETA.</strong> It works, but
				expect rough edges and the occasional glitch after TIDAL updates. Please don't rely on it as your only way
				to play music, and report anything that misbehaves.
			</div>
			<LunaSwitchSetting
				title="Automatically play from your library"
				desc="When a strict match is found in Jellyfin or your local folders, play your file instead of TIDAL's stream."
				checked={autoPlay}
				onChange={(_: unknown, c: boolean) => setAutoPlay((settings.autoPlay = c))}
			/>
			<LunaSwitchSetting
				title="Only replace when better quality"
				desc="Replace TIDAL's audio only if your file is in a higher tier (lossy < lossless < hi-res) than what TIDAL streams. A per-song 'on' override still forces AltPlay."
				checked={onlyBetter}
				onChange={(_: unknown, c: boolean) => setOnlyBetter((settings.onlyBetterQuality = c))}
			/>
			<Section>Jellyfin</Section>
			<LunaTextSetting
				title="Jellyfin server URL"
				desc="e.g. http://192.168.1.10:8096"
				value={serverUrl}
				onChange={(e: any) => setServerUrl(e.target.value)}
			/>
			<LunaTextSetting title="Username" value={username} onChange={(e: any) => setUsername(e.target.value)} />
			<LunaTextSetting title="Password" type="password" value={password} onChange={(e: any) => setPassword(e.target.value)} />
			<LunaButtonSetting title="Jellyfin connection" desc={status} disabled={busy} onClick={connect}>
				{busy ? "Connecting…" : "Connect"}
			</LunaButtonSetting>
			<LunaButtonSetting
				title="Quick Connect"
				desc={
					qcCode
						? `Code: ${qcCode} - enter it in your Jellyfin app under Settings → Quick Connect. Waiting for approval…`
						: "Sign in without a password: get a code and approve it in your Jellyfin app."
				}
				disabled={busy}
				onClick={() => void quickConnect()}
			>
				{qcCode ? "Cancel" : "Quick Connect"}
			</LunaButtonSetting>
			<LunaButtonSetting title="Sign out" desc="Clear the stored Jellyfin login." onClick={disconnect}>
				Disconnect
			</LunaButtonSetting>
			<Section>Local files</Section>
			<LunaTextSetting
				title="Music folders"
				desc="One folder per line, subfolders included. FLAC, WAV, AIFF, MP3, AAC and Ogg play directly; hi-res files keep their full bit depth and sample rate."
				multiline
				minRows={2}
				maxRows={8}
				sx={{ marginTop: 0.25 }}
				value={folders}
				onChange={(e: any) => setFolders(e.target.value)}
				onBlur={() => (settings.localFolders = folders)}
			/>
			<LunaButtonSetting title="Add folder" desc="Pick one or more folders with the system dialog, then scan them." disabled={!!scanText} onClick={() => void addFolders()}>
				Add folder…
			</LunaButtonSetting>
			<LunaTextSetting
				title="ffmpeg (optional)"
				desc={ffmpegDesc(local)}
				value={ffmpegPath}
				placeholder="auto-detect"
				onChange={(e: any) => setFfmpegPath(e.target.value)}
				onBlur={() => (settings.ffmpegPath = ffmpegPath)}
			/>
			<LunaButtonSetting title="Local library" desc={scanText ?? localSummary(local)} disabled={!!scanText} onClick={() => void scanLocalNow()}>
				{scanText ? "Scanning…" : "Save & scan"}
			</LunaButtonSetting>
			<Section>Library</Section>
			<LunaButtonSetting
				title="Library index"
				desc={`${libraryCount()} tracks indexed. Used for track-list markers, instant matching and the AltPlay library page.`}
				disabled={isSyncing()}
				onClick={() => void syncLibrary(true)}
			>
				{isSyncing() ? "Syncing…" : "Sync now"}
			</LunaButtonSetting>
		</LunaSettings>
	);
};
