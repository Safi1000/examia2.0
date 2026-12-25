"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ChapterView } from "@/components/student/ChapterView";

/** /notes/chapter?b=<book key>&c=<chapter number>: everything on one chapter. Opened from Notes and the topic tracker. */
export default function ChapterPage() {
  return (
    <Suspense fallback={null}>
      <Chapter />
    </Suspense>
  );
}

function Chapter() {
  const params = useSearchParams();
  const book = params.get("b") ?? "";
  const num = params.get("c") ?? "";
  return <ChapterView key={`${book}|${num}`} bookKey={book} num={num} />;
}
