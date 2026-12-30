import vinext from "vinext";
import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";

const e2e = process.env.POOKAL_E2E === "1";

export default defineConfig({
  plugins: [
    vinext(),

    cloudflare({
      configPath: e2e ? process.env.POOKAL_E2E_CONFIG : "./wrangler.jsonc",
      persistState: e2e ? { path: process.env.POOKAL_E2E_STATE! } : true,

      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },

      inspectorPort: false,
    }),
  ],

  server: {
    host: "127.0.0.1",
    port: 5173,
  },
});
