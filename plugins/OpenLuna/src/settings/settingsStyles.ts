// TIDAL's own design tokens as they resolve in its dark theme, fixed so a theme never makes Settings unreadable.
// The accent alone follows the active theme: it is only ever a focus ring, a checked switch or a selected card.
const wave = {
	surface: "#18181b",
	surfaceHover: "#303036",
	text: "#ffffff",
	textSecondary: "#afafb6",
	textTertiary: "#787887",
	danger: "#ff4242",
	accent: "var(--openluna-studio-accent, #33ffee)",
	accentContrast: "var(--openluna-studio-accent-contrast, #000000)",
	line: "#ffffff1a",
	lineStrong: "#ffffff33",
	font: '"Square Sans Text VF", "Square Sans Text", Helvetica, Arial, sans-serif',
};

// Tidal's glass, read off its search field and the player bar
const glass = `background-color: rgba(40, 40, 40, 0.75); backdrop-filter: blur(20px) saturate(1.8);`;

export const SETTINGS_TAB_CSS = `
.ols-root { display: flex; flex-direction: column; gap: 24px; max-width: 960px; font-family: ${wave.font}; color: ${wave.text}; }
/* Only OpenLuna's own elements: TidaLuna's MUI fields under Themes size their inputs as content-box */
.ols-root, .ols-root [class*="ols-"] { box-sizing: border-box; }
.ols-section { display: flex; flex-direction: column; gap: 8px; }
.ols-section-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ols-section-text { flex: 1; min-width: 0; }
.ols-section-title { font-size: 16px; font-weight: 600; line-height: 24px; }
.ols-desc { font-size: 12px; font-weight: 500; line-height: 18px; color: ${wave.textSecondary}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ols-note { font-size: 12px; line-height: 18px; color: ${wave.accent}; }
.ols-toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }

.ols-subtabs { display: flex; gap: 24px; border-bottom: 1px solid ${wave.line}; }
.ols-subtab { padding: 10px 0; margin-bottom: -1px; border: none; border-bottom: 2px solid transparent; background: transparent; color: ${wave.textSecondary}; font-family: ${wave.font}; font-size: 14px; font-weight: 600; cursor: pointer; }
.ols-subtab:hover { color: ${wave.text}; }
.ols-subtab.active { color: ${wave.text}; border-bottom-color: ${wave.accent}; }

.ols-group { ${glass} border-radius: 12px; overflow: hidden; overflow-anchor: none; }
.ols-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 12px; align-items: center; min-height: 68px; padding: 15px 16px; transition: background-color 120ms linear; }
.ols-row.compact { min-height: 52px; }
.ols-row:not(:first-child) { border-top: 1px solid ${wave.line}; }
.ols-row:hover { background-color: rgba(255, 255, 255, 0.06); }
.ols-row-text { min-width: 0; }
.ols-row-title { font-size: 14px; font-weight: 600; line-height: 20px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ols-row-trailing { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.ols-group-body { padding: 16px; border-top: 1px solid ${wave.line}; display: flex; flex-direction: column; gap: 8px; }

.ols-badge { flex: 0 0 auto; padding: 1px 6px; border-radius: 4px; border: 1px solid ${wave.line}; font-size: 11px; font-weight: 500; line-height: 16px; color: ${wave.textSecondary}; white-space: nowrap; }
.ols-mono { font-family: ui-monospace, Consolas, monospace; font-size: 11px; color: ${wave.textTertiary}; }

.ols-btn { font-family: ${wave.font}; font-size: 12px; font-weight: 600; min-width: 88px; height: 32px; padding: 0 20px; border-radius: 1000px; color: ${wave.text}; background-color: ${wave.surfaceHover}; border: 1px solid ${wave.lineStrong}; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; }
.ols-btn:hover:not(:disabled) { background-color: ${wave.lineStrong}; border-color: ${wave.textTertiary}; }
.ols-btn.small { min-width: 0; height: 26px; padding: 0 12px; font-size: 11px; }
.ols-btn.selected { background-color: rgba(255, 255, 255, 0.16); border-color: ${wave.textTertiary}; }
.ols-btn.primary { background-color: ${wave.accent}; border-color: transparent; color: ${wave.accentContrast}; font-weight: 700; }
.ols-btn.primary:hover:not(:disabled) { background-color: var(--openluna-studio-accent-hover, #5cfff3); border-color: transparent; }
.ols-btn:disabled { color: ${wave.textTertiary}; background-color: ${wave.surface}; border-color: ${wave.line}; cursor: default; }

.ols-icon-btn { width: 32px; height: 32px; padding: 0; border-radius: 1000px; border: none; background: transparent; color: ${wave.textSecondary}; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
.ols-icon-btn:hover:not(:disabled) { color: ${wave.text}; background-color: ${wave.line}; }
.ols-icon-btn.danger:hover:not(:disabled) { color: ${wave.danger}; }
.ols-icon-btn:disabled { color: ${wave.textTertiary}; opacity: 0.4; cursor: default; }

.ols-subtab:focus-visible, .ols-btn:focus-visible, .ols-icon-btn:focus-visible, .ols-switch:focus-visible, .ols-select:focus-visible, .ols-input:focus-visible, .ols-textarea:focus-visible, .ols-theme-pick:focus-visible { outline: 2px solid ${wave.accent}; outline-offset: 2px; }

.ols-switch { position: relative; width: 36px; height: 20px; flex-shrink: 0; padding: 0; border-radius: 1000px; border: none; background-color: ${wave.lineStrong}; cursor: pointer; transition: background-color 140ms ease; }
.ols-switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background-color: ${wave.text}; transition: transform 140ms cubic-bezier(0.2, 0, 0, 1); }
.ols-switch.on { background-color: ${wave.accent}; }
.ols-switch.on::after { transform: translateX(16px); background-color: ${wave.accentContrast}; }
.ols-switch:disabled { opacity: 0.4; cursor: default; }

.ols-select, .ols-input { height: 34px; min-width: 180px; padding: 0 16px; border-radius: 1000px; border: 1px solid ${wave.lineStrong}; background-color: ${wave.surfaceHover}; color: ${wave.text}; font-family: ${wave.font}; font-size: 13px; }
.ols-select:hover, .ols-input:hover { border-color: ${wave.textTertiary}; }
.ols-select option { background-color: ${wave.surface}; color: ${wave.text}; }
.ols-input { min-width: 0; width: 100%; }
.ols-input::placeholder, .ols-textarea::placeholder { color: ${wave.textTertiary}; }
.ols-range { width: 110px; accent-color: ${wave.accent}; cursor: pointer; }
.ols-range:disabled { opacity: 0.4; cursor: default; }
.ols-color { display: inline-flex; align-items: center; gap: 8px; }
.ols-color input { width: 34px; height: 28px; padding: 0; border: 1px solid ${wave.lineStrong}; border-radius: 4px; background-color: transparent; cursor: pointer; }
.ols-swatch { width: 18px; height: 18px; padding: 0; border-radius: 50%; border: 1px solid rgba(255, 255, 255, 0.25); cursor: pointer; }
.ols-swatch.active { border: 2px solid ${wave.text}; }
.ols-textarea { width: 100%; resize: vertical; padding: 10px 12px; border-radius: 8px; border: 1px solid ${wave.lineStrong}; background-color: ${wave.surface}; color: ${wave.text}; font-family: ui-monospace, Consolas, monospace; font-size: 12px; line-height: 1.5; }

.ols-theme-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 10px; }
.ols-theme-card { ${glass} padding: 12px; border-radius: 12px; border: 1px solid ${wave.line}; display: flex; flex-direction: column; gap: 8px; }
.ols-theme-card:hover { background-color: rgba(64, 64, 64, 0.82); }
.ols-theme-card.active { border-color: ${wave.accent}; }
.ols-theme-pick { all: unset; cursor: pointer; display: flex; flex-direction: column; gap: 6px; border-radius: 4px; }
.ols-theme-swatches { display: flex; align-items: center; gap: 6px; }
.ols-dot { width: 15px; height: 15px; flex-shrink: 0; border-radius: 50%; border: 1px solid ${wave.lineStrong}; }
.ols-dot.accent { border-color: transparent; }
.ols-theme-name { font-size: 13px; font-weight: 600; line-height: 20px; }
.ols-theme-desc { font-size: 11px; font-weight: 500; line-height: 15px; min-height: 30px; color: ${wave.textTertiary}; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ols-theme-actions { display: flex; align-items: center; gap: 4px; border-top: 1px solid ${wave.line}; padding-top: 6px; }
.ols-theme-actions .ols-icon-btn { width: 28px; height: 28px; }
.ols-spacer { flex: 1; }

.ols-preview { position: relative; height: 196px; border-radius: 12px; overflow: hidden; border: 1px solid ${wave.line}; display: grid; font-family: ${wave.font}; }
.ols-preview-ambient { position: absolute; inset: -16px; pointer-events: none; }
.ols-preview-sidebar { position: relative; z-index: 1; border-right: 1px solid ${wave.line}; padding: 10px; display: flex; flex-direction: column; gap: 4px; }
.ols-preview-logo { font-size: 11px; font-weight: 700; margin-bottom: 2px; }
.ols-preview-nav { font-size: 10px; padding: 3px 8px; }
.ols-preview-main { position: relative; z-index: 1; padding: 12px; display: flex; flex-direction: column; gap: 8px; overflow: hidden; }
.ols-preview-header { display: flex; align-items: center; gap: 10px; }
.ols-preview-cover { width: 40px; height: 40px; flex-shrink: 0; }
.ols-preview-title { font-size: 13px; font-weight: 700; }
.ols-preview-meta { font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ols-preview-tracks { display: flex; flex-direction: column; gap: 4px; }
.ols-preview-track { display: flex; align-items: center; gap: 8px; font-size: 10px; }
.ols-preview-thumb { width: 16px; height: 16px; flex-shrink: 0; }
.ols-preview-player { position: relative; z-index: 2; grid-column: 1 / -1; border-top: 1px solid ${wave.line}; padding: 0 12px; display: flex; align-items: center; justify-content: space-between; }
.ols-preview-now { display: flex; align-items: center; gap: 8px; font-size: 10px; font-weight: 600; }
.ols-preview-now-cover { width: 20px; height: 20px; }
.ols-preview-progress { width: 88px; height: 4px; border-radius: 99px; overflow: hidden; }
`.trim();
