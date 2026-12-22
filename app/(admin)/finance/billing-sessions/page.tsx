"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Halaman lama sudah digantikan oleh menu Buat Tagihan
// dan Approval Session.
export default function LegacyBillingSessionsPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/finance/billing");
  }, [router]);
  return null;
}
