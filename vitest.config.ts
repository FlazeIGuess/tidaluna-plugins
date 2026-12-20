import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const resolvePath = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

// `*.native.ts` code runs in TIDAL's main process: its tests run in node with a stand-in for electron.
// Everything else is renderer code and runs against happy-dom.
const nativeTests = "plugins/*/src/native/**/*.test.ts";

export default defineConfig({
	test: {
		projects: [
			{
				resolve: { alias: [{ find: /^electron$/, replacement: resolvePath("./test/electron.ts") }] },
				test: { name: "native", environment: "node", include: [nativeTests] },
			},
			{
				test: { name: "render", environment: "happy-dom", include: ["plugins/*/src/**/*.test.ts"], exclude: [nativeTests] },
			},
		],
	},
});
