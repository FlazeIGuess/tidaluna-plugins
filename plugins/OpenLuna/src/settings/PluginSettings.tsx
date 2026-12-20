import React from "react";

import { LunaButtonSetting, LunaSettings } from "@luna/ui";

import { openThemer } from "./openThemer";

/** The plugin's card in Luna Settings points to the Themer tab, where all of OpenLuna's settings live */
export const PluginSettings = () => (
	<LunaSettings>
		<LunaButtonSetting
			title="Themer"
			desc="Themes and Custom Design live in the Themer tab. Ctrl+Shift+E toggles the floating editor dock."
			onClick={() => openThemer("design")}
		>
			Open Themer
		</LunaButtonSetting>
	</LunaSettings>
);
