"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { setParent } from "@/lib/client/confirm";
import { toMain } from "@/lib/main-site";

/** Tells the main website which page is open and how tall it is. Talks only to the listed origins. */
export function EmbedBridge({ main, parents }: { main: string | null; parents: string[] }) {
  const path = usePathname(), origin = useRef<string | null>(null), now = useRef(path);
  useEffect(() => { now.current = path; if (origin.current) window.parent.postMessage({ type: "nst:path", path }, origin.current); }, [path]);
  useEffect(() => {
    if (window.top === window.self) {
      // Opened directly: the home page is only a doorstep. A confirmation link from an email carries its token in the fragment, which goes no further.
      if (main && /^\/(en|bn)\/?$/.test(location.pathname)) { const confirmed = location.hash.includes("access_token"); history.replaceState(null, "", location.pathname); location.replace(toMain(main, location.pathname) + (confirmed ? "/sign-in" : "")); }
      return;
    }
    const size = () => origin.current && window.parent.postMessage({ type: "nst:height", height: Math.ceil(document.body.getBoundingClientRect().height) }, origin.current);
    const watch = new ResizeObserver(size);
    const hear = (e: MessageEvent) => {
      if (e.source !== window.parent || !parents.includes(e.origin) || (e.data as { type?: string })?.type !== "nst:hello") return;
      const first = !origin.current; origin.current = e.origin; setParent(e.origin); document.documentElement.dataset.embed = "ready";
      window.parent.postMessage({ type: "nst:path", path: now.current }, e.origin); size(); if (first) watch.observe(document.body);
    };
    window.addEventListener("message", hear);
    return () => { window.removeEventListener("message", hear); watch.disconnect(); };
  }, [main, parents]);
  return null;
}
