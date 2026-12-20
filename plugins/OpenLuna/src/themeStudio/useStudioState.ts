import React from "react";
import { store as obyStore } from "oby";

import { liveAppearanceRuntime } from "../appearance/liveMedia";
import { studioLibrary, studioRuntime } from "./runtime";
import { clonePlain } from "./schema";

/** A snapshot of an oby store that re-renders the component whenever the store changes */
const useStoreSnapshot = <T>(store: object, snapshot: () => T): T => {
	const [value, setValue] = React.useState(snapshot);
	// obyStore.on returns its disposer, which is the effect's cleanup
	React.useEffect(() => obyStore.on(store, () => setValue(snapshot())), [store, snapshot]);
	return value;
};

// Plain copies: React state must not hold oby proxies, they keep changing underneath it
const snapshotLibrary = () => clonePlain(obyStore.unwrap(studioLibrary));
const snapshotRuntime = () => ({ ...obyStore.unwrap(studioRuntime) });
const snapshotLiveAppearance = () => ({ ...obyStore.unwrap(liveAppearanceRuntime) });

export const useStudioLibrary = () => useStoreSnapshot(studioLibrary, snapshotLibrary);
export const useStudioRuntime = () => useStoreSnapshot(studioRuntime, snapshotRuntime);
export const useLiveAppearance = () => useStoreSnapshot(liveAppearanceRuntime, snapshotLiveAppearance);
