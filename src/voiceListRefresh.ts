import { addEventListener, removeEventListener } from "@decky/api";
import { useEffect, useRef } from "react";

// Plus: the server and channel lists loaded who is in each voice channel once,
// when the view opened, so after leaving a call you still showed up in the
// channel until the view was reopened. Reload when our own call changes (twice:
// Discord's voice states settle a moment after the switch) and every few
// seconds while the view is open, for other people joining and leaving.
export const VOICE_LIST_REFRESH_MS = 8000;
export const VOICE_LIST_SETTLE_MS = [700, 2500];

export function useVoiceListRefresh(refresh: () => void) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    let lastVc: string | null | undefined;
    const pending: ReturnType<typeof setTimeout>[] = [];
    const onState = (st: any) => {
      const vc: string | null = st?.vc?.channel_id ?? null;
      if (lastVc === undefined) { lastVc = vc; return; }
      if (vc === lastVc) return;
      lastVc = vc;
      while (pending.length) clearTimeout(pending.pop()!);
      for (const ms of VOICE_LIST_SETTLE_MS) pending.push(setTimeout(() => latest.current(), ms));
    };
    addEventListener("state", onState);
    const tick = setInterval(() => latest.current(), VOICE_LIST_REFRESH_MS);
    return () => {
      removeEventListener("state", onState);
      clearInterval(tick);
      while (pending.length) clearTimeout(pending.pop()!);
    };
  }, []);
}
