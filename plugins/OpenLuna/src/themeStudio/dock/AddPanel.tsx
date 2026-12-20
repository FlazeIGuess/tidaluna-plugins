import React from "react";

import { PlusSquareIcon, TrashIcon } from "../../components/LunaDrawnIcons";
import {
	CUSTOM_BLOCK_ANCHORS,
	CUSTOM_BLOCK_TEMPLATES,
	type CustomBlockTemplate,
} from "../customBlocks";
import { clonePlain, resolveThemeDocument, type CustomBlock, type CustomBlockMountPosition } from "../schema";
import { deleteCustomBlock, upsertCustomBlock } from "../runtime";
import { useStudioLibrary, useStudioRuntime } from "../useStudioState";

export const AddPanel = () => {
	const lib = useStudioLibrary();
	const rt = useStudioRuntime();
	const [selectedBlockId, setSelectedBlockId] = React.useState<string | undefined>(undefined);

	const doc = resolveThemeDocument(lib);
	const activeBlock: CustomBlock | undefined =
		doc.customBlocks.find((b) => b.id === selectedBlockId) ?? doc.customBlocks[0];

	const addTemplate = (tpl: CustomBlockTemplate) => {
		const inspected = rt.inspectedElement;
		const next: CustomBlock = {
			...clonePlain(tpl.defaults),
			id: `block-${tpl.kind}-${Date.now().toString(36)}`,
			mountSelector: inspected?.selectors.section ?? tpl.defaults.mountSelector,
		};
		upsertCustomBlock(next);
		setSelectedBlockId(next.id);
	};

	const patchBlock = (patch: Partial<CustomBlock>, coalesceKey?: string) => {
		if (!activeBlock) return;
		upsertCustomBlock({ ...activeBlock, ...patch }, coalesceKey);
	};

	return (
		<>
			<div className="ol-card">
				<div className="ol-card-title">Add Declarative UI Block</div>
				<div className="ol-muted">
					Add badges, banners, clocks, dividers, or spacers directly into TIDAL without writing HTML or CSS.
					{rt.inspectedElement ? ` Uses "${rt.inspectedElement.label}" if applicable.` : ""}
				</div>
				<div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6 }}>
					{CUSTOM_BLOCK_TEMPLATES.map((tpl) => (
						<button
							key={tpl.kind}
							type="button"
							className="ol-btn"
							style={{ justifyContent: "flex-start" }}
							onClick={() => addTemplate(tpl)}
							title={tpl.description}
						>
							<PlusSquareIcon size={13} />
							{tpl.label}
						</button>
					))}
				</div>
			</div>

			{doc.customBlocks.length > 0 && (
				<div className="ol-card">
					<div className="ol-card-title">Added Blocks ({doc.customBlocks.length})</div>
					{doc.customBlocks.map((b) => (
						<div
							key={b.id}
							className="ol-row"
							style={{
								padding: "5px 8px",
								borderRadius: 8,
								background: activeBlock?.id === b.id ? "var(--ol-accent-soft, rgba(51, 255, 238, 0.12))" : "transparent",
							}}
						>
							<button
								type="button"
								className={`ol-list-item-btn ${b.enabled ? "" : "disabled"}`}
								onClick={() => setSelectedBlockId(b.id)}
							>
								{b.name}
							</button>
							<button
								type="button"
								className={`ol-switch ${b.enabled ? "on" : ""}`}
								onClick={() => upsertCustomBlock({ ...b, enabled: !b.enabled })}
							/>
							<button
								type="button"
								className="ol-icon-btn sm"
								onClick={() => deleteCustomBlock(b.id)}
								title="Remove block"
							>
								<TrashIcon size={13} />
							</button>
						</div>
					))}
				</div>
			)}

			{activeBlock && (
				<div className="ol-card">
					<div className="ol-card-title">Edit: {activeBlock.name}</div>

					<div className="ol-row">
						<span className="ol-row-label">Anchor Target</span>
						<select
							className="ol-select"
							style={{ maxWidth: 162, flex: "0 0 162px" }}
							value={
								CUSTOM_BLOCK_ANCHORS.some((a) => a.selector === activeBlock.mountSelector)
									? activeBlock.mountSelector
									: "custom"
							}
							onChange={(e) => {
								const chosen = CUSTOM_BLOCK_ANCHORS.find((a) => a.selector === e.target.value);
								if (chosen) patchBlock({ mountSelector: chosen.selector, position: chosen.defaultPosition });
							}}
						>
							{CUSTOM_BLOCK_ANCHORS.map((a) => (
								<option key={a.id} value={a.selector}>
									{a.label}
								</option>
							))}
							<option value="custom">Inspected / Custom</option>
						</select>
					</div>

					<div className="ol-row">
						<span className="ol-row-label">Position</span>
						<select
							className="ol-select"
							style={{ maxWidth: 162, flex: "0 0 162px" }}
							value={activeBlock.position}
							onChange={(e) => patchBlock({ position: e.target.value as CustomBlockMountPosition })}
						>
							<option value="prepend">Top / Start inside</option>
							<option value="append">Bottom / End inside</option>
							<option value="before">Before target</option>
							<option value="after">After target</option>
						</select>
					</div>

					{activeBlock.kind !== "spacer" && activeBlock.kind !== "divider" && activeBlock.kind !== "clock" && (
						<div className="ol-row">
							<span className="ol-row-label">Text</span>
							<input
								className="ol-input"
								style={{ maxWidth: 170 }}
								value={activeBlock.props.text ?? ""}
								onChange={(e) => patchBlock({ props: { ...activeBlock.props, text: e.target.value } }, "blk.txt")}
							/>
						</div>
					)}

					{activeBlock.kind === "banner" && (
						<div className="ol-row">
							<span className="ol-row-label">Subtext</span>
							<input
								className="ol-input"
								style={{ maxWidth: 170 }}
								value={activeBlock.props.subtext ?? ""}
								onChange={(e) => patchBlock({ props: { ...activeBlock.props, subtext: e.target.value } }, "blk.sub")}
							/>
						</div>
					)}

					{activeBlock.kind === "spacer" ? (
						<div className="ol-row">
							<span className="ol-row-label">Height ({activeBlock.props.heightPx ?? 20}px)</span>
							<input
								type="range"
								className="ol-range"
								min={4}
								max={120}
								value={activeBlock.props.heightPx ?? 20}
								onChange={(e) => patchBlock({ props: { ...activeBlock.props, heightPx: Number(e.target.value) } }, "blk.h")}
							/>
						</div>
					) : (
						<>
							<div className="ol-row">
								<span className="ol-row-label">Colors (Text / Fill)</span>
								<div style={{ display: "flex", gap: 6 }}>
									<input
										type="color"
										className="ol-color"
										value={activeBlock.style.color ?? "#ffffff"}
										onChange={(e) => patchBlock({ style: { ...activeBlock.style, color: e.target.value } }, "blk.fg")}
									/>
									<input
										type="color"
										className="ol-color"
										value={activeBlock.style.backgroundColor ?? "#18181b"}
										onChange={(e) => patchBlock({ style: { ...activeBlock.style, backgroundColor: e.target.value } }, "blk.bg")}
									/>
								</div>
							</div>
							<div className="ol-row">
								<span className="ol-row-label">Corner Radius ({activeBlock.style.borderRadiusPx ?? 8}px)</span>
								<input
									type="range"
									className="ol-range"
									min={0}
									max={32}
									value={activeBlock.style.borderRadiusPx ?? 8}
									onChange={(e) => patchBlock({ style: { ...activeBlock.style, borderRadiusPx: Number(e.target.value) } }, "blk.rad")}
								/>
							</div>
							<div className="ol-row">
								<span className="ol-row-label">Font Size ({activeBlock.style.fontSizePx ?? 12}px)</span>
								<input
									type="range"
									className="ol-range"
									min={10}
									max={24}
									value={activeBlock.style.fontSizePx ?? 12}
									onChange={(e) => patchBlock({ style: { ...activeBlock.style, fontSizePx: Number(e.target.value) } }, "blk.fs")}
								/>
							</div>
						</>
					)}
				</div>
			)}
		</>
	);
};
