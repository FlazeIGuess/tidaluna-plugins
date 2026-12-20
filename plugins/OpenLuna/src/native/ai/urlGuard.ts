import type { LlmProviderType } from "./types";

export const DEFAULT_PROVIDER_URLS: Record<LlmProviderType, string> = {
	openai: "https://api.openai.com/v1",
	openrouter: "https://openrouter.ai/api/v1",
	groq: "https://api.groq.com/openai/v1",
	together: "https://api.together.xyz/v1",
	anthropic: "https://api.anthropic.com",
	gemini: "https://generativelanguage.googleapis.com",
	ollama: "http://127.0.0.1:11434",
	lmstudio: "http://127.0.0.1:1234/v1",
	vllm: "http://127.0.0.1:8000/v1",
	"openai-compatible": "https://api.openai.com/v1",
};

export const DEFAULT_PROVIDER_MODELS: Record<LlmProviderType, string> = {
	openai: "gpt-4.1-mini",
	openrouter: "anthropic/claude-3.5-sonnet",
	groq: "llama-3.3-70b-versatile",
	together: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
	anthropic: "claude-opus-5-5",
	gemini: "gemini-2.5-flash",
	ollama: "qwen2.5-coder:7b",
	lmstudio: "local-model",
	vllm: "local-model",
	"openai-compatible": "gpt-4.1-mini",
};

const LOCAL_PROVIDER_TYPES = new Set<LlmProviderType>(["ollama", "lmstudio", "vllm"]);

const isLoopbackHostname = (hostname: string): boolean => {
	const h = hostname.toLowerCase();
	return h === "127.0.0.1" || h === "localhost" || h === "::1" || h === "[::1]" || h.startsWith("127.");
};

export const isLocalProvider = (providerType: LlmProviderType, baseUrl: string): boolean => {
	if (LOCAL_PROVIDER_TYPES.has(providerType)) {
		try {
			return isLoopbackHostname(new URL(baseUrl).hostname);
		} catch {
			return false;
		}
	}
	try {
		return isLoopbackHostname(new URL(baseUrl).hostname);
	} catch {
		return false;
	}
};

/** Validates and normalizes an LLM provider base URL while leaving HTTP/HTTPS endpoint choice to the user. */
export const validateProviderUrl = (providerType: LlmProviderType, rawUrl?: string): { url: string; origin: string; isLocal: boolean } => {
	const candidate = (rawUrl?.trim() || DEFAULT_PROVIDER_URLS[providerType]).replace(/\/+$/, "");
	let parsed: URL;
	try {
		parsed = new URL(candidate);
	} catch {
		throw new Error(`Invalid provider URL: ${candidate}`);
	}

	if (parsed.username || parsed.password) {
		throw new Error("Embedded URL credentials are not allowed");
	}
	if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
		throw new Error(`Unsupported protocol "${parsed.protocol}"`);
	}

	const loopback = isLoopbackHostname(parsed.hostname);
	return { url: candidate, origin: parsed.origin, isLocal: loopback };
};
