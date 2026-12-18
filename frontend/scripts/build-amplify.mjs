import { copyFile, mkdir } from "node:fs/promises";
import { build, loadEnv } from "vite";

// A hosted build must never silently select the local demo identity picker.
const env = loadEnv("production", process.cwd());
for (const key of ["VITE_API_URL", "VITE_WS_URL", "VITE_USER_POOL_ID", "VITE_USER_POOL_CLIENT_ID"]) {
    if (!env[key]?.trim()) throw new Error(`Missing Amplify build variable: ${key}`);
}
if (env.VITE_USE_MOCKS === "true") throw new Error("Set VITE_USE_MOCKS=false for Amplify");
const api = new URL(env.VITE_API_URL);
if (api.protocol !== "https:" || api.pathname !== "/api/v1" || new URL(env.VITE_WS_URL).protocol !== "wss:") {
    throw new Error("Expected an HTTPS API ending in /api/v1 and a WSS endpoint");
}

await build();
// Support direct links on static hosts even before the SPA fallback is active.
for (const path of ["login", "volunteer", "shelter", "provider", "location", "race"]) {
    await mkdir(`dist/${path}`, { recursive: true });
    await copyFile("dist/index.html", `dist/${path}/index.html`);
}
