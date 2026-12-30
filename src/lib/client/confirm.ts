"use client";
let parent: string | null = null;
export const setParent = (origin: string) => { parent = origin; };
/** Browsers block confirm() inside a frame from another address, so the main website asks on our behalf. */
export function askConfirm(text: string): Promise<boolean> {
  if (window.top === window.self || !parent) return Promise.resolve(window.confirm(text));
  const id = crypto.randomUUID(), origin = parent;
  return new Promise((done) => {
    const hear = (e: MessageEvent) => { const d = e.data as { type?: string; id?: string; ok?: boolean }; if (e.source !== window.parent || e.origin !== origin || d?.type !== "nst:answer" || d.id !== id) return; window.removeEventListener("message", hear); done(d.ok === true); };
    window.addEventListener("message", hear); window.parent.postMessage({ type: "nst:confirm", id, text }, origin);
  });
}
