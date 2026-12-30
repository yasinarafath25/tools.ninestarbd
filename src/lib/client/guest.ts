"use client";
import { api } from "./api";
export interface Me { user: { id: string } | null; role: "admin" | "support" | null; displayName: string }
let pending: Promise<void> | undefined;
/** Makes sure this browser has its private space. Callers at the same moment share one request. */
export const ensureGuest = () => (pending ??= api<Me>("/me").then(async (m) => { if (!m.user) await api("/auth/guest", { method: "POST" }); }).finally(() => { pending = undefined; }));
