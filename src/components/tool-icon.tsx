import type { ToolKey } from "@/lib/tools";
const P: Record<ToolKey, string> = {
  website: "M4 6h24v18H4zM4 11h24M8 8.5h.01M11 8.5h.01M9 19l4-4 3 3 6-5",
  business: "M6 27V13h6v14M13 27V6h6v21M20 27V17h6v10M4 27h24",
  calculator: "M7 4h18v24H7zM11 9h10M11 15h2M16 15h.01M20 15h1M11 19h2M16 19h.01M20 19h1M11 23h2M16 23h5",
  competitor: "M16 5v22M10 27h12M6 10h20M6 10l-3 8h6zM26 10l-3 8h6z",
  proposal: "M8 4h12l5 5v19H8zM20 4v5h5M12 14h9M12 18h9M12 23l2 1.5 3-3",
};
/** A raised, jewel-colored tile. Each tool keeps its own color everywhere. */
export const ToolGem = ({ tool }: { tool: ToolKey }) => (
  <span className={`gem gem-${tool}`} aria-hidden="true"><svg viewBox="0 0 32 32" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={P[tool]} /></svg></span>
);
