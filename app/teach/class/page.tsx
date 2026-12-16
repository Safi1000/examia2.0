import type { Metadata } from "next";
import { ClassWindow } from "@/components/board/ClassWindow";

/** On the laptop: the class window, opened from the board's Class window button. Present it in Meet. */
export const metadata: Metadata = {
  title: "Class board",
  robots: { index: false, follow: false },
};

export default function TeachClassPage() {
  return <ClassWindow />;
}
