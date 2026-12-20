import os from "node:os";
import path from "node:path";
import { vi } from "vitest";

// Electron stand-in for native tests. Nothing here talks to Electron: `userData` is a scratch directory the test
// points `app.getPath` at, network calls are `vi.fn()`s the test drives.

export const app = {
	getPath: vi.fn((_name: "userData") => path.join(os.tmpdir(), "luna-plugins-test-userdata")),
};

export const net = {
	fetch: vi.fn(async (_url: string, _init?: RequestInit) => new Response("", { status: 404 })),
};

export const safeStorage = {
	isEncryptionAvailable: vi.fn(() => true),
	encryptString: vi.fn((value: string) => Buffer.from(value, "utf8")),
	decryptString: vi.fn((value: Buffer) => Buffer.from(value).toString("utf8")),
};

export default { app, net, safeStorage };
