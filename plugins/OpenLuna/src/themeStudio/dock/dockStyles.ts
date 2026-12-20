const DEFAULT_FONT_STACK = `"Square Sans Text VF", "Square Sans Text", Helvetica, Arial, sans-serif`;
const MONO_STACK = `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
const CHEVRON_SVG_DARK = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23d6d6e0' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`;
const CHEVRON_SVG_LIGHT = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2324242c' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`;

export const DOCK_SHADOW_CSS = `
:host {
  all: initial;
  color-scheme: dark;
  font-family: ${DEFAULT_FONT_STACK};
  font-size: 13px;
  line-height: 1.4;
  color: #ffffff;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
}

*, *::before, *::after {
  box-sizing: border-box;
}

#openluna-studio-root {
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  color: var(--ol-text, #ffffff);
  -webkit-font-smoothing: antialiased;
}

#openluna-studio-root[data-ol-theme="light"] {
  color-scheme: light;
}

button, input, select, textarea {
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  -webkit-font-smoothing: antialiased;
  color: inherit;
}

svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.65;
  stroke-linecap: round;
  stroke-linejoin: round;
  display: block;
  flex-shrink: 0;
}

code {
  font-family: ${MONO_STACK};
  font-size: 11px;
  background: var(--ol-surface-tint, rgba(255, 255, 255, 0.08));
  padding: 1px 5px;
  border-radius: 4px;
  color: var(--ol-text, #e4e4ec);
}

#openluna-dock-shell {
  position: fixed;
  top: var(--dock-top, 30px);
  right: 0;
  bottom: 0;
  width: var(--dock-width, 404px);
  z-index: 2147483640;
  display: flex;
  flex-direction: column;
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  font-size: 13px;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
  background: var(--ol-dock-bg, rgba(14, 14, 18, 0.94));
  backdrop-filter: blur(var(--ol-dock-blur, 28px)) saturate(1.8);
  -webkit-backdrop-filter: blur(var(--ol-dock-blur, 28px)) saturate(1.8);
  border-left: 1px solid var(--ol-border, rgba(255, 255, 255, 0.12));
  box-shadow: -16px 0 44px rgba(0, 0, 0, 0.65);
  color: var(--ol-text, #ffffff);
  pointer-events: auto;
  user-select: none;
  transition: background 180ms ease, border-color 180ms ease;
}

.ol-resize-handle {
  position: absolute;
  left: -4px;
  top: 0;
  bottom: 0;
  width: 8px;
  cursor: ew-resize;
  z-index: 10;
  transition: background 120ms ease;
}
.ol-resize-handle:hover, .ol-resize-handle.dragging {
  background: var(--ol-accent-glow, rgba(51, 255, 238, 0.35));
}

.ol-header-wrap {
  border-bottom: 1px solid var(--ol-border-subtle, rgba(255, 255, 255, 0.09));
  background: var(--ol-surface-tint, rgba(255, 255, 255, 0.025));
}

.ol-header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px 6px;
}

.ol-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  font-size: 14px;
  letter-spacing: -0.01em;
  color: var(--ol-text, #ffffff);
  flex-shrink: 0;
}
.ol-brand svg {
  color: var(--ol-accent, #33ffee);
}
.ol-brand-open {
  font-weight: 800;
  color: var(--ol-text, #ffffff);
}
.ol-brand-luna {
  font-weight: 700;
  color: var(--ol-accent, #33ffee);
}
.ol-brand-tag {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--ol-text-muted, #afafb6);
  background: var(--ol-surface-tint, rgba(255, 255, 255, 0.08));
  border: 1px solid var(--ol-border-subtle, rgba(255, 255, 255, 0.1));
  border-radius: 999px;
  padding: 2px 7px;
  margin-left: 2px;
  line-height: 1.2;
}

.ol-header-actions {
  display: flex;
  align-items: center;
  gap: 5px;
}

.ol-header-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 14px 10px;
}

.ol-select, .ol-input, .ol-textarea {
  background-color: var(--ol-control-bg, #222229);
  border: 1px solid var(--ol-border, rgba(255, 255, 255, 0.16));
  color: var(--ol-text, #ffffff);
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  font-size: 12px;
  outline: none;
  transition: border-color 120ms ease, background-color 120ms ease;
}
.ol-select {
  -webkit-appearance: none;
  appearance: none;
  height: 32px;
  padding: 0 30px 0 12px;
  border-radius: 999px;
  background-color: var(--ol-control-bg, #26262e);
  border: 1px solid var(--ol-border-strong, rgba(255, 255, 255, 0.18));
  font-weight: 500;
  background-image: ${CHEVRON_SVG_DARK};
  background-repeat: no-repeat;
  background-position: right 10px center;
  background-size: 12px 12px;
  min-width: 0;
  flex: 1;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
}
[data-ol-theme="light"] .ol-select {
  background-image: ${CHEVRON_SVG_LIGHT};
}
.ol-select:hover {
  border-color: var(--ol-border-strong, rgba(255, 255, 255, 0.34));
  background-color: var(--ol-control-hover, #2d2d37);
}
.ol-select option {
  background: var(--ol-dock-solid, #18181f);
  color: var(--ol-text, #ffffff);
}
.ol-select:focus, .ol-input:focus, .ol-textarea:focus {
  border-color: var(--ol-accent, #33ffee);
}
.ol-input {
  height: 32px;
  padding: 0 12px;
  border-radius: var(--ol-radius-control, 8px);
  width: 100%;
}
.ol-input::placeholder, .ol-textarea::placeholder {
  color: var(--ol-text-subtle, #8c8c9a);
  opacity: 1;
}
.ol-textarea {
  width: 100%;
  padding: 9px 10px;
  border-radius: var(--ol-radius-control, 8px);
  background: var(--ol-input-bg, #16161c);
  border: 1px solid var(--ol-border, rgba(255, 255, 255, 0.14));
  color: var(--ol-text, #f0f0f5);
  font-family: ${MONO_STACK};
  font-size: 11.5px;
  line-height: 1.5;
  resize: vertical;
  user-select: text;
}
.ol-textarea.prose {
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  font-size: 12.5px;
  line-height: 1.45;
}

.ol-icon-btn {
  appearance: none;
  border: 1px solid var(--ol-border, rgba(255, 255, 255, 0.12));
  background: var(--ol-surface-tint, rgba(255, 255, 255, 0.06));
  color: var(--ol-text, #e2e2ea);
  width: 30px;
  height: 30px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  padding: 0;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}
.ol-icon-btn.sm {
  width: 24px;
  height: 24px;
  font-size: 11px;
}
.ol-icon-btn:hover:not(:disabled) {
  background: var(--ol-surface-tint-hover, rgba(255, 255, 255, 0.14));
  border-color: var(--ol-border-strong, rgba(255, 255, 255, 0.24));
  color: var(--ol-text, #ffffff);
}
.ol-icon-btn.active {
  background: var(--ol-accent-soft, rgba(51, 255, 238, 0.16));
  border-color: var(--ol-accent-border, rgba(51, 255, 238, 0.7));
  color: var(--ol-accent, #33ffee);
}
.ol-icon-btn:disabled {
  opacity: 0.34;
  cursor: default;
}

.ol-btn {
  appearance: none;
  border: 1px solid var(--ol-border-strong, rgba(255, 255, 255, 0.18));
  background: var(--ol-control-bg, #2c2c34);
  color: var(--ol-text, #ffffff);
  border-radius: 999px;
  height: 32px;
  padding: 0 13px;
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}
.ol-btn:hover:not(:disabled) {
  background: var(--ol-control-hover, #383842);
  border-color: var(--ol-border-strong, rgba(255, 255, 255, 0.3));
}
.ol-btn.primary {
  background: var(--ol-accent, #33ffee);
  border-color: var(--ol-accent, #33ffee);
  color: var(--ol-accent-contrast, #000000);
}
.ol-btn.primary:hover:not(:disabled) {
  background: var(--ol-accent-hover, #5cfff3);
  border-color: var(--ol-accent-hover, #5cfff3);
}
.ol-btn.danger {
  color: #ff5d7a;
  border-color: rgba(255, 93, 122, 0.4);
  background: rgba(255, 93, 122, 0.08);
}
.ol-btn.danger:hover:not(:disabled) {
  background: rgba(255, 93, 122, 0.16);
  border-color: rgba(255, 93, 122, 0.65);
}
.ol-btn:disabled {
  opacity: 0.42;
  cursor: default;
}

.ol-chip {
  appearance: none;
  border: 1px solid var(--ol-border, rgba(255, 255, 255, 0.12));
  background: var(--ol-surface-tint, rgba(255, 255, 255, 0.05));
  color: var(--ol-text-muted, #d0d0da);
  border-radius: 999px;
  padding: 4px 10px;
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1.25;
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}
.ol-chip:hover {
  background: var(--ol-surface-tint-hover, rgba(255, 255, 255, 0.12));
  color: var(--ol-text, #ffffff);
  border-color: var(--ol-border-strong, rgba(255, 255, 255, 0.26));
}
.ol-chip.active {
  background: var(--ol-accent-soft, rgba(51, 255, 238, 0.14));
  border-color: var(--ol-accent-border, rgba(51, 255, 238, 0.75));
  color: var(--ol-accent, #33ffee);
  font-weight: 600;
}

.ol-footer-nav {
  border-top: 1px solid var(--ol-border-subtle, rgba(255, 255, 255, 0.09));
  background: var(--ol-surface-tint, rgba(255, 255, 255, 0.025));
  padding: 8px 14px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex-shrink: 0;
}
.ol-footer-nav-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--ol-text-subtle, #8c8c9a);
}
.ol-footer-toggle {
  appearance: none;
  background: transparent;
  border: none;
  color: var(--ol-text-muted, #afafb6);
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  padding: 0 2px;
}
.ol-footer-toggle:hover {
  color: var(--ol-text, #ffffff);
}
.ol-nav-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 5px;
}
.ol-nav-btn {
  justify-content: center;
  padding: 5px 6px;
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ol-target-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 170px;
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 11px;
  font-weight: 600;
  background: var(--ol-surface-tint, rgba(255, 255, 255, 0.06));
  border: 1px solid var(--ol-border, rgba(255, 255, 255, 0.12));
  color: var(--ol-text-muted, #c8c8d4);
}
.ol-target-pill.active {
  background: var(--ol-accent-soft, rgba(51, 255, 238, 0.14));
  border-color: var(--ol-accent-border, rgba(51, 255, 238, 0.75));
  color: var(--ol-accent, #33ffee);
}
.ol-target-pill-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ol-target-clear {
  appearance: none;
  background: transparent;
  border: none;
  color: inherit;
  cursor: pointer;
  padding: 0 2px;
  font-size: 13px;
  line-height: 1;
  opacity: 0.8;
  display: inline-flex;
  align-items: center;
}
.ol-target-clear:hover {
  opacity: 1;
}

.ol-ideas-label {
  font-size: 11px;
  font-weight: 500;
  color: var(--ol-text-subtle, #8c8c9a);
}

.ol-tabs-wrap {
  padding: 9px 14px;
  border-bottom: 1px solid var(--ol-border-subtle, rgba(255, 255, 255, 0.08));
}

.ol-tabs {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border-radius: 999px;
  background: var(--ol-surface-tint, rgba(255, 255, 255, 0.05));
  border: 1px solid var(--ol-border-subtle, rgba(255, 255, 255, 0.08));
}

.ol-tab {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--ol-text-muted, #afafb6);
  border-radius: 999px;
  height: 30px;
  padding: 0 4px;
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  transition: background 120ms ease, color 120ms ease, box-shadow 120ms ease;
}
.ol-tab:hover {
  color: var(--ol-text, #ffffff);
  background: var(--ol-surface-tint, rgba(255, 255, 255, 0.06));
}
.ol-tab.active {
  background: var(--ol-surface-tint-hover, rgba(255, 255, 255, 0.14));
  color: var(--ol-text, #ffffff);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
}
.ol-tab.active svg {
  color: var(--ol-accent, #33ffee);
}

.ol-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 12px 14px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.ol-scroll::-webkit-scrollbar {
  width: 6px;
}
.ol-scroll::-webkit-scrollbar-track {
  background: transparent;
}
.ol-scroll::-webkit-scrollbar-thumb {
  background: var(--ol-border, rgba(255, 255, 255, 0.16));
  border-radius: 99px;
}
.ol-scroll::-webkit-scrollbar-thumb:hover {
  background: var(--ol-border-strong, rgba(255, 255, 255, 0.28));
}

.ol-card {
  background: var(--ol-card-bg, rgba(34, 34, 40, 0.72));
  border: 1px solid var(--ol-border-subtle, rgba(255, 255, 255, 0.09));
  border-radius: var(--ol-radius-card, 12px);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ol-card-title {
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--ol-text, #ffffff);
  padding-bottom: 6px;
  border-bottom: 1px solid var(--ol-border-subtle, rgba(255, 255, 255, 0.07));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ol-section-toggle {
  appearance: none;
  border: none;
  background: transparent;
  padding: 2px 0;
  margin: 0;
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ol-text, #ffffff);
  text-align: left;
}
.ol-section-toggle:hover {
  color: var(--ol-accent, #33ffee);
}

.ol-list-item-btn {
  appearance: none;
  border: none;
  background: transparent;
  padding: 2px 0;
  margin: 0;
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  cursor: pointer;
  font-size: 12px;
  font-weight: 500;
  color: var(--ol-text, #f0f0f5);
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
}
.ol-list-item-btn.disabled {
  color: var(--ol-text-subtle, #8c8c9a);
}
.ol-list-item-btn:hover {
  color: var(--ol-accent, #33ffee);
}

.ol-muted {
  font-size: 11.5px;
  color: var(--ol-text-muted, #a4a4b2);
  line-height: 1.45;
}

.ol-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 34px;
  padding: 4px 0;
}
.ol-row + .ol-row {
  border-top: 1px solid var(--ol-border-subtle, rgba(255, 255, 255, 0.06));
  padding-top: 8px;
}

.ol-row-label {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ol-text, #f0f0f5);
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.ol-value {
  font-family: ${MONO_STACK};
  font-size: 11px;
  color: var(--ol-text-muted, #afafb6);
  font-variant-numeric: tabular-nums;
  margin-left: 2px;
}

.ol-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ol-accent, #33ffee);
  display: inline-block;
  flex-shrink: 0;
}

.ol-range {
  -webkit-appearance: none;
  appearance: none;
  width: 124px;
  height: 4px;
  border-radius: 99px;
  background: var(--ol-border-strong, rgba(255, 255, 255, 0.18));
  outline: none;
  cursor: pointer;
  flex-shrink: 0;
}
.ol-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--ol-accent, #33ffee);
  border: 2px solid var(--ol-dock-solid, #141418);
  box-shadow: 0 0 0 1px var(--ol-accent-glow, rgba(51, 255, 238, 0.35));
  cursor: pointer;
  transition: transform 100ms ease;
}
.ol-range::-webkit-slider-thumb:hover {
  transform: scale(1.12);
}

.ol-color-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.ol-hex {
  font-family: ${MONO_STACK};
  font-size: 11px;
  color: var(--ol-text-muted, #a8a8b6);
  text-transform: lowercase;
}

.ol-color {
  -webkit-appearance: none;
  appearance: none;
  width: 30px;
  height: 22px;
  border-radius: 6px;
  border: 1px solid var(--ol-border-strong, rgba(255, 255, 255, 0.25));
  background: transparent;
  padding: 0;
  overflow: hidden;
  cursor: pointer;
}
.ol-color::-webkit-color-swatch-wrapper {
  padding: 0;
}
.ol-color::-webkit-color-swatch {
  border: none;
  border-radius: 5px;
}

.ol-switch {
  position: relative;
  width: 38px;
  height: 22px;
  border-radius: 999px;
  background: var(--ol-border-strong, rgba(255, 255, 255, 0.2));
  border: none;
  cursor: pointer;
  padding: 0;
  transition: background 140ms ease;
  flex-shrink: 0;
}
.ol-switch.on {
  background: var(--ol-accent, #33ffee);
}
.ol-switch::after {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  transition: transform 140ms ease, background 140ms ease;
}
.ol-switch.on::after {
  transform: translateX(16px);
  background: var(--ol-accent-contrast, #000000);
}

.ol-collapsed-pill {
  position: fixed;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 2147483640;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 7px;
  border-radius: 999px;
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  background: var(--ol-dock-bg, rgba(18, 18, 22, 0.94));
  backdrop-filter: blur(var(--ol-dock-blur, 20px));
  -webkit-backdrop-filter: blur(var(--ol-dock-blur, 20px));
  border: 1px solid var(--ol-border-strong, rgba(255, 255, 255, 0.16));
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55);
  pointer-events: auto;
}

.ol-swatch {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1.5px solid var(--ol-border-strong, rgba(255, 255, 255, 0.22));
  cursor: pointer;
  padding: 0;
  transition: transform 100ms ease;
}
.ol-swatch:hover {
  transform: scale(1.1);
}
.ol-swatch.active {
  outline: 2px solid var(--ol-text, #ffffff);
  outline-offset: 2px;
}

#openluna-inspector-overlay {
  font-family: var(--ol-font-family, ${DEFAULT_FONT_STACK});
  -webkit-font-smoothing: antialiased;
}
`.trim();
