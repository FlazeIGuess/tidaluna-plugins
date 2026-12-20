import React from "react";
import { createRoot, type Root } from "react-dom/client";

import type { LunaUnloads } from "@luna/core";
import { redux } from "@luna/lib";

import {
	BotIcon,
	CloseIcon,
	CodeIcon,
	CrosshairIcon,
	DockRightIcon,
	EyeIcon,
	EyeOffIcon,
	HomeIcon,
	MinusIcon,
	MusicIcon,
	PlusSquareIcon,
	RedoIcon,
	SearchIcon,
	SparklesIcon,
	UndoIcon,
} from "../../components/LunaDrawnIcons";
import { DOCK_HOST_ID } from "../../editorScope";
import { openThemer } from "../../settings/openThemer";
import { BUILTIN_THEMES, resolveThemeDocument, type DockState } from "../schema";
import {
	activateTheme,
	redoStudio,
	setBypassTheme,
	setDockState,
	studioRuntime,
	undoStudio,
} from "../runtime";
import { useLiveAppearance, useStudioLibrary, useStudioRuntime } from "../useStudioState";
import { AddPanel } from "./AddPanel";
import { AiPanel } from "./AiPanel";
import { CodePanel } from "./CodePanel";
import { attachDockInputIsolation } from "./dockInputGuard";
import { DOCK_SHADOW_CSS } from "./dockStyles";
import { computeDockThemeVars } from "./dockThemeVars";
import { InspectPanel } from "./InspectPanel";
import { InspectorOverlay } from "./InspectorOverlay";
import { ThemePanel } from "./ThemePanel";

const navigateTidal = (pathname: string) => {
	redux.actions["router/PUSH"]({ pathname, search: "", replace: false });
};

