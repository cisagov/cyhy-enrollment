// The module reads window at import time, so each case re-imports it
// fresh against a different stubbed window.

import { afterEach, describe, expect, it, vi } from "vitest";

async function freshImport() {
  vi.resetModules();
  return import("./runtimeEnv");
}

describe("runtimeEnv", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fails safe to development when no runtime env exists", async () => {
    const mod = await freshImport();
    expect(mod.environment).toBe("development");
    expect(mod.isProduction).toBe(false);
  });

  it("fails safe when the runtime env is present but empty", async () => {
    vi.stubGlobal("window", { __RUNTIME_ENV: {} });
    const mod = await freshImport();
    expect(mod.environment).toBe("development");
    expect(mod.isProduction).toBe(false);
  });

  it("recognizes production only on the exact value", async () => {
    vi.stubGlobal("window", {
      __RUNTIME_ENV: { environment: "production" },
    });
    const mod = await freshImport();
    expect(mod.isProduction).toBe(true);

    vi.stubGlobal("window", {
      __RUNTIME_ENV: { environment: "Production" },
    });
    const again = await freshImport();
    expect(again.isProduction).toBe(false);
  });
});
