import type { serviceClient } from "@/lib/push-server";

/**
 * Small JSON files in the private "teacher" bucket: question marks
 * (/api/admin/mark-data) and each student's fix loop (lib/fix-server.ts).
 * Read and written only on the server with its own key.
 */
type Sb = ReturnType<typeof serviceClient>;
const BUCKET = "teacher";
export const storageReady = () => !!(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL);

let bucketReady = false;
export async function ensureBucket(sb: Sb) {
  if (bucketReady) return;
  const { data } = await sb.storage.getBucket(BUCKET);
  if (!data) await sb.storage.createBucket(BUCKET, { public: false });
  bucketReady = true;
}

/** Null only when the file really isn't there. Any other trouble throws, so a bad read is never saved over good work. */
export async function read<T>(sb: Sb, path: string): Promise<T | null> {
  const data = await readPdf(sb, path);
  return data ? (JSON.parse(await data.text()) as T) : null;
}
/** The same, for a file kept as it is (a homework's mark scheme). */
export async function readPdf(sb: Sb, path: string): Promise<Blob | null> {
  const { data, error } = await sb.storage.from(BUCKET).download(path, { cacheNonce: crypto.randomUUID() }); // never an older kept copy
  if (data) return data;
  const e = error as { message?: string; status?: number; originalError?: unknown } | null;
  const res = e?.originalError instanceof Response ? e.originalError : null;
  // Storage answers a missing file with 400 or 404 and says so in the body; a 400 for any other reason is trouble.
  const why = `${e?.message ?? ""} ${res && !res.bodyUsed ? await res.text().catch(() => "") : ""}`;
  if ((e?.status ?? res?.status) === 404 || /not.?found|"404"/i.test(why)) return null;
  throw new Error(why.trim() || "read failed");
}
export async function write(sb: Sb, path: string, body: unknown) {
  const { error } = await sb.storage.from(BUCKET).upload(path, new Blob([JSON.stringify(body)], { type: "application/json" }), { contentType: "application/json", cacheControl: "0", upsert: true });
  if (error) throw new Error(error.message);
}

export async function writePdf(sb: Sb, path: string, body: ArrayBuffer | Blob) {
  const { error } = await sb.storage.from(BUCKET).upload(path, body, { contentType: "application/pdf", cacheControl: "0", upsert: true });
  if (error) throw new Error(error.message);
}
/** False when there is nothing to copy. */
export async function copyPdf(sb: Sb, from: string, to: string): Promise<boolean> {
  const file = await readPdf(sb, from);
  if (file) await writePdf(sb, to, file);
  return !!file;
}

/** Changes to one file go one at a time, so two quick saves never overwrite each other. */
const queues = new Map<string, Promise<unknown>>();
export function serial<T>(key: string, job: () => Promise<T>): Promise<T> {
  const next = (queues.get(key) ?? Promise.resolve()).then(job, job);
  const tail = next.catch(() => {}).then(() => void (queues.get(key) === tail && queues.delete(key)));
  queues.set(key, tail);
  return next;
}

/** All of these files, a few at a time. */
export async function many<T>(sb: Sb, dir: string, ids: string[]): Promise<Record<string, T | null>> {
  const out: Record<string, T | null> = {};
  let at = 0;
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (at < ids.length) {
      const id = ids[at++];
      await queues.get(`${dir}/${id}`);
      out[id] = await read<T>(sb, `${dir}/${id}.json`);
    }
  }));
  return out;
}

/** The names of the files in a folder, without the ending. */
export const names = (sb: Sb, dir: string) => listed(sb, dir, ".json");
export const pdfNames = (sb: Sb, dir: string) => listed(sb, dir, ".pdf");
async function listed(sb: Sb, dir: string, end: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from(BUCKET).list(dir, { limit: 1000, offset });
    if (error) throw new Error(error.message);
    out.push(...(data ?? []).filter((f) => f.name.endsWith(end)).map((f) => f.name.slice(0, -end.length)));
    if ((data ?? []).length < 1000) return out;
  }
}
