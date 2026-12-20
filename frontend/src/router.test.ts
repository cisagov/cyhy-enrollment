// Guard behavior: the wizard invariant holds against direct navigation.
import { createMemoryHistory } from "vue-router";
import { beforeEach, describe, expect, it } from "vitest";

import { draft, receipt, resetDraft } from "./lib/enrollment";
import { createAppRouter } from "./router";

function fillStart() {
  draft.attestationConfirmed = true;
  Object.assign(draft.submitter, {
    firstName: "Pat",
    lastName: "Doe",
    jobTitle: "CISO",
    email: "pat@example.org",
    phone: "555-555-0100",
  });
}

function makeRouter() {
  return createAppRouter(createMemoryHistory());
}

describe("router guard", () => {
  beforeEach(() => {
    resetDraft();
    receipt.value = null;
  });

  it("clamps deep links to the furthest valid step", async () => {
    const router = makeRouter();
    await router.push("/review");
    expect(router.currentRoute.value.name).toBe("start");
  });

  it("allows the next step once the current one validates", async () => {
    const router = makeRouter();
    fillStart();
    await router.push("/organization");
    expect(router.currentRoute.value.name).toBe("organization");
    // ...but not beyond it
    await router.push("/details");
    expect(router.currentRoute.value.name).toBe("organization");
  });

  it("re-clamps when earlier data becomes invalid (browser forward case)", async () => {
    const router = makeRouter();
    fillStart();
    await router.push("/organization");
    draft.submitter.email = "not-an-email";
    await router.push("/services"); // e.g. browser Forward
    expect(router.currentRoute.value.name).toBe("start");
  });

  it("redirects unknown paths to start", async () => {
    const router = makeRouter();
    await router.push("/bogus/path");
    expect(router.currentRoute.value.name).toBe("start");
  });

  it("guards the receipt page on a receipt existing", async () => {
    const router = makeRouter();
    await router.push("/submitted");
    expect(router.currentRoute.value.name).toBe("start");
    receipt.value = {
      id: "5f0c954b-5783-4442-a71f-5a7e4a1c0000",
      referenceNumber: "CYHY-2026-00042",
      submittedAt: "2026-12-10T00:00:00Z",
    };
    await router.push("/submitted");
    expect(router.currentRoute.value.name).toBe("submitted");
  });
});
