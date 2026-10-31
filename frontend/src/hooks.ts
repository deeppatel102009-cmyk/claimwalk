import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { api } from "@/src/api";
import { useToast } from "@/src/toast";

export function useGame() {
  return useQuery({ queryKey: ["state"], queryFn: () => api("/game/state") });
}

export function useApi<T = any>(key: unknown[], path: string, refetchInterval?: number | false) {
  return useQuery<T>({ queryKey: key, queryFn: () => api<T>(path), refetchInterval });
}

/** Mutation that refreshes all game data on success and toasts errors. */
export function useAct<V = void, R = any>(fn: (v: V) => Promise<R>, onDone?: (r: R, v: V) => void) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation<R, Error, V>({
    mutationFn: fn,
    onSuccess: (r, v) => {
      qc.invalidateQueries();
      onDone?.(r, v);
    },
    onError: (e) => toast.show(e.message, "error"),
  });
}

/** Seconds remaining until `endAt` (server epoch seconds), corrected for clock offset. */
export function useCountdown(endAt?: number | null, serverTime?: number) {
  const [now, setNow] = useState(Date.now());
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (serverTime) setOffset(serverTime - Date.now() / 1000);
  }, [serverTime]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!endAt) return 0;
  return Math.max(0, Math.floor(endAt - (now / 1000 + offset)));
}

export function fmtDuration(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h) return `${h}h ${m}m`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

export const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

export function timeAgo(ts: number) {
  const d = Date.now() / 1000 - ts;
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  return `${Math.floor(d / 86400)}d ago`;
}
