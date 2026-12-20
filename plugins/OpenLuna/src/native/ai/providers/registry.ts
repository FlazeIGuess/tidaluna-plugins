import type { LlmProviderType } from "../types";
import { AnthropicAdapter } from "./anthropic";
import type { LlmProviderAdapter } from "./base";
import { GeminiAdapter } from "./gemini";
import { OllamaAdapter } from "./ollama";
import { OpenAICompatAdapter } from "./openaiCompat";

const ADAPTERS: readonly LlmProviderAdapter[] = [
	OpenAICompatAdapter,
	AnthropicAdapter,
	GeminiAdapter,
	OllamaAdapter,
];

export const getProviderAdapter = (providerType: LlmProviderType): LlmProviderAdapter => {
	const found = ADAPTERS.find((a) => a.supportedTypes.includes(providerType));
	if (!found) throw new Error(`Unsupported LLM provider type: ${providerType}`);
	return found;
};
