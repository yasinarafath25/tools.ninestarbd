"use client";
import { useCallback, useEffect, useState } from "react";
import { api, type ApiFailure } from "./api";
import { asFailure } from "./errors";
export function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState<ApiFailure | null>(null);
  const reload = useCallback(async () => { if (path) await api<T>(path).then((d) => { setData(d); setError(null); }, (e) => setError(asFailure(e))); }, [path]);
  useEffect(() => { let on = true; if (path) api<T>(path).then((d) => { if (on) setData(d); }, (e) => { if (on) setError(asFailure(e)); }); return () => { on = false; }; }, [path]);
  return { data, setData, error, setError, reload };
}
