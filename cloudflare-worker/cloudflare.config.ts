import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "skincare-ai",
		compatibilityDate: "2026-12-18",
		compatibilityFlags: [
			"nodejs_compat",
		],
		entrypoint: "src/index.ts",
		observability: {
			enabled: true,
			logs: {
				enabled: true,
				headSamplingRate: 1,
			},
			traces: {
				enabled: true,
				headSamplingRate: 0.1,
			},
		},
		assets: {
			notFoundHandling: "single-page-application",
			runWorkerFirst: [
				"/api/*",
			],
		},
		env: {
			DB: bindings.d1({
				name: "skincare-ai-db",
				id: "09a70cad-725f-40da-a40c-a2f6abef658f",
			}),
			ASSETS: bindings.assets(),
		},
	},
});
