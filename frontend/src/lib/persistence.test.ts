// Draft persistence: hydrate, sync, version-discard, clear-on-receipt.
import { nextTick } from "vue";
import { beforeEach, describe, expect, it } from "vitest";

import {
  bindDraftStorage,
  clearStoredDraft,
  draft,
  receipt,
  resetDraft,
} from "./enrollment";

class FakeStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
}

const KEY = "cyhy-enrollment-draft";

describe("draft persistence", () => {
  beforeEach(() => {
    resetDraft();
    receipt.value = null;
  });

  it("fills holes with defaults when a stored draft predates a field", () => {
    // The regression shape: a draft saved before submitter.jobTitle (or
    // details[].domainAssetsRaw) existed must hydrate without undefined
    // holes that validators then trip over.
    const storage = new FakeStorage();
    storage.setItem(
      KEY,
      JSON.stringify({
        v: 2,
        draft: {
          submitter: {
            firstName: "Pat",
            lastName: "Doe",
            email: "pat@example.org",
            phone: "555-555-0100",
          },
          selectedServices: ["VS"],
          details: {
            VS: {
              scanOption: "right_away",
              scanDate: "",
              assetsRaw: "8.8.8.8",
            },
          },
          technicalPocs: [
            {
              firstName: "Sam",
              lastName: "Roe",
              email: "sam@example.org",
              phone: "555-555-0101",
              appliesTo: ["VS"],
            },
          ],
        },
      }),
    );
    bindDraftStorage(storage);
    expect(draft.submitter.firstName).toBe("Pat");
    expect(draft.submitter.jobTitle).toBe("");
    expect(draft.details["VS"].assetsRaw).toBe("8.8.8.8");
    expect(draft.details["VS"].domainAssetsRaw).toBe("");
    expect(draft.technicalPocs[0].firstName).toBe("Sam");
    expect(draft.technicalPocs[0].jobTitle).toBe("");
    expect(draft.technicalPocs[0].appliesTo).toEqual(["VS"]);
  });

  it("writes draft changes to storage", async () => {
    const storage = new FakeStorage();
    bindDraftStorage(storage);
    draft.submitter.firstName = "Pat";
    await nextTick();
    const stored = JSON.parse(storage.getItem(KEY)!);
    expect(stored.v).toBe(2);
    expect(stored.draft.submitter.firstName).toBe("Pat");
  });

  it("hydrates everything uniformly, attestation and signature included", async () => {
    const first = new FakeStorage();
    bindDraftStorage(first);
    draft.submitter.firstName = "Pat";
    draft.attestationConfirmed = true;
    draft.signature.typedName = "Pat Doe";
    await nextTick();

    resetDraft();
    expect(draft.submitter.firstName).toBe("");
    bindDraftStorage(first); // same blob, fresh bind = reload
    expect(draft.submitter.firstName).toBe("Pat");
    expect(draft.attestationConfirmed).toBe(true);
    expect(draft.signature.typedName).toBe("Pat Doe");
  });

  it("discards blobs with a different version or junk", () => {
    const storage = new FakeStorage();
    storage.setItem(
      KEY,
      JSON.stringify({ v: 0, draft: { submitter: { firstName: "X" } } }),
    );
    bindDraftStorage(storage);
    expect(draft.submitter.firstName).toBe("");

    storage.setItem(KEY, "not json");
    bindDraftStorage(storage);
    expect(draft.submitter.firstName).toBe("");
  });

  it("removes the blob once a receipt exists", async () => {
    const storage = new FakeStorage();
    bindDraftStorage(storage);
    draft.submitter.firstName = "Pat";
    await nextTick();
    expect(storage.getItem(KEY)).not.toBeNull();

    receipt.value = {
      id: "5f0c954b-5783-4442-a71f-5a7e4a1c0000",
      referenceNumber: "CYHY-2026-00042",
      submittedAt: "2026-12-10T00:00:00Z",
    };
    resetDraft(); // triggers the watcher, which now removes instead of writes
    await nextTick();
    clearStoredDraft();
    expect(storage.getItem(KEY)).toBeNull();
  });
});
