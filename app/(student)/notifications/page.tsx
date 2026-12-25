"use client";

import { useRouter } from "next/navigation";
import { StudentAlerts } from "@/components/notifications/StudentAlerts";

export default function StudentNotificationsPage() {
  const router = useRouter();
  return <StudentAlerts go={(href) => router.push(href)} />;
}
