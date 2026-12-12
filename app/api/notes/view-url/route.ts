import { type NextRequest, NextResponse } from "next/server";
import { cleanAccess } from "@/lib/staff-areas";
import { createClient } from "@supabase/supabase-js";
import { cloudinaryDirectUrl, signViewUrl } from "@/lib/signed-view";
import { isHidden } from "@/lib/notes-library";

/**
 * Mints a short-lived view link for one note.
 *
 * The caller's Supabase JWT is used for the lookup, so row-level security
 * decides whether they may see that note — a student who was never assigned it
 * gets nothing back, and nobody ever handles the raw Cloudinary URL.
 */
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization");
  const token = auth?.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.json({ error: "server misconfigured" }, { status: 500 });

  const body = (await req.json().catch(() => null)) as { noteId?: unknown } | null;
  const noteId = typeof body?.noteId === "string" ? body.noteId : "";
  if (!noteId) return NextResponse.json({ error: "noteId required" }, { status: 400 });
  // Note ids are always this shape; anything else can't be a note.
  if (!/^[0-9a-f-]{36}$/i.test(noteId)) return NextResponse.json({ error: "not found" }, { status: 404 });

  const sb = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Row-level security decides whether they may see the note; the raw file
  // link lives in an admin-only table and comes back only through
  // note_file_url(), which repeats that check. The sign-in check and the two
  // lookups go out together: one wait instead of two.
  const [{ data: user }, { data: note, error }, link] = await Promise.all([
    sb.auth.getUser(),
    sb.from("notes").select("*").eq("id", noteId).single(),
    sb.rpc("note_file_url", { p_note_id: noteId }),
  ]);
  if (!user.user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // Until migration 20261020010000 is applied the link is still on the notes row.
  const fileUrl = link.error?.code === "PGRST202" ? (note?.file_url as string | null) : link.data;
  if (error || !note || !fileUrl) return NextResponse.json({ error: "not found" }, { status: 404 });
  // A note Hamza hid is still assigned (row-level security lets it through),
  // so only an admin may open it, the same rule as /api/notes/search.
  const meta = user.user.app_metadata as { role?: string; staff?: string; access?: unknown } | undefined;
  const admin = meta?.role === "admin";
  // A staff member reads notes only when Hamza switched that part on for them.
  if (admin && meta?.staff === "ta" && !cleanAccess(meta.access).includes("notes")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!admin && isHidden(String(note.file_type ?? ""))) return NextResponse.json({ error: "not found" }, { status: 404 });

  // A student's PDF is read by our own reader, which sends the sign-in with the
  // file request, so the link is tied to them. Other files (Word and
  // PowerPoint through Microsoft's viewer, images) are fetched by something
  // that can't send it, so they keep the plain short-lived link.
  const fileType = String(note.file_type ?? "");
  const owner = !admin && fileType.toLowerCase().includes("pdf") ? user.user.id : undefined;

  return NextResponse.json(
    {
      url: signViewUrl(fileUrl as string, (note.file_name as string) ?? "note", owner),
      // PDFs and pictures come straight from Cloudinary, so they don't use up
      // Vercel's monthly transfer. `url` stays as the fallback (and for older app versions).
      // Word and PowerPoint stay on `url`: Microsoft's viewer needs a link it can name the file from.
      ...(/pdf|^image\//i.test(fileType) ? { direct: cloudinaryDirectUrl(fileUrl as string) ?? undefined } : {}),
      fileType: note.file_type ?? "application/octet-stream",
      fileName: (note.file_name as string) ?? "",
    },
    // The link inside is a short-lived key to the file: never stored anywhere on the way.
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
