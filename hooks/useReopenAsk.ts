"use client";

import { useCallback } from "react";
import { useAuth } from "@/lib/auth-context";
import { useDatabase, useStore } from "@/lib/data/store";
import { studentById } from "@/lib/data/selectors";
import { reopenAsk } from "@/lib/reopen-ask";

/** Leaves "asked for a test again" under Hamza's bell when the WhatsApp ask is tapped. Once per test in a visit. */
export function useReopenAsk() {
  const store = useStore();
  const db = useDatabase();
  const id = useAuth().session?.studentId;
  return useCallback(
    (test: { id: string; title: string }) => {
      const me = id ? studentById(db, id) : null;
      if (!me) return;
      const key = `ht-asked-${test.id}`;
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
      } catch {}
      store.logActivity(reopenAsk(test, me));
    },
    [store, db, id],
  );
}
