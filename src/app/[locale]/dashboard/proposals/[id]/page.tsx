import { ProposalEditor } from "@/features/proposal/editor";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <ProposalEditor id={(await params).id} />; }
