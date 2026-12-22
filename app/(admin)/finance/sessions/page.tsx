"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LegacySessionsPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/finance/approval-session");
  }, [router]);
  return null;
}
