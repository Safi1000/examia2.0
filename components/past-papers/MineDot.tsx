"use client";

import { useMySubjects } from "@/lib/my-subjects";

/** A small gold dot beside the code of a subject this visitor keeps. Nothing moves when it arrives. */
export function MineDot({ code }: { code: string }) {
  const { codes } = useMySubjects();
  if (!codes.includes(code)) return null;
  return (
    <span className="absolute left-full top-1/2 ml-2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-gold">
      <span className="sr-only">, one of your subjects</span>
    </span>
  );
}
