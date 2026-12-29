import type { Metadata } from "next";
import { ReportScreen } from "./screen";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <div className="wrap pt-10"><ReportScreen id={(await params).id} /></div>; }
