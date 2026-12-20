import React from "react";

import { downloadObject } from "@luna/lib";

import { DownloadIcon, RefreshIcon, TrashIcon } from "../components/LunaDrawnIcons";
import {
	activateTheme,
	createBlankTheme,
	deleteTheme,
	forkTheme,
	reloadUrlTheme,
	studioRuntime,
	toggleOverlayTheme,
} from "../themeStudio/runtime";
import { BUILTIN_THEMES, type ThemeDocument, type ThemeStudioLibrary } from "../themeStudio/schema";
import { exportThemeJson } from "../themeStudio/serialization";
import { trace } from "../index.safe";
import { Badge, Button, IconButton, Section } from "./controls";

type LibraryFilter = "all" | "presets" | "custom" | "imported";

const FILTERS: Array<{ id: LibraryFilter; label: string }> = [
	{ id: "all", label: "All" },
	{ id: "presets", label: "Presets" },
	{ id: "custom", label: "My Themes" },
	{ id: "imported", label: "Imported" },
];

const matchesFilter = (theme: ThemeDocument, filter: LibraryFilter): boolean => {
	const { kind } = theme.source;
	if (filter === "presets") return kind === "builtin";
	if (filter === "custom") return kind === "user" || kind === "ai-generated";
	if (filter === "imported") return kind.startsWith("css-") || kind === "imported-json";
	return true;
};

// A new theme starts as stock TIDAL, so it goes straight to Custom Design
const createAndDesignTheme = () => {
	createBlankTheme();
	studioRuntime.settingsSection = "design";
};

const themeFileName = (theme: ThemeDocument) => `${theme.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "theme"}.openluna-theme.json`;

const ThemeCard = ({ theme, isActive, isLayered }: { theme: ThemeDocument; isActive: boolean; isLayered: boolean }) => {
	const isBuiltIn = theme.source.kind === "builtin";
	const { appearance } = theme;
	return (
		<div className={isActive ? "ols-theme-card active" : "ols-theme-card"}>
			<button type="button" className="ols-theme-pick" onClick={() => activateTheme(theme.id)}>
				<span className="ols-theme-swatches">
					<span className="ols-dot" style={{ backgroundColor: appearance.canvasColor }} />
					<span className="ols-dot" style={{ backgroundColor: appearance.surfaceColor }} />
					<span className="ols-dot accent" style={{ backgroundColor: appearance.accentColor }} />
					<span className="ols-spacer" />
					{isActive && <Badge>Active</Badge>}
					{!isActive && isLayered && <Badge>Overlay</Badge>}
				</span>
				<span className="ols-theme-name">{theme.name}</span>
				<span className="ols-theme-desc">{theme.description || "Custom theme"}</span>
			</button>

			<div className="ols-theme-actions">
				<Button small onClick={() => forkTheme(theme.id)}>
					Duplicate
				</Button>
				{!isBuiltIn && (
					<Button
						small
						selected={isLayered}
						title="Also layer this theme's CSS on top of the active theme"
						onClick={() => toggleOverlayTheme(theme.id)}
					>
						{isLayered ? "Layered" : "Layer"}
					</Button>
				)}
				<span className="ols-spacer" />
				{theme.source.kind === "css-url" && (
					<IconButton label="Reload CSS from URL" onClick={() => reloadUrlTheme(theme.id).catch(trace.msg.err.withContext(`Reload ${theme.name}`))}>
						<RefreshIcon size={15} />
					</IconButton>
				)}
				<IconButton
					label="Export .openluna-theme.json"
					onClick={() => downloadObject(exportThemeJson(theme), themeFileName(theme), "application/json")}
				>
					<DownloadIcon size={15} />
				</IconButton>
				{!isBuiltIn && (
					<IconButton danger label="Delete theme" onClick={() => deleteTheme(theme.id)}>
						<TrashIcon size={15} />
					</IconButton>
				)}
			</div>
		</div>
	);
};

export const ThemeLibrary = ({ lib, activeId }: { lib: ThemeStudioLibrary; activeId: string }) => {
	const [filter, setFilter] = React.useState<LibraryFilter>("all");
	const allThemes = [...Object.values(BUILTIN_THEMES), ...Object.values(lib.themes)];
	const shownThemes = allThemes.filter((theme) => matchesFilter(theme, filter));

	const toolbar = (
		<div className="ols-toolbar">
			{FILTERS.map(({ id, label }) => (
				<Button key={id} small selected={filter === id} onClick={() => setFilter(id)}>
					{label}
				</Button>
			))}
			<Button small onClick={createAndDesignTheme}>
				+ New
			</Button>
		</div>
	);

	return (
		<Section
			title={`Theme Library (${allThemes.length})`}
			desc="Select, edit, layer, export, or auto-adapt community CSS themes."
			trailing={toolbar}
		>
			<div className="ols-theme-grid">
				{shownThemes.map((theme) => (
					<ThemeCard key={theme.id} theme={theme} isActive={theme.id === activeId} isLayered={lib.enabledOverlayIds.includes(theme.id)} />
				))}
			</div>
		</Section>
	);
};
