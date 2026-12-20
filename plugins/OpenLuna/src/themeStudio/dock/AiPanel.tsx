import React from "react";

import { Messager } from "@luna/core";

import { BotIcon, CrosshairIcon, TrashIcon } from "../../components/LunaDrawnIcons";
import type { LlmModelInfo, LlmProfileConfig, LlmProviderType } from "../../native/ai/types";
import { aiClient } from "../ai/client";
import { buildDesignPrompt } from "../ai/contextBuilder";
import { applyThemePatch, computeThemePatchDiff, type ThemePatchDiff } from "../ai/patchApplier";
import { THEME_PATCH_JSON_SCHEMA } from "../ai/patchSchema";
import { validateThemePatch } from "../ai/patchValidator";
import { createSnapshot } from "../history";
import { clonePlain, resolveThemeDocument, type ThemeDocument } from "../schema";
import { renderThemeStudio, saveThemeSnapshot, setBypassTheme, studioLibrary, studioRuntime } from "../runtime";
import { useStudioLibrary, useStudioRuntime } from "../useStudioState";

type UiProviderType = Exclude<LlmProviderType, "openai-compatible">;

const normalizeUiProviderType = (t: LlmProviderType): UiProviderType => (t === "openai-compatible" ? "openai" : t);

const PROVIDER_DEFAULTS: Record<UiProviderType, { label: string; url: string; model: string; needsKey: boolean }> = {
	openai: { label: "OpenAI / Compatible", url: "https://api.openai.com/v1", model: "gpt-4.1-mini", needsKey: false },
	ollama: { label: "Ollama (Local)", url: "http://127.0.0.1:11434", model: "qwen2.5-coder:7b", needsKey: false },
	anthropic: { label: "Anthropic Claude", url: "https://api.anthropic.com", model: "claude-opus-5-5", needsKey: true },
	gemini: { label: "Google Gemini", url: "https://generativelanguage.googleapis.com", model: "gemini-2.5-flash", needsKey: true },
	openrouter: { label: "OpenRouter", url: "https://openrouter.ai/api/v1", model: "anthropic/claude-3.5-sonnet", needsKey: true },
	groq: { label: "Groq", url: "https://api.groq.com/openai/v1", model: "llama-3.3-70b-versatile", needsKey: true },
	together: { label: "Together AI", url: "https://api.together.xyz/v1", model: "meta-llama/Llama-3.3-70B-Instruct-Turbo", needsKey: true },
	lmstudio: { label: "LM Studio (Local)", url: "http://127.0.0.1:1234/v1", model: "local-model", needsKey: false },
	vllm: { label: "vLLM (Local)", url: "http://127.0.0.1:8000/v1", model: "local-model", needsKey: false },
};

const QUICK_PROMPTS = [
	{ label: "Cyberpunk OLED", text: "Deep OLED black canvas, neon cyan highlights, high-contrast frosted glass sidebar and glowing player bar." },
	{ label: "Warm Lo-Fi", text: "Warm charcoal canvas, amber accents, cozy frosted glass, spacious tracklist rows and vinyl disc covers." },
	{ label: "Minimal Compact", text: "Flat dark canvas, remove colored backgrounds, compact player bar and dense tracklist without clutter." },
	{ label: "Glass Frost", text: "Nordic slate palette, heavy 32px frosted glass blur across sidebar and player bar with subtle ambient backdrop." },
];

