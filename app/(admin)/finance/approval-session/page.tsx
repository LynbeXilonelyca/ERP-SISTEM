"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useData } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { sessionSummary } from "@/lib/billingSession";
import {
  ArrowRight,
  BadgeCheck,
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  Landmark,
  Wallet,
} from "lucide-react";

function monthLabel(period: string): string {
  if (!period || period === "ALL") return "Semua Bulan";
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
    new Date(`${period}-01T00:00:00`)
  );
}

export default function ApprovalSessionPage() {
  const { billing_sessions, invoices, payments, setDB, notify, addAudit } = useData();
  const { user } = useAuth();
  const router = useRouter();

  const pending = useMemo(
    () =>
      billing_sessions
        .filter((s) => s.status === "COMPLETED")
        .sort((a, b) => (b.completed_at || "").localeCompare(a.completed_at || "")),
    [billing_sessions]
  );

  const approved = useMemo(
    () =>
      billing_sessions
        .filter((s) => s.status === "APPROVED")
        .sort((a, b) => (b.approved_at || "").localeCompare(a.approved_at || "")),
    [billing_sessions]
  );

  const approve = (sessionId: string) => {
    const session = billing_sessions.find((s) => s.id === sessionId);
    if (!session) return;
    const now = new Date().toISOString();
    const by = user?.name ?? "Finance";
    const ids = new Set(session.invoice_ids);
    setDB((db) => ({
      ...db,
      billing_sessions: db.billing_sessions.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              status: "APPROVED" as const,
              approved_at: now,
              approved_by: by,
            }
          : s
      ),
      // Invoice pada session yang disetujui dikirim ke History.
      invoices: db.invoices.map((i) =>
        ids.has(i.id) && !i.sent_at
          ? { ...i, sent_at: now, sent_by: by, updated_at: now }
          : i
      ),
    }));
    addAudit({
      user_name: by,
      user_role: user?.role ?? "FINANCE",
      action: "APPROVE",
      module: "BILLING_SESSION",
      record_id: session.session_code,
      old_value: "COMPLETED",
      new_value: "APPROVED",
      ip_address: "local",
      device: "Web",
    });
    notify({
      title: "Session Disetujui",
      message: `${session.session_code} disetujui. Invoice terkait masuk ke History.`,
      type: "SUCCESS",
    });
  };

  const pendingSummary = pending.map((s) => ({
    session: s,
    summary: sessionSummary(s, invoices, payments),
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Approval Session"
        breadcrumbs={[
          { label: "Home", href: "/dashboard" },
          { label: "Finance" },
          { label: "Approval Session" },
        ]}
      />

      <div className="rounded-2xl border border-brand-yellow/50 bg-brand-yellow/10 px-4 py-3 text-xs text-brand-gray-dark flex items-start gap-2">
        <ClipboardCheck className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <p>
          Session yang sudah diselesaikan Finance muncul di sini. Ringkasan Cash, Giro, Transfer,
          total tagihan, sudah tertagih, belum tertagih, dan persentase pelunasan dihitung otomatis
          dari transaksi. Setelah <strong>Approve</strong>, invoice session masuk ke History.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card py-3">
          <p className="text-2xl font-bold text-orange-600">{pending.length}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Menunggu Approval</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-green-600">{approved.length}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Sudah Disetujui</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-brand-black">
            {formatCurrency(pendingSummary.reduce((a, p) => a + p.summary.totalBill, 0))}
          </p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Nilai Menunggu Approval</p>
        </div>
        <div className="card py-3 bg-brand-yellow/10">
          <p className="text-2xl font-bold text-brand-black">
            {formatCurrency(pendingSummary.reduce((a, p) => a + p.summary.totalPaid, 0))}
          </p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Sudah Tertagih</p>
        </div>
      </div>

      <div className="space-y-3">
        <p className="section-title">Menunggu Persetujuan</p>
        {pendingSummary.length === 0 && (
          <div className="card text-sm text-brand-gray-light">
            Tidak ada session yang menunggu approval. Selesaikan session penagihan terlebih dahulu.
          </div>
        )}

        {pendingSummary.map(({ session, summary }) => (
          <div key={session.id} className="card p-0 overflow-hidden">
            <div className="p-4 border-b border-brand-gray-border flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-brand-black">{session.session_code}</p>
                  <Badge variant="info">Menunggu Approval</Badge>
                </div>
                <p className="text-xs text-brand-gray-mid mt-0.5">
                  {session.sales_name} · {monthLabel(session.period)} · {session.day_label} ·{" "}
                  {summary.totalInvoices} invoice
                </p>
                <p className="text-[10px] text-brand-gray-light mt-0.5">
                  Diselesaikan {session.completed_at ? formatDate(session.completed_at) : "—"} oleh{" "}
                  {session.created_by}
                </p>
              </div>
              <Button
                variant="secondary"
                icon={<ArrowRight className="w-4 h-4" />}
                onClick={() => router.push(`/finance/billing/session/${session.id}`)}
              >
                Lihat Session
              </Button>
              <Button
                icon={<CheckCircle2 className="w-4 h-4" />}
                onClick={() => approve(session.id)}
              >
                Approve
              </Button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4">
              <div className="rounded-xl bg-green-50 px-3 py-2.5">
                <p className="text-[10px] uppercase text-green-700 flex items-center gap-1">
                  <Wallet className="w-3 h-3" /> Cash
                </p>
                <p className="text-sm font-bold text-green-700 mt-0.5">
                  {formatCurrency(summary.cash)}
                </p>
              </div>
              <div className="rounded-xl bg-blue-50 px-3 py-2.5">
                <p className="text-[10px] uppercase text-blue-700 flex items-center gap-1">
                  <Landmark className="w-3 h-3" /> Transfer
                </p>
                <p className="text-sm font-bold text-blue-700 mt-0.5">
                  {formatCurrency(summary.transfer)}
                </p>
              </div>
              <div className="rounded-xl bg-orange-50 px-3 py-2.5">
                <p className="text-[10px] uppercase text-orange-700 flex items-center gap-1">
                  <Banknote className="w-3 h-3" /> Giro
                </p>
                <p className="text-sm font-bold text-orange-700 mt-0.5">
                  {formatCurrency(summary.giro)}
                </p>
              </div>
              <div className="rounded-xl bg-brand-bg px-3 py-2.5">
                <p className="text-[10px] uppercase text-brand-gray-mid">Total Tagihan</p>
                <p className="text-sm font-bold text-brand-black mt-0.5">
                  {formatCurrency(summary.totalBill)}
                </p>
              </div>
            </div>

            <div className="px-4 pb-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                <div>
                  <p className="text-[10px] uppercase text-brand-gray-light">Total Invoice</p>
                  <p className="text-xs font-bold text-brand-black">
                    {formatCurrency(summary.totalAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-brand-gray-light">Total Retur</p>
                  <p className="text-xs font-bold text-orange-600">
                    {formatCurrency(summary.totalReturn)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-brand-gray-light">Sudah Tertagih</p>
                  <p className="text-xs font-bold text-green-600">
                    {formatCurrency(summary.totalPaid)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-brand-gray-light">Belum Tertagih</p>
                  <p className="text-xs font-bold text-red-500">
                    {formatCurrency(summary.totalOutstanding)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-2 rounded-full bg-brand-bg overflow-hidden">
                  <div
                    className="h-full bg-green-500"
                    style={{ width: `${summary.percentage}%` }}
                  />
                </div>
                <p className="text-xs font-bold text-brand-black w-12 text-right">
                  {summary.percentage}%
                </p>
              </div>
              <p className="text-[10px] text-brand-gray-light mt-1">Persentase pelunasan</p>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <p className="section-title">Sudah Disetujui</p>
        {approved.length === 0 && (
          <div className="card text-sm text-brand-gray-light">
            Belum ada session yang disetujui.
          </div>
        )}
        {approved.map((session) => {
          const summary = sessionSummary(session, invoices, payments);
          return (
            <div key={session.id} className="card p-4 flex flex-wrap items-center gap-3">
              <span className="p-2 rounded-xl bg-green-50 text-green-600">
                <BadgeCheck className="w-4 h-4" />
              </span>
              <div className="flex-1 min-w-[180px]">
                <p className="text-sm font-bold text-brand-black">{session.session_code}</p>
                <p className="text-xs text-brand-gray-mid">
                  {session.sales_name} · {monthLabel(session.period)} · {session.day_label}
                </p>
                <p className="text-[10px] text-brand-gray-light">
                  Disetujui {session.approved_at ? formatDate(session.approved_at) : "—"} oleh{" "}
                  {session.approved_by || "—"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-brand-black">
                  {formatCurrency(summary.totalBill)}
                </p>
                <p className="text-[10px] text-brand-gray-light">
                  Tertagih {formatCurrency(summary.totalPaid)} · {summary.percentage}%
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                icon={<ArrowRight className="w-3.5 h-3.5" />}
                onClick={() => router.push(`/finance/billing/session/${session.id}`)}
              >
                Lihat
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
