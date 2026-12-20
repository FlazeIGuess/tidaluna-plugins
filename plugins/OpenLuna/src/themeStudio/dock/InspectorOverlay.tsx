import React from "react";
import { store as obyStore } from "oby";

import {
	countSelectorMatches,
	generateElementTargets,
	isIgnoredInspectorNode,
	readComputedStyleBaseline,
	resolveInspectableTarget,
} from "../selectorUtils";
import { INSPECTOR_OVERLAY_ID } from "../../editorScope";
import { resolveThemeDocument, type ElementRule } from "../schema";
import { studioLibrary, studioRuntime, upsertElementRule, type InspectedElementInfo } from "../runtime";

export const selectElementForInspection = (el: HTMLElement): InspectedElementInfo => {
	const targets = generateElementTargets(el);
	const baseline = readComputedStyleBaseline(el, targets.pseudoSurface);
	const matchCount = countSelectorMatches(targets.selectors.all);

	const info: InspectedElementInfo = {
		label: targets.label,
		archetype: targets.archetype,
		route: targets.route,
		pseudoSurface: targets.pseudoSurface,
		selectors: targets.selectors,
		breadcrumbs: targets.breadcrumbs,
		matchCount,
		baseline,
	};
	studioRuntime.inspectedElement = info;

	// Select existing rule targeting the same semantic selector, or bind a new rule ID
	const doc = resolveThemeDocument(obyStore.unwrap(studioLibrary));
	const existing = doc.elementRules.find((r) => r.selector === targets.selectors.all);
	if (existing) {
		studioRuntime.selectedRuleId = existing.id;
	} else {
		studioRuntime.selectedRuleId = undefined;
	}
	return info;
};

export const createRuleFromInspected = (info: InspectedElementInfo, scope: ElementRule["scope"] = "all"): ElementRule => {
	const selector = info.selectors[scope];
	const rule: ElementRule = {
		id: `rule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
		label: info.label,
		selector,
		scope,
		route: scope === "route" ? info.route : undefined,
		pseudoSurface: info.pseudoSurface,
		enabled: true,
		states: { rest: {} },
	};
	upsertElementRule(rule);
	studioRuntime.selectedRuleId = rule.id;
	return rule;
};

export const InspectorOverlay = React.memo(() => {
	const [pickMode, setPickMode] = React.useState(studioRuntime.pickMode);
	const [hoverRect, setHoverRect] = React.useState<{ top: number; left: number; width: number; height: number; label: string } | null>(
		null,
	);
	const rafRef = React.useRef<number | null>(null);
	const lastHoveredRef = React.useRef<HTMLElement | null>(null);

	React.useEffect(() => {
		const off = obyStore.on(studioRuntime, () => {
			setPickMode(studioRuntime.pickMode);
			if (!studioRuntime.pickMode) setHoverRect(null);
		});
		return () => off();
	}, []);

	React.useEffect(() => {
		if (!pickMode) return;

		const pickAt = (x: number, y: number, altPressed: boolean): HTMLElement | null => {
			if (altPressed) {
				const stack = document.elementsFromPoint(x, y);
				for (const node of stack) {
					const target = resolveInspectableTarget(node);
					if (target) return target;
				}
				return null;
			}
			return resolveInspectableTarget(document.elementFromPoint(x, y));
		};

		const onPointerMove = (e: PointerEvent) => {
			if (isIgnoredInspectorNode(e.target as Element | null)) {
				setHoverRect(null);
				return;
			}
			const x = e.clientX;
			const y = e.clientY;
			const alt = e.altKey;
			if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
			rafRef.current = requestAnimationFrame(() => {
				const target = pickAt(x, y, alt);
				lastHoveredRef.current = target;
				if (!target) {
					setHoverRect(null);
					return;
				}
				const r = target.getBoundingClientRect();
				const targets = generateElementTargets(target);
				setHoverRect({
					top: r.top,
					left: r.left,
					width: r.width,
					height: r.height,
					label: `${targets.label} · ${Math.round(r.width)}×${Math.round(r.height)}`,
				});
			});
		};

		const onClick = (e: MouseEvent) => {
			if (isIgnoredInspectorNode(e.target as Element | null)) return;
			e.preventDefault();
			e.stopPropagation();
			const target = pickAt(e.clientX, e.clientY, e.altKey) ?? lastHoveredRef.current;
			if (target) selectElementForInspection(target);
			studioRuntime.pickMode = false;
			setHoverRect(null);
		};

		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.preventDefault();
				studioRuntime.pickMode = false;
				setHoverRect(null);
			}
		};

		window.addEventListener("pointermove", onPointerMove, true);
		window.addEventListener("click", onClick, true);
		window.addEventListener("keydown", onKeyDown, true);
		return () => {
			if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
			window.removeEventListener("pointermove", onPointerMove, true);
			window.removeEventListener("click", onClick, true);
			window.removeEventListener("keydown", onKeyDown, true);
		};
	}, [pickMode]);

	if (!pickMode || !hoverRect) return null;

	const pillTop = hoverRect.top > 28 ? hoverRect.top - 24 : hoverRect.top + 4;

	return (
		<div
			id={INSPECTOR_OVERLAY_ID}
			style={{
				position: "fixed",
				inset: 0,
				pointerEvents: "none",
				zIndex: 980,
			}}
		>
			<div
				style={{
					position: "fixed",
					top: hoverRect.top,
					left: hoverRect.left,
					width: hoverRect.width,
					height: hoverRect.height,
					border: "2px dashed var(--ol-accent, #33ffee)",
					backgroundColor: "var(--ol-accent-soft, rgba(51, 255, 238, 0.12))",
					borderRadius: 4,
					boxSizing: "border-box",
				}}
			/>
			<div
				style={{
					position: "fixed",
					top: pillTop,
					left: Math.max(8, hoverRect.left),
					padding: "2px 8px",
					borderRadius: 999,
					backgroundColor: "var(--ol-dock-solid, #0e1014)",
					border: "1px solid var(--ol-accent, #33ffee)",
					color: "var(--ol-accent, #33ffee)",
					fontFamily: 'var(--ol-font-family, "Square Sans Text VF", "Square Sans Text", Helvetica, Arial, sans-serif)',
					fontSize: 11,
					fontWeight: 600,
					whiteSpace: "nowrap",
					boxShadow: "0 4px 12px rgba(0,0,0,0.6)",
				}}
			>
				{hoverRect.label}
			</div>
		</div>
	);
});
