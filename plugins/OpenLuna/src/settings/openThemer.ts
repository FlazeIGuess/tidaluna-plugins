import { settingsPage, SettingsTabs } from "@luna/ui";

import { studioRuntime, type ThemerSection } from "../themeStudio/runtime";

/** Luna Settings' built-in Themes tab, which OpenLuna takes over as its Themer tab */
export const THEMES_TAB_ID = "Themes";

export const openThemer = (section: ThemerSection): void => {
	studioRuntime.settingsSection = section;
	SettingsTabs.open(THEMES_TAB_ID);
	settingsPage.open();
};
