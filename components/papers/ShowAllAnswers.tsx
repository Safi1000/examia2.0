"use client";

import { useState } from "react";

/** Opens or closes every worked answer inside the element with id `target`. */
export function ShowAllAnswers({ target }: { target: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        const next = !open;
        document.getElementById(target)?.querySelectorAll("details").forEach((d) => (d.open = next));
        setOpen(next);
      }}
      className="inline-flex min-h-12 items-center justify-center rounded-full bg-gold px-6 text-base font-semibold text-band-b transition-colors duration-150 hover:bg-gold-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
    >
      {open ? "Hide the worked answers" : "Show the worked answers"}
    </button>
  );
}
