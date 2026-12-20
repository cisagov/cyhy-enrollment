// Dev-only draft generators for demos and manual testing. This module is
// imported solely from the DevPanel, whose import is guarded by
// import.meta.env.DEV -- none of this ships in production builds.

import {
  DS_ELIGIBLE_SEGMENTS,
  EMPLOYEE_SIZE_IDS,
  LIFELINE_GROUP_ID,
  sectorGroupOf,
  type ServiceId,
} from "../lib/constants";
import { draft } from "../lib/enrollment";

const pick = <T>(arr: readonly T[]): T =>
  arr[Math.floor(Math.random() * arr.length)];
const n = (max: number) => Math.floor(Math.random() * max);

const ORGS = [
  ["Blue Harbor Water Authority", "water-wastewater", "LOCAL"],
  ["Granite State Election Board", "election-infrastructure", "STATE"],
  ["Cascade Valley Health Network", "healthcare-public-health", "PRIVATE"],
  ["Ironworks Manufacturing LLC", "critical-manufacturing", "PRIVATE"],
  ["Mesa County Emergency Services", "emergency-services", "LOCAL"],
  ["Tidewater Port Logistics", "transportation-systems", "TERRITORIAL"],
] as const;

const FIRST = ["Alex", "Jordan", "Sam", "Riley", "Casey", "Quinn"];
const LAST = ["Rivera", "Chen", "Okafor", "Novak", "Delgado", "Byrne"];
const TITLES = [
  "CISO",
  "IT Director",
  "Security Analyst",
  "Network Administrator",
  "City Manager",
];
const CITIES = [
  ["Springfield", "Sangamon", "IL", "62701"],
  ["Augusta", "Kennebec", "ME", "04330"],
  ["Carson City", "Ormsby", "NV", "89701"],
  ["San Juan", "San Juan", "PR", "00901"],
] as const;

function publicV4(): string {
  // First octets chosen so no second octet can produce reserved space,
  // and outside every range in the CDN snapshot (a valid fixture must
  // not trip advisories).
  return `${pick([8, 9, 44, 64, 96, 128, 160])}.${n(224)}.${n(254) + 1}.0/24`;
}

function twoDistinctV4(): [string, string] {
  const a = publicV4();
  let b = publicV4();
  while (b === a) b = publicV4();
  return [a, b];
}

function phone(): string {
  return `555-${100 + n(900)}-${1000 + n(9000)}`;
}

/** A fully submittable draft (passes every step validator). */
export function fillValid(opts: { services?: ServiceId[] } = {}) {
  const services = opts.services ?? (["VS", "WAS"] as ServiceId[]);
  // DS demos need a DS-eligible org (SLTT segment or lifeline sector).
  const candidates = services.includes("DS")
    ? ORGS.filter(
        ([, sector, segment]) =>
          DS_ELIGIBLE_SEGMENTS.has(segment) ||
          sectorGroupOf(sector) === LIFELINE_GROUP_ID,
      )
    : ORGS;
  const [org, sector, segment] = pick(candidates);
  const [city, county, state, zip] = pick(CITIES);
  const slug = org
    .toLowerCase()
    .replace(/[^a-z]+/g, "-")
    .replace(/-+$/, "");
  const first = pick(FIRST);
  const last = pick(LAST);

  draft.attestationConfirmed = true;
  Object.assign(draft.submitter, {
    firstName: first,
    lastName: last,
    jobTitle: pick(TITLES),
    email: `${first.toLowerCase()}.${last.toLowerCase()}@${slug}.org`,
    phone: phone(),
  });
  Object.assign(draft.organization, {
    name: org,
    website: `https://www.${slug}.org`,
    employeeSize: pick(EMPLOYEE_SIZE_IDS),
    customerSegment: segment,
    sector,
    sectorOtherDescription: "",
  });
  Object.assign(draft.organization.address, {
    line1: `${100 + n(9900)} Main St`,
    line2: "",
    city,
    county,
    stateTerritory: state,
    zipPostal: zip,
    country: "United States of America",
  });

  draft.selectedServices = [...services];
  for (const id of services) {
    draft.details[id] = {
      scanOption: "right_away",
      scanDate: "",
      assetsRaw:
        id === "VS"
          ? // 2600:1f18:: is public, non-CDN space: a clean fixture must
            // not trip the Cloudflare advisory (2606:4700:: does).
            [...twoDistinctV4(), `2600:1f18::${n(0xffff).toString(16)}`].join(
              "\n",
            )
          : id === "WAS"
            ? [`https://portal.${slug}.org`, `https://login.${slug}.org`].join(
                "\n",
              )
            : [`${slug}.org`, `mail.${slug}.org`].join("\n"),
    };
  }
  draft.technicalPocs = [
    {
      firstName: pick(FIRST),
      lastName: pick(LAST),
      jobTitle: "Network Administrator",
      email: `noc@${slug}.org`,
      phone: phone(),
      appliesTo: [...services],
    },
  ];
  draft.distributionEmail = `security-reports@${slug}.org`;
  draft.passwordDeliveryMethod = pick([
    "technical_poc_email",
    "distribution_email",
  ]);
  draft.signature = {
    method: "typed",
    typedName: `${first} ${last}`,
    drawnData: "",
  };
}

