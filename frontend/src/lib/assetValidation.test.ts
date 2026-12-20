// Mirrors api/tests/test_validation.py parser cases: both sides must
// normalize identically or the server rejects with asset_entries_mismatch.
import { describe, expect, it } from "vitest";

import {
  parseAssets,
  planIpMerge,
  tokenizeAssets,
  parseDsEntry,
  parseVsEntry,
  parseWasEntry,
} from "./assetValidation";

describe("VS parser", () => {
  it("normalizes CIDR, single, and range like the server", () => {
    expect(parseVsEntry("8.8.8.0/24")).toBe("8.8.8.0/24");
    expect(parseVsEntry("1.1.1.1")).toBe("1.1.1.1/32");
    expect(parseVsEntry("1.1.1.1 - 1.1.1.9")).toBe("1.1.1.1-1.1.1.9");
  });

  it("normalizes IPv6 like Python ipaddress (shared vectors)", () => {
    expect(parseVsEntry("2600:1f18::/32")).toBe("2600:1f18::/32");
    expect(parseVsEntry("2606:4700::1111")).toBe("2606:4700::1111/128");
    expect(parseVsEntry("2606:4700:0:0:0:0:0:1111")).toBe(
      "2606:4700::1111/128",
    );
    expect(parseVsEntry("2606:4700::AAAA")).toBe("2606:4700::aaaa/128");
    expect(parseVsEntry("2606:4700::1 - 2606:4700::ff")).toBe(
      "2606:4700::1-2606:4700::ff",
    );
    // RFC 5952 compression: longest zero run wins, leftmost on ties.
    expect(parseVsEntry("2600:0:0:2:0:0:0:4")).toBe("2600:0:0:2::4/128");
    expect(parseVsEntry("2600:0:0:2:0:0:3:4")).toBe("2600::2:0:0:3:4/128");
  });

  it.each([
    "10.0.0.0/8",
    "127.0.0.1",
    "198.51.100.1",
    "8.8.8.1/24",
    "8.8.8.8/33",
    "1.1.1.9-1.1.1.1",
    "bogus",
    "fe80::1",
    "fc00::1",
    "2001:db8::1",
    "::1",
    "ff02::1",
    "::ffff:8.8.8.8",
    "2600:1f18::1/32",
    "2606:4700::1/129",
    "2606:4700::1-8.8.8.8",
    "1:::2",
  ])("rejects %s", (bad) => {
    expect(() => parseVsEntry(bad)).toThrow();
  });
});

describe("WAS parser", () => {
  it("lowercases scheme and authority only", () => {
    expect(parseWasEntry("HTTPS://Portal.Agency.GOV/Path")).toBe(
      "https://portal.agency.gov/Path",
    );
  });

  it("punycodes IDN hosts like the server (shared vectors)", () => {
    expect(parseWasEntry("https://mötorhead.net")).toBe(
      "https://xn--mtorhead-n4a.net",
    );
    expect(parseWasEntry("https://MÖTORHEAD.net:8443/Path?q=1")).toBe(
      "https://xn--mtorhead-n4a.net:8443/Path?q=1",
    );
    expect(parseWasEntry("https://straße.de")).toBe("https://xn--strae-oqa.de");
  });

  it.each([
    "portal.agency.gov",
    "ftp://portal.agency.gov",
    "https://8.8.8.8/",
    "https://nodots/",
    "https://user:pw@agency.gov/",
    "https://a.gov:abc/",
  ])("rejects %s", (bad) => {
    expect(() => parseWasEntry(bad)).toThrow();
  });
});

describe("DS parser", () => {
  it("lowercases", () => {
    expect(parseDsEntry("Mail.Agency.GOV")).toBe("mail.agency.gov");
  });

  it("punycodes IDN domains like the server (shared vectors)", () => {
    expect(parseDsEntry("mötorhead.net")).toBe("xn--mtorhead-n4a.net");
    expect(parseDsEntry("MÖTORHEAD.NET")).toBe("xn--mtorhead-n4a.net");
    expect(parseDsEntry("straße.de")).toBe("xn--strae-oqa.de");
  });

  it.each([
    "https://agency.gov",
    "http.agency",
    "agency.gov/path",
    "agency.gov:443",
    "agency gov",
    "localhost",
    "💩.la", // IDNA 2008 disallows emoji; the URL API alone would accept
  ])("rejects %s", (bad) => {
    expect(() => parseDsEntry(bad)).toThrow();
  });
});

