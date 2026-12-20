import React from "react";

import { ContextMenu, Shortcut, StyleTag } from "@luna/lib";
import { SettingsTabs, type SettingsTabProps } from "@luna/ui";

import { errSignal, unloads } from "./index.safe";
import { openThemer, THEMES_TAB_ID } from "./settings/openThemer";
import { SETTINGS_TAB_CSS } from "./settings/settingsStyles";
import { ThemerTab } from "./settings/ThemerTab";
import { mountFloatingStudioDock } from "./themeStudio/dock/FloatingDock";
import { emergencyDisableAllThemes, setDockState, studioLibrary } from "./themeStudio/runtime";

export { errSignal, unloads };
export { PluginSettings as Settings } from "./settings/PluginSettings";

new StyleTag("openluna-settings", unloads, SETTINGS_TAB_CSS);

// The Themes tab becomes the Themer: Themes and Custom Design. TidaLuna's own CSS theme list moves under Themes,
// so it is read before the override replaces it. Disabling the plugin brings the original tab back
const coreThemes = SettingsTabs.list().find(({ id }) => id === THEMES_TAB_ID)?.content;
const Themer = ({ active }: SettingsTabProps) => <ThemerTab active={active} coreThemes={coreThemes} />;
SettingsTabs.override(unloads, THEMES_TAB_ID, { label: "Themer", content: Themer });

mountFloatingStudioDock(unloads);

const themerButton = ContextMenu.addButton(unloads);
themerButton.text = "OpenLuna Themer";
themerButton.onClick(() => openThemer("themes"));

const dockButton = ContextMenu.addButton(unloads);
dockButton.text = "Open Theme Studio Dock";
dockButton.onClick(() => setDockState({ mode: "docked" }));

ContextMenu.onOpen(unloads, async ({ event, contextMenu }) => {
	if (event.type !== "USER_PROFILE") return;
	await themerButton.show(contextMenu);
	await dockButton.show(contextMenu);
});

Shortcut.register(unloads, {
	id: "openluna.toggleDock",
	keys: ["Ctrl+Shift+E", "Meta+Shift+E"],
	label: "Toggle the OpenLuna Theme Studio dock",
	action: () => setDockState({ mode: studioLibrary.dockState.mode === "docked" ? "embedded" : "docked" }),
});

Shortcut.register(unloads, {
	id: "openluna.emergencyReset",
	keys: "Ctrl+Shift+T",
	label: "Reset OpenLuna to the stock TIDAL theme",
	action: () => {
		emergencyDisableAllThemes();
		// TidaLuna's own Ctrl+Shift+T turns its CSS themes off too, so the key carries on to it
		return false;
	},
});
