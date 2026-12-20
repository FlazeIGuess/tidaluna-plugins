import { AiHttpError, extractJsonText, safeAiFetchJson, type AdapterContext, type LlmProviderAdapter } from "./base";
import type { ConnectionTestResult, LlmModelInfo, PatchCompletionRequest, PatchCompletionResult } from "../types";

export const OllamaAdapter: LlmProviderAdapter = {
	id: "ollama",
	supportedTypes: ["ollama"],

	async testConnection(ctx: AdapterContext): Promise<ConnectionTestResult> {
		const started = Date.now();
		try {
			const { data } = await safeAiFetchJson<{ version?: string }>(
				`${ctx.profile.baseUrl}/api/version`,
				{ method: "GET", signal: ctx.signal },
				Math.min(6_000, ctx.profile.timeoutMs),
			);
			return {
				ok: true,
				latencyMs: Date.now() - started,
				version: data?.version ? `Ollama ${data.version}` : "Ollama ready",
			};
		} catch (err) {
			return { ok: false, latencyMs: Date.now() - started, error: (err as Error).message };
		}
	},

	async listModels(ctx: AdapterContext): Promise<LlmModelInfo[]> {
		const headers: Record<string, string> = {};
		if (ctx.apiKey) headers.Authorization = `Bearer ${ctx.apiKey}`;
		const { data } = await safeAiFetchJson<{
			models?: Array<{ name?: string; details?: { parameter_size?: string; quantization_level?: string } }>;
		}>(
			`${ctx.profile.baseUrl}/api/tags`,
			{ method: "GET", headers, signal: ctx.signal },
			Math.min(8_000, ctx.profile.timeoutMs),
		);
		const rows = Array.isArray(data?.models) ? data.models : [];
		return rows
			.filter((m): m is { name: string; details?: { parameter_size?: string; quantization_level?: string } } => typeof m?.name === "string")
			.map((m) => ({
				id: m.name,
				name: m.name,
				sizeLabel: [m.details?.parameter_size, m.details?.quantization_level].filter(Boolean).join(" · ") || undefined,
			}));
	},

	async completePatch(ctx: AdapterContext, req: PatchCompletionRequest): Promise<PatchCompletionResult> {
		const headers: Record<string, string> = { "Content-Type": "application/json" };
		if (ctx.apiKey) headers.Authorization = `Bearer ${ctx.apiKey}`;
		const endpoint = `${ctx.profile.baseUrl}/api/chat`;

		const callChat = async (format: unknown) =>
			safeAiFetchJson<{
				model?: string;
				message?: { content?: string };
				prompt_eval_count?: number;
				eval_count?: number;
			}>(
				endpoint,
				{
					method: "POST",
					headers,
					signal: ctx.signal,
					body: JSON.stringify({
						model: ctx.profile.modelId,
						stream: false,
						format,
						messages: [
							{ role: "system", content: req.systemPrompt },
							{ role: "user", content: req.userMessage },
						],
						options: {
							temperature: ctx.profile.temperature,
							num_predict: ctx.profile.maxTokens,
						},
					}),
				},
				ctx.profile.timeoutMs,
			);

		let resp;
		const preferSchema = ctx.profile.structuredMode === "auto" || ctx.profile.structuredMode === "json-schema";
		if (preferSchema) {
			try {
				resp = await callChat(req.schema);
			} catch (err) {
				if (err instanceof AiHttpError && err.status === 400) {
					resp = await callChat("json");
				} else {
					throw err;
				}
			}
		} else {
			resp = await callChat("json");
		}

		const content = resp.data.message?.content;
		if (!content) throw new Error("Ollama returned an empty response");
		return {
			rawPatch: extractJsonText(content),
			model: resp.data.model ?? ctx.profile.modelId,
			latencyMs: resp.latencyMs,
			usage:
				resp.data.prompt_eval_count !== undefined || resp.data.eval_count !== undefined
					? { promptTokens: resp.data.prompt_eval_count, completionTokens: resp.data.eval_count }
					: undefined,
		};
	},
};
