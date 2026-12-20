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
  throw new SubmissionError((await resp.json()) as ValidationProblem);
}
