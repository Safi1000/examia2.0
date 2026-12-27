"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Splash } from "@/components/Splash";
import { useAuth } from "@/lib/auth-context";

/**
 * The form itself is components/auth/SignInGate.tsx, on screen before this code is. This
 * shows only for someone already signed in (a bookmark, the home screen app, Back):
 * straight in.
 */
export default function StudentLoginPage() {
  const router = useRouter();
  const { session, initializing } = useAuth();
  useEffect(() => {
    if (initializing || !session) return;
    router.replace(session.role === "admin" ? "/admin" : "/dashboard");
  }, [session, initializing, router]);
  return <Splash label="Opening your portal…" tips />;
}
