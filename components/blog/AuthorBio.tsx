import Image from "next/image";
import Link from "next/link";
import { ClassLine } from "@/components/blog/ArticleCta";
import { Signature } from "@/components/spell/signature";
import type { LevelName, SubjectName } from "@/lib/landing";

/**
 * After the article: who wrote it, with my signature writing itself in gold, and one line that
 * links to the classes for this article's subject and level. Small on purpose: the article is the point.
 */
export function AuthorBio({ subject, level }: { subject: SubjectName; level: LevelName }) {
  return (
    <section data-reveal aria-labelledby="author-h" className="mt-16 flex items-start gap-4">
      <div className="relative mt-1 h-14 w-14 shrink-0 overflow-hidden rounded-full bg-card-raised">
        <Image src="/hamza.jpg" alt="" fill sizes="56px" className="object-cover object-top" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-faint">Written by</p>
        <h2 id="author-h" className="text-lg font-bold text-ink">
          <Link href="/about" className="-my-3 inline-block py-3 underline decoration-transparent underline-offset-4 hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
            Hamza Sadakat
          </Link>
        </h2>
        <ClassLine subject={subject} level={level} />
      </div>
      <Signature className="mt-2 hidden h-10 w-auto shrink-0 sm:block" />
    </section>
  );
}
