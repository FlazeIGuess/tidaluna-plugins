import React from "react";

import type { AppearanceRuntime } from "../appearance/buildCss";
import { hexWithAlpha } from "../appearance/colorUtils";
import type { AppearanceConfig } from "../appearance/schema";

const PREVIEW_TRACKS = [1, 2];

const coverRadius = (cfg: AppearanceConfig): string => {
	if (cfg.coverArtStyle === "vinyl") return "50%";
	if (cfg.coverArtStyle === "square") return "0px";
	return `${Math.round(8 * cfg.radiusScale)}px`;
};

const rowPadding: Record<AppearanceConfig["density"], string> = {
	compact: "4px 8px",
	comfortable: "5px 8px",
	spacious: "7px 10px",
};

/** A miniature TIDAL window painted with the theme's tokens, so a change shows before leaving Settings */
export const AppPreview = React.memo(({ cfg, runtime }: { cfg: AppearanceConfig; runtime: AppearanceRuntime }) => {
	const accent = cfg.dynamicCoverAccent && runtime.dynamicAccentHex ? runtime.dynamicAccentHex : cfg.accentColor;
	const artRadius = coverRadius(cfg);
	const cardRadius = `${Math.round(12 * cfg.radiusScale)}px`;
	const glassBg = hexWithAlpha(cfg.surfaceRaisedColor, cfg.glassOpacity);
	const sidebarBg = cfg.ambientBackdrop ? hexWithAlpha(cfg.surfaceColor, Math.max(0.42, cfg.glassOpacity * 0.8)) : cfg.surfaceColor;
	const mutedText = hexWithAlpha(cfg.textColor, 0.65);
	const navItems = ["Home", cfg.hideFeed ? undefined : "Feed", cfg.hideExplore ? undefined : "Explore", "Collection"].filter(
		(label): label is string => label !== undefined,
	);
	const ambientBackground = runtime.ambientCoverUrl
		? `url(${JSON.stringify(runtime.ambientCoverUrl)}) center / cover`
		: `radial-gradient(circle at 25% 30%, ${hexWithAlpha(accent, 0.5)}, transparent 65%)`;
	const hasPageGlow = !cfg.hideColoredBackgrounds && !cfg.ambientBackdrop;

	return (
		<div
			className="ols-preview"
			style={{
				backgroundColor: cfg.canvasColor,
				color: cfg.textColor,
				gridTemplateColumns: `${Math.round(cfg.sidebarWidth * 0.42)}px minmax(0, 1fr)`,
				gridTemplateRows: `minmax(0, 1fr) ${cfg.compactPlayerBar ? 40 : 48}px`,
			}}
		>
			{cfg.ambientBackdrop && (
				<div
					className="ols-preview-ambient"
					style={{
						background: ambientBackground,
						filter: `blur(${Math.min(32, Math.round(cfg.ambientBlurPx * 0.55))}px)`,
						opacity: cfg.ambientOpacity,
					}}
				/>
			)}

			<div className="ols-preview-sidebar" style={{ backgroundColor: sidebarBg }}>
				<div className="ols-preview-logo" style={{ color: accent }}>
					TIDAL
				</div>
				{navItems.map((label, index) => (
					<div
						key={label}
						className="ols-preview-nav"
						style={{
							borderRadius: `${Math.round(8 * cfg.radiusScale)}px`,
							backgroundColor: index === 0 ? cfg.surfaceHoverColor : "transparent",
							color: index === 0 ? cfg.textColor : mutedText,
						}}
					>
						{label}
					</div>
				))}
			</div>

			<div
				className="ols-preview-main"
				style={{ background: hasPageGlow ? `linear-gradient(180deg, ${hexWithAlpha(accent, 0.22)} 0%, transparent 65%)` : undefined }}
			>
				<div className="ols-preview-header">
					<div
						className="ols-preview-cover"
						style={{ borderRadius: artRadius, background: `linear-gradient(135deg, ${accent}, ${cfg.surfaceRaisedColor})` }}
					/>
					<div style={{ minWidth: 0 }}>
						<div className="ols-preview-title">Live TIDAL Preview</div>
						<div className="ols-preview-meta" style={{ color: mutedText }}>
							Canvas {cfg.canvasColor} · Surface {cfg.surfaceColor} · Accent {accent}
						</div>
					</div>
				</div>

				<div className="ols-preview-tracks">
					{PREVIEW_TRACKS.map((track) => (
						<div
							key={track}
							className="ols-preview-track"
							style={{
								padding: rowPadding[cfg.density],
								borderRadius: cardRadius,
								backgroundColor: track === 1 ? glassBg : hexWithAlpha(cfg.surfaceColor, 0.72),
							}}
						>
							{!cfg.hideTrackListThumbnails && (
								<div className="ols-preview-thumb" style={{ borderRadius: artRadius, backgroundColor: cfg.surfaceHoverColor }} />
							)}
							<div style={{ flex: 1, color: track === 1 ? accent : cfg.textColor }}>Track 0{track}</div>
							<div style={{ fontSize: 9, color: hexWithAlpha(cfg.textColor, 0.5) }}>3:42</div>
						</div>
					))}
				</div>
			</div>

			<div className="ols-preview-player" style={{ backgroundColor: glassBg, backdropFilter: `blur(${cfg.blurPx}px)` }}>
				<div className="ols-preview-now">
					<div className="ols-preview-now-cover" style={{ borderRadius: artRadius, backgroundColor: accent }} />
					<span>Now Playing</span>
				</div>
				<div className="ols-preview-progress" style={{ backgroundColor: cfg.surfaceHoverColor }}>
					<div style={{ width: "58%", height: "100%", backgroundColor: accent }} />
				</div>
				<div style={{ fontSize: 9, color: hexWithAlpha(cfg.textColor, 0.6) }}>FLAC</div>
			</div>
		</div>
	);
});