const FloatingDockApp = React.memo(() => {
	const lib = useStudioLibrary();
	const rt = useStudioRuntime();
	const [navOpen, setNavOpen] = React.useState(true);

	const { dockState } = lib;
	const doc = rt.previewDoc ?? resolveThemeDocument(lib);

	const onStartResize = (e: React.PointerEvent) => {
		e.preventDefault();
		const startX = e.clientX;
		const startW = dockState.width;
		const onMove = (ev: PointerEvent) => {
			const nextW = Math.min(560, Math.max(320, startW + (startX - ev.clientX)));
			setDockState({ width: Math.round(nextW) });
		};
		const onUp = () => {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
		};
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp, { once: true });
	};

	if (dockState.mode === "embedded") return null;

	if (dockState.mode === "collapsed") {
		return (
			<div className="ol-collapsed-pill">
				<button
					type="button"
					className="ol-icon-btn active"
					title="Expand Theme Studio Dock"
					onClick={() => setDockState({ mode: "docked" })}
				>
					<DockRightIcon size={15} />
				</button>
				<button
					type="button"
					className={`ol-icon-btn ${rt.pickMode ? "active" : ""}`}
					title="Pick Element on Page"
					onClick={() => {
						setDockState({ mode: "docked", activeTab: "inspect" });
						studioRuntime.pickMode = true;
					}}
				>
					<CrosshairIcon size={15} />
				</button>
				<button
					type="button"
					className={`ol-icon-btn ${rt.bypassTheme ? "active" : ""}`}
					title="Toggle Before/After Theme Compare"
					onClick={() => setBypassTheme(!rt.bypassTheme)}
				>
					{rt.bypassTheme ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
				</button>
			</div>
		);
	}

	const isWindows = document.querySelector(".is-windows.is-desktop") !== null;
	const themeOptions = [...Object.values(BUILTIN_THEMES), ...Object.values(lib.themes)];
	const activeTab: DockState["activeTab"] = dockState.activeTab;

	const renderBody = () => {
		if (activeTab === "theme") return <ThemePanel doc={doc} />;
		if (activeTab === "inspect") return <InspectPanel />;
		if (activeTab === "add") return <AddPanel />;
		if (activeTab === "ai") return <AiPanel />;
		return <CodePanel doc={doc} compiledCss={rt.lastCompiledCss} />;
	};

	return (
		<div
			id="openluna-dock-shell"
			style={
				{
					"--dock-width": `${dockState.width}px`,
					"--dock-top": isWindows ? "30px" : "0px",
				} as React.CSSProperties
			}
		>
			<div className="ol-resize-handle" onPointerDown={onStartResize} title="Drag to resize dock" />

			{/* Two-Row Clean Header */}
			<div className="ol-header-wrap">
				<div className="ol-header-top">
					<span className="ol-brand">
						<SparklesIcon size={15} />
						<span>
							<span className="ol-brand-open">OPEN</span>
							<span className="ol-brand-luna">Luna</span>
						</span>
						<span className="ol-brand-tag">Studio</span>
					</span>
					<div className="ol-header-actions">
						<button
							type="button"
							className={`ol-icon-btn ${rt.bypassTheme ? "active" : ""}`}
							onClick={() => setBypassTheme(!rt.bypassTheme)}
							title="Toggle Compare Stock TIDAL vs Themed"
						>
							{rt.bypassTheme ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
						</button>
						<button
							type="button"
							className={`ol-icon-btn ${dockState.layout === "overlay" ? "active" : ""}`}
							onClick={() => setDockState({ layout: dockState.layout === "push" ? "overlay" : "push" })}
							title={`Layout: ${dockState.layout === "push" ? "Push TIDAL (click for Overlay)" : "Overlay (click for Push)"}`}
						>
							<DockRightIcon size={14} />
						</button>
						<button
							type="button"
							className="ol-icon-btn"
							onClick={() => setDockState({ mode: "collapsed" })}
							title="Collapse to floating pill"
						>
							<MinusIcon size={14} />
						</button>
						<button
							type="button"
							className="ol-icon-btn"
							onClick={() => {
								setDockState({ mode: "embedded" });
								openThemer("design");
							}}
							title="Close dock & return to Settings"
						>
							<CloseIcon size={14} />
						</button>
					</div>
				</div>
				<div className="ol-header-toolbar">
					<select
						className="ol-select"
						value={doc.id}
						onChange={(e) => activateTheme(e.target.value)}
						aria-label="Active theme"
					>
						{themeOptions.map((t) => (
							<option key={t.id} value={t.id}>
								{t.name}
							</option>
						))}
					</select>
					<button
						type="button"
						className="ol-icon-btn"
						disabled={!rt.canUndo}
						onClick={() => undoStudio()}
						title={rt.undoLabel ? `Undo: ${rt.undoLabel}` : "Undo"}
					>
						<UndoIcon size={14} />
					</button>
					<button
						type="button"
						className="ol-icon-btn"
						disabled={!rt.canRedo}
						onClick={() => redoStudio()}
						title={rt.redoLabel ? `Redo: ${rt.redoLabel}` : "Redo"}
					>
						<RedoIcon size={14} />
					</button>
				</div>
			</div>

			{/* 5 Studio Tabs */}
			<div className="ol-tabs-wrap">
				<div className="ol-tabs" role="tablist">
					<button
						type="button"
						role="tab"
						aria-selected={activeTab === "theme"}
						className={`ol-tab ${activeTab === "theme" ? "active" : ""}`}
						onClick={() => setDockState({ activeTab: "theme" })}
					>
						<SparklesIcon size={13} /> Theme
					</button>
					<button
						type="button"
						role="tab"
						aria-selected={activeTab === "inspect"}
						className={`ol-tab ${activeTab === "inspect" ? "active" : ""}`}
						onClick={() => setDockState({ activeTab: "inspect" })}
					>
						<CrosshairIcon size={13} /> Inspect
					</button>
					<button
						type="button"
						role="tab"
						aria-selected={activeTab === "add"}
						className={`ol-tab ${activeTab === "add" ? "active" : ""}`}
						onClick={() => setDockState({ activeTab: "add" })}
					>
						<PlusSquareIcon size={13} /> Add
					</button>
					<button
						type="button"
						role="tab"
						aria-selected={activeTab === "ai"}
						className={`ol-tab ${activeTab === "ai" ? "active" : ""}`}
						onClick={() => setDockState({ activeTab: "ai" })}
					>
						<BotIcon size={13} /> AI
					</button>
					<button
						type="button"
						role="tab"
						aria-selected={activeTab === "code"}
						className={`ol-tab ${activeTab === "code" ? "active" : ""}`}
						onClick={() => setDockState({ activeTab: "code" })}
					>
						<CodeIcon size={13} /> Code
					</button>
				</div>
			</div>

			{/* Active Panel Body */}
			<div className="ol-scroll">{renderBody()}</div>

			{/* Live TIDAL Page Switcher Footer */}
			<div className="ol-footer-nav">
				<div className="ol-footer-nav-head">
					<span>TIDAL Pages</span>
					<button type="button" className="ol-footer-toggle" onClick={() => setNavOpen((v) => !v)}>
						{navOpen ? "Hide ▾" : "Show ▸"}
					</button>
				</div>
				{navOpen && (
					<div className="ol-nav-grid">
						<button type="button" className="ol-chip ol-nav-btn" onClick={() => navigateTidal("/")}>
							<HomeIcon size={11} /> Home
						</button>
						<button type="button" className="ol-chip ol-nav-btn" onClick={() => navigateTidal("/view/pages/explore")}>
							Explore
						</button>
						<button type="button" className="ol-chip ol-nav-btn" onClick={() => navigateTidal("/my-collection/playlists")}>
							<MusicIcon size={11} /> Playlists
						</button>
						<button type="button" className="ol-chip ol-nav-btn" onClick={() => navigateTidal("/my-collection/albums")}>
							Albums
						</button>
						<button type="button" className="ol-chip ol-nav-btn" onClick={() => navigateTidal("/search")}>
							<SearchIcon size={11} /> Search
						</button>
						<button type="button" className="ol-chip ol-nav-btn" onClick={() => redux.actions["view/ENTER_NOWPLAYING"]?.()}>
							Playing
						</button>
						<button type="button" className="ol-chip ol-nav-btn" onClick={() => redux.actions["view/TOGGLE_PLAY_QUEUE_VISIBILITY"]?.()}>
							Queue
						</button>
						<button type="button" className="ol-chip ol-nav-btn" onClick={() => openThemer("design")}>
							Settings
						</button>
					</div>
				)}
			</div>
		</div>
	);
});

const StudioShadowRoot = React.memo(() => {
	const lib = useStudioLibrary();
	const rt = useStudioRuntime();
	const liveRt = useLiveAppearance();

	const doc = rt.previewDoc ?? resolveThemeDocument(lib);
	const dockTheme = React.useMemo(
		() => computeDockThemeVars(doc.appearance, liveRt, rt.bypassTheme),
		[doc.appearance, liveRt, rt.bypassTheme],
	);

	return (
		<div id="openluna-studio-root" data-ol-theme={dockTheme.mode} style={dockTheme.cssVars as React.CSSProperties}>
			<InspectorOverlay />
			<FloatingDockApp />
		</div>
	);
});

/**
 * Mounts the Shadow-DOM Floating Right Dock on `document.documentElement` so:
 * 1) SPA navigation across TIDAL pages keeps the editor alive, and
 * 2) User/imported CSS inside TIDAL cannot break or hide the editor itself.
 */
export const mountFloatingStudioDock = (pluginUnloads: LunaUnloads): void => {
	document.getElementById(DOCK_HOST_ID)?.remove();

	const host = document.createElement("div");
	host.id = DOCK_HOST_ID;
	host.style.cssText =
		"position:fixed !important;inset:0 !important;pointer-events:none !important;z-index:2147483640 !important;display:block !important;visibility:visible !important;opacity:1 !important;";

	const shadow = host.attachShadow({ mode: "open" });
	const detachInputGuard = attachDockInputIsolation(host, shadow);
	const style = document.createElement("style");
	style.textContent = DOCK_SHADOW_CSS;
	const mountNode = document.createElement("div");
	shadow.append(style, mountNode);

	document.documentElement.appendChild(host);
	const root: Root = createRoot(mountNode);
	root.render(<StudioShadowRoot />);

	pluginUnloads.add(() => {
		detachInputGuard();
		root.unmount();
		host.remove();
	});
};
