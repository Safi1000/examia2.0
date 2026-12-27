import type { Metadata } from "next";
import { DOOR } from "@/components/auth/door/pictures";

/** The student login is a door, not a page to rank. */
export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* The resting door for this screen's shape, on its way before the scripts are. */}
      {Object.values(DOOR).map((d) => (
        <link key={d.media} rel="preload" as="image" type="image/webp" media={d.media} href={d.rest} fetchPriority="high" />
      ))}
      {children}
    </>
  );
}
