"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, LayoutDashboard } from "lucide-react";
import { useAuth } from "@/lib/auth";

export default function SalesAppLayout({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, initialized, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!initialized) return;
    if (!isAuthenticated) {
      router.replace("/login");
      return;
    }
    if (
      user &&
      user.role !== "SALES" &&
      user.role !== "SALES_ADMIN" &&
      user.role !== "SUPER_ADMIN"
    ) {
      router.replace("/");
    }
  }, [initialized, isAuthenticated, user, router]);

  if (!initialized || !isAuthenticated || !user) {
    return (
      <div className="min-h-screen bg-brand-bg flex items-center justify-center">
        <div className="flex items-center gap-2 text-brand-gray-mid">
          <div className="w-5 h-5 border-2 border-brand-yellow border-t-transparent rounded-full animate-spin" />
          Memuat...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-bg">
      <header className="sticky top-0 z-40 bg-white border-b border-brand-gray-border">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-3">
          <img src="/logo.png" alt="Logo" className="w-8 h-8 rounded-lg object-contain" />
          <div>
            <p className="text-sm font-bold text-brand-black leading-tight">Panel Sales</p>
            <p className="text-[10px] text-brand-gray-light leading-tight">{user.name}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {user.role !== "SALES" && (
              <Link
                href="/"
                className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-brand-gray-mid hover:text-brand-black px-3 py-2 rounded-xl hover:bg-brand-bg transition-colors"
              >
                <LayoutDashboard className="w-3.5 h-3.5" /> Admin
              </Link>
            )}
            <button
              onClick={logout}
              className="flex items-center gap-1.5 text-xs font-semibold text-brand-gray-mid hover:text-red-500 px-3 py-2 rounded-xl hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto p-4">{children}</main>
    </div>
  );
}
