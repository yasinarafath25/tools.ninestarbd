import type { Currency, ProposalContent, ProposalTotals } from "@contracts";
export interface ClientView { id: string; name: string; company: string; email: string | null }
export interface ShareView { id: string; expiresAt: string; revokedAt: string | null; accepted: { name: string; acceptedAt: string } | null }
export interface RevisionView { id: string; revisionNo: number; currency: Currency; content: ProposalContent; totals: ProposalTotals; publishedAt: string; shares: ShareView[] }
export interface DraftView { id: string; revisionNo: number; currency: Currency; content: ProposalContent; totals: ProposalTotals; lockVersion: number; imports: { id: string; kind: string; title: string; createdAt: string }[] }
export interface ProposalView { id: string; title: string; status: "draft" | "published" | "accepted"; client: ClientView; lockVersion: number; draft: DraftView | null; revisions: RevisionView[] }
export interface SharedView { title: string; client: { name: string; company: string }; revisionNo: number; currency: Currency; content: ProposalContent; totals: ProposalTotals; publishedAt: string; expiresAt: string; expired: boolean; accepted: { name: string; acceptedAt: string } | null }