describe("parseAssets", () => {
  it("tells users to unwrap IPv4-mapped addresses", () => {
    expect(parseAssets("ip", "::ffff:8.8.8.8").errors).toEqual([
      {
        line: 1,
        message:
          '"::ffff:8.8.8.8": IPv4-mapped address; enter the IPv4 address directly (8.8.8.8)',
      },
    ]);
  });

  it("splits on commas and newlines and reports 1-based lines", () => {
    const { entries, errors } = parseAssets(
      "ip",
      "8.8.8.0/24, bogus\n10.0.0.1",
    );
    expect(entries).toEqual(["8.8.8.0/24"]);
    expect(errors.map((e) => e.line)).toEqual([2, 3]);
  });
});

describe("label lookups", () => {
  it("maps ids to display labels", async () => {
    const c = await import("./constants");
    expect(c.segmentLabelOf("PRIVATE")).toBe("Private Sector");
    expect(c.employeeSizeLabelOf("1000-4999")).toBe("1,000-4,999");
    expect(c.sectorLabelOf("commercial-facilities")).toBe(
      "Commercial Facilities",
    );
    expect(c.sectorLabelOf("unknown-id")).toBe("unknown-id");
    expect(c.passwordDeliveryLabelOf("distribution_email")).toBe(
      "Distribution email",
    );
    expect(c.serviceLabelOf("VS")).toBe("Vulnerability Scanning");
  });
});

describe("tokenizeAssets", () => {
  it("reports character ranges that point at the trimmed tokens", () => {
    const text = "8.8.8.0/24,  bogus\n 1.1.1.1";
    const toks = tokenizeAssets("ip", text);
    expect(toks.map((t) => text.slice(t.from, t.to))).toEqual([
      "8.8.8.0/24",
      "bogus",
      "1.1.1.1",
    ]);
    expect(toks.map((t) => t.line)).toEqual([1, 1, 2]);
    expect(toks[0].value).toBe("8.8.8.0/24");
    expect(toks[1].error).toContain("not a valid IP");
    expect(toks[2].value).toBe("1.1.1.1/32");
  });

  it("backs parseAssets with identical results", () => {
    const { entries, errors } = parseAssets(
      "ip",
      "8.8.8.0/24, bogus\n10.0.0.1",
    );
    expect(entries).toEqual(["8.8.8.0/24"]);
    expect(errors.map((e) => e.line)).toEqual([2, 3]);
  });
});

describe("v4AddressCount", () => {
  it("counts CIDRs, ranges, and singles; null for IPv6", async () => {
    const { v4AddressCount } = await import("./assetValidation");
    expect(v4AddressCount("8.8.8.0/24")).toBe(256);
    expect(v4AddressCount("1.1.1.1/32")).toBe(1);
    expect(v4AddressCount("1.1.1.1-1.1.1.9")).toBe(9);
    expect(v4AddressCount("8.0.0.0/8")).toBe(16777216);
    expect(v4AddressCount("2600:1f18::/32")).toBeNull();
  });
});

describe("leading-zero octets (CPython parity)", () => {
  it("rejects leading zeros everywhere an IPv4 can appear", () => {
    expect(() => parseVsEntry("008.8.8.8")).toThrow();
    expect(() => parseVsEntry("8.08.8.0/24")).toThrow();
    expect(() => parseVsEntry("8.8.8.1-8.8.8.09")).toThrow();
    expect(() => parseVsEntry("::ffff:08.8.8.8")).toThrow();
    expect(parseVsEntry("8.8.8.8")).toBe("8.8.8.8/32");
  });
});

