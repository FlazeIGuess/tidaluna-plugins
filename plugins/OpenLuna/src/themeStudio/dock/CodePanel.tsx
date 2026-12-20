import React from "react";

import { Messager } from "@luna/core";
import { downloadObject } from "@luna/lib";

import { DownloadIcon, TrashIcon, UploadIcon } from "../../components/LunaDrawnIcons";
import type { ThemeDocument } from "../schema";
import { exportStandaloneCss, exportThemeJson, exportThemeShareCode } from "../serialization";
import {
	deleteThemeSnapshot,
	importFromRawInput,
	restoreThemeSnapshot,
	saveThemeSnapshot,
	updateActiveRawCss,
} from "../runtime";

export const CodePanel = ({ doc, compiledCss }: { doc: ThemeDocument; compiledCss: string }) => {
	const [snapLabel, setSnapLabel] = React.useState("");
	const [importBox, setImportBox] = React.useState("");
	const [showCompiled, setShowCompiled] = React.useState(false);

	return (
		<>
			<div className="ol-card">
				<div className="ol-card-title">Import &amp; Export</div>
				<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
					<button
						type="button"
						className="ol-btn"
						onClick={() => {
							const slug = doc.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "theme";
							downloadObject(exportThemeJson(doc), `${slug}.openluna-theme.json`, "application/json");
						}}
					>
						<DownloadIcon size={13} />
						JSON
					</button>
					<button
						type="button"
						className="ol-btn"
						onClick={() => {
							const css = exportStandaloneCss(doc);
							navigator.clipboard?.writeText(css).catch(() => {});
							Messager.Info("Standalone CSS copied to clipboard");
						}}
					>
						Copy CSS
					</button>
					<button
						type="button"
						className="ol-btn"
						onClick={() => {
							const code = exportThemeShareCode(doc);
							navigator.clipboard?.writeText(code).catch(() => {});
							Messager.Info("Share code copied to clipboard");
						}}
					>
						Copy Share Code
					</button>
				</div>

				<textarea
					className="ol-textarea"
					rows={3}
					value={importBox}
					placeholder="Paste .css, OpenLuna JSON, or openluna-theme:v3:... share code"
					onChange={(e) => setImportBox(e.target.value)}
				/>
				<button
					type="button"
					className="ol-btn primary"
					disabled={!importBox.trim()}
					onClick={() => {
						try {
							importFromRawInput(importBox);
							setImportBox("");
							Messager.Info("Theme imported & adapted cleanly");
						} catch (err) {
							Messager.Error(`Import failed: ${(err as Error).message}`);
						}
					}}
				>
					<UploadIcon size={13} />
					Import &amp; Adapt Theme
				</button>
			</div>

			<div className="ol-card">
				<div className="ol-card-title">
					<span>Raw &amp; Imported CSS Layer</span>
					<button
						type="button"
						className={`ol-switch ${doc.rawCssEnabled ? "on" : ""}`}
						onClick={() => updateActiveRawCss({ rawCssEnabled: !doc.rawCssEnabled })}
					/>
				</div>
				{doc.rawOriginalCss && (
					<div className="ol-row">
						<span className="ol-row-label">Auto-Adapt Legacy Selectors (TIDAL 2.48)</span>
						<button
							type="button"
							className={`ol-switch ${doc.autoAdapt ? "on" : ""}`}
							onClick={() => updateActiveRawCss({ autoAdapt: !doc.autoAdapt })}
						/>
					</div>
				)}
				<textarea
					className="ol-textarea"
					rows={7}
					value={doc.rawCss}
					placeholder="/* Optional extra CSS rules for this theme */"
					onChange={(e) => updateActiveRawCss({ rawCss: e.target.value, rawCssEnabled: true })}
				/>
			</div>

			<div className="ol-card">
				<div className="ol-card-title">
					<span>Snapshots ({doc.snapshots.length}/10)</span>
				</div>
				<div style={{ display: "flex", gap: 6 }}>
					<input
						className="ol-input"
						value={snapLabel}
						placeholder="Checkpoint name..."
						onChange={(e) => setSnapLabel(e.target.value)}
					/>
					<button
						type="button"
						className="ol-btn primary"
						onClick={() => {
							saveThemeSnapshot(snapLabel || `Checkpoint ${doc.snapshots.length + 1}`);
							setSnapLabel("");
						}}
					>
						Save
					</button>
				</div>
				{doc.snapshots.length === 0 ? (
					<div className="ol-muted">No saved checkpoints yet.</div>
				) : (
					doc.snapshots.map((snap) => (
						<div key={snap.id} className="ol-row">
							<span className="ol-row-label" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
								{snap.label}
							</span>
							<div style={{ display: "flex", gap: 4 }}>
								<button type="button" className="ol-btn" onClick={() => restoreThemeSnapshot(snap.id)}>
									Restore
								</button>
								<button
									type="button"
									className="ol-icon-btn sm"
									onClick={() => deleteThemeSnapshot(snap.id)}
									title="Delete snapshot"
								>
									<TrashIcon size={13} />
								</button>
							</div>
						</div>
					))
				)}
			</div>

			<div className="ol-card">
				<div className="ol-card-title">
					<span>Compiled Output ({compiledCss.length} chars)</span>
					<button type="button" className="ol-chip" onClick={() => setShowCompiled((s) => !s)}>
						{showCompiled ? "Hide" : "Show"}
					</button>
				</div>
				{showCompiled && <textarea className="ol-textarea" rows={6} readOnly value={compiledCss} />}
			</div>
		</>
	);
};
