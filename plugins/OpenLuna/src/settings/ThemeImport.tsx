import React from "react";

import { Messager } from "@luna/core";

import { UploadIcon } from "../components/LunaDrawnIcons";
import { importFromRawInput, importFromUrl } from "../themeStudio/runtime";
import type { ThemeDocument } from "../themeStudio/schema";
import { exportStandaloneCss } from "../themeStudio/serialization";
import { Button, Group, Row, Section } from "./controls";

const UrlImport = () => {
	const [url, setUrl] = React.useState("");
	const [isLoading, setIsLoading] = React.useState(false);

	const onImport = async () => {
		setIsLoading(true);
		try {
			const imported = await importFromUrl(new URL(url.trim()).href);
			if (imported === false) return Messager.Warn("This theme URL is already in the library");
			Messager.Info(`Imported & adapted "${imported.name}"`);
			setUrl("");
		} catch (err) {
			Messager.Error(`Import from ${url} failed: ${(err as Error).message}`);
		} finally {
			setIsLoading(false);
		}
	};

	return (
		<Row
			title="Import from URL"
			desc="A .css theme (kept in sync with Reload) or a .openluna-theme.json"
			trailing={
				<>
					<input
						className="ols-input"
						style={{ width: 280 }}
						value={url}
						placeholder="https://.../theme.css"
						onChange={(event) => setUrl(event.target.value)}
					/>
					<Button onClick={onImport} disabled={isLoading || !url.trim()}>
						{isLoading ? "Importing..." : "Import"}
					</Button>
				</>
			}
		/>
	);
};

export const ThemeImport = ({ activeDoc }: { activeDoc: ThemeDocument }) => {
	const [pasteText, setPasteText] = React.useState("");
	const fileInputRef = React.useRef<HTMLInputElement | null>(null);

	const onPickFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (file === undefined) return;
		try {
			const imported = importFromRawInput(await file.text(), file.name);
			Messager.Info(`Imported "${imported.name}" into Theme Studio`);
		} catch (err) {
			Messager.Error(`Failed to import ${file.name}: ${(err as Error).message}`);
		}
	};

	const onImportPaste = () => {
		try {
			const imported = importFromRawInput(pasteText);
			setPasteText("");
			Messager.Info(`Imported "${imported.name}" cleanly`);
		} catch (err) {
			Messager.Error(`Import failed: ${(err as Error).message}`);
		}
	};

	const onCopyCss = () => {
		navigator.clipboard.writeText(exportStandaloneCss(activeDoc)).then(
			() => Messager.Info("Copied standalone CSS of active theme"),
			(err: unknown) => Messager.Error(`Copy CSS failed: ${(err as Error).message}`),
		);
	};

	return (
		<Section
			title="Import & Auto-Adapt Theme"
			desc="Any .css theme (Neptune, Spicetify, Catppuccin, custom CSS), .openluna-theme.json, or share code."
		>
			<Group>
				<UrlImport />
				<Row
					compact
					title="Import from local file (.css / .json)"
					desc="Extracts palette tokens and adapts legacy TIDAL selectors to the current client"
					trailing={
						<>
							<input ref={fileInputRef} type="file" accept=".css,.json,.txt" hidden onChange={onPickFile} />
							<Button onClick={() => fileInputRef.current?.click()}>
								<UploadIcon size={15} />
								Choose File
							</Button>
						</>
					}
				/>
				<div className="ols-group-body">
					<textarea
						className="ols-textarea"
						rows={4}
						value={pasteText}
						placeholder="Paste a CSS theme, OpenLuna JSON, or openluna-theme:v3:... code here..."
						onChange={(event) => setPasteText(event.target.value)}
					/>
					<div className="ols-toolbar" style={{ justifyContent: "flex-start" }}>
						<Button disabled={!pasteText.trim()} onClick={onImportPaste}>
							Import &amp; Auto-Adapt
						</Button>
						<Button onClick={onCopyCss}>Copy Active CSS</Button>
					</div>
				</div>
			</Group>
		</Section>
	);
};
