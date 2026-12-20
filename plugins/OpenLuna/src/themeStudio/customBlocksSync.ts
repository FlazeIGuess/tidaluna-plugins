import type { LunaUnload, LunaUnloads } from "@luna/core";
import { observe, safeInterval, safeTimeout } from "@luna/lib";

import { cleanupCustomBlocks, reconcileCustomBlocks } from "./customBlocks";
import type { CustomBlock } from "./schema";

// TIDAL re-renders in bursts: wait for one to settle before mounting the blocks again
const REMOUNT_DELAY_MS = 80;
// Clock blocks show minutes, so a few ticks a minute keep them current
const CLOCK_TICK_MS = 15_000;

const isValidSelector = (selector: string): boolean => {
	try {
		document.createDocumentFragment().querySelector(selector);
		return true;
	} catch {
		return false;
	}
};

/**
 * Keeps custom blocks mounted while TIDAL re-renders the elements they hang off, until `unloads` run.
 * Returns the function that sets which blocks are shown.
 */
export const syncCustomBlocks = (unloads: LunaUnloads): ((blocks: CustomBlock[]) => void) => {
	let blocks: CustomBlock[] = [];
	let pendingRemount: LunaUnload | undefined;
	let clockTick: LunaUnload | undefined;
	const anchorWatchers = new Map<string, LunaUnload>();

	const remount = () => reconcileCustomBlocks(blocks);
	const scheduleRemount = () => {
		pendingRemount?.();
		pendingRemount = safeTimeout(unloads, remount, REMOUNT_DELAY_MS);
	};

	// Only a new anchor element can strand a block, so that is all that is watched (observe would throw on a bad selector)
	const watchAnchors = (enabledBlocks: CustomBlock[]) => {
		const selectors = new Set(enabledBlocks.map(({ mountSelector }) => mountSelector).filter(isValidSelector));
		for (const [selector, unwatch] of anchorWatchers) {
			if (selectors.has(selector)) continue;
			unwatch();
			anchorWatchers.delete(selector);
		}
		for (const selector of selectors) {
			if (!anchorWatchers.has(selector)) anchorWatchers.set(selector, observe(unloads, selector, scheduleRemount));
		}
	};

	const syncClock = (enabledBlocks: CustomBlock[]) => {
		const hasClock = enabledBlocks.some(({ kind }) => kind === "clock");
		if (hasClock && clockTick === undefined) clockTick = safeInterval(unloads, remount, CLOCK_TICK_MS);
		if (!hasClock && clockTick !== undefined) {
			clockTick();
			clockTick = undefined;
		}
	};

	unloads.add(() => cleanupCustomBlocks());

	return (nextBlocks) => {
		blocks = nextBlocks;
		const enabledBlocks = nextBlocks.filter(({ enabled }) => enabled);
		reconcileCustomBlocks(nextBlocks);
		watchAnchors(enabledBlocks);
		syncClock(enabledBlocks);
	};
};
