import { extractJsonText, safeAiFetchJson, type AdapterContext, type LlmProviderAdapter } from "./base";
import type { ConnectionTestResult, LlmModelInfo, PatchCompletionRequest, PatchCompletionResult } from "../types";

export const stripAdditionalProperties = (schema: unknown): unknown => {
	if (Array.isArray(schema)) return schema.map(stripAdditionalProperties);
	if (!schema || typeof schema !== "object") return schema;
	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(schema as Record<string, unknown>)) {
		if (k === "additionalProperties" || k === "$schema") continue;
		out[k] = stripAdditionalProperties(v);
	}
	return out;
};

export const GeminiAdapter: LlmProviderAdapter = {
	id: "gemini",
	supportedTypes: ["gemini"],

	async testConnection(ctx: AdapterContext): Promise<ConnectionTestResult> {
		const started = Date.now();
		try {
			const models = await this.listModels(ctx);
			return { ok: true, latencyMs: Date.now() - started, version: `${models.length} model(s)` };
		} catch (err) {
			return { ok: false, latencyMs: Date.now() - started, error: (err as Error).message };
		}
	},

	async listModels(ctx: AdapterContext): Promise<LlmModelInfo[]> {
		if (!ctx.apiKey) throw new Error("Gemini API key is required");
		const { data } = await safeAiFetchJson<{
			models?: Array<{ name?: string; displayName?: string; inputTokenLimit?: number; supportedGenerationMethods?: string[] }>;
		}>(
			`${ctx.profile.baseUrl}/v1beta/models?pageSize=50`,
			{
				method: "GET",
				headers: { "x-goog-api-key": ctx.apiKey },
				signal: ctx.signal,
			},
			Math.min(12_000, ctx.profile.timeoutMs),
		);
		const rows = Array.isArray(data?.models) ? data.models : [];
		return rows
			.filter((m) => m.name && m.supportedGenerationMethods?.includes("generateContent"))
			.map((m) => {
				const id = m.name!.replace(/^models\//, "");
				return {
					id,
					name: m.displayName ?? id,
					contextLength: m.inputTokenLimit,
				};
			});
	},

	async completePatch(ctx: AdapterContext, req: PatchCompletionRequest): Promise<PatchCompletionResult> {
		if (!ctx.apiKey) throw new Error("Gemini API key is required");
		const cleanModel = encodeURIComponent(ctx.profile.modelId.replace(/^models\//, ""));
		const { data, latencyMs } = await safeAiFetchJson<{
			candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
			usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
		}>(
			`${ctx.profile.baseUrl}/v1beta/models/${cleanModel}:generateContent`,
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"x-goog-api-key": ctx.apiKey,
				},
				signal: ctx.signal,
				body: JSON.stringify({
					systemInstruction: { parts: [{ text: req.systemPrompt }] },
					contents: [{ role: "user", parts: [{ text: req.userMessage }] }],
					generationConfig: {
						temperature: ctx.profile.temperature,
						maxOutputTokens: ctx.profile.maxTokens,
						responseMimeType: "application/json",
						responseSchema: stripAdditionalProperties(req.schema),
					},
				}),
			},
			ctx.profile.timeoutMs,
		);

		const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
		if (!text) throw new Error("Gemini returned an empty response");
		return {
			rawPatch: extractJsonText(text),
			model: ctx.profile.modelId,
			latencyMs,
			usage: data.usageMetadata
				? {
						promptTokens: data.usageMetadata.promptTokenCount,
						completionTokens: data.usageMetadata.candidatesTokenCount,
					}
				: undefined,
		};
	},
};
