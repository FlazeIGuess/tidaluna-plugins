import { describe, expect, test } from "vitest";

import { isLocalProvider, validateProviderUrl } from "./urlGuard";

describe("native/ai/urlGuard", () => {
	test("resolves default URLs and allows custom HTTPS or external/LAN HTTP endpoints", () => {
		expect(validateProviderUrl("openai").origin).toBe("https://api.openai.com");
		expect(validateProviderUrl("anthropic").origin).toBe("https://api.anthropic.com");
		expect(validateProviderUrl("gemini").origin).toBe("https://generativelanguage.googleapis.com");
		expect(validateProviderUrl("openai", "http://100.79.139.88:20128/v1")).toEqual({
			url: "http://100.79.139.88:20128/v1",
			origin: "http://100.79.139.88:20128",
			isLocal: false,
		});
		expect(validateProviderUrl("openai", "http://remote.example.com/v1")).toEqual({
			url: "http://remote.example.com/v1",
			origin: "http://remote.example.com",
			isLocal: false,
		});
		expect(validateProviderUrl("openai", "https://custom-proxy.example.com/v1/")).toEqual({
			url: "https://custom-proxy.example.com/v1",
			origin: "https://custom-proxy.example.com",
			isLocal: false,
		});
	});

	test("allows loopback HTTP and blocks non-HTTP(S) schemes or embedded credentials", () => {
		expect(validateProviderUrl("ollama")).toEqual({
			url: "http://127.0.0.1:11434",
			origin: "http://127.0.0.1:11434",
			isLocal: true,
		});
		expect(isLocalProvider("lmstudio", "http://localhost:1234/v1")).toBe(true);
		expect(() => validateProviderUrl("openai", "not a url")).toThrow(/Invalid provider URL/);
		expect(() => validateProviderUrl("openai-compatible", "file:///etc/passwd")).toThrow(/Unsupported protocol/);
		expect(() => validateProviderUrl("openai-compatible", "https://user:pass@example.com/v1")).toThrow(/credentials/);
	});
});
