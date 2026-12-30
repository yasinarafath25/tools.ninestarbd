"use client";
import { createContext, type ReactNode, useContext, useMemo } from "react";
interface Site { worker: boolean; main: string | null }
const Context = createContext<Site>({ worker: true, main: null });
/** `worker`: a print and scan server stands behind this site. `main`: the website these pages are shown in. */
export function FeatureProvider({ worker, main, children }: Site & { children: ReactNode }) { const v = useMemo(() => ({ worker, main }), [worker, main]); return <Context value={v}>{children}</Context>; }
export const useWorker = () => useContext(Context).worker;
export const useMainSite = () => useContext(Context).main;
