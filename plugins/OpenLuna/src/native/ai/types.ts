export type LlmProviderType =
	| "openai"
	| "openrouter"
	| "groq"
	| "together"
	| "anthropic"
	| "gemini"
	| "ollama"
	| "lmstudio"
	| "vllm"
	| "openai-compatible";

export type StructuredOutputMode = "auto" | "json-schema" | "tool-call" | "json-object";

export interface LlmProfileConfig {
	id: string;
	displayName: string;
	providerType: LlmProviderType;
	baseUrl: string;
	modelId: string;
	keyId?: string;
	hasApiKey: boolean;
	keyHint?: string;
	temperature: number;
	maxTokens: number;
	timeoutMs: number;
	structuredMode: StructuredOutputMode;
	lastTestedAt?: number;
	lastTestOk?: boolean;
}

export interface SaveLlmProfileInput {
	id?: string;
	displayName: string;
	providerType: LlmProviderType;
	baseUrl?: string;
	modelId: string;
	temperature?: number;
	maxTokens?: number;
	timeoutMs?: number;
	structuredMode?: StructuredOutputMode;
}

export interface LlmModelInfo {
	id: string;
	name: string;
	contextLength?: number;
	sizeLabel?: string;
}

export interface ConnectionTestResult {
	ok: boolean;
	latencyMs: number;
	version?: string;
	error?: string;
}

export interface PatchCompletionRequest {
	systemPrompt: string;
	userMessage: string;
	schema: Record<string, unknown>;
}

export interface PatchCompletionResult {
	rawPatch: unknown;
	model: string;
	latencyMs: number;
	usage?: {
		promptTokens?: number;
		completionTokens?: number;
	};
}
