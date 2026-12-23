import { defineConfig } from "@playwright/test";

/**
 * Needs a built app, Postgres and Redis: set DATABASE_URL, AUTH_SECRET and REDIS_URL, run
 * `pnpm build`, then `pnpm e2e` (Chromium) or `pnpm e2e --project=firefox --project=webkit`.
 * CHROME_PATH, FIREFOX_PATH and WEBKIT_PATH pick system builds (NixOS).
 */
export default defineConfig({
  testDir: "e2e",
  testMatch: "*.e2e.ts",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 3,
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: "http://localhost:3100" },
  projects: [
    { name: "chromium", use: { browserName: "chromium", launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {} } },
    { name: "firefox", use: { browserName: "firefox",
      // Headless Firefox refuses WebGL without this, and the stage would never be exercised.
      launchOptions: { executablePath: process.env.FIREFOX_PATH, firefoxUserPrefs: { "webgl.force-enabled": true } }, } },
    { name: "webkit", use: { browserName: "webkit", launchOptions: process.env.WEBKIT_PATH ? { executablePath: process.env.WEBKIT_PATH } : {} } },
  ],
  webServer: {
    // The standalone bundle leaves static files out; copy them as the Dockerfile does.
    command: "cp -r .next/static .next/standalone/.next/ && node .next/standalone/server.js",
    url: "http://localhost:3100/login",
    env: { ...(process.env as Record<string, string>), PORT: "3100", HOSTNAME: "127.0.0.1", AI_ALLOW_PRIVATE_URLS: "true", OIDC_ISSUER: "http://localhost:3199", OIDC_CLIENT_ID: "e2e", OIDC_CLIENT_SECRET: "e2e", APP_URL: "http://localhost:3100", TRUSTED_PROXY_HOPS: "1" },
    reuseExistingServer: false,
  },
});
