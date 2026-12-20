import { afterEach, describe, expect, it, vi } from "vitest";

import { attachDockInputIsolation } from "./dockInputGuard";

describe("attachDockInputIsolation", () => {
	const cleanups: Array<() => void> = [];

	afterEach(() => {
		while (cleanups.length > 0) {
			cleanups.pop()?.();
		}
		document.body.innerHTML = "";
	});

	const setupShadowDock = () => {
		const host = document.createElement("div");
		host.id = "openluna-studio-dock-host";
		const shadow = host.attachShadow({ mode: "open" });
		const reactMount = document.createElement("div");
		const textarea = document.createElement("textarea");
		reactMount.appendChild(textarea);
		shadow.appendChild(reactMount);
		document.body.appendChild(host);

		const detach = attachDockInputIsolation(host, shadow);
		cleanups.push(detach);
		return { host, shadow, reactMount, textarea, detach };
	};

	it("delivers keyboard events inside Shadow DOM while blocking them from reaching document/window", () => {
		const { reactMount, textarea } = setupShadowDock();

		const reactSpy = vi.fn();
		const docSpy = vi.fn();
		const winSpy = vi.fn();

		reactMount.addEventListener("keydown", reactSpy);
		document.addEventListener("keydown", docSpy);
		window.addEventListener("keydown", winSpy);
		cleanups.push(() => {
			document.removeEventListener("keydown", docSpy);
			window.removeEventListener("keydown", winSpy);
		});

		for (const type of ["keydown", "keypress", "keyup", "input"] as const) {
			const evt =
				type === "input"
					? new InputEvent("input", { bubbles: true, composed: true, data: "a" })
					: new KeyboardEvent(type, { key: "a", bubbles: true, composed: true });
			textarea.dispatchEvent(evt);
		}

		expect(reactSpy).toHaveBeenCalledTimes(1);
		expect(docSpy).not.toHaveBeenCalled();
		expect(winSpy).not.toHaveBeenCalled();
	});

	it("allows global OpenLuna dock toggle shortcuts (Ctrl+Shift+E / Ctrl+Shift+T) to reach document", () => {
		const { textarea } = setupShadowDock();
		const docSpy = vi.fn();
		document.addEventListener("keydown", docSpy);
		cleanups.push(() => document.removeEventListener("keydown", docSpy));

		textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "E", ctrlKey: true, shiftKey: true, bubbles: true, composed: true }));
		textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "T", ctrlKey: true, shiftKey: true, bubbles: true, composed: true }));

		expect(docSpy).toHaveBeenCalledTimes(2);
	});

	it("restores focus synchronously when an external handler steals focus during typing", () => {
		const { shadow, textarea } = setupShadowDock();
		const externalSearch = document.createElement("input");
		externalSearch.type = "search";
		document.body.appendChild(externalSearch);

		textarea.focus();
		expect(shadow.activeElement).toBe(textarea);

		// Simulate TIDAL's capture-phase type-to-search calling externalSearch.focus() on a keydown
		externalSearch.focus();

		expect(shadow.activeElement).toBe(textarea);
	});

	it("permits focus to move outside the dock after an external pointerdown", () => {
		const { shadow, textarea } = setupShadowDock();
		const externalSearch = document.createElement("input");
		externalSearch.type = "search";
		document.body.appendChild(externalSearch);

		textarea.focus();
		expect(shadow.activeElement).toBe(textarea);

		externalSearch.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
		externalSearch.focus();

		expect(document.activeElement).toBe(externalSearch);
	});
});
