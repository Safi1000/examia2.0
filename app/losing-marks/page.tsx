import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { MarksCheck } from "@/components/past-papers/MarksCheck";
import { absolute, breadcrumbLd } from "@/lib/seo";

const path = "/losing-marks";
const title = "Where am I losing marks? Free past paper check";
const description =
  "Ten real Cambridge past paper multiple choice questions for Accounting or Economics, marked straight away. See the two topics costing you the most. No sign up.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: path },
  openGraph: { title, description, url: path, type: "website", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

export default function LosingMarksPage() {
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Where am I losing marks?", path }])} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: "Where am I losing marks?",
          description,
          url: absolute(path),
          applicationCategory: "EducationalApplication",
          operatingSystem: "Any",
          isAccessibleForFree: true,
        }}
      />
      <div className="mx-auto max-w-2xl px-5 pb-24 pt-14 md:pb-32 md:pt-20">
        <h1 className="text-balance text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">Where am I losing marks?</h1>
        <p className="mt-4 max-w-[46ch] text-lg leading-relaxed text-muted-foreground">
          Ten real past paper questions. Five minutes. You&apos;ll see the two topics costing you the most.
        </p>
        <div className="mt-12">
          <MarksCheck />
        </div>
      </div>
    </MarketingShell>
  );
}