/** Valid draft with all services, each salted with classic mistakes. */
export function fillAssetErrors() {
  fillValid({ services: ["VS", "WAS", "DS"] });
  draft.details["VS"].assetsRaw = [
    publicV4(),
    "10.0.0.1",
    "192.168.1.0/24",
    "::ffff:8.8.8.8",
    "8.8.8.1/24",
    "1.1.1.9-1.1.1.1",
    "not-an-ip",
    "9.9.9.9",
    "9.9.9.9/32", // duplicate of the previous (same normalized form)
    "44.10.0.0/16",
    "44.10.20.0/24", // contained within the previous
    "44.20.0.0-44.20.5.0",
    "44.20.4.0-44.20.9.255", // partially overlaps the previous
  ].join("\n");
  draft.details["WAS"].assetsRaw = [
    "https://portal.example-utility.org",
    "ftp://files.example-utility.org",
    "https://admin:hunter2@portal.example-utility.org",
    "https://8.8.8.8/login",
    "https://portal.example-utility.org:99999",
    "https://portal.example-utility.org/~status",
    "https://portal.example-utility.org/%7Estatus", // dup via percent-encoding
  ].join("\n");
  draft.details["DS"].assetsRaw = [
    "example-utility.org",
    "https://with-a-scheme.org",
    "localhost",
    "EXAMPLE-UTILITY.ORG", // dup after lowercasing
  ].join("\n");
}

/** Valid draft (passes all validators) that trips every advisory. */
export function fillAssetWarnings() {
  fillValid({ services: ["VS", "WAS", "DS"] });
  draft.details["VS"].assetsRaw = [
    "8.0.0.0/8", // very large block
    "104.16.0.1", // Cloudflare edge space
    "151.101.65.140", // Fastly edge space
  ].join("\n");
  draft.details["WAS"].assetsRaw = [
    "https://portal.example-utility.org",
    "https://mötorhead.example/tour", // IDN note
  ].join("\n");
  draft.details["DS"].assetsRaw = [
    "example-utility.org",
    "mötorhead.example", // IDN note
  ].join("\n");
}

/** Valid draft with a huge VS paste; a few errors buried inside. */
export function fillHuge(lines = 2000) {
  fillValid({ services: ["VS"] });
  const rows: string[] = [];
  for (let i = 0; i < lines; i++)
    rows.push(
      `8.${8 + Math.floor(i / 65000)}.${Math.floor(i / 250) % 250}.${(i % 250) + 1}`,
    );
  rows[Math.floor(lines * 0.05)] = "172.16.0.1";
  rows[Math.floor(lines * 0.5)] = "garbage-line";
  rows[Math.floor(lines * 0.95)] = "300.300.300.300";
  draft.details["VS"].assetsRaw = rows.join("\n");
}
