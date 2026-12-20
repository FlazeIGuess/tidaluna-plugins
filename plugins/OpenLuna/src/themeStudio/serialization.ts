import { DEFAULT_APPEARANCE, sanitizeAppearanceConfig } from "../appearance/schema";
import { compileThemeDocumentCss } from "./compileCss";
import { parseAndAdaptLegacyCss } from "./legacyAdapter";
import {
	THEME_STUDIO_SCHEMA_VERSION,
	sanitizeThemeDocument,
	type ThemeDocument,
	type ThemeImportDiagnostics,
} from "./schema";

export interface OpenLunaThemeEnvelope {
	format: "openluna-theme";
	schemaVersion: typeof THEME_STUDIO_SCHEMA_VERSION;
	theme: ThemeDocument;
}

const CLIPBOARD_PREFIX = "openluna-theme:v3:";

const slugId = (name: string): string => {
	const base = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 36);
	return `${base || "theme"}-${Date.now().toString(36)}`;
};

/** Exports a ThemeDocument as canonical `.openluna-theme.json` envelope JSON (without snapshots). */
export const exportThemeJson = (doc: ThemeDocument): string => {
	const stripped: ThemeDocument = { ...sanitizeThemeDocument(doc, doc.id), snapshots: [], readOnly: false };
	const envelope: OpenLunaThemeEnvelope = {
		format: "openluna-theme",
		schemaVersion: THEME_STUDIO_SCHEMA_VERSION,
		theme: stripped,
	};
	return JSON.stringify(envelope, null, 2);
};

/** Encodes a compact theme string for easy clipboard sharing (`openluna-theme:v3:<base64url>`). */
export const exportThemeShareCode = (doc: ThemeDocument): string => {
	const json = exportThemeJson(doc);
	const bytes = new TextEncoder().encode(json);
	let bin = "";
	for (const b of bytes) bin += String.fromCharCode(b);
	const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
	return `${CLIPBOARD_PREFIX}${b64}`;
};

/** Compiles the full theme into a standalone Neptune-compatible `.css` file with metadata header. */
export const exportStandaloneCss = (doc: ThemeDocument): string => {
	const meta = JSON.stringify({
		name: doc.name,
		description: doc.description || "Exported from OpenLuna Theme Studio",
		author: doc.author ?? "OpenLuna User",
	});
	const compiled = compileThemeDocumentCss(doc);
	return `/* ${meta} */\n\n${compiled}\n`;
};

export interface ImportThemeResult {
	theme: ThemeDocument;
	format: "openluna-v3" | "appearance-legacy" | "css" | "share-code";
	diagnostics?: ThemeImportDiagnostics;
}

/**
 * Auto-detects and imports:
 * 1. `openluna-theme:v3:...` share code
 * 2. `.openluna-theme.json` v3 envelope
 * 3. Legacy v1/v2 Appearance JSON profile
 * 4. Any community `.css` theme (auto-adapted for TIDAL 2.48)
 */
export const importThemeInput = (
	rawInput: string,
	opts: { fileName?: string; url?: string; sourceType?: "url" | "file" | "paste" } = {},
): ImportThemeResult => {
	const trimmed = rawInput.trim();
	if (!trimmed) throw new Error("Theme input is empty");

	if (trimmed.startsWith(CLIPBOARD_PREFIX)) {
		const b64 = trimmed.slice(CLIPBOARD_PREFIX.length).replace(/-/g, "+").replace(/_/g, "/");
		const bin = atob(b64);
		const bytes = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
		const decodedJson = new TextDecoder().decode(bytes);
		const parsed = importThemeInput(decodedJson, opts);
		return { ...parsed, format: "share-code" };
	}

	if (trimmed.startsWith("{")) {
		let parsed: unknown;
		try {
			parsed = JSON.parse(trimmed);
		} catch (err) {
			throw new Error(`Invalid theme JSON: ${(err as Error).message}`);
		}
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			throw new Error("Theme JSON must be an object");
		}
		const obj = parsed as Record<string, unknown>;
		const now = new Date().toISOString();

		if (obj.format === "openluna-theme" && obj.theme && typeof obj.theme === "object") {
			const clean = sanitizeThemeDocument(obj.theme);
			const freshId = slugId(clean.name);
			return {
				format: "openluna-v3",
				theme: {
					...clean,
					id: freshId,
					readOnly: false,
					createdAt: now,
					updatedAt: now,
					source: { kind: "imported-json", originName: opts.fileName ?? clean.name, importedAt: now },
				},
			};
		}

		// Legacy v1/v2 AppearanceConfig JSON profile
		const cfg = sanitizeAppearanceConfig(obj);
		const baseName =
			opts.fileName?.replace(/\.json$/i, "") ??
			(cfg.presetId !== DEFAULT_APPEARANCE.presetId ? cfg.presetId : "Imported Profile");
		const freshId = slugId(baseName);
		const { customCss, customCssEnabled } = cfg;
		return {
			format: "appearance-legacy",
			theme: sanitizeThemeDocument(
				{
					id: freshId,
					name: baseName,
					description: "Imported legacy Appearance profile",
					readOnly: false,
					source: { kind: "imported-json", originName: opts.fileName ?? baseName, importedAt: now },
					appearance: { ...cfg, presetId: freshId, customCss: "", customCssEnabled: false },
					rawCss: customCss,
					rawCssEnabled: customCssEnabled && customCss.trim().length > 0,
					rawOriginalCss: customCss || undefined,
				},
				freshId,
			),
		};
	}

	const { theme, diagnostics } = parseAndAdaptLegacyCss(trimmed, opts);
	return { format: "css", theme, diagnostics };
};
