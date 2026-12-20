import { app } from "electron";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { deleteProfile, listProfiles, saveProfile } from "./profileStore";
import { resetSecretStoreCacheForTests, resolveApiKey } from "./secretStore";

describe("native/ai secretStore & profileStore", () => {
	let tempDir: string;

	beforeEach(() => {
		tempDir = mkdtempSync(path.join(os.tmpdir(), "openluna-ai-test-"));
		vi.mocked(app.getPath).mockReturnValue(tempDir);
		resetSecretStoreCacheForTests();
	});

	afterEach(() => {
		vi.mocked(app.getPath).mockReset();
		resetSecretStoreCacheForTests();
		rmSync(tempDir, { recursive: true, force: true });
	});

	test("binds stored API keys to origin, returns masked hints only, and unbinds if baseUrl origin changes", () => {
		const saved = saveProfile(
			{
				displayName: "My OpenAI",
				providerType: "openai-compatible",
				baseUrl: "https://one.example.com/v1",
				modelId: "gpt-4.1-mini",
			},
			"sk-secret-value-9f2a",
		);

		expect(saved.hasApiKey).toBe(true);
		expect(saved.keyHint).toBe("•••9f2a");
		// Never leaks full secret in public profile object
		expect(JSON.stringify(saved)).not.toContain("sk-secret-value");

		// Exact bound origin resolves in main process
		expect(resolveApiKey(saved.keyId, "https://one.example.com/v1")).toBe("sk-secret-value-9f2a");
		// Different origin refuses exfiltration!
		expect(resolveApiKey(saved.keyId, "https://attacker.example.com/v1")).toBeUndefined();

		// Changing baseUrl origin automatically clears old key binding
		const updated = saveProfile({
			id: saved.id,
			displayName: "Moved Endpoint",
			providerType: "openai-compatible",
			baseUrl: "https://two.example.com/v1",
			modelId: "gpt-4.1-mini",
		});
		expect(updated.hasApiKey).toBe(false);
		expect(resolveApiKey(updated.keyId, "https://two.example.com/v1")).toBeUndefined();

		deleteProfile(saved.id);
		expect(listProfiles().some((p) => p.id === saved.id)).toBe(false);
	});
});
