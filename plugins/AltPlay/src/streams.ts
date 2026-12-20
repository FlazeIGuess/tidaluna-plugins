import type { LibraryTrack, ProviderMatch } from "./providers/types";
import { getProvider } from "./providers/registry";
import { proxiedStreamUrl } from "./proxy.native";
import { trace } from "./trace";

/** Provider-agnostic stream + artwork URLs, shared by the engine, library player, page and search. */

/** URL for the <audio> element, "" when the track cannot be played right now. */
export async function playableUrl(match: ProviderMatch): Promise<string> {
	const provider = getProvider(match.providerId);
	if (provider?.playUrl) {
		try {
			return await provider.playUrl(match);
		} catch (e) {
			trace.warn(`${provider.label}: no playable URL:`, String(e));
			return "";
		}
	}
	const direct = match.streamUrl || provider?.streamUrl?.(match) || "";
	if (!direct) return "";
	// Stream through the native localhost proxy - the renderer's own requests to
	// the media server can stall indefinitely (see proxy.native.ts).
	try {
		return await proxiedStreamUrl(direct);
	} catch (e) {
		trace.warn("Proxy setup failed, falling back to direct URL:", String(e));
		return direct;
	}
}

/** Artwork of a library track at roughly `size` px, or null. */
export function coverUrl(t: LibraryTrack, size: number): string | null {
	const provider = getProvider(t.providerId);
	return provider?.coverUrl ? provider.coverUrl(t, size) : t.imageUrl;
}

/** Human-readable name of a provider ("Jellyfin", "Local files"). */
export const providerLabel = (providerId: string): string => getProvider(providerId)?.label ?? providerId;

/** Stream URLs carry credentials (api_key / k) - never log them. */
export const redactUrl = (url: string): string => url.replace(/([?&](?:api_key|k)=)[^&]+/g, "$1***");