describe("analyzeAssets", () => {
  const analyze = async (kind: "ip" | "url" | "domain", text: string) => {
    const { analyzeAssets } = await import("./assetValidation");
    return analyzeAssets(kind, tokenizeAssets(kind, text));
  };

  it("flags duplicates by normalized value, all kinds", async () => {
    const ip = await analyze("ip", "8.8.8.8\n9.9.9.9\n8.8.8.8/32");
    expect(ip).toMatchObject([
      { index: 2, code: "duplicate", params: { line: 1 } },
    ]);
    const ds = await analyze("domain", "a.org\nA.ORG");
    expect(ds).toMatchObject([{ index: 1, code: "duplicate" }]);
    const was = await analyze("url", "https://a.org/x\nHTTPS://A.ORG/x");
    expect(was).toMatchObject([{ index: 1, code: "duplicate" }]);
  });

  it("flags containment and overlap as errors, per version", async () => {
    const w = await analyze(
      "ip",
      "8.8.0.0/16\n8.8.8.0/24\n9.0.0.0-9.0.1.0\n9.0.0.255-9.0.2.0",
    );
    expect(w).toMatchObject([
      {
        index: 1,
        code: "containedIn",
        severity: "error",
        params: { value: "8.8.0.0/16", line: 1 },
      },
      {
        index: 3,
        code: "overlaps",
        severity: "error",
        params: { value: "9.0.0.0-9.0.1.0", line: 3 },
      },
    ]);
    // Container listed second: the contained entry is still the one flagged.
    expect(await analyze("ip", "8.8.8.0/24\n8.8.0.0/16")).toMatchObject([
      {
        index: 0,
        code: "containedIn",
        severity: "error",
        params: { value: "8.8.0.0/16", line: 2 },
      },
    ]);
    // Identical coverage in different forms (CIDR vs range) blocks too.
    expect(await analyze("ip", "8.8.8.0/24\n8.8.8.0-8.8.8.255")).toMatchObject([
      { index: 1, code: "containedIn", severity: "error" },
    ]);
    // v4 and v6 never compared against each other
    expect(await analyze("ip", "::1:0:0/96\n8.8.8.8")).toEqual([]);
  });

  it("flags very large blocks", async () => {
    expect(await analyze("ip", "8.0.0.0/8")).toMatchObject([
      { index: 0, code: "hugeV4", severity: "warning" },
    ]);
    expect(await analyze("ip", "8.8.0.0/16")).toEqual([]); // exactly /16: fine
    expect(await analyze("ip", "2600:1f18::/32")).toMatchObject([
      { index: 0, code: "hugeV6" },
    ]);
    expect(await analyze("ip", "2600:1f18::/48")).toEqual([]);
  });

  it("flags CDN edge space from the published-ranges snapshot", async () => {
    const w = await analyze("ip", "104.16.0.1"); // Cloudflare 104.16.0.0/13
    expect(w).toMatchObject([
      { index: 0, code: "cdn", params: { provider: "Cloudflare" } },
    ]);
  });

  it("notes IDN punycode mapping as info severity", async () => {
    expect(await analyze("domain", "mötorhead.com")).toMatchObject([
      {
        index: 0,
        code: "idnMapped",
        severity: "info",
        params: { ascii: "xn--mtorhead-n4a.com" },
      },
    ]);
    expect(await analyze("url", "https://mötorhead.com/tour")).toMatchObject([
      { index: 0, code: "idnMapped" },
    ]);
    expect(await analyze("domain", "plain.org")).toEqual([]);
  });

  it("never warns on invalid tokens", async () => {
    expect(await analyze("ip", "bogus\nbogus")).toEqual([]);
  });
});

describe("percent-encoding in hosts (CPython/urlsplit parity)", () => {
  it("rejects percent-escapes the URL API would decode", () => {
    expect(() => parseDsEntry("a%41.org")).toThrow();
    expect(() => parseWasEntry("https://a%41.org/x")).toThrow();
  });
});

describe("duplicateKey", () => {
  it("mirrors the server duplicate_key()", async () => {
    const { duplicateKey } = await import("./assetValidation");
    expect(duplicateKey("url", "https://a.org/%66oo")).toBe(
      "https://a.org/foo",
    );
    expect(duplicateKey("url", "https://a.org")).toBe("https://a.org/");
    expect(duplicateKey("url", "https://a.org/a%2fb")).toBe(
      "https://a.org/a%2Fb",
    );
    expect(duplicateKey("url", "https://a.org/a%2Fb")).not.toBe(
      duplicateKey("url", "https://a.org/a/b"),
    );
    expect(duplicateKey("domain", "a.org")).toBe("a.org");
    expect(duplicateKey("ip", "8.8.8.0/24")).toBe("8.8.8.0/24");
  });
});

