import { articleSlugs, getArticle } from "@/lib/blog";
import { SHARE_SIZE, SHARE_TYPE, shareImage } from "@/lib/share-image";

export const alt = "Hamza Teaches article";
export const size = SHARE_SIZE;
export const contentType = SHARE_TYPE;

export function generateStaticParams() {
  return articleSlugs().map((slug) => ({ slug }));
}

/** Per-article share image: subject and level, then the title. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const a = await getArticle((await params).slug);
  return shareImage({
    label: a ? `${a.subject}: ${a.level}` : undefined,
    title: a?.title ?? "The Exam Room",
  });
}
