import React from "react";

// The icons Tidal's sprite does not contain, drawn as plain SVG so the plugin bundles no MUI.
// Weight is taken from the sprite: general__add is a 1.5 unit bar in a 24 unit box.
interface DrawnProps {
	size?: number;
}

const Drawn = ({ size = 18, crop, children }: DrawnProps & { crop: string; children: React.ReactNode }) => (
	<svg
		viewBox={crop}
		width={size}
		height={size}
		fill="none"
		stroke="currentColor"
		strokeWidth={1.5}
		strokeLinecap="round"
		strokeLinejoin="round"
		focusable="false"
		aria-hidden
		style={{ display: "block", flexShrink: 0 }}
		children={children}
	/>
);

/** Reload. Tidal's nearest symbol, general__clock-counterclockwise, means listening history */
export const RefreshIcon = (p: DrawnProps) => (
	<Drawn
		crop="2.83 2.83 18.33 18.33"
		{...p}
		children={
			<>
				<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
				<path d="M19.5 4.5V9H15" />
			</>
		}
	/>
);

/** Minus. general__add's bar without the upright, at the same 1.5 weight and the same 6-18 span. */
export const MinusIcon = (p: DrawnProps) => <Drawn crop="4.50 4.50 15.00 15.00" {...p} children={<path d="M6 12h12" />} />;

/** Reveal a secret. The sprite has no eye. */
export const EyeIcon = (p: DrawnProps) => (
	<Drawn
		crop="0.61 0.61 22.78 22.78"
		{...p}
		children={
			<>
				<path d="M2.5 12S6 5.75 12 5.75 21.5 12 21.5 12 18 18.25 12 18.25 2.5 12 2.5 12Z" />
				<circle cx="12" cy="12" r="2.75" />
			</>
		}
	/>
);

/** Hide a secret. The eye with the slash the sprite uses on general__no-internet. */
export const EyeOffIcon = (p: DrawnProps) => (
	<Drawn
		crop="0.61 0.61 22.78 22.78"
		{...p}
		children={
			<>
				<path d="M4.5 8.5C3.2 9.9 2.5 12 2.5 12S6 18.25 12 18.25c1.4 0 2.66-.34 3.76-.87M9.4 6.1A8.6 8.6 0 0 1 12 5.75c6 0 9.5 6.25 9.5 6.25s-1.05 1.88-2.9 3.44" />
				<path d="M10.06 10.06a2.75 2.75 0 0 0 3.88 3.88" />
				<path d="M4 4l16 16" />
			</>
		}
	/>
);

export const SparklesIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7L12 3Z" />
				<path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" />
			</>
		}
	/>
);

export const CrosshairIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<circle cx="12" cy="12" r="7" />
				<path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
				<circle cx="12" cy="12" r="1.5" />
			</>
		}
	/>
);

export const PlusSquareIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<rect x="4" y="4" width="16" height="16" rx="3" />
				<path d="M12 8v8M8 12h8" />
			</>
		}
	/>
);

export const CodeIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5M13.5 6l-3 12" />
			</>
		}
	/>
);

export const UndoIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<path d="M9 14L4 9l5-5" />
				<path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
			</>
		}
	/>
);

export const RedoIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<path d="M15 14l5-5-5-5" />
				<path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
			</>
		}
	/>
);

export const DockRightIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<rect x="3" y="4" width="18" height="16" rx="2.5" />
				<path d="M14.5 4v16" />
			</>
		}
	/>
);

export const CloseIcon = (p: DrawnProps) => (
	<Drawn
		crop="4 4 16 16"
		{...p}
		children={<path d="M6 6l12 12M18 6L6 18" />}
	/>
);

export const TrashIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<path d="M4.5 7h15M9.5 4h5M7 7v12a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 17 19V7" />
				<path d="M10 11v5M14 11v5" />
			</>
		}
	/>
);

export const UploadIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" />
				<path d="M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16" />
			</>
		}
	/>
);

export const DownloadIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" />
				<path d="M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16" />
			</>
		}
	/>
);

export const HomeIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={<path d="M3.5 10.5L12 3.5l8.5 7V19a1.5 1.5 0 0 1-1.5 1.5h-4.5v-5.5h-5v5.5H5A1.5 1.5 0 0 1 3.5 19v-8.5Z" />}
	/>
);

export const SearchIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<circle cx="11" cy="11" r="6.5" />
				<path d="M16 16l4.5 4.5" />
			</>
		}
	/>
);

export const MusicIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<circle cx="8" cy="17.5" r="2.5" />
				<circle cx="17" cy="15.5" r="2.5" />
				<path d="M10.5 17.5V6l9-2v11.5M10.5 9.5l9-2" />
			</>
		}
	/>
);

export const BotIcon = (p: DrawnProps) => (
	<Drawn
		crop="2 2 20 20"
		{...p}
		children={
			<>
				<rect x="4" y="7" width="16" height="12" rx="3" />
				<path d="M12 3v4M9 12.5h.01M15 12.5h.01M9 16h6" />
			</>
		}
	/>
);
