export interface ThemeManifest {
	name?: string;
	description?: string;
	author?: string;
	version?: string;
}

export interface CssDeclaration {
	prop: string;
	value: string;
	important: boolean;
}

export type CssAstNode =
	| { type: "atrule"; name: string; params: string; body?: string; raw: string }
	| { type: "rule"; selectors: string[]; declarations: CssDeclaration[]; raw: string };

/** Neutralizes HTML `</style` breaks and dangerous `javascript:` CSS URLs. */
export const sanitizeRawCssText = (css: string): string =>
	css
		.replace(/<\/style/gi, "/* blocked-style-close */")
		.replace(/url\(\s*(['"]?)\s*javascript:[^)]*\)/gi, "url(about:blank)")
		.replace(/expression\s*\(/gi, "/* blocked-expression */(");

/** Strips CSS block comments while preserving quoted strings and returning extracted comments. */
export const stripCssComments = (css: string): { code: string; comments: string[] } => {
	const comments: string[] = [];
	let out = "";
	let i = 0;
	let quote: string | undefined;

	while (i < css.length) {
		const ch = css[i];
		if (quote) {
			out += ch;
			if (ch === "\\" && i + 1 < css.length) {
				out += css[i + 1];
				i += 2;
				continue;
			}
			if (ch === quote) quote = undefined;
			i++;
			continue;
		}
		if (ch === '"' || ch === "'") {
			quote = ch;
			out += ch;
			i++;
			continue;
		}
		if (ch === "/" && css[i + 1] === "*") {
			const end = css.indexOf("*/", i + 2);
			if (end === -1) {
				comments.push(css.slice(i + 2));
				break;
			}
			comments.push(css.slice(i + 2, end));
			out += " ";
			i = end + 2;
			continue;
		}
		out += ch;
		i++;
	}
	return { code: out, comments };
};

/** Parses Neptune JSON headers (block comment with `{ "name": ... }`) or UserCSS `@name` / `@author` / `@description` metadata. */
export const parseThemeManifest = (css: string, fallbackName?: string): ThemeManifest => {
	const manifest: ThemeManifest = {};
	const { comments } = stripCssComments(css);

	for (const rawComment of comments.slice(0, 6)) {
		const trimmed = rawComment.trim();
		if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
			try {
				const parsed = JSON.parse(trimmed) as Record<string, unknown>;
				if (typeof parsed.name === "string" && parsed.name.trim()) manifest.name = parsed.name.trim();
				if (typeof parsed.description === "string" && parsed.description.trim()) manifest.description = parsed.description.trim();
				if (typeof parsed.author === "string" && parsed.author.trim()) manifest.author = parsed.author.trim();
				if (typeof parsed.version === "string" && parsed.version.trim()) manifest.version = parsed.version.trim();
				if (manifest.name) return manifest;
			} catch {
				// Not JSON; fall through to tag scan
			}
		}
		const lines = trimmed.split(/\r?\n/);
		for (const line of lines) {
			const tag = /^\s*\*?\s*@(name|author|description|version)\s+(.+)$/i.exec(line);
			if (!tag) continue;
			const key = tag[1].toLowerCase() as keyof ThemeManifest;
			const val = tag[2].trim();
			if (val && !manifest[key]) manifest[key] = val;
		}
	}

	if (!manifest.name && fallbackName) {
		manifest.name = fallbackName
			.replace(/\.css$/i, "")
			.replace(/[_-]+/g, " ")
			.trim();
	}
	return manifest;
};

/** Splits top-level comma-separated CSS selectors or semicolon-separated declarations cleanly respecting quotes & parens. */
export const splitTopLevel = (input: string, delimiter: string): string[] => {
	const parts: string[] = [];
	let current = "";
	let depth = 0;
	let bracket = 0;
	let quote: string | undefined;

	for (let i = 0; i < input.length; i++) {
		const ch = input[i];
		if (quote) {
			current += ch;
			if (ch === "\\" && i + 1 < input.length) {
				current += input[i + 1];
				i++;
				continue;
			}
			if (ch === quote) quote = undefined;
			continue;
		}
		if (ch === '"' || ch === "'") {
			quote = ch;
			current += ch;
			continue;
		}
		if (ch === "(") depth++;
		else if (ch === ")" && depth > 0) depth--;
		else if (ch === "[") bracket++;
		else if (ch === "]" && bracket > 0) bracket--;

		if (ch === delimiter && depth === 0 && bracket === 0) {
			const trimmed = current.trim();
			if (trimmed) parts.push(trimmed);
			current = "";
			continue;
		}
		current += ch;
	}
	const tail = current.trim();
	if (tail) parts.push(tail);
	return parts;
};

export const parseDeclarations = (body: string): CssDeclaration[] => {
	const decls: CssDeclaration[] = [];
	for (const item of splitTopLevel(body, ";")) {
		const colon = item.indexOf(":");
		if (colon <= 0) continue;
		const rawProp = item.slice(0, colon).trim();
		const prop = rawProp.startsWith("--") ? rawProp : rawProp.toLowerCase();
		let value = item.slice(colon + 1).trim();
		if (!prop || !value) continue;
		const impMatch = /\s*!important\s*$/i.exec(value);
		const important = impMatch !== null;
		if (impMatch) value = value.slice(0, impMatch.index).trim();
		if (/javascript:/i.test(value)) continue;
		decls.push({ prop, value, important });
	}
	return decls;
};

/** Lightweight state-machine CSS parser returning top-level `@rule` and selector `rule` AST nodes. */
export const parseCssAst = (rawCss: string): CssAstNode[] => {
	const safe = sanitizeRawCssText(rawCss);
	const { code } = stripCssComments(safe);
	const nodes: CssAstNode[] = [];
	let i = 0;
	let start = 0;
	let quote: string | undefined;
	let parenDepth = 0;

	const skipWs = () => {
		while (i < code.length && /\s/.test(code[i])) i++;
	};

	while (i < code.length) {
		skipWs();
		if (i >= code.length) break;
		start = i;

		// Scan header until `{` or `;` at top level
		quote = undefined;
		parenDepth = 0;
		let sep: "{" | ";" | undefined;
		while (i < code.length) {
			const ch = code[i];
			if (quote) {
				if (ch === "\\" && i + 1 < code.length) {
					i += 2;
					continue;
				}
				if (ch === quote) quote = undefined;
				i++;
				continue;
			}
			if (ch === '"' || ch === "'") {
				quote = ch;
				i++;
				continue;
			}
			if (ch === "(") parenDepth++;
			else if (ch === ")" && parenDepth > 0) parenDepth--;
			else if (parenDepth === 0 && (ch === "{" || ch === ";")) {
				sep = ch;
				break;
			}
			i++;
		}

		if (!sep) break;
		const prelude = code.slice(start, i).trim();

		if (sep === ";") {
			i++;
			if (prelude.startsWith("@")) {
				const sp = /^@([a-zA-Z0-9_-]+)\s*([\s\S]*)$/.exec(prelude);
				if (sp) {
					nodes.push({
						type: "atrule",
						name: sp[1].toLowerCase(),
						params: sp[2].trim(),
						raw: `${prelude};`,
					});
				}
			}
			continue;
		}

		// sep === "{" -> find matching "}"
		i++;
		const bodyStart = i;
		let braceDepth = 1;
		quote = undefined;
		while (i < code.length && braceDepth > 0) {
			const ch = code[i];
			if (quote) {
				if (ch === "\\" && i + 1 < code.length) {
					i += 2;
					continue;
				}
				if (ch === quote) quote = undefined;
				i++;
				continue;
			}
			if (ch === '"' || ch === "'") {
				quote = ch;
				i++;
				continue;
			}
			if (ch === "{") braceDepth++;
			else if (ch === "}") braceDepth--;
			i++;
		}

		const body = code.slice(bodyStart, braceDepth === 0 ? i - 1 : i).trim();
		const fullRaw = `${prelude} {\n${body}\n}`;

		if (prelude.startsWith("@")) {
			const sp = /^@([a-zA-Z0-9_-]+)\s*([\s\S]*)$/.exec(prelude);
			if (sp) {
				nodes.push({
					type: "atrule",
					name: sp[1].toLowerCase(),
					params: sp[2].trim(),
					body,
					raw: fullRaw,
				});
			}
		} else if (prelude) {
			const selectors = splitTopLevel(prelude, ",");
			const declarations = parseDeclarations(body);
			if (selectors.length > 0 && declarations.length > 0) {
				nodes.push({
					type: "rule",
					selectors,
					declarations,
					raw: fullRaw,
				});
			}
		}
	}

	return nodes;
};
