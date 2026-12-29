import Link from "next/link";

export interface LinkGroup {
  title: string;
  links: Array<{ href: string; label: string }>;
}

/** Every other link for the page, folded away. Closed, but always in the page. */
export function MoreOnThis({ groups, label = "More on this topic" }: { groups: LinkGroup[]; label?: string }) {
  const shown = groups.filter((g) => g.links.length > 0);
  if (!shown.length) return null;
  return (
    <details className="group mt-6">
      <summary className="inline-flex min-h-12 cursor-pointer list-none items-center gap-2 text-base font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold [&::-webkit-details-marker]:hidden">
        {label}
        <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-faint transition-transform duration-200 group-open:rotate-180">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </summary>
      <div className="space-y-8 pb-2 pt-4">
        {shown.map((g) => (
          <nav key={g.title} aria-label={g.title}>
            <p className="text-sm font-semibold text-faint">{g.title}</p>
            <ul className="mt-1">
              {g.links.map((l) => (
                <li key={l.href}>
                  <Link
                    prefetch={false}
                    href={l.href}
                    className="inline-flex min-h-11 items-center py-2 text-base font-semibold leading-snug text-body underline decoration-transparent underline-offset-4 transition-colors duration-200 hover:text-ink hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </details>
  );
}
