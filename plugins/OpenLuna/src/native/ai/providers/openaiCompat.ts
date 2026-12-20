import { AiHttpError, extractJsonText, safeAiFetchJson, type AdapterContext, type LlmProviderAdapter } from "./base";
import type { ConnectionTestResult, LlmModelInfo, PatchCompletionRequest, PatchCompletionResult } from "../types";

const OFFICIAL_CLOUD_KEY_HOSTS = new Set(["api.openai.com", "openrouter.ai", "api.groq.com", "api.together.xyz"]);

const requiresApiKey = (baseUrl: string): boolean => {
	try {
		return OFFICIAL_CLOUD_KEY_HOSTS.has(new URL(baseUrl).hostname.toLowerCase());
	} catch {
		return false;
	}
};

const isFormatUnsupportedError = (err: unknown): boolean =>
	err instanceof AiHttpError && (err.status === 400 || err.status === 422);

const buildHeaders = (ctx: AdapterContext): Record<string, string> => {
	const headers: Record<string, string> = { "Content-Type": "application/json" };
	if (ctx.apiKey) headers.Authorization = `Bearer ${ctx.apiKey}`;
	if (ctx.profile.providerType === "openrouter") {
		headers["HTTP-Referer"] = "https://openluna.local";
		headers["X-Title"] = "OpenLuna Theme Studio";
	}
	return headers;
};

export const OpenAICompatAdapter: LlmProviderAdapter = {
	id: "openai-compat",
	supportedTypes: ["openai", "openrouter", "groq", "together", "lmstudio", "vllm", "openai-compatible"],

	async testConnection(ctx: AdapterContext): Promise<ConnectionTestResult> {
		const started = Date.now();
		try {
			const models = await this.listModels(ctx);
			return {
				ok: true,
				latencyMs: Date.now() - started,
				version: `${models.length} model(s)`,
			};
		} catch (err) {
			return {
				ok: false,
				latencyMs: Date.now() - started,
				error: (err as Error).message,
			};
		}
	},

	async listModels(ctx: AdapterContext): Promise<LlmModelInfo[]> {
		if (requiresApiKey(ctx.profile.baseUrl) && !ctx.apiKey) {
			throw new Error("API key is required");
		}
		const { data } = await safeAiFetchJson<{ data?: Array<{ id?: string; name?: string; context_length?: number }> }>(
			`${ctx.profile.baseUrl}/models`,
			{ method: "GET", headers: buildHeaders(ctx), signal: ctx.signal },
			Math.min(12_000, ctx.profile.timeoutMs),
		);
		const rows = Array.isArray(data?.data) ? data.data : [];
		return rows
			.filter((m): m is { id: string; name?: string; context_length?: number } => typeof m?.id === "string")
			.map((m) => ({
				id: m.id,
				name: m.name ?? m.id,
				contextLength: m.context_length,
			}))
			.slice(0, 120);
	},

	async completePatch(ctx: AdapterContext, req: PatchCompletionRequest): Promise<PatchCompletionResult> {
		if (requiresApiKey(ctx.profile.baseUrl) && !ctx.apiKey) {
			throw new Error("API key is required");
		}

		const headers = buildHeaders(ctx);
		const endpoint = `${ctx.profile.baseUrl}/chat/completions`;
		const messages = [
			{ role: "system", content: req.systemPrompt },
			{ role: "user", content: req.userMessage },
		];

		const sendBody = async (responseFormat?: Record<string, unknown>) => {
			const payload: Record<string, unknown> = {
				model: ctx.profile.modelId,
				messages,
				temperature: ctx.profile.temperature,
				max_tokens: ctx.profile.maxTokens,
			};
			if (responseFormat) payload.response_format = responseFormat;
			return safeAiFetchJson<{
				choices?: Array<{ message?: { content?: string } }>;
				model?: string;
				usage?: { prompt_tokens?: number; completion_tokens?: number };
			}>(
				endpoint,
				{
					method: "POST",
					headers,
					signal: ctx.signal,
					body: JSON.stringify(payload),
				},
				ctx.profile.timeoutMs,
			);
		};

		let resp;
		const useJsonSchema =
			ctx.profile.structuredMode === "json-schema" ||
			(ctx.profile.structuredMode === "auto" && (ctx.profile.providerType === "openai" || ctx.profile.providerType === "openrouter"));

		if (useJsonSchema) {
			try {
				resp = await sendBody({
					type: "json_schema",
					json_schema: { name: "theme_patch", strict: false, schema: req.schema },
				});
			} catch (err) {
				if (!isFormatUnsupportedError(err)) throw err;
				try {
					resp = await sendBody({ type: "json_object" });
				} catch (err2) {
					if (!isFormatUnsupportedError(err2)) throw err2;
					resp = await sendBody(undefined);
				}
			}
		} else {
			try {
				resp = await sendBody({ type: "json_object" });
			} catch (err) {
				if (!isFormatUnsupportedError(err)) throw err;
				resp = await sendBody(undefined);
			}
		}

		const content = resp.data.choices?.[0]?.message?.content;
		if (!content) throw new Error("Model returned an empty response");

		return {
			rawPatch: extractJsonText(content),
			model: resp.data.model ?? ctx.profile.modelId,
			latencyMs: resp.latencyMs,
			usage: resp.data.usage
				? { promptTokens: resp.data.usage.prompt_tokens, completionTokens: resp.data.usage.completion_tokens }
				: undefined,
		};
	},
};
