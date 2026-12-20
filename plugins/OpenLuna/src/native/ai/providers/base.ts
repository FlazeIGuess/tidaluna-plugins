import electron from "electron";

import type {
	ConnectionTestResult,
	LlmModelInfo,
	LlmProfileConfig,
	LlmProviderType,
	PatchCompletionRequest,
	PatchCompletionResult,
} from "../types";

export interface AdapterContext {
	profile: LlmProfileConfig;
	apiKey?: string;
	signal?: AbortSignal;
}

export interface LlmProviderAdapter {
	readonly id: string;
	readonly supportedTypes: readonly LlmProviderType[];
	testConnection(ctx: AdapterContext): Promise<ConnectionTestResult>;
	listModels(ctx: AdapterContext): Promise<LlmModelInfo[]>;
	completePatch(ctx: AdapterContext, req: PatchCompletionRequest): Promise<PatchCompletionResult>;
}

export class AiHttpError extends Error {
	constructor(
		public readonly status: number,
		message: string,
	) {
		super(message);
		this.name = "AiHttpError";
	}
}

export const extractJsonText = (raw: string): unknown => {
	const trimmed = raw.trim();
	try {
		return JSON.parse(trimmed);
	} catch {
		const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
		if (fence) return JSON.parse(fence[1].trim());
		const start = trimmed.indexOf("{");
		const end = trimmed.lastIndexOf("}");
		if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
		throw new Error("Model did not return valid JSON");
	}
};

/**
 * Executes a main-process HTTP request via `electron.net.fetch` bypassing OpenLuna's renderer
 * cache/protocol hooks and blocking HTTP redirects to prevent credential leakage.
 */
export const safeAiFetchJson = async <T = any>(
	url: string,
	init: RequestInit & { signal?: AbortSignal },
	timeoutMs: number,
): Promise<{ data: T; latencyMs: number }> => {
	const controller = new AbortController();
	const onAbort = () => controller.abort();
	init.signal?.addEventListener("abort", onAbort, { once: true });
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	const started = Date.now();

	try {
		const res = await electron.net.fetch(url, {
			...init,
			signal: controller.signal,
			redirect: "error",
			bypassCustomProtocolHandlers: true,
		});
		const text = await res.text();
		if (!res.ok) {
			let msg = `HTTP ${res.status}`;
			try {
				const errJson = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
				if (typeof errJson.error === "string") msg = errJson.error;
				else if (errJson.error?.message) msg = errJson.error.message;
				else if (errJson.message) msg = errJson.message;
			} catch {
				if (text) msg = `${msg}: ${text.slice(0, 180)}`;
			}
			throw new AiHttpError(res.status, msg);
		}
		return {
			data: JSON.parse(text) as T,
			latencyMs: Date.now() - started,
		};
	} finally {
		clearTimeout(timer);
		init.signal?.removeEventListener("abort", onAbort);
	}
};
