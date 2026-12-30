import * as C from "@contracts";
import { z, type ZodType } from "zod";

type Auth = "none" | "optional" | "user" | "staff" | "admin";
interface Op { summary: string; auth: Auth; body?: ZodType; ok?: number; idempotent?: true }
const locale = z.strictObject({ locale: C.LocaleSchema }), any = (summary: string, auth: Auth, ok = 200): Op => ({ summary, auth, ok });
/** One entry per implemented endpoint. A test compares this list, its methods and access levels with the route files. */
export const OPERATIONS: Record<string, Partial<Record<"get" | "post" | "patch" | "delete", Op>>> = {
  "/auth/sign-up": { post: { summary: "Create an account", auth: "none", body: C.Credentials, ok: 201 } }, "/auth/sign-in": { post: { summary: "Sign in", auth: "none", body: C.Credentials } }, "/auth/sign-out": { post: any("Sign out", "none") },
  "/me": { get: any("Current account", "optional"), patch: { summary: "Update profile", auth: "user", body: C.ProfilePatch }, delete: { summary: "Delete account and all its data", auth: "user", body: C.DeleteAccount } },
  "/audits": { post: { summary: "Start a website audit", auth: "optional", body: C.AuditRequest, ok: 202, idempotent: true } }, "/competitors": { post: { summary: "Start a comparison", auth: "optional", body: C.CompetitorRequest, ok: 202, idempotent: true } },
  "/jobs/{id}": { get: any("Job state", "optional") }, "/jobs/{id}/cancel": { post: any("Cancel a job", "optional") },
  "/business-assessments": { post: { summary: "Create a business report", auth: "optional", body: C.BusinessRequest, ok: 201, idempotent: true } }, "/estimates": { post: { summary: "Create an estimate", auth: "optional", body: C.EstimateRequest, ok: 201, idempotent: true } }, "/pricing": { get: any("Published pricing options", "none") },
  "/reports": { get: any("Report history", "user") }, "/reports/{id}": { get: any("Read a report", "optional"), delete: any("Delete a report", "optional") }, "/reports/{id}/claim": { post: any("Move an anonymous report into the account", "user") }, "/reports/{id}/pdf": { post: { summary: "PDF link or print job", auth: "optional", body: locale, idempotent: true } }, "/files/{id}": { get: any("Download with a signed link", "none") },
  "/clients": { get: any("List clients", "user"), post: { summary: "Add a client", auth: "user", body: C.ClientInput, ok: 201, idempotent: true } }, "/clients/{id}": { patch: { summary: "Edit a client", auth: "user", body: C.ClientInput }, delete: any("Delete a client", "user") },
  "/proposal-templates": { get: any("Published templates", "user") }, "/proposals": { get: any("List proposals", "user"), post: { summary: "Create a proposal", auth: "user", body: C.ProposalCreate, ok: 201, idempotent: true } }, "/proposals/{id}": { get: any("Read a proposal", "user"), patch: { summary: "Edit the draft", auth: "user", body: C.ProposalPatch }, delete: any("Delete a proposal", "user") },
  "/proposals/{id}/import": { post: { summary: "Copy an owned report into the draft", auth: "user", body: C.ImportRequest.extend({ locale: C.LocaleSchema.default("en") }) } }, "/proposals/{id}/publish": { post: { summary: "Publish the draft", auth: "user", body: z.strictObject({ lockVersion: z.number().int().min(1) }) } },
  "/revisions/{id}/pdf": { post: { summary: "PDF link or print job", auth: "user", body: locale, idempotent: true } }, "/revisions/{id}/share": { post: { summary: "Create a share link", auth: "user", body: C.ShareRequest, ok: 201 } }, "/shares/{id}": { delete: any("Revoke a share link", "user") },
  "/shared/{token}": { get: any("Read a shared proposal", "none") }, "/shared/{token}/accept": { post: { summary: "Acknowledge acceptance", auth: "none", body: C.AcceptRequest } }, "/leads": { post: { summary: "Request a consultation", auth: "optional", body: C.LeadRequest, ok: 201, idempotent: true } },
  "/admin/leads": { get: any("List leads", "staff") }, "/admin/leads/export": { get: any("Export leads as CSV", "admin") }, "/admin/leads/{id}": { patch: { summary: "Change stage or assignment", auth: "staff", body: C.LeadPatch } }, "/admin/leads/{id}/notes": { get: any("Lead notes", "staff"), post: { summary: "Add a note", auth: "staff", body: C.NoteRequest, ok: 201 } }, "/admin/leads/{id}/report": { get: any("Report the person attached", "staff") },
  "/admin/config/{kind}": { get: any("List versions", "admin"), post: { summary: "Create a draft", auth: "admin", body: C.ConfigCreate, ok: 201 } }, "/admin/config/{kind}/{id}": { patch: { summary: "Edit a draft", auth: "admin", body: C.ConfigPatch }, delete: any("Delete a draft", "admin") }, "/admin/config/{kind}/{id}/publish": { post: { summary: "Publish a draft", auth: "admin", body: C.ConfigPublish } }, "/admin/config/{kind}/{id}/archive": { post: any("Take a version offline", "admin") },
  "/admin/settings": { get: any("Site controls", "admin"), patch: { summary: "Change site controls", auth: "admin", body: C.SettingsPatch } },
  "/admin/fx": { get: any("Exchange rates", "admin"), post: { summary: "Add an exchange rate", auth: "admin", body: C.FxCreate, ok: 201 } }, "/admin/jobs": { get: any("Job health", "staff") }, "/admin/metrics": { get: any("Aggregate usage", "admin") }, "/admin/staff": { get: any("Active staff", "admin") }, "/admin/audit": { get: any("Recent staff actions", "admin") },
};
export function openApi() {
  const schema = (s: ZodType) => { const { $schema: _s, ...rest } = z.toJSONSchema(s, { io: "input", unrepresentable: "any" }) as Record<string, unknown>; return rest; };
  const error = { description: "Error", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } };
  return {
    openapi: "3.1.0", info: { title: "NST Business Intelligence Toolkit API", version: "1.0.0" }, servers: [{ url: "/api/v1" }],
    paths: Object.fromEntries(Object.entries(OPERATIONS).map(([path, ops]) => [path, Object.fromEntries(Object.entries(ops).map(([m, o]) => [m, {
      summary: o.summary, "x-access": o.auth, security: o.auth === "none" ? [] : o.auth === "optional" ? [{ session: [] }, { reportToken: [] }, {}] : [{ session: [] }],
      parameters: [...[...path.matchAll(/\{(\w+)\}/g)].map((x) => ({ name: x[1], in: "path", required: true, schema: { type: "string", ...(x[1] === "id" ? { format: "uuid" } : {}) } })), ...(o.idempotent ? [{ name: "Idempotency-Key", in: "header", required: true, schema: { type: "string", format: "uuid" } }] : [])],
      ...(o.body ? { requestBody: { required: true, content: { "application/json": { schema: schema(o.body) } } } } : {}), responses: { [String(o.ok ?? 200)]: { description: "Success: {data, requestId}, or a file for downloads" }, "4XX": error, "5XX": error },
    }]))])),
    components: { securitySchemes: { session: { type: "apiKey", in: "cookie", name: "nst_at" }, reportToken: { type: "apiKey", in: "header", name: "X-Report-Token" } }, schemas: { Error: { type: "object", required: ["error", "requestId"], properties: { requestId: { type: "string" }, error: { type: "object", required: ["code", "message"], properties: { code: { type: "string" }, message: { type: "string" }, fieldErrors: { type: "object", additionalProperties: { type: "string" } }, retryAt: { type: "string", format: "date-time" } } } } } } },
  };
}
