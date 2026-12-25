/**
 * Checks when the closing alert goes out and what it says (lib/last-start.ts,
 * testClosesCopy). Run from site/:
 *   JITI_ALIAS="{\"@/\":\"$PWD/\"}" npx jiti ./scripts/check-closing-alert.ts < /dev/null
 */
import { alertAt, sittingEnds, startTimes, type Sitting } from "@/lib/last-start";
import { testClosesCopy } from "@/lib/notify-copy";

const T = (d: string) => `2026-12-${d}:00+05:00`;
const say = (ms: number | null) => (ms === null ? "none" : new Date(ms + 5 * 3_600_000).toISOString().slice(8, 16).replace("T", " "));
const t = (id: string, opens: string, closes: string, minutes = 50): Sitting => ({ id, opensAt: T(opens), closesAt: T(closes), minutes });
let bad = 0;
const is = (name: string, got: string, want: string) => {
  if (got !== want) bad++;
  console.log(got === want ? "ok  " : "BAD ", name, "|", got, got === want ? "" : `(wanted ${want})`);
};
/** "ids start/alert", one per group. */
const plan = (...tests: Sitting[]) => startTimes(tests).map((g) => `${g.ids.join("+")} ${say(g.at)}/${say(alertAt(g))}`).join("; ");

is("closes 7:30 pm, 40 and 10", plan(t("a", "10T15:30", "10T19:30")), "a 10 18:40/10 17:40");
is("two closing together", plan(t("a", "10T15:30", "10T19:30"), t("b", "10T15:30", "10T19:30")), "a+b 10 17:50/10 16:50");
is("closing half an hour apart", plan(t("a", "10T15:00", "10T19:00"), t("b", "10T15:00", "10T19:30")), "a+b 10 17:50/10 16:50");
is("closing a day apart", plan(t("a", "10T15:30", "10T19:30"), t("b", "10T15:30", "11T19:30")), "a 10 18:40/10 17:40; b 11 18:40/11 17:40");
is("two that cannot both fit", plan(t("a", "10T18:00", "10T19:05"), t("b", "10T18:00", "10T19:05")), "a 10 18:15/none; b 10 18:15/none");
is("65 minute window", plan(t("a", "10T18:00", "10T19:05")), "a 10 18:15/none");
is("two hour window", plan(t("a", "10T18:00", "10T20:00")), "a 10 19:10/10 18:30");
is("closes at midnight", plan(t("a", "10T08:00", "11T00:00")), "a 10 23:10/10 21:30");
is("closes 11:40 pm, alert would be 9:50", plan(t("a", "10T08:00", "10T23:40")), "a 10 22:50/10 21:50");
is("closes 9 am", plan(t("a", "09T18:00", "10T09:00")), "a 10 08:10/09 21:30");
is("closes 9:30 am", plan(t("a", "09T18:00", "10T09:30")), "a 10 08:40/10 08:00");
is("opened overnight, closes 9 am", plan(t("a", "10T00:00", "10T09:00")), "a 10 08:10/10 00:30");
is("each start in a group", JSON.stringify(Object.values(startTimes([t("a", "10T15:30", "10T19:30"), t("b", "10T15:30", "10T19:30")])[0].starts).map(say).sort()), '["10 17:50","10 18:40"]');
// The two deadlines of one sitting: a late start loses writing time, never the upload time.
const ends = (start: string, closes: string, durationMinutes: number, uploadMinutes: number, photos = true) => {
  const e = sittingEnds({ startedMs: +new Date(T(start)), closesMs: +new Date(T(closes)), durationMinutes, uploadMinutes, photos });
  return `${say(e.writeEnd)} / ${say(e.uploadEnd)}`;
};
is("started in good time", ends("10T18:00", "10T20:30", 45, 10), "10 18:45 / 10 18:55");
is("started late, 40 minutes left", ends("10T19:50", "10T20:30", 45, 10), "10 20:20 / 10 20:30");
is("started late, no photos", ends("10T19:50", "10T20:30", 45, 10, false), "10 20:30 / none");
is("no upload time set", ends("10T19:50", "10T20:30", 45, 0), "10 20:30 / none");
is("exactly enough time", ends("10T19:35", "10T20:30", 45, 10), "10 20:20 / 10 20:30");
is("ten minutes left: all upload", ends("10T20:20", "10T20:30", 45, 10), "10 20:20 / 10 20:30");
console.log();
for (const c of [
  testClosesCopy(["Demand and supply"], "6:40 PM", "7:30 PM", { write: 40, upload: 10 }),
  testClosesCopy(["Demand and supply"], "8:10 AM", "9:00 AM", { write: 40, upload: 0 }, true),
  testClosesCopy(["A", "B"], "5:50 PM", "7:30 PM", { write: 40, upload: 10 }),
  testClosesCopy([""], "5:50 PM", "7:30 PM", { write: 40, upload: 10 }),
]) {
  console.log(`${c.title}\n   ${c.body}`);
  if (/[–—]|undefined|NaN/.test(c.title + c.body)) bad++;
}
if (bad) {
  console.error(`${bad} wrong`);
  process.exit(1);
}