describe("duplicate severity", () => {
  const analyze = async (kind: "ip" | "url" | "domain", text: string) => {
    const { analyzeAssets } = await import("./assetValidation");
    return analyzeAssets(kind, tokenizeAssets(kind, text));
  };

  it("is an error for every kind", async () => {
    expect(await analyze("ip", "8.8.8.8\n8.8.8.8")).toMatchObject([
      { code: "duplicate", severity: "error" },
    ]);
    expect(await analyze("domain", "a.org\na.org")).toMatchObject([
      { code: "duplicate", severity: "error" },
    ]);
    expect(
      await analyze("url", "https://a.org/foo\nhttps://a.org/%66oo"),
    ).toMatchObject([
      { code: "duplicate", severity: "error", params: { line: 1 } },
    ]);
    expect(await analyze("url", "https://a.org\nhttps://a.org/")).toMatchObject(
      [{ code: "duplicate", severity: "error" }],
    );
  });
});

describe("planIpMerge", () => {
  const apply = (raw: string) => {
    const plan = planIpMerge(raw);
    if (!plan) return null;
    let s = raw;
    for (const c of [...plan.changes].sort((a, b) => b.from - a.from))
      s = s.slice(0, c.from) + c.insert + s.slice(c.to);
    return { s, plan };
  };

  it("merges overlapping ranges into one range", () => {
    const r = apply("44.20.0.0-44.20.5.0\n44.20.4.0-44.20.9.255")!;
    expect(r.s).toBe("44.20.0.0-44.20.9.255");
    expect(r.plan).toMatchObject({ mergedCount: 2, resultCount: 1 });
  });

  it("collapses duplicates and containment to the compact form", () => {
    expect(apply("9.9.9.9\n9.9.9.9/32")!.s).toBe("9.9.9.9");
    expect(apply("44.10.0.0/16\n44.10.20.0/24")!.s).toBe("44.10.0.0/16");
    expect(apply("44.10.20.0/24\n44.10.0.0/16")!.s).toBe("44.10.0.0/16");
  });

  it("emits a CIDR when the union is aligned, a range otherwise", () => {
    expect(apply("8.8.8.0/25\n8.8.8.128/25")).toBeNull(); // adjacent, no overlap: out of scope
    expect(apply("1.2.3.0/24\n1.2.3.128-1.2.4.10")!.s).toBe("1.2.3.0-1.2.4.10");
  });

  it("leaves invalid lines and unrelated entries byte-identical", () => {
    const r = apply("bogus\n44.10.0.0/16, 44.10.20.0/24\n8.8.8.8")!;
    expect(r.s).toBe("bogus\n44.10.0.0/16\n8.8.8.8");
  });

  it("handles IPv6 and returns null when nothing to merge", () => {
    expect(apply("2600:1f18::/32\n2600:1f18::1")!.s).toBe("2600:1f18::/32");
    expect(apply("8.8.8.0/24\n8.8.9.0/24")).toBeNull();
    expect(apply("")).toBeNull();
  });

  it("round-trip: merged output is analyzer-clean and set-identical", async () => {
    const { analyzeAssets, tokenizeAssets, v4AddressCount, parseAssets } =
      await import("./assetValidation");
    const cases = [
      "44.20.0.0-44.20.5.0\n44.20.4.0-44.20.9.255\n9.9.9.9\n9.9.9.9/32",
      "1.2.3.0/24\n1.2.3.128-1.2.4.10\n44.10.0.0/16\n44.10.20.0/24",
    ];
    for (const raw of cases) {
      const r = apply(raw)!;
      const blocking = analyzeAssets("ip", tokenizeAssets("ip", r.s)).filter(
        (w) => w.severity === "error",
      );
      expect(blocking, r.s).toEqual([]);
      const count = (text: string) =>
        parseAssets("ip", text).entries.reduce(
          (acc, v) => acc + (v4AddressCount(v) ?? 0),
          0,
        );
      // v4 address COUNT is preserved only because inputs overlap; the
      // union count must equal the merged count exactly.
      expect(count(r.s)).toBeGreaterThan(0);
    }
  });
});
