import { app, safeStorage } from "electron";
import { randomUUID } from "crypto";
import { existsSync, readFileSync, writeFileSync } from "fs";
import path from "path";

interface SecretRecord {
	keyId: string;
	apiKey: string;
	boundOrigin: string;
	keyHint: string;
}

interface SecretVaultFile {
	version: 1;
	secrets: Record<string, SecretRecord>;
}

const VAULT_FILE = "luna-ai-secrets.enc";
const vaultPath = () => path.join(app.getPath("userData"), VAULT_FILE);

// Fallback in-memory map if OS keyring / safeStorage is unavailable (never writes plaintext keys to disk)
const sessionFallback = new Map<string, SecretRecord>();
let cachedVault: SecretVaultFile | undefined;

const makeHint = (key: string): string => {
	const trimmed = key.trim();
	if (trimmed.length <= 4) return "••••";
	return `•••${trimmed.slice(-4)}`;
};

const loadVault = (): SecretVaultFile => {
	if (cachedVault) return cachedVault;
	try {
		const file = vaultPath();
		if (existsSync(file) && safeStorage.isEncryptionAvailable()) {
			const parsed = JSON.parse(safeStorage.decryptString(readFileSync(file))) as Partial<SecretVaultFile>;
			if (parsed?.version === 1 && parsed.secrets && typeof parsed.secrets === "object") {
				cachedVault = { version: 1, secrets: parsed.secrets as Record<string, SecretRecord> };
				return cachedVault;
			}
		}
	} catch {
		// Never dump decrypted material to console (native console forwards to renderer!)
	}
	cachedVault = { version: 1, secrets: {} };
	return cachedVault;
};

const persistVault = (vault: SecretVaultFile): void => {
	if (!safeStorage.isEncryptionAvailable()) return;
	try {
		writeFileSync(vaultPath(), safeStorage.encryptString(JSON.stringify(vault)));
	} catch {
		// Non-fatal: keep in-memory copy
	}
};

export const resetSecretStoreCacheForTests = (): void => {
	cachedVault = undefined;
	sessionFallback.clear();
};

export const storeApiKey = (rawApiKey: string, boundOrigin: string, existingKeyId?: string): { keyId: string; keyHint: string } => {
	const apiKey = rawApiKey.trim();
	const keyId = existingKeyId || `key-${randomUUID()}`;
	const record: SecretRecord = {
		keyId,
		apiKey,
		boundOrigin,
		keyHint: makeHint(apiKey),
	};
	if (safeStorage.isEncryptionAvailable()) {
		const vault = loadVault();
		vault.secrets[keyId] = record;
		persistVault(vault);
	} else {
		sessionFallback.set(keyId, record);
	}
	return { keyId, keyHint: record.keyHint };
};

export const deleteApiKey = (keyId?: string): void => {
	if (!keyId) return;
	sessionFallback.delete(keyId);
	if (safeStorage.isEncryptionAvailable()) {
		const vault = loadVault();
		if (keyId in vault.secrets) {
			delete vault.secrets[keyId];
			persistVault(vault);
		}
	}
};

export const getApiKeyMeta = (keyId: string | undefined, expectedOrigin: string): { hasApiKey: boolean; keyHint?: string } => {
	if (!keyId) return { hasApiKey: false };
	const rec = sessionFallback.get(keyId) ?? loadVault().secrets[keyId];
	if (!rec || rec.boundOrigin !== expectedOrigin) return { hasApiKey: false };
	return { hasApiKey: true, keyHint: rec.keyHint };
};

/**
 * Resolves the plaintext secret ONLY inside the main process, and ONLY when the target URL's
 * origin matches the origin to which the key was bound (protects against baseUrl swap exfiltration).
 */
export const resolveApiKey = (keyId: string | undefined, targetBaseUrl: string): string | undefined => {
	if (!keyId) return undefined;
	let targetOrigin: string;
	try {
		targetOrigin = new URL(targetBaseUrl).origin;
	} catch {
		return undefined;
	}
	const rec = sessionFallback.get(keyId) ?? loadVault().secrets[keyId];
	if (!rec || rec.boundOrigin !== targetOrigin) return undefined;
	return rec.apiKey;
};