export const AiPanel = () => {
	const lib = useStudioLibrary();
	const rt = useStudioRuntime();
	const [profiles, setProfiles] = React.useState<LlmProfileConfig[]>([]);
	const [selectedProfileId, setSelectedProfileId] = React.useState("");
	const [showConfig, setShowConfig] = React.useState(false);

	// Draft provider form
	const [editId, setEditId] = React.useState<string | undefined>(undefined);
	const [providerType, setProviderType] = React.useState<UiProviderType>("ollama");
	const [displayName, setDisplayName] = React.useState("Ollama (Local)");
	const [baseUrl, setBaseUrl] = React.useState(PROVIDER_DEFAULTS.ollama.url);
	const [modelId, setModelId] = React.useState(PROVIDER_DEFAULTS.ollama.model);
	const [apiKeyInput, setApiKeyInput] = React.useState("");
	const [detectedModels, setDetectedModels] = React.useState<LlmModelInfo[]>([]);
	const [testStatus, setTestStatus] = React.useState<string | undefined>(undefined);

	// Generation & preview state
	const [prompt, setPrompt] = React.useState("");
	const [busy, setBusy] = React.useState(false);
	const [errorMsg, setErrorMsg] = React.useState<string | undefined>(undefined);
	const [previewInfo, setPreviewInfo] = React.useState<{
		explanation: string;
		warnings: string[];
		diff: ThemePatchDiff;
		nextDoc: ThemeDocument;
	} | null>(null);
	const activeRequestRef = React.useRef<string | undefined>(undefined);
	const promptRef = React.useRef<HTMLTextAreaElement | null>(null);

	React.useEffect(() => {
		aiClient
			.listProfiles()
			.then((list) => {
				setProfiles(list);
				if (list[0]) {
					setSelectedProfileId(list[0].id);
				} else {
					setShowConfig(true);
				}
			})
			.catch((err: unknown) => setErrorMsg((err as Error).message));
	}, []);

	const doc = resolveThemeDocument(lib);
	const activeProfile = profiles.find((p) => p.id === selectedProfileId) ?? profiles[0];

	const loadProfileIntoForm = (p?: LlmProfileConfig) => {
		if (!p) {
			setEditId(undefined);
			setProviderType("openai");
			setDisplayName(PROVIDER_DEFAULTS.openai.label);
			setBaseUrl(PROVIDER_DEFAULTS.openai.url);
			setModelId(PROVIDER_DEFAULTS.openai.model);
			setApiKeyInput("");
			setDetectedModels([]);
			setTestStatus(undefined);
			return;
		}
		setEditId(p.id);
		setProviderType(normalizeUiProviderType(p.providerType));
		setDisplayName(p.displayName);
		setBaseUrl(p.baseUrl);
		setModelId(p.modelId);
		setApiKeyInput("");
		setDetectedModels([]);
		setTestStatus(p.hasApiKey ? `Saved key ${p.keyHint ?? ""}` : undefined);
	};

	const onSaveProvider = async () => {
		try {
			const saved = await aiClient.saveProfile(
				{ id: editId, displayName, providerType, baseUrl, modelId },
				apiKeyInput.trim() ? apiKeyInput : undefined,
			);
			const next = await aiClient.listProfiles();
			setProfiles(next);
			setSelectedProfileId(saved.id);
			setEditId(saved.id);
			setApiKeyInput("");
			setTestStatus(`Saved (${saved.hasApiKey ? saved.keyHint : "local/keyless"})`);
		} catch (err) {
			setTestStatus(`Error: ${(err as Error).message}`);
		}
	};

	const onDetectModels = async () => {
		setTestStatus("Detecting models...");
		try {
			const models = await aiClient.listModels(
				{ id: editId, displayName, providerType, baseUrl, modelId },
				apiKeyInput.trim() ? apiKeyInput : undefined,
			);
			setDetectedModels(models);
			if (models[0] && !models.some((m) => m.id === modelId)) setModelId(models[0].id);
			setTestStatus(`Found ${models.length} model(s)`);
		} catch (err) {
			setTestStatus(`Detect failed: ${(err as Error).message}`);
		}
	};

	const onTestConnection = async () => {
		if (!activeProfile) return;
		setTestStatus("Testing...");
		try {
			const res = await aiClient.testConnection(activeProfile.id);
			setTestStatus(res.ok ? `OK (${res.latencyMs}ms · ${res.version ?? "ready"})` : `Failed: ${res.error}`);
		} catch (err) {
			setTestStatus(`Error: ${(err as Error).message}`);
		}
	};

	const onGenerate = async (instructionOverride?: string) => {
		const text = (instructionOverride ?? prompt).trim();
		if (!text || !activeProfile) return;
		setBusy(true);
		setErrorMsg(undefined);
		const reqId = `ai-${Date.now().toString(36)}`;
		activeRequestRef.current = reqId;

		try {
			const { systemPrompt, userMessage } = buildDesignPrompt(doc, rt.inspectedElement, text);
			const res = await aiClient.generatePatch({
				profileId: activeProfile.id,
				requestId: reqId,
				request: { systemPrompt, userMessage, schema: THEME_PATCH_JSON_SCHEMA },
			});
			const validated = validateThemePatch(res.rawPatch);
			if (!validated.ok || !validated.patch) {
				setErrorMsg(validated.errors.join("; ") || "Invalid AI patch output");
				return;
			}
			const nextDoc = applyThemePatch(doc, validated.patch);
			const diff = computeThemePatchDiff(doc, nextDoc);

			// Live preview without modifying persisted settings yet
			studioRuntime.previewDoc = nextDoc;
			studioRuntime.previewLabel = validated.patch.explanation;
			renderThemeStudio();

			setPreviewInfo({
				explanation: validated.patch.explanation,
				warnings: validated.warnings,
				diff,
				nextDoc,
			});
		} catch (err) {
			setErrorMsg((err as Error).message);
		} finally {
			activeRequestRef.current = undefined;
			setBusy(false);
		}
	};

	const onRejectPreview = () => {
		studioRuntime.previewDoc = undefined;
		studioRuntime.previewLabel = undefined;
		studioRuntime.bypassTheme = false;
		setPreviewInfo(null);
		renderThemeStudio();
	};

	const onApplyPreview = () => {
		if (!previewInfo) return;
		const baseSnapshot = createSnapshot(doc, "Before AI edit");
		if (!doc.readOnly) {
			studioLibrary.themes[doc.id] = baseSnapshot;
		} else {
			saveThemeSnapshot("Before AI edit");
		}
		const targetId = doc.readOnly ? `ai-${Date.now().toString(36)}` : doc.id;
		const committed: ThemeDocument = clonePlain({
			...previewInfo.nextDoc,
			id: targetId,
			name: doc.readOnly ? `${doc.name} (AI)` : doc.name,
			readOnly: false,
			appearance: { ...previewInfo.nextDoc.appearance, presetId: targetId },
		});
		studioLibrary.themes[targetId] = committed;
		studioLibrary.activeThemeId = targetId;
		studioRuntime.previewDoc = undefined;
		studioRuntime.previewLabel = undefined;
		setPreviewInfo(null);
		renderThemeStudio();
		Messager.Info("Applied AI theme changes");
	};

	return (
		<>
			{/* 1. Primary AI Prompt Workspace */}
			<div className="ol-card">
				<div className="ol-card-title">
					<span>AI Design</span>
					<div style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
						{rt.inspectedElement ? (
							<span className="ol-target-pill active" title={rt.inspectedElement.label}>
								<span className="ol-target-pill-text">{rt.inspectedElement.label}</span>
								<button
									type="button"
									className="ol-target-clear"
									title="Clear selected element (target entire theme)"
									aria-label="Clear target element"
									onClick={() => {
										studioRuntime.inspectedElement = undefined;
										studioRuntime.selectedRuleId = undefined;
									}}
								>
									×
								</button>
							</span>
						) : (
							<span className="ol-target-pill">
								<span className="ol-target-pill-text">Entire Theme</span>
							</span>
						)}
						<button
							type="button"
							className="ol-chip"
							onClick={() => {
								studioRuntime.pickMode = true;
							}}
							title="Pick a specific element on TIDAL"
						>
							<CrosshairIcon size={12} /> Pick
						</button>
					</div>
				</div>

				<textarea
					ref={promptRef}
					className="ol-textarea prose"
					rows={4}
					value={prompt}
					placeholder='Describe what to change (Ctrl+Enter to generate), e.g. "Make this element deeper glass with subtle cyan border"...'
					onChange={(e) => setPrompt(e.target.value)}
					onKeyDown={(e) => {
						if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !busy && prompt.trim() && activeProfile) {
							e.preventDefault();
							onGenerate();
						}
					}}
				/>

				{busy ? (
					<button
						type="button"
						className="ol-btn danger"
						style={{ width: "100%" }}
						onClick={() => activeRequestRef.current && aiClient.cancel(activeRequestRef.current)}
					>
						Cancel Generation
					</button>
				) : (
					<button
						type="button"
						className="ol-btn primary"
						style={{ width: "100%" }}
						disabled={!prompt.trim() || !activeProfile}
						onClick={() => onGenerate()}
					>
						<BotIcon size={14} /> Generate Live Preview
					</button>
				)}

				{errorMsg && (
					<div className="ol-muted" style={{ color: "#ff6b8b" }}>
						{errorMsg}
					</div>
				)}

				<div style={{ display: "flex", flexDirection: "column", gap: 5, paddingTop: 2 }}>
					<span className="ol-ideas-label">Quick ideas</span>
					<div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
						{QUICK_PROMPTS.map((qp) => (
							<button
								key={qp.label}
								type="button"
								className="ol-chip"
								onClick={() => {
									setPrompt(qp.text);
									promptRef.current?.focus();
								}}
							>
								{qp.label}
							</button>
						))}
					</div>
				</div>
			</div>

			{/* 2. Staged Live Preview Diff */}
			{previewInfo && (
				<div className="ol-card" style={{ borderColor: "var(--ol-accent, #33ffee)" }}>
					<div className="ol-card-title">
						<span>Live Preview Active</span>
						<span className="ol-dot" />
					</div>
					<div style={{ fontSize: 12.5, color: "var(--ol-text, #f0f0f5)", lineHeight: 1.45 }}>{previewInfo.explanation}</div>

					{previewInfo.diff.tokenChanges.length > 0 && (
						<div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
							{previewInfo.diff.tokenChanges.slice(0, 8).map((c) => (
								<div key={c.key} className="ol-muted" style={{ display: "flex", justifyContent: "space-between" }}>
									<span>{c.key}</span>
									<span>
										{String(c.before)} → <b style={{ color: "var(--ol-accent, #33ffee)" }}>{String(c.after)}</b>
									</span>
								</div>
							))}
						</div>
					)}

					{previewInfo.diff.ruleChanges.map((r) => (
						<div key={r.id} className="ol-muted">
							<b style={{ color: "var(--ol-accent, #33ffee)" }}>[{r.op}]</b> Rule: {r.label}
						</div>
					))}

					{previewInfo.diff.blockChanges.map((b) => (
						<div key={b.id} className="ol-muted">
							<b style={{ color: "var(--ol-accent, #33ffee)" }}>[{b.op}]</b> Block: {b.name}
						</div>
					))}

					{previewInfo.warnings.length > 0 && (
						<div className="ol-muted" style={{ color: "#ffb86c" }}>
							Sanitizer notes: {previewInfo.warnings.join(" · ")}
						</div>
					)}

					<div style={{ display: "flex", gap: 6 }}>
						<button
							type="button"
							className="ol-btn"
							onMouseDown={() => setBypassTheme(true)}
							onMouseUp={() => setBypassTheme(false)}
							onMouseLeave={() => {
								if (studioRuntime.bypassTheme) setBypassTheme(false);
							}}
						>
							Hold Compare
						</button>
						<button type="button" className="ol-btn danger" onClick={onRejectPreview}>
							Reject
						</button>
						<button type="button" className="ol-btn primary" style={{ flex: 1 }} onClick={onApplyPreview}>
							Apply Theme
						</button>
					</div>
				</div>
			)}

			{/* 3. Model & Providers (Secondary / Compact) */}
			<div className="ol-card">
				<div className="ol-card-title">
					<span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
						<BotIcon size={14} /> Model
					</span>
					<button
						type="button"
						className={`ol-chip ${showConfig ? "active" : ""}`}
						onClick={() => {
							if (!showConfig && activeProfile) loadProfileIntoForm(activeProfile);
							setShowConfig((s) => !s);
						}}
					>
						{showConfig ? "Done" : "Providers"}
					</button>
				</div>

				<div style={{ display: "flex", gap: 6 }}>
					<select
						className="ol-select"
						value={activeProfile?.id ?? ""}
						onChange={(e) => {
							setSelectedProfileId(e.target.value);
							const p = profiles.find((x) => x.id === e.target.value);
							if (showConfig && p) loadProfileIntoForm(p);
						}}
					>
						{profiles.length === 0 ? (
							<option value="">No model configured yet</option>
						) : (
							profiles.map((p) => (
								<option key={p.id} value={p.id}>
									{p.displayName} — {p.modelId}
								</option>
							))
						)}
					</select>
					<button type="button" className="ol-btn" onClick={onTestConnection} disabled={!activeProfile}>
						Test
					</button>
				</div>
				{testStatus && <div className="ol-muted">{testStatus}</div>}

				{showConfig && (
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
							marginTop: 4,
							paddingTop: 10,
							borderTop: "1px solid rgba(255, 255, 255, 0.08)",
						}}
					>
						<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
							<span style={{ fontSize: 12, fontWeight: 600, color: "var(--ol-text, #ffffff)" }}>
								{editId ? "Edit Provider" : "New Provider"}
							</span>
							<button type="button" className="ol-chip" onClick={() => loadProfileIntoForm(undefined)}>
								+ New
							</button>
						</div>

						<div className="ol-row">
							<span className="ol-row-label">Provider</span>
							<select
								className="ol-select"
								style={{ maxWidth: 185, flex: "0 0 185px" }}
								value={providerType}
								onChange={(e) => {
									const t = e.target.value as UiProviderType;
									setProviderType(t);
									setDisplayName(PROVIDER_DEFAULTS[t].label);
									setBaseUrl(PROVIDER_DEFAULTS[t].url);
									setModelId(PROVIDER_DEFAULTS[t].model);
								}}
							>
								{(Object.keys(PROVIDER_DEFAULTS) as UiProviderType[]).map((k) => (
									<option key={k} value={k}>
										{PROVIDER_DEFAULTS[k].label}
									</option>
								))}
							</select>
						</div>

						<div className="ol-row">
							<span className="ol-row-label">Name</span>
							<input className="ol-input" style={{ maxWidth: 185 }} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
						</div>

						<div className="ol-row">
							<span className="ol-row-label">Base URL</span>
							<input
								className="ol-input"
								style={{ maxWidth: 185 }}
								value={baseUrl}
								placeholder="https://api.openai.com/v1 or http://..."
								onChange={(e) => setBaseUrl(e.target.value)}
							/>
						</div>

						<div className="ol-row">
							<span className="ol-row-label">Model</span>
							<div style={{ display: "flex", gap: 4, maxWidth: 185, width: "100%" }}>
								{detectedModels.length > 0 ? (
									<select className="ol-select" value={modelId} onChange={(e) => setModelId(e.target.value)}>
										{detectedModels.map((m) => (
											<option key={m.id} value={m.id}>
												{m.name} {m.sizeLabel ? `(${m.sizeLabel})` : ""}
											</option>
										))}
									</select>
								) : (
									<input className="ol-input" value={modelId} onChange={(e) => setModelId(e.target.value)} />
								)}
							</div>
						</div>

						<div className="ol-row">
							<span className="ol-row-label">API Key (OS Encrypted)</span>
							<input
								type="password"
								className="ol-input"
								style={{ maxWidth: 185 }}
								value={apiKeyInput}
								placeholder={
									activeProfile?.hasApiKey && editId === activeProfile.id
										? `Saved ${activeProfile.keyHint} (leave empty to keep)`
										: PROVIDER_DEFAULTS[providerType].needsKey
											? "Paste key..."
											: "Optional for custom/local endpoints"
								}
								onChange={(e) => setApiKeyInput(e.target.value)}
							/>
						</div>

						<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
							<button type="button" className="ol-btn primary" onClick={onSaveProvider}>
								Save Provider
							</button>
							<button type="button" className="ol-btn" onClick={onDetectModels}>
								Auto-Detect Models
							</button>
							{editId && (
								<button
									type="button"
									className="ol-btn danger"
									onClick={async () => {
										await aiClient.deleteProfile(editId);
										const next = await aiClient.listProfiles();
										setProfiles(next);
										setSelectedProfileId(next[0]?.id ?? "");
										setShowConfig(false);
									}}
								>
									<TrashIcon size={13} />
								</button>
							)}
						</div>
					</div>
				)}
			</div>
		</>
	);
};
