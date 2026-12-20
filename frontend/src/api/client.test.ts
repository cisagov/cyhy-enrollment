import { afterEach, describe, expect, it, vi } from "vitest";

import {
  SubmissionError,
  submitEnrollment,
  VerificationChallengeError,
} from "./client";

function fakeResponse(
  status: number,
  body: string,
  headers: Record<string, string>,
) {
  return new Response(body, { status, headers });
}

const SUBMISSION = {} as Parameters<typeof submitEnrollment>[0];

describe("submitEnrollment", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the receipt on success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        fakeResponse(201, '{"referenceNumber":"CYHY-2026-00001"}', {
          "content-type": "application/json",
        }),
      ),
    );
    const receipt = await submitEnrollment(SUBMISSION);
    expect(receipt.referenceNumber).toBe("CYHY-2026-00001");
  });

  it("throws SubmissionError with the problem for problem+json", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        fakeResponse(400, '{"title":"Validation failed","errors":[]}', {
          "content-type": "application/problem+json",
        }),
      ),
    );
    await expect(submitEnrollment(SUBMISSION)).rejects.toThrowError(
      SubmissionError,
    );
  });

  it("recognizes a WAF challenge by its header", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        fakeResponse(405, "<!DOCTYPE html><html>captcha</html>", {
          "content-type": "text/html; charset=UTF-8",
          "x-amzn-waf-action": "captcha",
        }),
      ),
    );
    await expect(submitEnrollment(SUBMISSION)).rejects.toThrowError(
      VerificationChallengeError,
    );
  });

  it("treats any non-JSON failure body as a challenge, not a parse crash", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        fakeResponse(405, "<!DOCTYPE html><html>interstitial</html>", {
          "content-type": "text/html; charset=UTF-8",
        }),
      ),
    );
    await expect(submitEnrollment(SUBMISSION)).rejects.toThrowError(
      VerificationChallengeError,
    );
  });
});
