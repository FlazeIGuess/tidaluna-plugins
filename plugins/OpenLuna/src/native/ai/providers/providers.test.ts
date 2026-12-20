import electron from "electron";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { getProviderAdapter } from "./registry";
import type { LlmProfileConfig } from "../types";

const baseReq = {
	systemPrompt: "sys",
	userMessage: "make oled",
	schema: { type: "object", additionalProperties: false, properties: { explanation: { type: "string" } } },
};

const makeProfile = (overrides: Partial<LlmProfileConfig>): LlmProfileConfig => ({
	id: "p1",
	displayName: "Test",
	providerType: "openai",
	baseUrl: "https://api.openai.com/v1",
	modelId: "gpt-4.1-mini",
	hasApiKey: true,
	temperature: 0.25,
	maxTokens: 2048,
	timeoutMs: 10_000,
	structuredMode: "auto",
	...overrides,
});

describe("native/ai provider adapters", () => {
	const fetchMock = vi.mocked(electron.net.fetch);

	beforeEach(() => {
		fetchMock.mockReset();
	});

	test("OpenAICompatAdapter falls back from json_schema to json_object on HTTP 400", async () => {
		fetchMock
			.mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "json_schema not supported" } }), { status: 400 }))
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						model: "llama-3.3-70b",
						choices: [{ message: { content: '```json\n{"explanation":"Groq fallback"}\n```' } }],
						usage: { prompt_tokens: 100, completion_tokens: 40 },
					}),
					{ status: 200 },
				),
			);

		const adapter = getProviderAdapter("groq");
		const res = await adapter.completePatch(
			{ profile: makeProfile({ providerType: "groq", baseUrl: "https://api.groq.com/openai/v1", structuredMode: "json-schema" }), apiKey: "gsk_test" },
			baseReq,
		);
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(res.rawPatch).toEqual({ explanation: "Groq fallback" });
		expect(res.usage).toEqual({ promptTokens: 100, completionTokens: 40 });
	});

	test("OpenAICompatAdapter supports keyless custom HTTP routers and falls back past json_object on HTTP 422", async () => {
		fetchMock
			.mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "json_schema unsupported" } }), { status: 422 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "json_object unsupported" } }), { status: 400 }))
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						model: "deepseek-v4.1-flash-combo",
						choices: [{ message: { content: '{"explanation":"9router ok"}' } }],
					}),
					{ status: 200 },
				),
			);

		const adapter = getProviderAdapter("openai");
		const res = await adapter.completePatch(
			{
				profile: makeProfile({
					providerType: "openai",
					baseUrl: "http://100.79.139.88:20128/v1",
					modelId: "deepseek-v4.1-flash-combo",
					hasApiKey: false,
				}),
			},
			baseReq,
		);
		expect(fetchMock).toHaveBeenCalledTimes(3);
		const thirdBody = JSON.parse(String(fetchMock.mock.calls[2][1]?.body));
		expect(thirdBody.response_format).toBeUndefined();
		expect(res.rawPatch).toEqual({ explanation: "9router ok" });
	});

	const anthropicProfile = makeProfile({ providerType: "anthropic", baseUrl: "https://api.anthropic.com", modelId: "claude-opus-5-5" });

	test("AnthropicAdapter sends x-api-key + tool_use and extracts tool input cleanly", async () => {
		fetchMock.mockResolvedValueOnce(
			new Response(
				JSON.stringify({
					model: "claude-opus-5-5",
					stop_reason: "tool_use",
					content: [
						{ type: "thinking", thinking: "" },
						{ type: "tool_use", name: "emit_theme_patch", input: { explanation: "Claude style" } },
					],
				}),
				{ status: 200 },
			),
		);

		const adapter = getProviderAdapter("anthropic");
		const res = await adapter.completePatch({ profile: anthropicProfile, apiKey: "sk-ant" }, baseReq);
		const [, init] = fetchMock.mock.calls[0];
		expect((init?.headers as Record<string, string>)["x-api-key"]).toBe("sk-ant");
		expect(init?.redirect).toBe("error");
		expect(res.rawPatch).toEqual({ explanation: "Claude style" });
	});

	test("AnthropicAdapter sends no temperature or forced tool_choice, which current Claude models reject", async () => {
		fetchMock.mockResolvedValueOnce(
			new Response(JSON.stringify({ content: [{ type: "tool_use", name: "emit_theme_patch", input: { explanation: "ok" } }] }), { status: 200 }),
		);

		await getProviderAdapter("anthropic").completePatch({ profile: anthropicProfile, apiKey: "sk-ant" }, baseReq);
		const sentBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
		expect(sentBody.temperature).toBeUndefined();
		expect(sentBody.tool_choice).toEqual({ type: "auto" });
		// Room for the thinking that comes before the patch
		expect(sentBody.max_tokens).toBeGreaterThanOrEqual(16_000);
	});

	test("AnthropicAdapter reads the patch from a JSON text answer when Claude skips the tool", async () => {
		fetchMock.mockResolvedValueOnce(
			new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: '```json\n{"explanation":"as text"}\n```' }] }), {
				status: 200,
			}),
		);

		const res = await getProviderAdapter("anthropic").completePatch({ profile: anthropicProfile, apiKey: "sk-ant" }, baseReq);
		expect(res.rawPatch).toEqual({ explanation: "as text" });
	});

	test("AnthropicAdapter reports a refusal instead of failing to parse it", async () => {
		fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ stop_reason: "refusal", content: [] }), { status: 200 }));

		await expect(getProviderAdapter("anthropic").completePatch({ profile: anthropicProfile, apiKey: "sk-ant" }, baseReq)).rejects.toThrow(
			"Claude declined",
		);
	});

	test("GeminiAdapter puts key in x-goog-api-key header (never URL) and strips additionalProperties", async () => {
		fetchMock.mockResolvedValueOnce(
			new Response(
				JSON.stringify({
					candidates: [{ content: { parts: [{ text: '{"explanation":"Gemini flash"}' }] } }],
				}),
				{ status: 200 },
			),
		);

		const adapter = getProviderAdapter("gemini");
		const res = await adapter.completePatch(
			{ profile: makeProfile({ providerType: "gemini", baseUrl: "https://generativelanguage.googleapis.com", modelId: "gemini-2.5-flash" }), apiKey: "AIzaSecret" },
			baseReq,
		);
		const [url, init] = fetchMock.mock.calls[0];
		expect(String(url)).not.toContain("AIzaSecret");
		expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe("AIzaSecret");
		const sentBody = JSON.parse(String(init?.body));
		expect(sentBody.generationConfig.responseSchema.additionalProperties).toBeUndefined();
		expect(res.rawPatch).toEqual({ explanation: "Gemini flash" });
	});

	test("OllamaAdapter auto-detects models from /api/tags and completes via /api/chat", async () => {
		fetchMock
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({ models: [{ name: "qwen2.5-coder:7b", details: { parameter_size: "7B", quantization_level: "Q4_K_M" } }] }),
					{ status: 200 },
				),
			)
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({ model: "qwen2.5-coder:7b", message: { content: '{"explanation":"Local Ollama"}' } }),
					{ status: 200 },
				),
			);

		const adapter = getProviderAdapter("ollama");
		const profile = makeProfile({ providerType: "ollama", baseUrl: "http://127.0.0.1:11434", modelId: "qwen2.5-coder:7b", hasApiKey: false });
		const models = await adapter.listModels({ profile });
		expect(models).toEqual([{ id: "qwen2.5-coder:7b", name: "qwen2.5-coder:7b", sizeLabel: "7B · Q4_K_M" }]);

		const res = await adapter.completePatch({ profile }, baseReq);
		expect(res.rawPatch).toEqual({ explanation: "Local Ollama" });
	});

	test("testConnection and listModels work across OpenAI, Anthropic, Gemini, and Ollama including HTTP error & fallback paths", async () => {
		// OpenAI testConnection + listModels
		fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ id: "gpt-4.1-mini" }] }), { status: 200 }));
		const openai = getProviderAdapter("openai");
		const openaiConn = await openai.testConnection({ profile: makeProfile({ providerType: "openai" }), apiKey: "sk-oai" });
		expect(openaiConn.ok).toBe(true);
		expect(openaiConn.version).toContain("1 model");

		// OpenAI connection failure returns ok:false cleanly with error message
		fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "Invalid key" } }), { status: 401 }));
		const openaiFail = await openai.testConnection({ profile: makeProfile({ providerType: "openai" }), apiKey: "bad" });
		expect(openaiFail.ok).toBe(false);
		expect(openaiFail.error).toContain("Invalid key");

		// Anthropic listModels + testConnection + 404 fallback
		const anthropic = getProviderAdapter("anthropic");
		fetchMock.mockResolvedValueOnce(
			new Response(JSON.stringify({ data: [{ id: "claude-opus-5-5", display_name: "Claude Opus 5.5" }] }), { status: 200 }),
		);
		expect(await anthropic.testConnection({ profile: makeProfile({ providerType: "anthropic", baseUrl: "https://api.anthropic.com" }), apiKey: "sk-ant" })).toMatchObject({ ok: true });
		fetchMock.mockResolvedValueOnce(new Response("Not Found", { status: 404 }));
		expect((await anthropic.listModels({ profile: makeProfile({ providerType: "anthropic", baseUrl: "https://api.anthropic.com" }), apiKey: "sk-ant" })).length).toBeGreaterThan(0);

		// Gemini listModels + testConnection filtering non-generateContent models
		const gemini = getProviderAdapter("gemini");
		fetchMock.mockResolvedValueOnce(
			new Response(
				JSON.stringify({
					models: [
						{ name: "models/gemini-2.5-flash", displayName: "Gemini 2.5 Flash", supportedGenerationMethods: ["generateContent"] },
						{ name: "models/embedding-001", supportedGenerationMethods: ["embedContent"] },
					],
				}),
				{ status: 200 },
			),
		);
		const gemConn = await gemini.testConnection({
			profile: makeProfile({ providerType: "gemini", baseUrl: "https://generativelanguage.googleapis.com" }),
			apiKey: "AIza",
		});
		expect(gemConn.ok).toBe(true);
		expect(gemConn.version).toContain("1 model");

		// Ollama testConnection (/api/version) + 400 schema->json fallback
		const ollama = getProviderAdapter("ollama");
		const ollamaProfile = makeProfile({ providerType: "ollama", baseUrl: "http://127.0.0.1:11434", hasApiKey: false });
		fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ version: "0.6.2" }), { status: 200 }));
		expect(await ollama.testConnection({ profile: ollamaProfile })).toMatchObject({ ok: true, version: "Ollama 0.6.2" });

		fetchMock
			.mockResolvedValueOnce(new Response("bad format", { status: 400 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ message: { content: '{"explanation":"Ollama json fallback"}' } }), { status: 200 }));
		expect((await ollama.completePatch({ profile: ollamaProfile }, baseReq)).rawPatch).toEqual({ explanation: "Ollama json fallback" });
	});
});
