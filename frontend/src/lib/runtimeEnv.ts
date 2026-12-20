// Serve-time environment: /runtime-env.js is rendered by the deployment's
// nginx from the SITE_ENVIRONMENT env var, so one image serves every
// environment and the flag never bakes into the bundle. A missing or
// non-"production" value fails safe: the site presents itself as a test
// site (warning banner, [TEST] title, dev tools available).

declare global {
  interface Window {
    __RUNTIME_ENV?: { environment?: string };
  }
}

export const environment: string =
  (typeof window !== "undefined" && window.__RUNTIME_ENV?.environment) ||
  "development";

export const isProduction: boolean = environment === "production";
