"use client";
/** The admin token of the company website. Its admin panel hands it over; it lives in memory only and is sent only to staff endpoints. */
let token: string | null = null, settle: (() => void) | null = null, waiting: Promise<void> | null = null;
export const setOwner = (t: string | null) => { token = t; settle?.(); };
export const ownerToken = () => token;
/** Inside a frame the token arrives a moment after the page. Elsewhere there is nothing to wait for. */
export function ownerKnown(): Promise<void> {
  if (token || window.top === window.self) return Promise.resolve();
  return (waiting ??= new Promise((r) => { settle = r; setTimeout(r, 6000); }));
}
