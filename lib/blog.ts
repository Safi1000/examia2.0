/**
 * The blog's index. Every article is one file in content/blog/<slug>.mdx that
 * starts with `export const meta = { ... }` (see ArticleMeta). Adding a file
 * adds the article: list, sitemap and Google data all pick it up at build.
 * Server only (reads the folder).
 */
import fs from "node:fs";
import path from "node:path";
import type { LevelName, SubjectName } from "@/lib/landing";

export type ArticleType = "Topic" | "Exam technique" | "Past paper";

export interface ArticleMeta {
  title: string;
  /** About 155 characters: the Google snippet and the card text. */
  description: string;
  subject: SubjectName;
  level: LevelName;
  /** Syllabus codes, e.g. "IGCSE 0452 · O Level 7707". */
  code: string;
  type: ArticleType;
  /** yyyy-mm-dd. */
  date: string;
  updated?: string;
  /** Optional shorter <title> for Google when `title` is long (aim for 60 characters). */
  seoTitle?: string;
  /**
   * Optional "In short" box under the header: 2 to 4 plain sentences that answer the
   * article's main question. Only facts already stated in the article itself.
   */
  summary?: string[];
}

export interface Article extends ArticleMeta {
  slug: string;
  minutes: number;
}

const DIR = path.join(process.cwd(), "content", "blog");

export function articleSlugs(): string[] {
  if (!fs.existsSync(DIR)) return [];
  return fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".mdx") && !f.startsWith("_"))
    .map((f) => f.replace(/\.mdx$/, ""));
}

/** Reading time from the file's words (code and JSX tags stripped). */
function readMinutes(slug: string): number {
  const text = fs
    .readFileSync(path.join(DIR, `${slug}.mdx`), "utf8")
    .replace(/export const meta[\s\S]*?\n};?\n/, "")
    .replace(/<[^>]+>/g, " ");
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export async function getArticle(slug: string): Promise<Article | null> {
  if (!articleSlugs().includes(slug)) return null;
  const mod = (await import(`@/content/blog/${slug}.mdx`)) as { meta: ArticleMeta };
  return { ...mod.meta, slug, minutes: readMinutes(slug) };
}

/** Newest first. */
export async function allArticles(): Promise<Article[]> {
  const list = await Promise.all(articleSlugs().map(getArticle));
  return list
    .filter((a): a is Article => a !== null)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

/**
 * Three reads for the foot of an article. Articles of one subject and level stand in a ring,
 * oldest first, and each links to the next three, so every article is linked from three others.
 * (Before 13 Dec 2026 the newest three of a subject took every link and 80 of 112 articles got none.)
 * A level with fewer than four articles tops up from the subject's other levels, shared syllabus code first.
 */
export function relatedArticles(a: Article, all: Article[]): Article[] {
  const oldestFirst = (x: Article, y: Article) => (x.date === y.date ? (x.slug < y.slug ? -1 : 1) : x.date < y.date ? -1 : 1);
  const ring = all.filter((o) => o.subject === a.subject && o.level === a.level).sort(oldestFirst);
  const at = ring.findIndex((o) => o.slug === a.slug);
  const picks: Article[] = [];
  for (let k = 1; k <= 3 && at >= 0; k++) {
    const o = ring[(at + k) % ring.length];
    if (o.slug !== a.slug && !picks.includes(o)) picks.push(o);
  }
  if (picks.length < 3) {
    const codesOf = (s: string): string[] => s.match(/\b\d{4}\b/g) ?? [];
    const mine = codesOf(a.code);
    const shares = (o: Article) => (codesOf(o.code).some((c) => mine.includes(c)) ? 1 : 0);
    const others = all
      .filter((o) => o.subject === a.subject && o.slug !== a.slug && !picks.includes(o))
      .sort((x, y) => shares(y) - shares(x) || oldestFirst(y, x));
    picks.push(...others.slice(0, 3 - picks.length));
  }
  return picks;
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}
