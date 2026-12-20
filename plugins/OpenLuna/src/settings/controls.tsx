import React, { type PropsWithChildren, type ReactNode } from "react";

// Settings building blocks in TIDAL's own list style: hairline separated rows in a glass group, heading above it.
// Plain elements styled by settingsStyles.ts: MUI is not shared with plugins, and a bundled copy would miss Luna's theme.

export const Section = ({ title, desc, trailing, children }: PropsWithChildren<{ title: string; desc?: string; trailing?: ReactNode }>) => (
	<section className="ols-section">
		<div className="ols-section-head">
			<div className="ols-section-text">
				<div className="ols-section-title">{title}</div>
				{desc !== undefined && <div className="ols-desc">{desc}</div>}
			</div>
			{trailing}
		</div>
		{children}
	</section>
);

export const Group = ({ children }: PropsWithChildren) => <div className="ols-group">{children}</div>;

export const Row = ({ title, desc, trailing, compact }: { title: string; desc?: string; trailing?: ReactNode; compact?: boolean }) => (
	<div className={compact ? "ols-row compact" : "ols-row"}>
		<div className="ols-row-text">
			<div className="ols-row-title" title={title}>
				{title}
			</div>
			{desc !== undefined && (
				<div className="ols-desc" title={desc}>
					{desc}
				</div>
			)}
		</div>
		<div className="ols-row-trailing">{trailing}</div>
	</div>
);

export const Badge = ({ children }: PropsWithChildren) => <span className="ols-badge">{children}</span>;

export const Switch = ({
	checked,
	onChange,
	label,
	disabled,
}: {
	checked: boolean;
	onChange: (checked: boolean) => void;
	label: string;
	disabled?: boolean;
}) => (
	<button
		type="button"
		role="switch"
		aria-checked={checked}
		aria-label={label}
		disabled={disabled}
		className={checked ? "ols-switch on" : "ols-switch"}
		onClick={() => onChange(!checked)}
	/>
);

type ButtonProps = PropsWithChildren<{
	onClick: () => void;
	disabled?: boolean;
	primary?: boolean;
	small?: boolean;
	selected?: boolean;
	title?: string;
}>;
export const Button = ({ onClick, disabled, primary, small, selected, title, children }: ButtonProps) => {
	const variants = [primary && "primary", small && "small", selected && "selected"].filter(Boolean).join(" ");
	return (
		<button type="button" className={`ols-btn ${variants}`} disabled={disabled} title={title} onClick={onClick}>
			{children}
		</button>
	);
};

type IconButtonProps = PropsWithChildren<{ onClick: () => void; label: string; disabled?: boolean; danger?: boolean }>;
export const IconButton = ({ onClick, label, disabled, danger, children }: IconButtonProps) => (
	<button
		type="button"
		className={danger ? "ols-icon-btn danger" : "ols-icon-btn"}
		aria-label={label}
		title={label}
		disabled={disabled}
		onClick={onClick}
	>
		{children}
	</button>
);

export type SelectOption<T extends string> = { value: T; label: string };
type SelectProps<T extends string> = { value: T; options: SelectOption<T>[]; onChange: (value: T) => void; label: string };
export const Select = <T extends string>({ value, options, onChange, label }: SelectProps<T>) => {
	const onPick = (event: React.ChangeEvent<HTMLSelectElement>) => {
		const picked = options.find((option) => option.value === event.target.value);
		if (picked !== undefined) onChange(picked.value);
	};
	return (
		<select className="ols-select" aria-label={label} value={value} onChange={onPick}>
			{options.map((option) => (
				<option key={option.value} value={option.value}>
					{option.label}
				</option>
			))}
		</select>
	);
};

type SliderProps = {
	value: number;
	min: number;
	max: number;
	step?: number;
	onChange: (value: number) => void;
	label: string;
	disabled?: boolean;
};
export const Slider = ({ value, min, max, step = 1, onChange, label, disabled }: SliderProps) => (
	<input
		type="range"
		className="ols-range"
		aria-label={label}
		title={label}
		min={min}
		max={max}
		step={step}
		value={value}
		disabled={disabled}
		onChange={(event) => onChange(Number(event.target.value))}
	/>
);

export const ColorControl = ({ value, onChange, label }: { value: string; onChange: (hex: string) => void; label: string }) => (
	<span className="ols-color">
		<span className="ols-mono">{value}</span>
		<input type="color" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
	</span>
);
