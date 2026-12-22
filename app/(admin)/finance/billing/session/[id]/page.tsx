"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Badge, PaymentStatusBadge } from "@/components/ui/Badge";
import { InvoiceDetailModal } from "@/components/InvoiceDetailModal";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useData } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { groupByStore, sessionSummary } from "@/lib/billingSession";
import { invoiceBill } from "@/lib/invoiceStage";
import {
  ArrowLeft,
  CheckCircle2,
  CircleDollarSign,
  Landmark,
  Package,
  RotateCcw,
  Store,
  Wallet,
} from "lucide-react";

const statusInfo = {
  DRAFT: { label: "Draft", variant: "gray" as const },
  ONGOING: { label: "Berlangsung", variant: "warning" as const },
  COMPLETED: { label: "Menunggu Approval", variant: "info" as const },
  APPROVED: { label: "Disetujui", variant: "success" as const },
  UNKNOWN: { label: "Tidak Dikenal", variant: "gray" as const },
};

function monthLabel(period: string): string {
  if (!period || period === "ALL") return "Semua Bulan";
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
    new Date(`${period}-01T00:00:00`)
  );
}

export default function BillingSessionDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params.id ?? "");
  const { invoices, payments, billing_sessions, setDB, notify, addAudit } = useData();
  const { user } = useAuth();
  const [detailInvoiceId, setDetailInvoiceId] = useState<string | null>(null);

  const session = useMemo(
    () => billing_sessions.find((s) => s.id === id) ?? null,
    [billing_sessions, id]
  );

  const summary = useMemo(
    () => (session ? sessionSummary(session, invoices, payments) : null),
    [session, invoices, payments]
  );

  const stores = useMemo(
    () => (summary ? groupByStore(summary.invoices, payments) : []),
    [summary, payments]
  );

  const detailInvoice = detailInvoiceId
    ? invoices.find((i) => i.id === detailInvoiceId) ?? null
    : null;

  if (!session || !summary) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Session Tidak Ditemukan"
          breadcrumbs={[
            { label: "Home", href: "/dashboard" },
            { label: "Finance" },
            { label: "Buat Tagihan", href: "/finance/billing" },
            { label: "Session" },
          ]}
        />
        <div className="card text-sm text-brand-gray-mid">
          Session penagihan tidak ditemukan atau sudah dihapus.
          <div className="mt-3">
            <Button
              variant="secondary"
              icon={<ArrowLeft className="w-4 h-4" />}
              onClick={() => router.push("/finance/billing")}
            >
              Kembali
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const st = statusInfo[session.status] ?? statusInfo.UNKNOWN;
  const isDraft = session.status === "DRAFT" || session.status === "ONGOING";

  // Kembali dari draft membatalkan session. Invoice tidak pernah dikunci,
  // jadi langsung tampil lagi di Buat Tagihan.
  const handleBack = () => {
    if (isDraft) {
      setDB((db) => ({
        ...db,
        billing_sessions: db.billing_sessions.filter((s) => s.id !== session.id),
        invoices: db.invoices.map((i) =>
          i.billing_session_id === session.id ? { ...i, billing_session_id: undefined } : i
        ),
      }));
      addAudit({
        user_name: user?.name ?? "Finance",
        user_role: user?.role ?? "FINANCE",
        action: "DELETE",
        module: "BILLING_SESSION",
        record_id: session.session_code,
        old_value: "DRAFT",
        new_value: "",
        ip_address: "local",
        device: "Web",
      });
      notify({
        title: "Draft Dibatalkan",
        message: `${session.session_code} dibatalkan. Invoice kembali ke Buat Tagihan.`,
        type: "INFO",
      });
    }
    router.push("/finance/billing");
  };

  const completeSession = () => {
    const now = new Date().toISOString();
    const ids = new Set(session.invoice_ids);
    setDB((db) => ({
      ...db,
      billing_sessions: db.billing_sessions.map((s) =>
        s.id === session.id
          ? { ...s, status: "COMPLETED" as const, completed_at: now }
          : s
      ),
      // Di sinilah invoice benar-benar masuk Session Penagihan.
      invoices: db.invoices.map((i) =>
        ids.has(i.id) ? { ...i, billing_session_id: session.id, updated_at: now } : i
      ),
    }));
    addAudit({
      user_name: user?.name ?? "Finance",
      user_role: user?.role ?? "FINANCE",
      action: "UPDATE",
      module: "BILLING_SESSION",
      record_id: session.session_code,
      old_value: session.status,
      new_value: "COMPLETED",
      ip_address: "local",
      device: "Web",
    });
    notify({
      title: "Session Selesai",
      message: `${session.session_code} dipindahkan ke Approval Session. Invoice terkunci ke session ini.`,
      type: "SUCCESS",
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={session.session_code}
        breadcrumbs={[
          { label: "Home", href: "/dashboard" },
          { label: "Finance" },
          { label: "Buat Tagihan", href: "/finance/billing" },
          { label: "Session" },
        ]}
        actions={
          <>
            <Button
              variant="secondary"
              icon={<ArrowLeft className="w-4 h-4" />}
              onClick={handleBack}
            >
              Kembali
            </Button>
            {isDraft && (
              <Button
                icon={<CheckCircle2 className="w-4 h-4" />}
                onClick={completeSession}
              >
                Selesaikan Session
              </Button>
            )}
          </>
        }
      />

      {isDraft && (
        <div className="rounded-2xl border border-brand-yellow/50 bg-brand-yellow/10 px-4 py-3 text-xs text-brand-gray-dark flex items-start gap-2">
          <Package className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <p>
            Ini masih <strong>draft</strong>. Invoice belum terkunci dan tetap tampil di{" "}
            <strong>Buat Tagihan</strong>. Tekan <strong>Selesaikan Session</strong> untuk
            menyimpan session, atau <strong>Kembali</strong> untuk membatalkan draft ini.
          </p>
        </div>
      )}

      <div className="rounded-2xl bg-brand-black text-white p-5">
        <div className="flex flex-col md:flex-row md:items-end gap-5">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <p className="text-[10px] uppercase tracking-wider text-white/60">Session Penagihan</p>
              <Badge variant={st.variant}>{st.label}</Badge>
            </div>
            <p className="text-3xl font-bold mt-1">{formatCurrency(summary.totalBill)}</p>
            <p className="text-[11px] text-white/60 mt-1">
              {session.sales_name} · {monthLabel(session.period)} · {session.day_label} ·{" "}
              {summary.totalInvoices} invoice
            </p>
            <div className="mt-3 h-2 rounded-full bg-white/15 overflow-hidden max-w-md">
              <div
                className="h-full bg-brand-yellow"
                style={{ width: `${summary.percentage}%` }}
              />
            </div>
            <p className="text-[10px] text-white/60 mt-1">
              Pelunasan {summary.percentage}% · Dibuat {formatDate(session.created_at)}
              {session.completed_at ? ` · Selesai ${formatDate(session.completed_at)}` : ""}
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-right">
            <div>
              <p className="text-[10px] uppercase text-white/60">Total Invoice</p>
              <p className="text-sm font-bold">{formatCurrency(summary.totalAmount)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-white/60">Total Retur</p>
              <p className="text-sm font-bold text-brand-yellow">
                {formatCurrency(summary.totalReturn)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-white/60">Sudah Tertagih</p>
              <p className="text-sm font-bold text-green-300">
                {formatCurrency(summary.totalPaid)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="card py-3">
          <p className="text-2xl font-bold text-brand-black">{summary.totalInvoices}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Jumlah Invoice</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-brand-black">{formatCurrency(summary.totalBill)}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Total Tagihan</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-green-600">{formatCurrency(summary.totalPaid)}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Sudah Tertagih</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-red-500">
            {formatCurrency(summary.totalOutstanding)}
          </p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Belum Tertagih</p>
        </div>
        <div className="card py-3 bg-brand-yellow/10">
          <p className="text-2xl font-bold text-brand-black">{summary.percentage}%</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Pelunasan</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="card py-3 flex items-center gap-3">
          <span className="p-2 rounded-xl bg-green-50 text-green-600">
            <Wallet className="w-4 h-4" />
          </span>
          <div>
            <p className="text-[10px] uppercase text-brand-gray-light">Cash</p>
            <p className="text-sm font-bold text-brand-black">{formatCurrency(summary.cash)}</p>
          </div>
        </div>
        <div className="card py-3 flex items-center gap-3">
          <span className="p-2 rounded-xl bg-blue-50 text-blue-600">
            <Landmark className="w-4 h-4" />
          </span>
          <div>
            <p className="text-[10px] uppercase text-brand-gray-light">Transfer</p>
            <p className="text-sm font-bold text-brand-black">
              {formatCurrency(summary.transfer)}
            </p>
          </div>
        </div>
        <div className="card py-3 flex items-center gap-3">
          <span className="p-2 rounded-xl bg-orange-50 text-orange-600">
            <CircleDollarSign className="w-4 h-4" />
          </span>
          <div>
            <p className="text-[10px] uppercase text-brand-gray-light">Giro</p>
            <p className="text-sm font-bold text-brand-black">{formatCurrency(summary.giro)}</p>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <p className="section-title">Tagihan per Toko</p>
        {stores.length === 0 && (
          <div className="card text-sm text-brand-gray-light">
            Session ini belum memiliki invoice.
          </div>
        )}
        {stores.map((store) => (
          <div key={store.key} className="card p-0 overflow-hidden">
            <div className="p-4 border-b border-brand-gray-border flex flex-wrap items-center gap-3">
              <span className="p-2 rounded-xl bg-brand-yellow/20 text-brand-black">
                <Store className="w-4 h-4" />
              </span>
              <div className="flex-1 min-w-[160px]">
                <p className="text-sm font-bold text-brand-black">{store.store_name}</p>
                <p className="text-[11px] text-brand-gray-light">
                  Sales {store.sales_name} · {store.invoices.length} invoice
                </p>
              </div>
              <div className="grid grid-cols-3 gap-4 text-right">
                <div>
                  <p className="text-[10px] uppercase text-brand-gray-light">Invoice</p>
                  <p className="text-xs font-bold text-brand-black">
                    {formatCurrency(store.totalAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-brand-gray-light">Retur</p>
                  <p className="text-xs font-bold text-orange-600">
                    {store.totalReturn > 0 ? `-${formatCurrency(store.totalReturn)}` : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-brand-gray-light">Tagihan</p>
                  <p className="text-xs font-bold text-brand-black">
                    {formatCurrency(store.totalBill)}
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead>
                  <tr className="bg-brand-bg border-b border-brand-gray-border">
                    <th className="table-head text-left py-2 px-4">Invoice</th>
                    <th className="table-head text-left py-2 px-4">Jatuh Tempo</th>
                    <th className="table-head text-right py-2 px-4">Total</th>
                    <th className="table-head text-right py-2 px-4">Retur</th>
                    <th className="table-head text-right py-2 px-4">Tagihan</th>
                    <th className="table-head text-right py-2 px-4">Status</th>
                    <th className="table-head py-2 px-4" />
                  </tr>
                </thead>
                <tbody>
                  {store.invoices.map((inv) => (
                    <tr key={inv.id} className="border-b border-brand-gray-border last:border-0">
                      <td className="table-cell px-4">
                        <p className="text-xs font-bold text-brand-black">{inv.invoice_number}</p>
                        <p className="text-[10px] text-brand-gray-light">
                          {formatDate(inv.created_at)}
                        </p>
                      </td>
                      <td className="table-cell px-4 text-xs">
                        {inv.due_date ? formatDate(inv.due_date) : "—"}
                      </td>
                      <td className="table-cell px-4 text-right text-xs">
                        {formatCurrency(inv.total)}
                      </td>
                      <td className="table-cell px-4 text-right text-xs text-orange-600">
                        {(inv.return_amount || 0) > 0
                          ? `-${formatCurrency(inv.return_amount || 0)}`
                          : "—"}
                      </td>
                      <td className="table-cell px-4 text-right text-xs font-bold text-brand-black">
                        {formatCurrency(invoiceBill(inv))}
                      </td>
                      <td className="table-cell px-4 text-right">
                        <PaymentStatusBadge status={inv.payment_status} />
                      </td>
                      <td className="table-cell px-4 text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setDetailInvoiceId(inv.id)}
                        >
                          Lihat
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-brand-gray-border bg-brand-bg flex flex-wrap items-center gap-3">
              <Package className="w-3.5 h-3.5 text-brand-gray-mid" />
              <p className="text-[11px] font-bold uppercase tracking-wide text-brand-gray-mid">
                Metode Pembayaran Aktual
              </p>
              {store.hasPayment ? (
                store.breakdown.map((b) => (
                  <Badge key={b.label} variant="info">
                    {b.label} {formatCurrency(b.amount)}
                  </Badge>
                ))
              ) : (
                <span className="text-[11px] text-brand-gray-light">
                  Belum ada informasi pembayaran.
                </span>
              )}
              <div className="ml-auto flex items-center gap-3 text-[11px]">
                <span className="text-brand-gray-mid">
                  Tertagih{" "}
                  <strong className="text-green-600">{formatCurrency(store.totalPaid)}</strong>
                </span>
                <span className="text-brand-gray-mid">
                  Sisa{" "}
                  <strong className="text-red-500">
                    {formatCurrency(store.totalOutstanding)}
                  </strong>
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {summary.totalReturn > 0 && (
        <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-xs text-orange-700 flex items-center gap-2">
          <RotateCcw className="w-4 h-4" />
          Total retur pada session ini {formatCurrency(summary.totalReturn)}. Retur sudah
          mengurangi total tagihan.
        </div>
      )}

      <InvoiceDetailModal
        invoice={detailInvoice}
        onClose={() => setDetailInvoiceId(null)}
      />
    </div>
  );
}
