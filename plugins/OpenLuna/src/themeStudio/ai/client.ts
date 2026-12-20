import type * as AiNative from "../../native/ai/ai.native";

// The AI natives run in TIDAL's main process. Loading them registers their code there, which asks the user for permission
// first, so it waits until the AI panel is first used. A refused or failed load is tried again on the next call.
let aiNative: Promise<typeof AiNative> | undefined;
const loadAiNative = (): Promise<typeof AiNative> =>
	(aiNative ??= import("../../native/ai/ai.native").catch((err: unknown) => {
		aiNative = undefined;
		throw new Error("Start the AI service in TIDAL's main process (allow OpenLuna's native code when TIDAL asks)", { cause: err });
	}));

export const aiClient = {
	listProfiles: async () => (await loadAiNative()).listProfiles(),
	saveProfile: async (...args: Parameters<typeof AiNative.saveProfile>) => (await loadAiNative()).saveProfile(...args),
	deleteProfile: async (profileId: string) => (await loadAiNative()).deleteProfile(profileId),
	testConnection: async (profileId: string) => (await loadAiNative()).testConnection(profileId),
	listModels: async (...args: Parameters<typeof AiNative.listModels>) => (await loadAiNative()).listModels(...args),
	generatePatch: async (...args: Parameters<typeof AiNative.generatePatch>) => (await loadAiNative()).generatePatch(...args),
	cancel: async (requestId: string) => (await loadAiNative()).cancel(requestId),
};
