import React from "react";

import type { AppearanceRuntime } from "../appearance/buildCss";
import type { AppearanceConfig, AppearanceDensity, AppearanceFont, CoverArtStyle } from "../appearance/schema";
import { updateActiveAppearance, updateActiveRawCss } from "../themeStudio/runtime";
import type { ThemeDocument } from "../themeStudio/schema";
import { ColorControl, Group, Row, Section, Select, Slider, Switch, type SelectOption } from "./controls";

const ACCENT_SWATCHES = ["#33ffee", "#58e6ff", "#88c0d0", "#ffb86c", "#ff6b8b", "#a78bfa", "#4ade80"];

const FONT_OPTIONS: SelectOption<AppearanceFont>[] = [
	{ value: "tidal", label: "TIDAL Default" },
	{ value: "system", label: "System UI" },
	{ value: "inter", label: "Inter" },
	{ value: "mono", label: "Monospace" },
	{ value: "custom", label: "Custom font..." },
];
const DENSITY_OPTIONS: SelectOption<AppearanceDensity>[] = [
	{ value: "compact", label: "Compact" },
	{ value: "comfortable", label: "Comfortable" },
	{ value: "spacious", label: "Spacious" },
];
const COVER_OPTIONS: SelectOption<CoverArtStyle>[] = [
	{ value: "rounded", label: "Rounded" },
	{ value: "square", label: "Sharp square" },
	{ value: "vinyl", label: "Vinyl disc" },
];

type BooleanKey = { [K in keyof AppearanceConfig]: AppearanceConfig[K] extends boolean ? K : never }[keyof AppearanceConfig];

/** Layout toggles that are a plain on/off with no description */
const LAYOUT_TOGGLES: Array<{ key: BooleanKey; title: string }> = [
	{ key: "transparentTitlebar", title: "Transparent top titlebar" },
	{ key: "compactPlayerBar", title: "Compact player bar" },
	{ key: "zenMode", title: "Zen sidebar" },
	{ key: "reducedMotion", title: "Reduced motion" },
	{ key: "hideUpgradeBanner", title: "Hide upgrade banners" },
	{ key: "hideFeed", title: "Hide Feed in sidebar" },
	{ key: "hideExplore", title: "Hide Explore in sidebar" },
	{ key: "hideUploads", title: "Hide Uploads in sidebar" },
	{ key: "hidePodcasts", title: "Hide Podcasts links" },
	{ key: "hideTrackListThumbnails", title: "Hide tracklist thumbnails" },
];

const ColorRow = ({ title, value, onChange }: { title: string; value: string; onChange: (hex: string) => void }) => (
	<Row compact title={title} trailing={<ColorControl label={title} value={value} onChange={onChange} />} />
);

