// Asks the live recordings relay the five things that must hold (no real video, no real Google pass): npx tsx scripts/check-relay-live.ts
import { REC_RELAY, sealTicket } from "../lib/recording-ticket";

(async () => {
  const H = { Origin: "https://www.hamzateaches.com", Range: "bytes=0-", "User-Agent": "Chrome/130 Safari/537" };
  const t = await sealTicket({ f: "FILE_id-1234567", t: "not-a-real-pass", x: Date.now() + 60_000 });
  const over = await sealTicket({ f: "FILE_id-1234567", t: "x", x: 1 });
  let bad = 0;
  const ask = async (name: string, path: string, want: number, headers: Record<string, string> = H) => {
    const { status } = await fetch(REC_RELAY + path, { headers });
    if (status !== want) bad++;
    console.log(status === want ? "ok  " : "BAD ", name, status);
  };
  await ask("up", "/ok", 200);
  await ask("ticket opens, Google turns down the false pass", `/v/${t}`, 410);
  await ask("another site is refused", `/v/${t}`, 403, { ...H, Origin: "https://evil.test" });
  await ask("a changed ticket is refused", `/v/${t.slice(0, -4)}AAAA`, 403);
  await ask("an old ticket is over", `/v/${over}`, 410);
  process.exit(bad ? 1 : 0);
})();
