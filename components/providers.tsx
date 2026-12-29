"use client";

import dynamic from "next/dynamic";
import { preconnect } from "react-dom";
import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { isPublicPath } from "@/lib/public-paths";
import { Splash as PortalSplash } from "@/components/Splash";
import { PortalSkeleton } from "@/components/PortalSkeleton";
import { doorSide, useDoorUp } from "@/lib/sign-in-door";

/**
 * Client root. Public pages render straight into the server HTML with nothing
 * else around them. Portal pages depend on localStorage (mock store + session),
 * so they show a splash until hydration to keep server and client markup
 * identical, then load the portal tree (auth, data store, toasts) as its own
 * chunk: the public pages never download Supabase or the store. The sign in form
 * does not wait for any of that: it is in the server's page (SignInGate).
 */
/** True only after hydration. No setState-in-effect; the server snapshot is false. */
const subscribeNoop = () => () => {};
function useHydrated(): boolean {
  return useSyncExternalStore(subscribeNoop, () => true, () => false);
}

// The same loading screen the portal shows next (logo and gold line), so the
// hand-over does not read as a flash between two different screens.
function Splash() {
  return (
    <div className="bg-paper">
      <PortalSplash />
    </div>
  );
}

/**
 * What shows while the portal itself is still arriving: the outline of the
 * page being opened, so nothing jumps when it fills in. Signing in and a test
 * opening keep the splash (there is no page behind them yet).
 */
function PortalWait() {
  const pathname = usePathname() ?? "";
  // The sign in form is up: it is the page.
  const up = useDoorUp(doorSide(pathname));
  if (up) return null;
  return <div data-door-wait={up === null ? "" : undefined}>{waitFor(pathname)}</div>;
}

function waitFor(pathname: string) {
  if (pathname.startsWith("/login") || pathname.startsWith("/test/")) return <Splash />;
  return (
    <div className="bg-paper">
      <PortalSkeleton side={pathname.startsWith("/admin") ? "admin" : "student"} />
    </div>
  );
}

const loadPortal = () => import("@/components/PortalProviders");
const PortalProviders = dynamic(loadPortal, { ssr: false, loading: PortalWait });
// Its own small file, so the public pages never download it.
const SignInGate = dynamic(() => import("@/components/auth/SignInGate"));

/** Starts downloading the portal early (e.g. when a visitor reaches for Login). */
export function preloadPortal() {
  void loadPortal();
}

/**
 * True on the page for an address that does not exist (app/not-found.tsx), which is a public page.
 * It is built once, under this name, for every such address, so the browser cannot tell from the
 * address: the mark below is in the page the server sent, and it counts until they move on.
 */
const NOT_FOUND = "/_not-found";
let lostAt: string | undefined;
function isLost(pathname: string | null): boolean {
  if (typeof document === "undefined") return pathname === NOT_FOUND;
  lostAt ??= document.querySelector("[data-lost]") ? window.location.pathname : "";
  return !!pathname && pathname === lostAt;
}

/** Where the portal's data lives. */
const DATA_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;

export function Providers({ children }: { children: React.ReactNode }) {
  const mounted = useHydrated();
  const pathname = usePathname();

  const lost = isLost(pathname);
  if (lost || isPublicPath(pathname)) {
    return (
      <div data-site="public" data-lost={lost ? "" : undefined} className="relative z-10 flex min-h-dvh flex-col">
        <div className="flex-1">{children}</div>
      </div>
    );
  }

  // Said in the page itself, so the line to the data is open by the time the portal asks for it.
  if (DATA_URL) preconnect(DATA_URL, { crossOrigin: "anonymous" });

  // The portal keeps its place when the door goes, so signing in never loads it twice.
  const side = doorSide(pathname ?? "");
  return (
    <>
      {side && <SignInGate key={side} side={side} />}
      {mounted ? <PortalProviders key="portal">{children}</PortalProviders> : <PortalWait key="wait" />}
    </>
  );
}
