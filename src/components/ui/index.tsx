import type { ComponentProps, ReactNode } from "react";

export function Field({ id, label, hint, error, children, optional }: { id: string; label: string; hint?: string; error?: string; optional?: string; children: (a: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode }) {
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}{optional && <span className="font-normal text-muted"> ({optional})</span>}</label>
      {hint && <p id={`${id}-hint`} className="mb-1 text-sm text-muted">{hint}</p>}
      {children({ id, "aria-describedby": described, "aria-invalid": error ? true : undefined })}
      {error && <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}
export function Alert({ tone = "error", children, ...rest }: { tone?: "error" | "notice" | "ok"; children: ReactNode } & ComponentProps<"div">) {
  const c = { error: "border-danger bg-danger-tint text-danger", notice: "border-warn bg-warn-tint text-ink", ok: "border-action bg-tint text-ink" }[tone];
  return <div role={tone === "error" ? "alert" : "status"} className={`rounded-card border px-4 py-3 ${c}`} {...rest}>{children}</div>;
}
export const PageTitle = ({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) => (
  <div className="flex flex-wrap items-end justify-between gap-4 pb-8 pt-10 md:pt-14">
    <div><h1 className="text-3xl md:text-4xl">{title}</h1>{lead && <p className="mt-3 max-w-2xl text-lg text-muted">{lead}</p>}</div>{children}
  </div>
);
