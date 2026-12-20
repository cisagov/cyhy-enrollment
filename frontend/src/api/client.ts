// Typed API client. Types are generated from ../api/openapi.yaml by
// `npm run gen:api` -- never edit src/api/types.ts by hand.

import type { components } from "./types";

export type EnrollmentSubmission =
  components["schemas"]["EnrollmentSubmission"];
export type EnrollmentReceipt = components["schemas"]["EnrollmentReceipt"];
export type ValidationProblem = components["schemas"]["ValidationProblem"];

const API_BASE = import.meta.env.VITE_API_BASE ?? "/api";

export class SubmissionError extends Error {
  problem: ValidationProblem;

  constructor(problem: ValidationProblem) {
    super(problem.title);
    this.problem = problem;
  }
}

// The deployment sits behind a WAF whose human-verification token
// expires; a single-page app only discovers that at the next fetch,
// which is this submit. The challenge response is an HTML interstitial
// (not problem+json), so it needs its own error, not a JSON parse
// failure.
export class VerificationChallengeError extends Error {}

export async function submitEnrollment(
  body: EnrollmentSubmission,
): Promise<EnrollmentReceipt> {
  const resp = await fetch(`${API_BASE}/enrollments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (resp.ok) {
    return (await resp.json()) as EnrollmentReceipt;
  }
  const contentType = resp.headers.get("content-type") ?? "";
  if (
    resp.headers.get("x-amzn-waf-action") !== null ||
    !contentType.includes("json")
  ) {
    throw new VerificationChallengeError(`HTTP ${resp.status}`);
  }
  throw new SubmissionError((await resp.json()) as ValidationProblem);
}
