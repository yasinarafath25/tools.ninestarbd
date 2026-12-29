import type { ZodError } from "zod";

export type ErrorCode =
  | "VALIDATION" | "UNSAFE_URL" | "UNAUTHENTICATED" | "INVALID_CREDENTIALS" | "FORBIDDEN" | "BAD_ORIGIN" | "NOT_FOUND"
  | "CONFLICT" | "IDEMPOTENCY_MISMATCH" | "STALE_VERSION" | "CURRENCY_MISMATCH" | "EMAIL_TAKEN" | "IN_USE" | "PROPOSAL_EXPIRED" | "REVISION_INVALID"
  | "RATE_LIMITED" | "PAYLOAD_TOO_LARGE" | "RATES_UNAVAILABLE" | "FX_UNAVAILABLE" | "RULES_UNAVAILABLE" | "UNAVAILABLE" | "NOT_OPEN" | "INTERNAL";
const STATUS: Record<ErrorCode, number> = {
  VALIDATION: 400, UNSAFE_URL: 400, UNAUTHENTICATED: 401, INVALID_CREDENTIALS: 401, FORBIDDEN: 403, BAD_ORIGIN: 403, NOT_FOUND: 404,
  CONFLICT: 409, IDEMPOTENCY_MISMATCH: 409, STALE_VERSION: 409, CURRENCY_MISMATCH: 409, EMAIL_TAKEN: 409, IN_USE: 409, PROPOSAL_EXPIRED: 409, REVISION_INVALID: 409,
  RATE_LIMITED: 429, PAYLOAD_TOO_LARGE: 413, RATES_UNAVAILABLE: 503, FX_UNAVAILABLE: 503, RULES_UNAVAILABLE: 503, UNAVAILABLE: 503, NOT_OPEN: 503, INTERNAL: 500,
};
export class ApiError extends Error {
  readonly status: number;
  constructor(readonly code: ErrorCode, readonly fieldErrors?: Record<string, string>, readonly retryAt?: string) {
    super(code);
    this.status = STATUS[code];
  }
}
export function fromZod(e: ZodError): ApiError {
  const fields: Record<string, string> = {};
  for (const i of e.issues) fields[i.path.join(".") || "_"] ??= i.code;
  return new ApiError("VALIDATION", fields);
}
