"use client";

import { useRouter } from "next/navigation";
import { NotificationsView } from "@/components/notifications/NotificationsView";
import { NeedRows, useTeacherNeeds } from "@/components/notifications/TeacherNeeds";

/** What is waiting now on top (the same lines as the bell), then everything that has happened. */
export default function AdminNotificationsPage() {
  const router = useRouter();
  const needs = useTeacherNeeds();
  return (
    <>
      {needs.length > 0 && (
        <section aria-labelledby="needs-title" className="mx-auto max-w-3xl px-5 pt-6 sm:px-6 sm:pt-8">
          <h2 id="needs-title" className="mb-3 text-title font-bold tracking-[-0.025em] text-ink sm:text-title-lg">{needs.length === 1 ? "1 needs you" : `${needs.length} need you`}</h2>
          <div className="surface overflow-hidden rounded-card">
            <NeedRows needs={needs} onOpen={(href) => router.push(href)} />
          </div>
        </section>
      )}
      <NotificationsView />
    </>
  );
}
