const NON_TEXT_INPUT_TYPES = new Set([
	"button",
	"checkbox",
	"color",
	"file",
	"hidden",
	"image",
	"radio",
	"range",
	"reset",
	"submit",
]);

const isTextInput = (node: unknown): node is HTMLElement => {
	if (!node || typeof node !== "object") return false;
	const el = node as HTMLElement;
	const tag = el.tagName?.toUpperCase();
	if (tag === "TEXTAREA") return true;
	if (tag === "INPUT") {
		const type = ((el as HTMLInputElement).type || "text").toLowerCase();
		return !NON_TEXT_INPUT_TYPES.has(type);
	}
	return Boolean(el.isContentEditable);
};

const isGlobalDockToggle = (e: KeyboardEvent): boolean => {
	const key = e.key?.toLowerCase();
	return (e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && (key === "e" || key === "t");
};

const BUBBLED_INPUT_EVENTS = [
	"keydown",
	"keypress",
	"keyup",
	"beforeinput",
	"input",
	"compositionstart",
	"compositionupdate",
	"compositionend",
] as const;

/**
 * Prevents keyboard/composition events inside the Shadow-DOM dock from bubbling out to TIDAL's
 * global shortcuts / type-to-search listener, and restores focus if a capture-phase document/window
 * listener steals focus away while the user is typing inside the dock.
 */
export const attachDockInputIsolation = (host: HTMLElement, shadow: ShadowRoot): (() => void) => {
	let activeTextEl: HTMLElement | null = null;
	let allowExternalFocus = false;
	let restoringFocus = false;

	const restoreActiveTextFocus = () => {
		if (restoringFocus || !activeTextEl || allowExternalFocus) return;
		if (!activeTextEl.isConnected) {
			activeTextEl = null;
			return;
		}
		restoringFocus = true;
		try {
			activeTextEl.focus({ preventScroll: true });
		} finally {
			restoringFocus = false;
		}
	};

	const isEventInsideDock = (e: Event): boolean => {
		const path = typeof e.composedPath === "function" ? e.composedPath() : [];
		return (
			path.includes(shadow) ||
			path.includes(host) ||
			(e.target instanceof Node && (e.target === host || shadow.contains(e.target)))
		);
	};

	const stopShadowEscape = (e: Event) => {
		if (e.type === "keydown" && isGlobalDockToggle(e as KeyboardEvent)) return;
		e.stopPropagation();
	};

	for (const eventName of BUBBLED_INPUT_EVENTS) {
		shadow.addEventListener(eventName, stopShadowEscape, false);
	}

	const onShadowFocusIn = (e: Event) => {
		if (isTextInput(e.target)) {
			activeTextEl = e.target;
			allowExternalFocus = false;
		} else {
			activeTextEl = null;
		}
	};

	const onWindowPointerDown = (e: Event) => {
		if (isEventInsideDock(e)) {
			allowExternalFocus = false;
		} else {
			allowExternalFocus = true;
			activeTextEl = null;
		}
	};

	const onShadowKeyDownCapture = (e: KeyboardEvent) => {
		if (isGlobalDockToggle(e)) return;
		if (e.key === "Tab" || e.key === "Escape") {
			allowExternalFocus = true;
			return;
		}
		if (isTextInput(e.target)) {
			allowExternalFocus = false;
			activeTextEl = e.target;
		}
	};

	const onShadowFocusOut = (e: Event) => {
		if (restoringFocus || !activeTextEl || allowExternalFocus) return;
		const nextTarget = (e as FocusEvent).relatedTarget as Node | null;
		if (nextTarget && shadow.contains(nextTarget)) {
			activeTextEl = isTextInput(nextTarget) ? nextTarget : null;
			return;
		}
		// Keep activeTextEl armed so document capture `focusin` (or a microtask if no element took focus) restores it
		queueMicrotask(() => {
			if (!restoringFocus && activeTextEl && !allowExternalFocus && shadow.activeElement !== activeTextEl) {
				restoreActiveTextFocus();
			}
		});
	};

	const onDocumentFocusInCapture = (e: Event) => {
		if (restoringFocus || !activeTextEl || allowExternalFocus) return;
		if (isEventInsideDock(e)) return;
		e.stopImmediatePropagation?.();
		restoreActiveTextFocus();
	};

	const onWindowBlur = () => {
		activeTextEl = null;
	};

	shadow.addEventListener("focusin", onShadowFocusIn, true);
	shadow.addEventListener("keydown", onShadowKeyDownCapture as EventListener, true);
	shadow.addEventListener("focusout", onShadowFocusOut, false);
	document.addEventListener("focusin", onDocumentFocusInCapture, true);
	window.addEventListener("pointerdown", onWindowPointerDown, true);
	window.addEventListener("mousedown", onWindowPointerDown, true);
	window.addEventListener("blur", onWindowBlur);

	return () => {
		for (const eventName of BUBBLED_INPUT_EVENTS) {
			shadow.removeEventListener(eventName, stopShadowEscape, false);
		}
		shadow.removeEventListener("focusin", onShadowFocusIn, true);
		shadow.removeEventListener("keydown", onShadowKeyDownCapture as EventListener, true);
		shadow.removeEventListener("focusout", onShadowFocusOut, false);
		document.removeEventListener("focusin", onDocumentFocusInCapture, true);
		window.removeEventListener("pointerdown", onWindowPointerDown, true);
		window.removeEventListener("mousedown", onWindowPointerDown, true);
		window.removeEventListener("blur", onWindowBlur);
	};
};