// The coalesce keys ("appearance.blur" ...) merge the edits of one slider or color drag into one undo step
export const GlobalControls = ({ doc, runtime }: { doc: ThemeDocument; runtime: AppearanceRuntime }) => {
	const cfg = doc.appearance;
	const coverAccent = runtime.dynamicAccentHex;
	const accentDesc =
		cfg.dynamicCoverAccent && coverAccent !== undefined
			? `Overridden dynamically from current cover (${coverAccent})`
			: "Highlights, active controls, play buttons, and focus rings across TIDAL";

	return (
		<Section title="Appearance" desc="Colors, glass, typography and layout of the active theme.">
			<Group>
				<Row
					title="Accent color"
					desc={accentDesc}
					trailing={
						<>
							{ACCENT_SWATCHES.map((swatch) => (
								<button
									key={swatch}
									type="button"
									aria-label={`Accent ${swatch}`}
									className={cfg.accentColor === swatch ? "ols-swatch active" : "ols-swatch"}
									style={{ backgroundColor: swatch }}
									onClick={() => updateActiveAppearance({ accentColor: swatch }, "appearance.accent")}
								/>
							))}
							<ColorControl
								label="Accent color"
								value={cfg.accentColor}
								onChange={(hex) => updateActiveAppearance({ accentColor: hex }, "appearance.accent")}
							/>
						</>
					}
				/>
				<Row
					compact
					title="Dynamic album-art accent"
					desc={coverAccent !== undefined ? `Detected from cover: ${coverAccent}` : "Match TIDAL accent color to playing cover art"}
					trailing={
						<Switch
							label="Dynamic album-art accent"
							checked={cfg.dynamicCoverAccent}
							onChange={(on) => updateActiveAppearance({ dynamicCoverAccent: on })}
						/>
					}
				/>
				<ColorRow
					title="App canvas background"
					value={cfg.canvasColor}
					onChange={(hex) => updateActiveAppearance({ canvasColor: hex }, "appearance.canvas")}
				/>
				<ColorRow
					title="Sidebar & card surface"
					value={cfg.surfaceColor}
					onChange={(hex) => updateActiveAppearance({ surfaceColor: hex }, "appearance.surface")}
				/>
				<ColorRow
					title="Elevated surface"
					value={cfg.surfaceRaisedColor}
					onChange={(hex) => updateActiveAppearance({ surfaceRaisedColor: hex }, "appearance.raised")}
				/>
				<ColorRow title="Primary text" value={cfg.textColor} onChange={(hex) => updateActiveAppearance({ textColor: hex }, "appearance.text")} />
				<Row
					title="Frosted glass blur & opacity"
					desc={`Blur: ${cfg.blurPx}px · Opacity: ${Math.round(cfg.glassOpacity * 100)}%`}
					trailing={
						<>
							<Slider
								label="Glass blur"
								min={0}
								max={40}
								value={cfg.blurPx}
								onChange={(blurPx) => updateActiveAppearance({ blurPx }, "appearance.blur")}
							/>
							<Slider
								label="Glass opacity"
								min={0.25}
								max={1}
								step={0.05}
								value={cfg.glassOpacity}
								onChange={(glassOpacity) => updateActiveAppearance({ glassOpacity }, "appearance.opacity")}
							/>
						</>
					}
				/>
				<Row
					title="Ambient now-playing backdrop"
					desc={`Blurred cover backdrop (${Math.round(cfg.ambientOpacity * 100)}% opacity · ${cfg.ambientBlurPx}px blur)`}
					trailing={
						<>
							<Slider
								label="Ambient opacity"
								min={0.05}
								max={0.6}
								step={0.05}
								disabled={!cfg.ambientBackdrop}
								value={cfg.ambientOpacity}
								onChange={(ambientOpacity) => updateActiveAppearance({ ambientOpacity }, "appearance.ambOp")}
							/>
							<Slider
								label="Ambient blur"
								min={12}
								max={90}
								step={4}
								disabled={!cfg.ambientBackdrop}
								value={cfg.ambientBlurPx}
								onChange={(ambientBlurPx) => updateActiveAppearance({ ambientBlurPx }, "appearance.ambBlur")}
							/>
							<Switch
								label="Ambient now-playing backdrop"
								checked={cfg.ambientBackdrop}
								onChange={(on) => updateActiveAppearance({ ambientBackdrop: on })}
							/>
						</>
					}
				/>
				<Row
					compact
					title="Remove colored page backgrounds"
					desc="Disables TIDAL's colored album, playlist, artist, and cover-glow backgrounds for a flat canvas"
					trailing={
						<Switch
							label="Remove colored page backgrounds"
							checked={cfg.hideColoredBackgrounds}
							onChange={(on) => updateActiveAppearance({ hideColoredBackgrounds: on })}
						/>
					}
				/>
				<Row
					compact
					title="Remove Settings gradient backdrop"
					desc="Replaces the gradient behind Luna Settings with solid black"
					trailing={
						<Switch
							label="Remove Settings gradient backdrop"
							checked={cfg.hideSettingsGradient}
							onChange={(on) => updateActiveAppearance({ hideSettingsGradient: on })}
						/>
					}
				/>
			</Group>

			<Group>
				<Row
					title="Corner radius & text scale"
					desc={`Radius: ${cfg.radiusScale}x · Text scale: ${Math.round(cfg.fontScale * 100)}%`}
					trailing={
						<>
							<Slider
								label="Corner radius"
								min={0.5}
								max={1.5}
								step={0.05}
								value={cfg.radiusScale}
								onChange={(radiusScale) => updateActiveAppearance({ radiusScale }, "appearance.radius")}
							/>
							<Slider
								label="Text scale"
								min={0.85}
								max={1.2}
								step={0.05}
								value={cfg.fontScale}
								onChange={(fontScale) => updateActiveAppearance({ fontScale }, "appearance.fontScale")}
							/>
						</>
					}
				/>
				<Row
					title="TIDAL app font"
					trailing={
						<>
							{cfg.fontFamily === "custom" && (
								<input
									className="ols-input"
									style={{ width: 170 }}
									placeholder="e.g. Geist, Segoe UI"
									value={cfg.customFontFamily}
									onChange={(event) => updateActiveAppearance({ customFontFamily: event.target.value }, "appearance.font")}
								/>
							)}
							<Select
								label="TIDAL app font"
								value={cfg.fontFamily}
								options={FONT_OPTIONS}
								onChange={(fontFamily) => updateActiveAppearance({ fontFamily })}
							/>
						</>
					}
				/>
				<Row
					title="Tracklist density"
					trailing={
						<Select
							label="Tracklist density"
							value={cfg.density}
							options={DENSITY_OPTIONS}
							onChange={(density) => updateActiveAppearance({ density })}
						/>
					}
				/>
				<Row
					title="Sidebar width"
					desc={`${cfg.sidebarWidth}px`}
					trailing={
						<Slider
							label="Sidebar width"
							min={180}
							max={340}
							step={4}
							value={cfg.sidebarWidth}
							onChange={(sidebarWidth) => updateActiveAppearance({ sidebarWidth }, "appearance.sidebar")}
						/>
					}
				/>
				<Row
					title="Cover art style"
					trailing={
						<Select
							label="Cover art style"
							value={cfg.coverArtStyle}
							options={COVER_OPTIONS}
							onChange={(coverArtStyle) => updateActiveAppearance({ coverArtStyle })}
						/>
					}
				/>
				{LAYOUT_TOGGLES.map(({ key, title }) => (
					<Row
						key={key}
						compact
						title={title}
						trailing={<Switch label={title} checked={cfg[key]} onChange={(on) => updateActiveAppearance({ [key]: on })} />}
					/>
				))}
			</Group>

			<Group>
				<Row
					compact
					title="Raw / Custom CSS layer"
					desc={doc.rawOriginalCss ? "Includes imported & adapted rules (toggle off or edit freely below)" : "Extra custom CSS rules"}
					trailing={
						<Switch label="Raw / Custom CSS layer" checked={doc.rawCssEnabled} onChange={(on) => updateActiveRawCss({ rawCssEnabled: on })} />
					}
				/>
				<div className="ols-group-body">
					<textarea
						className="ols-textarea"
						rows={6}
						value={doc.rawCss}
						placeholder="/* Optional CSS rules for this theme */"
						onChange={(event) => updateActiveRawCss({ rawCss: event.target.value, rawCssEnabled: true })}
					/>
				</div>
			</Group>
		</Section>
	);
};
