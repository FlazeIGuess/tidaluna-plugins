// Main-process side of the AI theme designer: provider profiles, OS-encrypted API keys and the LLM calls.
// API keys never leave this process; the renderer only ever sees a masked hint.
import {
	deleteProfile as removeProfile,
	getProfile,
	listProfiles as readProfiles,
	markProfileTested,
	saveProfile as storeProfile,
} from "./profileStore";
import { getProviderAdapter } from "./providers/registry";
import { resolveApiKey } from "./secretStore";
import type {
	ConnectionTestResult,
	LlmModelInfo,
	LlmProfileConfig,
	PatchCompletionRequest,
	PatchCompletionResult,
	SaveLlmProfileInput,
} from "./types";
import { validateProviderUrl } from "./urlGuard";

const MAX_CONTEXT_BYTES = 32_768;
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 10;

const activeControllers = new Map<string, AbortController>();
let recentRequestTimes: number[] = [];

// Any page code can call these exports, so paid remote calls are capped: one at a time, ten a minute
const enforceRateLimit = (): void => {
	if (activeControllers.size > 0) throw new Error("An AI design request is already running. Cancel it or wait for completion.");
	const now = Date.now();
	recentRequestTimes = recentRequestTimes.filter((time) => now - time < RATE_WINDOW_MS);
	if (recentRequestTimes.length >= MAX_REQUESTS_PER_WINDOW) throw new Error("AI rate limit reached (max 10 requests per minute).");
	recentRequestTimes.push(now);
};

const requireProfile = (profileId: string): LlmProfileConfig => {
	const profile = getProfile(profileId);
	if (profile === undefined) throw new Error(`Unknown LLM profile "${profileId}"`);
	validateProviderUrl(profile.providerType, profile.baseUrl);
	return profile;
};

/** A profile that is not saved yet, so "Auto-Detect Models" works before the user saves the form */
const draftProfile = (draft: SaveLlmProfileInput, draftApiKey?: string): { profile: LlmProfileConfig; apiKey?: string } => {
	const { url } = validateProviderUrl(draft.providerType, draft.baseUrl);
	const profile: LlmProfileConfig = {
		id: draft.id ?? "draft",
		displayName: draft.displayName || "Draft",
		providerType: draft.providerType,
		baseUrl: url,
		modelId: draft.modelId || "",
		hasApiKey: Boolean(draftApiKey?.trim()),
		temperature: draft.temperature ?? 0.25,
		maxTokens: draft.maxTokens ?? 2048,
		timeoutMs: draft.timeoutMs ?? 15_000,
		structuredMode: draft.structuredMode ?? "auto",
	};
	const savedKeyId = draft.id === undefined ? undefined : getProfile(draft.id)?.keyId;
	const apiKey = draftApiKey?.trim() || resolveApiKey(savedKeyId, url);
	return { profile, apiKey };
};

export const listProfiles = async (): Promise<LlmProfileConfig[]> => readProfiles();

export const saveProfile = async (input: SaveLlmProfileInput, apiKey?: string): Promise<LlmProfileConfig> => storeProfile(input, apiKey);

export const deleteProfile = async (profileId: string): Promise<void> => removeProfile(profileId);

export const testConnection = async (profileId: string): Promise<ConnectionTestResult> => {
	const profile = requireProfile(profileId);
	const apiKey = resolveApiKey(profile.keyId, profile.baseUrl);
	const result = await getProviderAdapter(profile.providerType).testConnection({ profile, apiKey });
	markProfileTested(profile.id, result.ok);
	return result;
};

export const listModels = async (profileIdOrDraft: string | SaveLlmProfileInput, draftApiKey?: string): Promise<LlmModelInfo[]> => {
	if (typeof profileIdOrDraft === "string") {
		const profile = requireProfile(profileIdOrDraft);
		return getProviderAdapter(profile.providerType).listModels({ profile, apiKey: resolveApiKey(profile.keyId, profile.baseUrl) });
	}
	const { profile, apiKey } = draftProfile(profileIdOrDraft, draftApiKey);
	return getProviderAdapter(profile.providerType).listModels({ profile, apiKey });
};

export const generatePatch = async (args: {
	profileId: string;
	requestId: string;
	request: PatchCompletionRequest;
}): Promise<PatchCompletionResult> => {
	const profile = requireProfile(args.profileId);

	const payloadBytes = Buffer.byteLength(JSON.stringify(args.request ?? {}), "utf8");
	if (payloadBytes > MAX_CONTEXT_BYTES) throw new Error(`AI design context exceeds ${MAX_CONTEXT_BYTES} bytes limit`);

	enforceRateLimit();
	const controller = new AbortController();
	activeControllers.set(args.requestId, controller);
	try {
		const apiKey = resolveApiKey(profile.keyId, profile.baseUrl);
		return await getProviderAdapter(profile.providerType).completePatch({ profile, apiKey, signal: controller.signal }, args.request);
	} finally {
		activeControllers.delete(args.requestId);
	}
};

export const cancel = async (requestId: string): Promise<void> => {
	activeControllers.get(requestId)?.abort();
	activeControllers.delete(requestId);
};
