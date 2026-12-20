import React from "react";

import type { AppearanceDensity, AppearanceFont, CoverArtStyle } from "../../appearance/schema";
import { BUILTIN_THEMES, type ThemeDocument } from "../schema";
import { activateTheme, updateActiveAppearance } from "../runtime";

const ACCENT_SWATCHES = ["#33ffee", "#58e6ff", "#88c0d0", "#ffb86c", "#ff6b8b", "#a78bfa", "#4ade80"];

const Switch = ({ checked, onChange }: { checked: boolean; onChange: (next: boolean) => void }) => (
	<button
		type="button"
		role="switch"
		aria-checked={checked}
		className={`ol-switch ${checked ? "on" : ""}`}
		onClick={() => onChange(!checked)}
	/>
);

const ColorField = ({ value, onChange }: { value: string; onChange: (next: string) => void }) => (
	<div className="ol-color-wrap">
		<span className="ol-hex">{value}</span>
		<input type="color" className="ol-color" value={value} onChange={(e) => onChange(e.target.value)} />
	</div>
);

export const ThemePanel = ({ doc }: { doc: ThemeDocument }) => {
	const cfg = doc.appearance;

	return (
		<>
			<div className="ol-card">
				<div className="ol-card-title">Quick Presets</div>
				<div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
					{Object.values(BUILTIN_THEMES).map((preset) => (
						<button
							key={preset.id}
							type="button"
							className={`ol-chip ${doc.id === preset.id ? "active" : ""}`}
							onClick={() => activateTheme(preset.id)}
						>
							<span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
								<span
									style={{
										width: 8,
										height: 8,
										borderRadius: "50%",
										background: preset.appearance.surfaceColor,
										border: "1px solid rgba(255,255,255,0.28)",
										display: "inline-block",
									}}
								/>
								<span
									style={{
										width: 8,
										height: 8,
										borderRadius: "50%",
										background: preset.appearance.accentColor,
										display: "inline-block",
									}}
								/>
							</span>
							{preset.name}
						</button>
					))}
				</div>
			</div>

			<div className="ol-card">
				<div className="ol-card-title">Colors &amp; Glass</div>
				<div className="ol-row">
					<span className="ol-row-label">Accent Color</span>
					<ColorField value={cfg.accentColor} onChange={(v) => updateActiveAppearance({ accentColor: v }, "appearance.accent")} />
				</div>
				<div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center", paddingBottom: 4 }}>
					{ACCENT_SWATCHES.map((swatch) => (
						<button
							key={swatch}
							type="button"
							className={`ol-swatch ${cfg.accentColor === swatch ? "active" : ""}`}
							style={{ background: swatch }}
							aria-label={`Accent ${swatch}`}
							onClick={() => updateActiveAppearance({ accentColor: swatch }, "appearance.accent")}
						/>
					))}
				</div>

				<div className="ol-row">
					<span className="ol-row-label">Dynamic Cover Accent</span>
					<Switch
						checked={cfg.dynamicCoverAccent}
						onChange={(v) => updateActiveAppearance({ dynamicCoverAccent: v })}
					/>
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Canvas Background</span>
					<ColorField value={cfg.canvasColor} onChange={(v) => updateActiveAppearance({ canvasColor: v }, "appearance.canvas")} />
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Sidebar &amp; Surface</span>
					<ColorField value={cfg.surfaceColor} onChange={(v) => updateActiveAppearance({ surfaceColor: v }, "appearance.surface")} />
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Elevated Surface</span>
					<ColorField
						value={cfg.surfaceRaisedColor}
						onChange={(v) => updateActiveAppearance({ surfaceRaisedColor: v }, "appearance.raised")}
					/>
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Primary Text</span>
					<ColorField value={cfg.textColor} onChange={(v) => updateActiveAppearance({ textColor: v }, "appearance.text")} />
				</div>
				<div className="ol-row">
					<span className="ol-row-label">
						Glass Blur <span className="ol-value">{cfg.blurPx}px</span>
					</span>
					<input
						type="range"
						className="ol-range"
						min={0}
						max={40}
						value={cfg.blurPx}
						onChange={(e) => updateActiveAppearance({ blurPx: Number(e.target.value) }, "appearance.blur")}
					/>
				</div>
				<div className="ol-row">
					<span className="ol-row-label">
						Glass Opacity <span className="ol-value">{Math.round(cfg.glassOpacity * 100)}%</span>
					</span>
					<input
						type="range"
						className="ol-range"
						min={0.25}
						max={1}
						step={0.05}
						value={cfg.glassOpacity}
						onChange={(e) => updateActiveAppearance({ glassOpacity: Number(e.target.value) }, "appearance.opacity")}
					/>
				</div>
			</div>

			<div className="ol-card">
				<div className="ol-card-title">
					<span>Backdrops</span>
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Ambient Now-Playing Backdrop</span>
					<Switch
						checked={cfg.ambientBackdrop}
						onChange={(v) => updateActiveAppearance({ ambientBackdrop: v })}
					/>
				</div>
				{cfg.ambientBackdrop && (
					<>
						<div className="ol-row">
							<span className="ol-row-label">
								Ambient Opacity <span className="ol-value">{Math.round(cfg.ambientOpacity * 100)}%</span>
							</span>
							<input
								type="range"
								className="ol-range"
								min={0.05}
								max={0.6}
								step={0.05}
								value={cfg.ambientOpacity}
								onChange={(e) => updateActiveAppearance({ ambientOpacity: Number(e.target.value) }, "appearance.ambOp")}
							/>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">
								Ambient Blur <span className="ol-value">{cfg.ambientBlurPx}px</span>
							</span>
							<input
								type="range"
								className="ol-range"
								min={12}
								max={90}
								step={4}
								value={cfg.ambientBlurPx}
								onChange={(e) => updateActiveAppearance({ ambientBlurPx: Number(e.target.value) }, "appearance.ambBlur")}
							/>
						</div>
					</>
				)}
				<div className="ol-row">
					<span className="ol-row-label">Remove colored page backgrounds</span>
					<Switch
						checked={cfg.hideColoredBackgrounds}
						onChange={(v) => updateActiveAppearance({ hideColoredBackgrounds: v })}
					/>
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Remove Settings gradient</span>
					<Switch
						checked={cfg.hideSettingsGradient}
						onChange={(v) => updateActiveAppearance({ hideSettingsGradient: v })}
					/>
				</div>
			</div>

			<div className="ol-card">
				<div className="ol-card-title">Layout &amp; Typography</div>
				<div className="ol-row">
					<span className="ol-row-label">
						Corner Radius <span className="ol-value">{cfg.radiusScale}x</span>
					</span>
					<input
						type="range"
						className="ol-range"
						min={0.5}
						max={1.5}
						step={0.05}
						value={cfg.radiusScale}
						onChange={(e) => updateActiveAppearance({ radiusScale: Number(e.target.value) }, "appearance.radius")}
					/>
				</div>
				<div className="ol-row">
					<span className="ol-row-label">
						Sidebar Width <span className="ol-value">{cfg.sidebarWidth}px</span>
					</span>
					<input
						type="range"
						className="ol-range"
						min={180}
						max={340}
						step={4}
						value={cfg.sidebarWidth}
						onChange={(e) => updateActiveAppearance({ sidebarWidth: Number(e.target.value) }, "appearance.sidebar")}
					/>
				</div>
				<div className="ol-row">
					<span className="ol-row-label">
						Text Scale <span className="ol-value">{Math.round(cfg.fontScale * 100)}%</span>
					</span>
					<input
						type="range"
						className="ol-range"
						min={0.85}
						max={1.2}
						step={0.05}
						value={cfg.fontScale}
						onChange={(e) => updateActiveAppearance({ fontScale: Number(e.target.value) }, "appearance.fontScale")}
					/>
				</div>
				<div className="ol-row">
					<span className="ol-row-label">App Font</span>
					<select
						className="ol-select"
						style={{ maxWidth: 152, flex: "0 0 152px" }}
						value={cfg.fontFamily}
						onChange={(e) => updateActiveAppearance({ fontFamily: e.target.value as AppearanceFont })}
					>
						<option value="tidal">TIDAL Default</option>
						<option value="system">System UI</option>
						<option value="inter">Inter</option>
						<option value="mono">Monospace</option>
						<option value="custom">Custom...</option>
					</select>
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Tracklist Density</span>
					<select
						className="ol-select"
						style={{ maxWidth: 152, flex: "0 0 152px" }}
						value={cfg.density}
						onChange={(e) => updateActiveAppearance({ density: e.target.value as AppearanceDensity })}
					>
						<option value="compact">Compact</option>
						<option value="comfortable">Comfortable</option>
						<option value="spacious">Spacious</option>
					</select>
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Cover Art Style</span>
					<select
						className="ol-select"
						style={{ maxWidth: 152, flex: "0 0 152px" }}
						value={cfg.coverArtStyle}
						onChange={(e) => updateActiveAppearance({ coverArtStyle: e.target.value as CoverArtStyle })}
					>
						<option value="rounded">Rounded</option>
						<option value="square">Sharp Square</option>
						<option value="vinyl">Vinyl Disc</option>
					</select>
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Transparent Top Bar</span>
					<Switch checked={cfg.transparentTitlebar} onChange={(v) => updateActiveAppearance({ transparentTitlebar: v })} />
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Compact Player Bar</span>
					<Switch checked={cfg.compactPlayerBar} onChange={(v) => updateActiveAppearance({ compactPlayerBar: v })} />
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Zen Sidebar</span>
					<Switch checked={cfg.zenMode} onChange={(v) => updateActiveAppearance({ zenMode: v })} />
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Hide Upgrade Banners</span>
					<Switch checked={cfg.hideUpgradeBanner} onChange={(v) => updateActiveAppearance({ hideUpgradeBanner: v })} />
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Hide Feed / Explore / Uploads</span>
					<Switch
						checked={cfg.hideFeed && cfg.hideExplore}
						onChange={(v) => updateActiveAppearance({ hideFeed: v, hideExplore: v, hideUploads: v })}
					/>
				</div>
				<div className="ol-row">
					<span className="ol-row-label">Hide Tracklist Thumbnails</span>
					<Switch
						checked={cfg.hideTrackListThumbnails}
						onChange={(v) => updateActiveAppearance({ hideTrackListThumbnails: v })}
					/>
				</div>
			</div>
		</>
	);
};
