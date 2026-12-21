// The fixture generators drive demos; if they drift from the real
// validators, demos break in front of an audience. These tests pin them
// to the same stepValidators the wizard uses. Randomized fixtures are
// exercised across many draws.

import { beforeEach, describe, expect, it } from "vitest";

import {
  analyzeAssets,
  parseAssets,
  tokenizeAssets,
} from "../lib/assetValidation";
import {
  buildSubmission,
  draft,
  resetDraft,
  stepValidators,
} from "../lib/enrollment";
import {
  fillAssetErrors,
  fillAssetWarnings,
  fillHuge,
  fillValid,
} from "./fixtures";

const allErrors = () => stepValidators.flatMap((v) => v());

beforeEach(() => resetDraft());

describe("fillValid", () => {
  it("passes every step validator across random draws", () => {
    for (let i = 0; i < 50; i++) {
      resetDraft();
      fillValid();
      expect(allErrors()).toEqual([]);
    }
  });

  it("passes with all services selected, domains included", () => {
    for (let i = 0; i < 50; i++) {
      resetDraft();
      fillValid({ services: ["VS", "WAS"] });
      expect(allErrors()).toEqual([]);
      expect(draft.selectedServices).toEqual(["VS", "WAS"]);
      expect(draft.details["VS"].domainAssetsRaw).not.toBe("");
    }
  });

  it("is advisory-clean: valid demo data must not trip warnings", () => {
    const kinds = { VS: "ip", WAS: "url" } as const;
    for (let i = 0; i < 25; i++) {
      resetDraft();
      fillValid({ services: ["VS", "WAS"] });
      for (const [id, kind] of Object.entries(kinds))
        expect(
          analyzeAssets(
            kind,
            tokenizeAssets(kind, draft.details[id as "VS"].assetsRaw),
          ),
          `${id} advisories`,
        ).toEqual([]);
      expect(
        analyzeAssets(
          "domain",
          tokenizeAssets("domain", draft.details["VS"].domainAssetsRaw),
        ),
        "VS domain advisories",
      ).toEqual([]);
    }
  });

  it("produces a buildable submission", () => {
    fillValid();
    const body = buildSubmission("00000000-0000-4000-8000-000000000000");
    expect(body.services.length).toBeGreaterThan(0);
    for (const s of body.services)
      expect(s.assets.entries.length).toBeGreaterThan(0);
    expect(body.signature.method).toBe("typed");
  });
});

describe("fillAssetErrors", () => {
  it("selects all services and salts each field with parse errors", () => {
    fillAssetErrors();
    expect(draft.selectedServices).toEqual(["VS", "WAS"]);
    const vs = parseAssets("ip", draft.details["VS"].assetsRaw);
    expect(vs.errors.length).toBeGreaterThanOrEqual(5);
    expect(vs.entries.length).toBeGreaterThanOrEqual(2);
    const was = parseAssets("url", draft.details["WAS"].assetsRaw);
    expect(was.errors.length).toBe(4);
    expect(was.entries.length).toBe(3);
    const domains = parseAssets("domain", draft.details["VS"].domainAssetsRaw);
    expect(domains.errors.length).toBe(2);
    expect(domains.entries).toEqual([
      "example-utility.org",
      "example-utility.org",
    ]);
  });

  it("includes blocking duplicates for WAS (percent-encoded) and domains", () => {
    fillAssetErrors();
    const wasDups = analyzeAssets(
      "url",
      tokenizeAssets("url", draft.details["WAS"].assetsRaw),
    ).filter((w) => w.severity === "error");
    expect(wasDups.length, "WAS duplicate errors").toBe(1);
    const domainDups = analyzeAssets(
      "domain",
      tokenizeAssets("domain", draft.details["VS"].domainAssetsRaw),
    ).filter((w) => w.severity === "error");
    expect(domainDups.length, "domain duplicate errors").toBe(1);
  });

  it("includes a blocking IP duplicate and containment", () => {
    fillAssetErrors();
    const blocking = analyzeAssets(
      "ip",
      tokenizeAssets("ip", draft.details["VS"].assetsRaw),
    ).filter((w) => w.severity === "error");
    // >= : the random public /24 may add an extra containment hit.
    expect(
      blocking.filter((w) => w.code === "duplicate").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      blocking.filter((w) => w.code === "containedIn").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      blocking.filter((w) => w.code === "overlaps").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("fails only on asset errors, not on anything else", () => {
    fillAssetErrors();
    const details = stepValidators[3]();
    expect(details.length).toBeGreaterThan(0);
    expect(stepValidators[0]()).toEqual([]);
    expect(stepValidators[1]()).toEqual([]);
    expect(stepValidators[2]()).toEqual([]);
    expect(stepValidators[4]()).toEqual([]);
  });
});

describe("fillAssetWarnings", () => {
  it("passes every validator (advisories are non-blocking) yet warns everywhere", () => {
    fillAssetWarnings();
    expect(allErrors()).toEqual([]);
    const kinds = { VS: "ip", WAS: "url" } as const;
    for (const [id, kind] of Object.entries(kinds)) {
      const warns = analyzeAssets(
        kind,
        tokenizeAssets(kind, draft.details[id as "VS"].assetsRaw),
      );
      expect(warns.length, `${id} should have advisories`).toBeGreaterThan(0);
    }
    const domainWarns = analyzeAssets(
      "domain",
      tokenizeAssets("domain", draft.details["VS"].domainAssetsRaw),
    );
    expect(
      domainWarns.length,
      "domains should have advisories",
    ).toBeGreaterThan(0);
    const vs = analyzeAssets(
      "ip",
      tokenizeAssets("ip", draft.details["VS"].assetsRaw),
    );
    expect(vs.map((w) => w.code).sort()).toEqual(["cdn", "cdn", "hugeV4"]);
    expect(vs.every((w) => w.severity !== "error")).toBe(true);
  });
});

describe("fillHuge", () => {
  it("plants exactly three errors in a 2000-line paste", () => {
    fillHuge();
    const raw = draft.details["VS"].assetsRaw;
    expect(raw.split("\n").length).toBe(2000);
    const { entries, errors } = parseAssets("ip", raw);
    expect(errors.length).toBe(3);
    expect(entries.length).toBe(1997);
  });
});
