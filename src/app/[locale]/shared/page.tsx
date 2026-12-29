import type { Metadata } from "next";
import { SharedProposal } from "@/features/proposal/shared";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function Page() { return <div className="wrap max-w-4xl! pt-10"><SharedProposal /></div>; }
