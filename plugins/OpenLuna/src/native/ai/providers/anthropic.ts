import { extractJsonText, safeAiFetchJson, type AdapterContext, type LlmProviderAdapter } from "./base";
import type { ConnectionTestResult, LlmModelInfo, PatchCompletionRequest, PatchCompletionResult } from "../types";

const ANTHROPIC_VERSION = "2023-06-01";
const PATCH_TOOL_NAME = "emit_theme_patch";
// Current Claude models think before they answer, and the thinking counts against max_tokens
const MIN_MAX_TOKENS = 16_000;

const FALLBACK_MODELS: LlmModelInfo[] = [
	{ id: "claude-opus-5-5", name: "Claude Opus 5.5" },
	{ id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5" },
	{ id: "claude-haiku-5-5", name: "Claude Haiku 5.5" },
];

type MessagesResponse = {
	model?: string;
	stop_reason?: string;
	content?: Array<{ type?: string; name?: string; input?: unknown; text?: string }>;
	usage?: { input_tokens?: number; output_tokens?: number };
};

/** The patch from the tool call, or from a JSON answer when the model wrote it as text instead */
const readPatch = ({ stop_reason, content = [] }: MessagesResponse): unknown => {
	if (stop_reason === "refusal") throw new Error("Claude declined to design this theme, try rephrasing the request");
	const toolUse = content.find((block) => block.type === "tool_use" && block.name === PATCH_TOOL_NAME);
	if (toolUse?.input !== undefined) return toolUse.input;
	const text = content.find((block) => block.type === "text" && block.text?.trim())?.text;
	if (text !== undefined) return extractJsonText(text);
	if (stop_reason === "max_tokens") throw new Error("Claude ran out of output tokens before finishing the theme patch");
	throw new Error(`Anthropic response contained no theme patch (stop reason: ${stop_reason ?? "unknown"})`);
};

export const AnthropicAdapter: LlmProviderAdapter = {
	id: "anthropic",
	supportedTypes: ["anthropic"],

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
		if (!ctx.apiKey) throw new Error("Anthropic API key is required");
		try {
			const { data } = await safeAiFetchJson<{ data?: Array<{ id?: string; display_name?: string }> }>(
				`${ctx.profile.baseUrl}/v1/models?limit=50`,
				{
					method: "GET",
					headers: {
						"x-api-key": ctx.apiKey,
						"anthropic-version": ANTHROPIC_VERSION,
					},
					signal: ctx.signal,
				},
				Math.min(12_000, ctx.profile.timeoutMs),
			);
			const rows = Array.isArray(data?.data) ? data.data : [];
			const mapped = rows
				.filter((m): m is { id: string; display_name?: string } => typeof m?.id === "string")
				.map((m) => ({ id: m.id, name: m.display_name ?? m.id }));
			return mapped.length > 0 ? mapped : FALLBACK_MODELS;
		} catch (err) {
			// Endpoints without a model list (compatible proxies) still get the current models to pick from, auth errors surface
			if ((err as { status?: number }).status === 404) return FALLBACK_MODELS;
			throw err;
		}
	},

	async completePatch(ctx: AdapterContext, req: PatchCompletionRequest): Promise<PatchCompletionResult> {
		if (!ctx.apiKey) throw new Error("Anthropic API key is required");
		// No temperature and no forced tool_choice: current Claude models reject both with HTTP 400
		const { data, latencyMs } = await safeAiFetchJson<MessagesResponse>(
			`${ctx.profile.baseUrl}/v1/messages`,
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"x-api-key": ctx.apiKey,
					"anthropic-version": ANTHROPIC_VERSION,
				},
				signal: ctx.signal,
				body: JSON.stringify({
					model: ctx.profile.modelId,
					max_tokens: Math.max(ctx.profile.maxTokens, MIN_MAX_TOKENS),
					system: req.systemPrompt,
					messages: [{ role: "user", content: req.userMessage }],
					tools: [
						{
							name: PATCH_TOOL_NAME,
							description: "Emit the OpenLuna Theme Studio patch. Always answer by calling this tool once, never in plain text.",
							input_schema: req.schema,
						},
					],
					tool_choice: { type: "auto" },
				}),
			},
			ctx.profile.timeoutMs,
		);

		return {
			rawPatch: readPatch(data),
			model: data.model ?? ctx.profile.modelId,
			latencyMs,
			usage: data.usage ? { promptTokens: data.usage.input_tokens, completionTokens: data.usage.output_tokens } : undefined,
		};
	},
};
