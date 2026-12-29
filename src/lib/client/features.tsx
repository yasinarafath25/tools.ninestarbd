"use client";
import { createContext, type ReactNode, useContext } from "react";
const Worker = createContext(true);
/** Whether this site has a scan and print server behind it. */
export const FeatureProvider = ({ worker, children }: { worker: boolean; children: ReactNode }) => <Worker value={worker}>{children}</Worker>;
export const useWorker = () => useContext(Worker);
