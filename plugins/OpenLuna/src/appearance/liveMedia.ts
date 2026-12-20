import type { LunaUnload } from "@luna/core";
import { MediaItem } from "@luna/lib";
import { store as obyStore } from "oby";

import { trace, unloads } from "../index.safe";
import type { AppearanceRuntime } from "./buildCss";
import { extractDominantAccentHex } from "./colorUtils";
import type { AppearanceConfig } from "./schema";

const AMBIENT_ROOT_ID = "openluna-ambient-bg";
const AMBIENT_LAYER_ID = "openluna-ambient-bg-layer";
const COVER_SAMPLE_PX = 24;

/** What the playing track adds to the theme: its cover for the ambient backdrop, the accent sampled from it */
export const liveAppearanceRuntime = obyStore<AppearanceRuntime>({});

let mediaUnload: LunaUnload | undefined;
let activeCoverRequest = 0;
let activeConfig: AppearanceConfig | undefined;
let runtimeChangeHook: (() => void) | undefined;

export const setAppearanceRuntimeListener = (cb: () => void): void => {
	runtimeChangeHook = cb;
};

const syncAmbientElement = (enabled: boolean): void => {
	const existing = document.getElementById(AMBIENT_ROOT_ID);
	if (!enabled) return existing?.remove();
	if (existing) return;

	const container = document.createElement("div");
	container.id = AMBIENT_ROOT_ID;
	const layer = document.createElement("div");
	layer.id = AMBIENT_LAYER_ID;
	container.appendChild(layer);
	document.body.prepend(container);
};

unloads.add(() => {
	syncAmbientElement(false);
	mediaUnload?.();
	mediaUnload = undefined;
});

const sampleCoverAccent = (url: string): Promise<string | undefined> =>
	new Promise((resolve) => {
		const img = new Image();
		img.crossOrigin = "anonymous";
		img.onload = () => {
			const canvas = document.createElement("canvas");
			canvas.width = COVER_SAMPLE_PX;
			canvas.height = COVER_SAMPLE_PX;
			const ctx = canvas.getContext("2d");
			if (ctx === null) return resolve(undefined);
			ctx.drawImage(img, 0, 0, COVER_SAMPLE_PX, COVER_SAMPLE_PX);
			// A cover served without CORS headers taints the canvas and getImageData throws: no accent then
			try {
				resolve(extractDominantAccentHex(ctx.getImageData(0, 0, COVER_SAMPLE_PX, COVER_SAMPLE_PX).data));
			} catch {
				resolve(undefined);
			}
		};
		img.onerror = () => resolve(undefined);
		img.src = url;
	});

const handleMediaItem = async (mediaItem: MediaItem | undefined): Promise<void> => {
	const requestId = ++activeCoverRequest;
	if (mediaItem === undefined) return;
	// Tracks without artwork keep the accent-tinted backdrop
	const url = await mediaItem.coverUrl({ res: "320" }).catch(() => undefined);
	// A newer track started while the cover resolved
	if (requestId !== activeCoverRequest) return;

	let changed = false;
	if (liveAppearanceRuntime.ambientCoverUrl !== url) {
		liveAppearanceRuntime.ambientCoverUrl = url;
		changed = true;
	}

	const accentHex = activeConfig?.dynamicCoverAccent && url !== undefined ? await sampleCoverAccent(url) : undefined;
	if (requestId !== activeCoverRequest) return;
	if (liveAppearanceRuntime.dynamicAccentHex !== accentHex) {
		liveAppearanceRuntime.dynamicAccentHex = accentHex;
		changed = true;
	}

	if (changed) runtimeChangeHook?.();
};

const onMediaItem = (mediaItem: MediaItem | undefined) => handleMediaItem(mediaItem).catch(trace.err.withContext("liveMedia.handleMediaItem"));
const readPlayingItem = () => MediaItem.fromPlaybackContext().then(onMediaItem, trace.err.withContext("liveMedia.fromPlaybackContext"));

/** Mounts the ambient backdrop and follows the playing track while the active theme needs either */
export const syncAmbientAndMedia = (cfg: AppearanceConfig): void => {
	const isAccentToggled = activeConfig?.dynamicCoverAccent !== cfg.dynamicCoverAccent;
	activeConfig = cfg;
	syncAmbientElement(cfg.ambientBackdrop);

	const needsMedia = cfg.ambientBackdrop || cfg.dynamicCoverAccent;
	if (!needsMedia) {
		mediaUnload?.();
		mediaUnload = undefined;
		return;
	}
	if (mediaUnload !== undefined) {
		// Turning the cover accent on or off resamples the current track instead of waiting for the next one
		if (isAccentToggled) readPlayingItem();
		return;
	}
	mediaUnload = MediaItem.onMediaTransition(unloads, onMediaItem);
	readPlayingItem();
};
