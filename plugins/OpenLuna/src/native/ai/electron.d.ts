// The slice of Electron's main-process API the AI natives use. Electron itself is provided by TIDAL at runtime,
// installing the electron package only for these types would download a whole Electron binary.
declare module "electron" {
	export const app: {
		getPath(name: "userData"): string;
	};
	export const safeStorage: {
		isEncryptionAvailable(): boolean;
		encryptString(plainText: string): Buffer;
		decryptString(encrypted: Buffer): string;
	};
	export const net: {
		/** Chromium's network stack. `bypassCustomProtocolHandlers` skips the https handler Luna registers */
		fetch(url: string, init?: RequestInit & { bypassCustomProtocolHandlers?: boolean }): Promise<Response>;
	};
	const electron: { app: typeof app; safeStorage: typeof safeStorage; net: typeof net };
	export default electron;
}
