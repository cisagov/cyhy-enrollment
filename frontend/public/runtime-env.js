// Static fallback for the vite dev server and any host that serves dist/
// directly. Deployments never serve this file: nginx answers
// /runtime-env.js itself, rendered from the SITE_ENVIRONMENT env var
// (see nginx/default.conf.template).
window.__RUNTIME_ENV = { environment: "development" };
