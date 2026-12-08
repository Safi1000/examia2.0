import { VideoReviewCard } from "@/components/landing/Sections";
import { Section } from "@/components/study/StudyBits";
import { VIDEO_REVIEWS } from "@/lib/reviews";

/** Two video reviews (the homepage's), one O Level and one A Level, shown by the trial box. */
export function CityReviews() {
  const pick = (levels: string[]) => VIDEO_REVIEWS.find((r) => r.kind === "video" && r.src && levels.includes(r.meta));
  const videos = [pick(["O Level", "IGCSE"]), pick(["A Level", "AS Level", "A2 Level"])].filter((r) => !!r);
  if (!videos.length) return null;
  return (
    <Section title="What my students say">
      <ul className="grid grid-cols-2 gap-4 sm:max-w-[560px]">
        {videos.map((r) => (
          <li key={r.src} className="flex">
            <VideoReviewCard r={r} tile="aspect-[9/16]" />
          </li>
        ))}
      </ul>
    </Section>
  );
}
