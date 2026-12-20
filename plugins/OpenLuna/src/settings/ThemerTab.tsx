import React from "react";

import { redux } from "@luna/lib";
import type { SettingsTabContent, SettingsTabProps } from "@luna/ui";

import { DockRightIcon, RedoIcon, UndoIcon } from "../components/LunaDrawnIcons";
import { redoStudio, resetAllStudioToDefault, setDockState, studioRuntime, undoStudio, type ThemerSection } from "../themeStudio/runtime";
import { resolveThemeDocument } from "../themeStudio/schema";
import { useLiveAppearance, useStudioLibrary, useStudioRuntime } from "../themeStudio/useStudioState";
import { AppPreview } from "./AppPreview";
import { Button, Group, IconButton, Row, Section } from "./controls";
import { GlobalControls } from "./GlobalControls";
import { ThemeImport } from "./ThemeImport";
import { ThemeLibrary } from "./ThemeLibrary";

const SECTIONS: Array<{ id: ThemerSection; label: string }> = [
	{ id: "themes", label: "Themes" },
	{ id: "design", label: "Custom Design" },
];

// The test Luna Settings itself uses: tab content is an element or a component, and components can be objects (React.memo)
const isComponent = (content: SettingsTabContent): content is React.ComponentType<SettingsTabProps> =>
	typeof content === "function" || (typeof content === "object" && content !== null && !React.isValidElement(content) && "$$typeof" in content);

// The dock sits beside TIDAL's pages, so opening it leaves Settings for the home page
const openFloatingEditor = () => {
	setDockState({ mode: "docked" });
	redux.actions["router/PUSH"]({ pathname: "/", search: "", replace: false });
};

const SectionTabs = ({ current }: { current: ThemerSection }) => (
	<div className="ols-subtabs" role="tablist">
		{SECTIONS.map(({ id, label }) => (
			<button
				key={id}
				type="button"
				role="tab"
				aria-selected={id === current}
				className={id === current ? "ols-subtab active" : "ols-subtab"}
				onClick={() => (studioRuntime.settingsSection = id)}
			>
				{label}
			</button>
		))}
	</div>
);

type ThemerTabProps = SettingsTabProps & {
	/** What the Themes tab showed before OpenLuna took it over: TidaLuna's own CSS themes */
	coreThemes?: SettingsTabContent;
};

export const ThemerTab = ({ active, coreThemes }: ThemerTabProps) => {
	const lib = useStudioLibrary();
	const rt = useStudioRuntime();
	const liveAppearance = useLiveAppearance();
	const doc = resolveThemeDocument(lib);
	const coreThemesView = coreThemes !== undefined && isComponent(coreThemes) ? React.createElement(coreThemes, { active }) : coreThemes;

	const designActions = (
		<div className="ols-toolbar">
			<IconButton label={rt.undoLabel ? `Undo: ${rt.undoLabel}` : "Undo"} disabled={!rt.canUndo} onClick={undoStudio}>
				<UndoIcon size={17} />
			</IconButton>
			<IconButton label={rt.redoLabel ? `Redo: ${rt.redoLabel}` : "Redo"} disabled={!rt.canRedo} onClick={redoStudio}>
				<RedoIcon size={17} />
			</IconButton>
			<Button onClick={resetAllStudioToDefault}>Reset</Button>
			<Button primary onClick={openFloatingEditor}>
				<DockRightIcon size={16} />
				Open Floating Editor
			</Button>
		</div>
	);

	const themesSection = (
		<>
			{rt.lastDiagnosticsMessage !== undefined && <div className="ols-note">{rt.lastDiagnosticsMessage}</div>}
			<ThemeLibrary lib={lib} activeId={doc.id} />
			<ThemeImport activeDoc={doc} />
			{coreThemesView !== undefined && (
				<Section title="TidaLuna CSS themes" desc="Installed in TidaLuna and applied as they are. Import one above to adapt and edit it here.">
					{coreThemesView}
				</Section>
			)}
		</>
	);

	const designSection = (
		<>
			<Section
				title={`Custom Design — ${doc.name}`}
				desc="Every change applies live. Built-in presets are copied into an editable theme first."
				trailing={designActions}
			>
				<AppPreview cfg={doc.appearance} runtime={liveAppearance} />
				{lib.dockState.mode === "docked" && (
					<Group>
						<Row
							compact
							title="Floating editor dock is open"
							desc="Browse TIDAL pages side-by-side and pick any element visually."
							trailing={<Button onClick={() => setDockState({ mode: "embedded" })}>Close Dock</Button>}
						/>
					</Group>
				)}
			</Section>
			<GlobalControls doc={doc} runtime={liveAppearance} />
		</>
	);

	return (
		<div className="ols-root">
			<SectionTabs current={rt.settingsSection} />
			{rt.settingsSection === "themes" ? themesSection : designSection}
		</div>
	);
};
