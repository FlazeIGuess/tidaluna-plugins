import React from "react";

import { CrosshairIcon, EyeIcon, EyeOffIcon, TrashIcon } from "../../components/LunaDrawnIcons";
import { countSelectorMatches } from "../selectorUtils";
import {
	resolveThemeDocument,
	type ElementRule,
	type ElementRuleScope,
	type ElementRuleState,
	type ElementStylePatch,
} from "../schema";
import { deleteElementRule, studioRuntime, upsertElementRule } from "../runtime";
import { useStudioLibrary, useStudioRuntime } from "../useStudioState";
import { createRuleFromInspected, selectElementForInspection } from "./InspectorOverlay";

const Section = ({
	title,
	defaultOpen = false,
	hasChanges = false,
	children,
}: {
	title: string;
	defaultOpen?: boolean;
	hasChanges?: boolean;
	children: React.ReactNode;
}) => {
	const [open, setOpen] = React.useState(defaultOpen);
	return (
		<div className="ol-card">
			<button type="button" onClick={() => setOpen((o) => !o)} className="ol-section-toggle">
				<span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
					{hasChanges && <span className="ol-dot" />}
					{title}
				</span>
				<span style={{ color: "#afafb6", fontSize: 11 }}>{open ? "▾" : "▸"}</span>
			</button>
			{open && <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 6, borderTop: "1px solid var(--ol-border-subtle, rgba(255,255,255,0.07))" }}>{children}</div>}
		</div>
	);
};

const ResetDot = ({ modified, onReset }: { modified: boolean; onReset: () => void }) =>
	modified ? (
		<button type="button" className="ol-icon-btn sm" onClick={onReset} title="Reset property">
			↺
		</button>
	) : null;

const ColorField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
	<div className="ol-color-wrap">
		<span className="ol-hex">{value}</span>
		<input type="color" className="ol-color" value={value} onChange={(e) => onChange(e.target.value)} />
	</div>
);

