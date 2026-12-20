#!/usr/bin/env node
// Refresh src/lib/cdnRanges.json from each CDN's published range list.
// Run manually (npm run update:cdn) or on a schedule in CI; the snapshot
// is committed so builds and the app itself NEVER fetch at runtime.
//
// Providers deliberately not covered: Akamai (no public range list) and
// GCP/Cloud CDN (Google publishes all-of-GCP ranges, which would
// false-positive every GCP-hosted origin).

import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  "../src/lib/cdnRanges.json",
);

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { "user-agent": "cdn-ranges-updater" },
  });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

const lines = (text) =>
  text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

async function cloudflare() {
  const [v4, v6] = await Promise.all([
    fetchText("https://www.cloudflare.com/ips-v4"),
    fetchText("https://www.cloudflare.com/ips-v6"),
  ]);
  return { v4: lines(v4), v6: lines(v6) };
}

async function cloudfront() {
  const data = JSON.parse(
    await fetchText("https://ip-ranges.amazonaws.com/ip-ranges.json"),
  );
  return {
    v4: data.prefixes
      .filter((p) => p.service === "CLOUDFRONT")
      .map((p) => p.ip_prefix),
    v6: data.ipv6_prefixes
      .filter((p) => p.service === "CLOUDFRONT")
      .map((p) => p.ipv6_prefix),
  };
}

async function fastly() {
  const data = JSON.parse(
    await fetchText("https://api.fastly.com/public-ip-list"),
  );
  return { v4: data.addresses, v6: data.ipv6_addresses };
}

const providers = {};
for (const [name, fn] of Object.entries({
  Cloudflare: cloudflare,
  "Amazon CloudFront": cloudfront,
  Fastly: fastly,
})) {
  providers[name] = await fn();
  const { v4, v6 } = providers[name];
  if (v4.length === 0)
    throw new Error(`${name}: empty v4 list, refusing to write`);
  console.log(`${name}: ${v4.length} v4 + ${v6.length} v6 ranges`);
}

await writeFile(
  OUT,
  JSON.stringify({ generated: new Date().toISOString(), providers }, null, 2) +
    "\n",
);
console.log(`wrote ${OUT}`);
