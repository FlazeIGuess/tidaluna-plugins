import { app } from "electron";
import { randomUUID } from "crypto";
import { existsSync, readFileSync, writeFileSync } from "fs";
import path from "path";

import { deleteApiKey, getApiKeyMeta, storeApiKey } from "./secretStore";
import type { LlmProfileConfig, SaveLlmProfileInput } from "./types";
import { DEFAULT_PROVIDER_MODELS, DEFAULT_PROVIDER_URLS, validateProviderUrl } from "./urlGuard";

interface StoredProfile {
	id: string;
	displayName: string;
	providerType: LlmProfileConfig["providerType"];
	baseUrl: string;
	modelId: string;
	keyId?: string;
	temperature: number;
	maxTokens: number;
	timeoutMs: number;
	structuredMode: LlmProfileConfig["structuredMode"];
	lastTestedAt?: number;
	lastTestOk?: boolean;
}

interface ProfileStoreFile {
	version: 1;
	profiles: Record<string, StoredProfile>;
}

const PROFILES_FILE = "luna-ai-profiles.json";
// Local models on a CPU and remote models that reason before answering both take a while for a whole theme patch
const GENERATION_TIMEOUT_MS = 120_000;
const storePath = () => path.join(app.getPath("userData"), PROFILES_FILE);

let cached: ProfileStoreFile | undefined;

const clamp = (n: number | undefined, fallback: number, min: number, max: number): number =>
	n !== undefined && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;

const loadStore = (): ProfileStoreFile => {
	if (cached) return cached;
	try {
		const file = storePath();
		if (existsSync(file)) {
			const parsed = JSON.parse(readFileSync(file, "utf8")) as Partial<ProfileStoreFile>;
			if (parsed?.version === 1 && parsed.profiles && typeof parsed.profiles === "object") {
				cached = { version: 1, profiles: parsed.profiles as Record<string, StoredProfile> };
				return cached;
			}
		}
	} catch {
		// Start with clean default profile if file is corrupt
	}

	const defaultOllama: StoredProfile = {
		id: "ollama-local",
		displayName: "Ollama (Local)",
		providerType: "ollama",
		baseUrl: DEFAULT_PROVIDER_URLS.ollama,
		modelId: DEFAULT_PROVIDER_MODELS.ollama,
		temperature: 0.25,
		maxTokens: 2048,
		timeoutMs: GENERATION_TIMEOUT_MS,
		structuredMode: "auto",
	};
	cached = { version: 1, profiles: { [defaultOllama.id]: defaultOllama } };
	return cached;
};

const saveStore = (store: ProfileStoreFile): void => {
	writeFileSync(storePath(), JSON.stringify(store, null, 2), "utf8");
};

const toPublicProfile = (p: StoredProfile): LlmProfileConfig => {
	let origin = "";
	try {
		origin = new URL(p.baseUrl).origin;
	} catch {
		origin = "";
	}
	const meta = getApiKeyMeta(p.keyId, origin);
	return {
		...p,
		hasApiKey: meta.hasApiKey,
		keyHint: meta.keyHint,
	};
};

export const listProfiles = (): LlmProfileConfig[] => Object.values(loadStore().profiles).map(toPublicProfile);

export const getProfile = (profileId: string): LlmProfileConfig | undefined => {
	const found = loadStore().profiles[profileId];
	return found ? toPublicProfile(found) : undefined;
};

export const saveProfile = (input: SaveLlmProfileInput, apiKey?: string): LlmProfileConfig => {
	const store = loadStore();
	const normalizedProviderType = input.providerType === "openai-compatible" ? "openai" : input.providerType;
	const { url, origin } = validateProviderUrl(normalizedProviderType, input.baseUrl);
	const id = input.id && input.id.trim() ? input.id.trim().slice(0, 64) : `ai-${randomUUID()}`;
	const prev = store.profiles[id];

	let keyId = prev?.keyId;
	if (prev) {
		try {
			if (new URL(prev.baseUrl).origin !== origin && prev.keyId) {
				deleteApiKey(prev.keyId);
				keyId = undefined;
			}
		} catch {
			keyId = undefined;
		}
	}

	if (apiKey !== undefined) {
		const trimmed = apiKey.trim();
		if (trimmed) {
			const stored = storeApiKey(trimmed, origin, keyId);
			keyId = stored.keyId;
		} else if (keyId) {
			deleteApiKey(keyId);
			keyId = undefined;
		}
	}

	const next: StoredProfile = {
		id,
		displayName: input.displayName.trim().slice(0, 64) || `${normalizedProviderType} (${input.modelId})`,
		providerType: normalizedProviderType,
		baseUrl: url,
		modelId: input.modelId.trim().slice(0, 128) || DEFAULT_PROVIDER_MODELS[normalizedProviderType],
		keyId,
		temperature: Number(clamp(input.temperature, 0.25, 0, 1).toFixed(2)),
		maxTokens: Math.round(clamp(input.maxTokens, 2048, 256, 4096)),
		timeoutMs: Math.round(clamp(input.timeoutMs, GENERATION_TIMEOUT_MS, 5_000, 180_000)),
		structuredMode: input.structuredMode ?? "auto",
		lastTestedAt: prev?.lastTestedAt,
		lastTestOk: prev?.lastTestOk,
	};

	store.profiles[id] = next;
	saveStore(store);
	return toPublicProfile(next);
};

export const deleteProfile = (profileId: string): void => {
	const store = loadStore();
	const prev = store.profiles[profileId];
	if (!prev) return;
	if (prev.keyId) deleteApiKey(prev.keyId);
	delete store.profiles[profileId];
	saveStore(store);
};

export const markProfileTested = (profileId: string, ok: boolean): LlmProfileConfig | undefined => {
	const store = loadStore();
	const prev = store.profiles[profileId];
	if (!prev) return undefined;
	prev.lastTestedAt = Date.now();
	prev.lastTestOk = ok;
	saveStore(store);
	return toPublicProfile(prev);
};