export const InspectPanel = () => {
	const lib = useStudioLibrary();
	const rt = useStudioRuntime();
	const [activeState, setActiveState] = React.useState<ElementRuleState>("rest");
	const [linkPadding, setLinkPadding] = React.useState(true);
	const [linkRadius, setLinkRadius] = React.useState(true);

	const doc = resolveThemeDocument(lib);
	const info = rt.inspectedElement;
	const activeRule: ElementRule | undefined =
		doc.elementRules.find((r) => r.id === rt.selectedRuleId) ??
		(info ? doc.elementRules.find((r) => r.selector === info.selectors.all || Object.values(info.selectors).includes(r.selector)) : undefined);

	const patch: ElementStylePatch = activeRule?.states[activeState] ?? {};
	const baseline: ElementStylePatch = info?.baseline ?? {};

	const applyStatePatch = (nextFields: Partial<ElementStylePatch>, coalesceKey?: string) => {
		let rule = activeRule;
		if (!rule) {
			if (!info) return;
			rule = createRuleFromInspected(info, "all");
		}
		const prevState = rule.states[activeState] ?? {};
		const nextState: ElementStylePatch = { ...prevState, ...nextFields };
		for (const k of Object.keys(nextState) as Array<keyof ElementStylePatch>) {
			if (nextState[k] === undefined) delete nextState[k];
		}
		upsertElementRule(
			{
				...rule,
				states: { ...rule.states, [activeState]: nextState },
			},
			coalesceKey,
		);
	};

	const clearField = (key: keyof ElementStylePatch) => applyStatePatch({ [key]: undefined });

	const switchScope = (scope: ElementRuleScope) => {
		if (!info) return;
		const nextSelector = info.selectors[scope];
		if (!activeRule) {
			createRuleFromInspected(info, scope);
			return;
		}
		upsertElementRule({
			...activeRule,
			scope,
			selector: nextSelector,
			route: scope === "route" ? info.route : undefined,
		});
	};

	const currentScope: ElementRuleScope = activeRule?.scope ?? "all";
	const effectiveSelector = activeRule?.selector ?? info?.selectors[currentScope];
	const matchCount = effectiveSelector ? countSelectorMatches(effectiveSelector) : 0;
	const isRow = info?.archetype === "row" || (effectiveSelector?.includes("tracklist-row") ?? false);

	const padArr = patch.padding ?? baseline.padding ?? [8, 12, 8, 12];
	const rawRad = patch.borderRadius ?? baseline.borderRadius;
	const radNum = typeof rawRad === "number" ? rawRad : 8;
	const radVal: [number, number, number, number] = Array.isArray(rawRad) ? rawRad : [radNum, radNum, radNum, radNum];

	return (
		<>
			{/* Pick Trigger */}
			<div className="ol-card">
				<button
					type="button"
					className={`ol-btn ${rt.pickMode ? "primary" : ""}`}
					style={{ width: "100%" }}
					onClick={() => {
						studioRuntime.pickMode = !rt.pickMode;
					}}
				>
					<CrosshairIcon size={14} />
					{rt.pickMode ? "Picking Element... (Click TIDAL or Esc)" : "Pick Element on Page"}
				</button>
				<div className="ol-muted">
					Click any TIDAL area (sidebar, player, tracklist row, buttons, covers). Hold <b>Alt</b> while hovering to pierce overlays.
				</div>
			</div>

			{/* Selected Target Header */}
			{(info || activeRule) && (
				<div className="ol-card">
					<div className="ol-card-title">
						<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
							{activeRule?.label ?? info?.label}
						</span>
						<span style={{ display: "inline-flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
							<span className="ol-chip active">{matchCount} matched</span>
							<button
								type="button"
								className="ol-icon-btn sm"
								title="Clear inspected target"
								aria-label="Clear inspected target"
								onClick={() => {
									studioRuntime.inspectedElement = undefined;
									studioRuntime.selectedRuleId = undefined;
								}}
							>
								×
							</button>
						</span>
					</div>

					{info?.pseudoSurface && (
						<div className="ol-muted" style={{ color: "var(--ol-accent, #33ffee)" }}>
							Targets TIDAL&apos;s glass surface (<code>::{info.pseudoSurface}</code>) cleanly.
						</div>
					)}

					{info && info.breadcrumbs.length > 1 && (
						<div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
							{info.breadcrumbs.map((crumb, idx) => (
								<button
									key={`${crumb.selector}-${idx}`}
									type="button"
									className={`ol-chip ${idx === info.breadcrumbs.length - 1 ? "active" : ""}`}
									onClick={() => {
										const el = document.querySelector<HTMLElement>(crumb.selector);
										if (el) selectElementForInspection(el);
									}}
								>
									{crumb.label}
								</button>
							))}
						</div>
					)}

					{info && (
						<div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 4 }}>
							{(
								[
									["all", "All similar"],
									["section", "Section"],
									["route", "This page"],
									["exact", "Exact"],
								] as const
							).map(([sc, lbl]) => (
								<button
									key={sc}
									type="button"
									className={`ol-chip ${currentScope === sc ? "active" : ""}`}
									style={{ justifyContent: "center" }}
									onClick={() => switchScope(sc)}
								>
									{lbl}
								</button>
							))}
						</div>
					)}

					{/* State tabs */}
					<div style={{ display: "grid", gridTemplateColumns: `repeat(${isRow ? 4 : 3}, minmax(0, 1fr))`, gap: 4 }}>
						{(["rest", "hover", "active", ...(isRow ? (["playing"] as const) : [])] as const).map((st) => (
							<button
								key={st}
								type="button"
								className={`ol-chip ${activeState === st ? "active" : ""}`}
								style={{ justifyContent: "center", textTransform: "capitalize" }}
								onClick={() => setActiveState(st)}
							>
								{st}
							</button>
						))}
					</div>
				</div>
			)}

			{(info || activeRule) && (
				<>
					{/* 1. Colors & Background */}
					<Section
						title="Colors & Background"
						defaultOpen
						hasChanges={Boolean(patch.backgroundColor || patch.backgroundType || patch.textColor || patch.backgroundImageUrl)}
					>
						<div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 4 }}>
							{(["solid", "linear", "radial", "transparent"] as const).map((bgType) => (
								<button
									key={bgType}
									type="button"
									className={`ol-chip ${(patch.backgroundType ?? "solid") === bgType ? "active" : ""}`}
									style={{ justifyContent: "center", textTransform: "capitalize" }}
									onClick={() => applyStatePatch({ backgroundType: bgType }, "ins.bgType")}
								>
									{bgType}
								</button>
							))}
						</div>
						{patch.backgroundType !== "transparent" && (
							<>
								<div className="ol-row">
									<span className="ol-row-label">Fill Color</span>
									<div style={{ display: "flex", gap: 6, alignItems: "center" }}>
										<ColorField
											value={patch.backgroundColor ?? baseline.backgroundColor ?? "#18181b"}
											onChange={(v) => applyStatePatch({ backgroundColor: v }, "ins.bg")}
										/>
										<ResetDot modified={patch.backgroundColor !== undefined} onReset={() => clearField("backgroundColor")} />
									</div>
								</div>
								<div className="ol-row">
									<span className="ol-row-label">Fill Opacity ({Math.round((patch.backgroundAlpha ?? baseline.backgroundAlpha ?? 1) * 100)}%)</span>
									<input
										type="range"
										className="ol-range"
										min={0}
										max={1}
										step={0.05}
										value={patch.backgroundAlpha ?? baseline.backgroundAlpha ?? 1}
										onChange={(e) => applyStatePatch({ backgroundAlpha: Number(e.target.value) }, "ins.bgA")}
									/>
								</div>
								{(patch.backgroundType === "linear" || patch.backgroundType === "radial") && (
									<>
										<div className="ol-row">
											<span className="ol-row-label">Gradient Second Color</span>
											<ColorField
												value={patch.gradientTo ?? doc.appearance.accentColor}
												onChange={(v) => applyStatePatch({ gradientTo: v }, "ins.gradTo")}
											/>
										</div>
										{patch.backgroundType === "linear" && (
											<div className="ol-row">
												<span className="ol-row-label">Angle ({patch.gradientAngle ?? 135}°)</span>
												<input
													type="range"
													className="ol-range"
													min={0}
													max={360}
													step={5}
													value={patch.gradientAngle ?? 135}
													onChange={(e) => applyStatePatch({ gradientAngle: Number(e.target.value) }, "ins.gradDeg")}
												/>
											</div>
										)}
									</>
								)}
							</>
						)}
						<div className="ol-row">
							<span className="ol-row-label">Text &amp; Icon Color</span>
							<div style={{ display: "flex", gap: 6, alignItems: "center" }}>
								<ColorField
									value={patch.textColor ?? baseline.textColor ?? "#ffffff"}
									onChange={(v) => applyStatePatch({ textColor: v }, "ins.fg")}
								/>
								<ResetDot modified={patch.textColor !== undefined} onReset={() => clearField("textColor")} />
							</div>
						</div>
					</Section>

					{/* 2. Glass & Blur */}
					<Section title="Glass & Backdrop Blur" hasChanges={patch.backdropBlurPx !== undefined || patch.backdropSaturatePct !== undefined}>
						<div className="ol-row">
							<span className="ol-row-label">Blur ({patch.backdropBlurPx ?? baseline.backdropBlurPx ?? 0}px)</span>
							<div style={{ display: "flex", gap: 6, alignItems: "center" }}>
								<input
									type="range"
									className="ol-range"
									min={0}
									max={48}
									value={patch.backdropBlurPx ?? baseline.backdropBlurPx ?? 0}
									onChange={(e) => applyStatePatch({ backdropBlurPx: Number(e.target.value) }, "ins.bBlur")}
								/>
								<ResetDot modified={patch.backdropBlurPx !== undefined} onReset={() => clearField("backdropBlurPx")} />
							</div>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Saturate ({patch.backdropSaturatePct ?? 100}%)</span>
							<input
								type="range"
								className="ol-range"
								min={50}
								max={250}
								step={10}
								value={patch.backdropSaturatePct ?? 100}
								onChange={(e) => applyStatePatch({ backdropSaturatePct: Number(e.target.value) }, "ins.bSat")}
							/>
						</div>
					</Section>

					{/* 3. Typography */}
					<Section
						title="Typography"
						defaultOpen={info?.archetype === "text" || info?.archetype === "button"}
						hasChanges={Boolean(patch.fontSizePx || patch.fontWeight || patch.letterSpacingPx || patch.textTransform)}
					>
						<div className="ol-row">
							<span className="ol-row-label">Size ({patch.fontSizePx ?? baseline.fontSizePx ?? 14}px)</span>
							<div style={{ display: "flex", gap: 6, alignItems: "center" }}>
								<input
									type="range"
									className="ol-range"
									min={10}
									max={48}
									value={patch.fontSizePx ?? baseline.fontSizePx ?? 14}
									onChange={(e) => applyStatePatch({ fontSizePx: Number(e.target.value) }, "ins.fSize")}
								/>
								<ResetDot modified={patch.fontSizePx !== undefined} onReset={() => clearField("fontSizePx")} />
							</div>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Weight</span>
							<select
								className="ol-select"
								style={{ maxWidth: 120 }}
								value={patch.fontWeight ?? baseline.fontWeight ?? 500}
								onChange={(e) => applyStatePatch({ fontWeight: Number(e.target.value) })}
							>
								<option value={400}>400 Regular</option>
								<option value={500}>500 Medium</option>
								<option value={600}>600 Semibold</option>
								<option value={700}>700 Bold</option>
								<option value={800}>800 Heavy</option>
							</select>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Letter Spacing ({patch.letterSpacingPx ?? 0}px)</span>
							<input
								type="range"
								className="ol-range"
								min={-1}
								max={4}
								step={0.2}
								value={patch.letterSpacingPx ?? 0}
								onChange={(e) => applyStatePatch({ letterSpacingPx: Number(e.target.value) }, "ins.ls")}
							/>
						</div>
						<div style={{ display: "flex", gap: 4 }}>
							{(["none", "uppercase", "capitalize", "lowercase"] as const).map((tf) => (
								<button
									key={tf}
									type="button"
									className={`ol-chip ${patch.textTransform === tf ? "active" : ""}`}
									onClick={() => applyStatePatch({ textTransform: tf })}
								>
									{tf}
								</button>
							))}
						</div>
					</Section>

					{/* 4. Spacing & Padding */}
					<Section title="Spacing & Padding" hasChanges={Boolean(patch.padding || patch.gapPx !== undefined)}>
						<div className="ol-row">
							<span className="ol-row-label">Padding ({linkPadding ? `${padArr[0]}px` : padArr.join(" ")})</span>
							<button type="button" className={`ol-chip ${linkPadding ? "active" : ""}`} onClick={() => setLinkPadding((v) => !v)}>
								{linkPadding ? "Linked" : "4 Sides"}
							</button>
						</div>
						{linkPadding ? (
							<div className="ol-row">
								<span className="ol-row-label">All Sides</span>
								<input
									type="range"
									className="ol-range"
									min={0}
									max={48}
									value={padArr[0]}
									onChange={(e) => {
										const v = Number(e.target.value);
										applyStatePatch({ padding: [v, v, v, v] }, "ins.pad");
									}}
								/>
							</div>
						) : (
							(["Top", "Right", "Bottom", "Left"] as const).map((side, idx) => (
								<div key={side} className="ol-row">
									<span className="ol-row-label">{side} ({padArr[idx]}px)</span>
									<input
										type="range"
										className="ol-range"
										min={0}
										max={48}
										value={padArr[idx]}
										onChange={(e) => {
											const next = [...padArr] as [number, number, number, number];
											next[idx] = Number(e.target.value);
											applyStatePatch({ padding: next }, `ins.pad.${idx}`);
										}}
									/>
								</div>
							))
						)}
						<div className="ol-row">
							<span className="ol-row-label">Flex/Grid Gap ({patch.gapPx ?? 8}px)</span>
							<input
								type="range"
								className="ol-range"
								min={0}
								max={32}
								value={patch.gapPx ?? 8}
								onChange={(e) => applyStatePatch({ gapPx: Number(e.target.value) }, "ins.gap")}
							/>
						</div>
					</Section>

					{/* 5. Dimensions & Layout */}
					<Section title="Dimensions & Scale" hasChanges={Boolean(patch.width || patch.height || patch.scale !== undefined)}>
						<div className="ol-row">
							<span className="ol-row-label">Width (e.g. 280px, 100%, auto)</span>
							<input
								className="ol-input"
								style={{ maxWidth: 110 }}
								value={patch.width ?? ""}
								placeholder="auto"
								onChange={(e) => applyStatePatch({ width: e.target.value || undefined }, "ins.w")}
							/>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Height (e.g. 56px, auto)</span>
							<input
								className="ol-input"
								style={{ maxWidth: 110 }}
								value={patch.height ?? ""}
								placeholder="auto"
								onChange={(e) => applyStatePatch({ height: e.target.value || undefined }, "ins.h")}
							/>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Scale ({patch.scale ?? 1}x)</span>
							<input
								type="range"
								className="ol-range"
								min={0.75}
								max={1.4}
								step={0.05}
								value={patch.scale ?? 1}
								onChange={(e) => applyStatePatch({ scale: Number(e.target.value) }, "ins.scale")}
							/>
						</div>
					</Section>

					{/* 6. Border & Radius */}
					<Section title="Border & Radius" hasChanges={patch.borderRadius !== undefined || patch.borderWidthPx !== undefined}>
						<div className="ol-row">
							<span className="ol-row-label">Corners</span>
							<div style={{ display: "flex", gap: 4 }}>
								<button type="button" className="ol-chip" onClick={() => applyStatePatch({ borderRadius: 0 })}>
									0
								</button>
								<button type="button" className="ol-chip" onClick={() => applyStatePatch({ borderRadius: 999 })}>
									Pill
								</button>
								<button type="button" className={`ol-chip ${linkRadius ? "active" : ""}`} onClick={() => setLinkRadius((v) => !v)}>
									{linkRadius ? "All" : "4-Corner"}
								</button>
							</div>
						</div>
						{linkRadius ? (
							<div className="ol-row">
								<span className="ol-row-label">Radius ({radVal[0]}px)</span>
								<input
									type="range"
									className="ol-range"
									min={0}
									max={48}
									value={Math.min(48, radVal[0])}
									onChange={(e) => applyStatePatch({ borderRadius: Number(e.target.value) }, "ins.rad")}
								/>
							</div>
						) : (
							(["TL", "TR", "BR", "BL"] as const).map((corner, idx) => (
								<div key={corner} className="ol-row">
									<span className="ol-row-label">{corner} ({radVal[idx]}px)</span>
									<input
										type="range"
										className="ol-range"
										min={0}
										max={48}
										value={Math.min(48, radVal[idx])}
										onChange={(e) => {
											const next = [...radVal] as [number, number, number, number];
											next[idx] = Number(e.target.value);
											applyStatePatch({ borderRadius: next }, `ins.rad.${idx}`);
										}}
									/>
								</div>
							))
						)}
						<div className="ol-row">
							<span className="ol-row-label">Border Width ({patch.borderWidthPx ?? baseline.borderWidthPx ?? 0}px)</span>
							<input
								type="range"
								className="ol-range"
								min={0}
								max={6}
								value={patch.borderWidthPx ?? baseline.borderWidthPx ?? 0}
								onChange={(e) => applyStatePatch({ borderWidthPx: Number(e.target.value) }, "ins.bw")}
							/>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Border Color</span>
							<ColorField
								value={patch.borderColor ?? baseline.borderColor ?? "#ffffff"}
								onChange={(v) => applyStatePatch({ borderColor: v, borderAlpha: patch.borderAlpha ?? 0.3 }, "ins.bc")}
							/>
						</div>
					</Section>

					{/* 7. Shadow & Glow */}
					<Section title="Shadow & Glow" hasChanges={patch.shadowBlur !== undefined || patch.shadowColor !== undefined}>
						<div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
							<button type="button" className="ol-chip" onClick={() => applyStatePatch({ shadowBlur: 0, shadowAlpha: 0 })}>
								None
							</button>
							<button type="button" className="ol-chip" onClick={() => applyStatePatch({ shadowX: 0, shadowY: 8, shadowBlur: 24, shadowSpread: 0, shadowColor: "#000000", shadowAlpha: 0.5 })}>
								Floating
							</button>
							<button type="button" className="ol-chip" onClick={() => applyStatePatch({ shadowX: 0, shadowY: 0, shadowBlur: 22, shadowSpread: 1, shadowColor: doc.appearance.accentColor, shadowAlpha: 0.45 })}>
								Neon Glow
							</button>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Shadow Blur ({patch.shadowBlur ?? 0}px)</span>
							<input
								type="range"
								className="ol-range"
								min={0}
								max={60}
								value={patch.shadowBlur ?? 0}
								onChange={(e) => applyStatePatch({ shadowBlur: Number(e.target.value) }, "ins.sBlur")}
							/>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Shadow Color</span>
							<ColorField
								value={patch.shadowColor ?? "#000000"}
								onChange={(v) => applyStatePatch({ shadowColor: v, shadowAlpha: patch.shadowAlpha ?? 0.5 }, "ins.sCol")}
							/>
						</div>
					</Section>

					{/* 8. Visibility & Filters */}
					<Section title="Visibility & Image Filters" hasChanges={Boolean(patch.hidden || patch.keepSpace || patch.opacity !== undefined || patch.grayscalePct)}>
						<div className="ol-row">
							<span className="ol-row-label">Hide Element (display: none)</span>
							<button
								type="button"
								className={`ol-switch ${patch.hidden ? "on" : ""}`}
								onClick={() => applyStatePatch({ hidden: !patch.hidden })}
							/>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Opacity ({Math.round((patch.opacity ?? baseline.opacity ?? 1) * 100)}%)</span>
							<input
								type="range"
								className="ol-range"
								min={0}
								max={1}
								step={0.05}
								value={patch.opacity ?? baseline.opacity ?? 1}
								onChange={(e) => applyStatePatch({ opacity: Number(e.target.value) }, "ins.op")}
							/>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Grayscale ({patch.grayscalePct ?? 0}%)</span>
							<input
								type="range"
								className="ol-range"
								min={0}
								max={100}
								step={5}
								value={patch.grayscalePct ?? 0}
								onChange={(e) => applyStatePatch({ grayscalePct: Number(e.target.value) }, "ins.gray")}
							/>
						</div>
					</Section>

					{/* 9. Motion & Hover Effects */}
					<Section title="Motion & Hover Lift" hasChanges={patch.translateYPx !== undefined || patch.transitionMs !== undefined}>
						<div className="ol-row">
							<span className="ol-row-label">Vertical Offset ({patch.translateYPx ?? 0}px)</span>
							<input
								type="range"
								className="ol-range"
								min={-16}
								max={16}
								value={patch.translateYPx ?? 0}
								onChange={(e) => applyStatePatch({ translateYPx: Number(e.target.value) }, "ins.ty")}
							/>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Transition ({patch.transitionMs ?? 0}ms)</span>
							<input
								type="range"
								className="ol-range"
								min={0}
								max={500}
								step={20}
								value={patch.transitionMs ?? 0}
								onChange={(e) => applyStatePatch({ transitionMs: Number(e.target.value) }, "ins.tr")}
							/>
						</div>
					</Section>

					{/* 10. Visual Badges & Media */}
					<Section title="Badges, Media & Divider" hasChanges={Boolean(patch.badgeText || patch.accentDividerColor || patch.backgroundImageUrl)}>
						<div className="ol-row">
							<span className="ol-row-label">Pill Badge Text</span>
							<input
								className="ol-input"
								style={{ maxWidth: 130 }}
								value={patch.badgeText ?? ""}
								placeholder="e.g. PRO / FAV"
								onChange={(e) => applyStatePatch({ badgeText: e.target.value || undefined }, "ins.badge")}
							/>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Badge Colors</span>
							<div style={{ display: "flex", gap: 6 }}>
								<input
									type="color"
									className="ol-color"
									value={patch.badgeBg ?? doc.appearance.accentColor}
									onChange={(e) => applyStatePatch({ badgeBg: e.target.value })}
								/>
								<input
									type="color"
									className="ol-color"
									value={patch.badgeColor ?? "#000000"}
									onChange={(e) => applyStatePatch({ badgeColor: e.target.value })}
								/>
							</div>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Bottom Accent Line</span>
							<input
								type="color"
								className="ol-color"
								value={patch.accentDividerColor ?? doc.appearance.accentColor}
								onChange={(e) => applyStatePatch({ accentDividerColor: e.target.value })}
							/>
						</div>
						<div className="ol-row">
							<span className="ol-row-label">Image URL (https://)</span>
							<input
								className="ol-input"
								style={{ maxWidth: 145 }}
								value={patch.backgroundImageUrl ?? ""}
								placeholder="https://..."
								onChange={(e) => applyStatePatch({ backgroundImageUrl: e.target.value || undefined }, "ins.bgUrl")}
							/>
						</div>
					</Section>
				</>
			)}

			{/* Active Rules List */}
			<div className="ol-card">
				<div className="ol-card-title">
					<span>Active Element Rules ({doc.elementRules.length})</span>
				</div>
				{doc.elementRules.length === 0 ? (
					<div className="ol-muted">No element overrides yet. Pick any TIDAL element above to customize it visually.</div>
				) : (
					doc.elementRules.map((rule) => (
						<div
							key={rule.id}
							className="ol-row"
							style={{
								padding: "5px 8px",
								borderRadius: 8,
								background: rt.selectedRuleId === rule.id ? "var(--ol-accent-soft, rgba(51, 255, 238, 0.12))" : "transparent",
							}}
						>
							<button
								type="button"
								className={`ol-list-item-btn ${rule.enabled ? "" : "disabled"}`}
								onClick={() => {
									studioRuntime.selectedRuleId = rule.id;
								}}
							>
								{rule.label}
							</button>
							<button
								type="button"
								className="ol-icon-btn sm"
								onClick={() => upsertElementRule({ ...rule, enabled: !rule.enabled })}
								title={rule.enabled ? "Disable rule" : "Enable rule"}
							>
								{rule.enabled ? <EyeIcon size={13} /> : <EyeOffIcon size={13} />}
							</button>
							<button
								type="button"
								className="ol-icon-btn sm"
								onClick={() => deleteElementRule(rule.id)}
								title="Delete rule"
							>
								<TrashIcon size={13} />
							</button>
						</div>
					))
				)}
			</div>
		</>
	);
};
