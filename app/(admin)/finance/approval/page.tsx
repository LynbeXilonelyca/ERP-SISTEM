"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { InvoiceDetailModal } from "@/components/InvoiceDetailModal";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useData } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import {
  BadgeCheck,
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Landmark,
  Wallet,
} from "lucide-react";
import type { CollectionSession, PaymentMethod } from "@/types";

const METHOD_LABEL: Record<PaymentMethod, string> = {
  TRANSFER: "Transfer",
  CASH: "Cash",
  GIRO: "Giro",
};

const METHOD_VARIANT: Record<PaymentMethod, "info" | "success" | "warning"> = {
  TRANSFER: "info",
  CASH: "success",
  GIRO: "warning",
};

export default function FinanceApprovalPage() {
  const { collection_sessions, invoices, setDB, notify, addAudit } = useData();
  const { user } = useAuth();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [invoiceDetailId, setInvoiceDetailId] = useState<string | null>(null);

  const created = useMemo(
    () =>
      [...collection_sessions].sort(
        (a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)
      ),
    [collection_sessions]
  );
  const pending = created.filter((s) => s.status === "CLOSED");
  const openSessions = created.filter((s) => s.status === "OPEN");
  const approved = created.filter((s) => s.status === "APPROVED");
  const detail = detailId ? collection_sessions.find((s) => s.id === detailId) ?? null : null;

  const approve = (session: CollectionSession) => {
    if (session.status !== "CLOSED") return;
    const now = new Date().toISOString();
    const by = user?.name ?? "Finance";
    setDB((db) => ({
      ...db,
      collection_sessions: db.collection_sessions.map((s) =>
        s.id === session.id
          ? { ...s, status: "APPROVED" as const, approved_by: by, approved_at: now }
          : s
      ),
    }));
    addAudit({
      user_name: by,
      user_role: user?.role ?? "FINANCE",
      action: "APPROVE",
      module: "COLLECTION_SESSION",
      record_id: session.session_code,
      old_value: "CLOSED",
      new_value: "APPROVED",
      ip_address: "local",
      device: "Web",
    });
    notify({
      title: "Session Disetujui",
      message: `${session.session_code} disetujui.`,
      type: "SUCCESS",
    });
    if (detailId === session.id) setDetailId(null);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Approval"
        breadcrumbs={[
          { label: "Home", href: "/dashboard" },
          { label: "Finance" },
          { label: "Approval" },
        ]}
      />

      <div className="rounded-2xl border border-brand-yellow/50 bg-brand-yellow/10 px-4 py-3 text-xs text-brand-gray-dark flex items-start gap-2">
        <ClipboardCheck className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <p>
          Approval di sini untuk session yang sudah dibuat di menu <strong>Session</strong>.
          Tutup session dulu, lalu tekan <strong>Approve</strong>.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card py-3">
          <p className="text-2xl font-bold text-orange-600">{pending.length}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Menunggu Approval</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-brand-black">{openSessions.length}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Session Masih Terbuka</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-green-600">{approved.length}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Sudah Disetujui</p>
        </div>
        <div className="card py-3 bg-brand-yellow/10">
          <p className="text-2xl font-bold text-brand-black">
            {formatCurrency(pending.reduce((a, s) => a + s.total_received, 0))}
          </p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Nilai Menunggu Approval</p>
        </div>
      </div>

      <SessionGroup
        title="Menunggu Persetujuan"
        empty="Tidak ada session yang menunggu approval. Tutup session di menu Session terlebih dahulu."
        sessions={pending}
        onView={setDetailId}
        onApprove={approve}
      />

      <SessionGroup
        title="Session Masih Terbuka"
        empty="Tidak ada session yang masih terbuka."
        sessions={openSessions}
        onView={setDetailId}
      />

      <SessionGroup
        title="Sudah Disetujui"
        empty="Belum ada session yang disetujui."
        sessions={approved}
        onView={setDetailId}
      />

      <Modal
        open={!!detail}
        onClose={() => setDetailId(null)}
        title={detail ? `${detail.session_code} · ${formatDate(detail.date)}` : "Detail Session"}
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDetailId(null)}>
              Tutup
            </Button>
            {detail?.status === "CLOSED" && (
              <Button icon={<CheckCircle2 className="w-4 h-4" />} onClick={() => approve(detail)}>
                Approve
              </Button>
            )}
          </>
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-brand-black text-white p-5">
              <p className="text-[10px] uppercase tracking-wider text-white/60">Total Uang Diterima</p>
              <p className="text-3xl font-bold mt-1">{formatCurrency(detail.total_received)}</p>
              <p className="text-[11px] text-white/60 mt-1">
                {detail.entries.length} penerimaan · {detail.status === "OPEN" ? "Terbuka" : detail.status === "CLOSED" ? "Menunggu Approval" : "Disetujui"}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-blue-100 bg-blue-50 p-3">
                <p className="text-[10px] font-bold uppercase text-blue-600">Transfer</p>
                <p className="text-base font-bold text-blue-700 mt-1">{formatCurrency(detail.total_transfer)}</p>
              </div>
              <div className="rounded-xl border border-green-100 bg-green-50 p-3">
                <p className="text-[10px] font-bold uppercase text-green-600">Cash</p>
                <p className="text-base font-bold text-green-700 mt-1">{formatCurrency(detail.total_cash)}</p>
              </div>
              <div className="rounded-xl border border-orange-100 bg-orange-50 p-3">
                <p className="text-[10px] font-bold uppercase text-orange-600">Giro</p>
                <p className="text-base font-bold text-orange-700 mt-1">{formatCurrency(detail.total_giro)}</p>
              </div>
            </div>
            <div className="rounded-xl border border-brand-gray-border divide-y divide-brand-gray-border overflow-hidden">
              {detail.entries.map((e) => (
                <button
                  key={e.id}
                  onClick={() => setInvoiceDetailId(e.invoice_id)}
                  className="w-full px-3 py-2.5 flex items-center gap-3 text-left hover:bg-brand-bg"
                >
                  <Badge variant={METHOD_VARIANT[e.method]}>{METHOD_LABEL[e.method]}</Badge>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-brand-black truncate">{e.customer_name}</p>
                    <p className="text-[10px] text-brand-gray-light">{e.invoice_number}</p>
                  </div>
                  <p className="text-xs font-bold text-brand-black">{formatCurrency(e.amount)}</p>
                </button>
              ))}
              {detail.entries.length === 0 && (
                <p className="p-6 text-xs text-brand-gray-light text-center">Belum ada penerimaan di session ini.</p>
              )}
            </div>
            <p className="text-[10px] text-brand-gray-light">
              Dibuat oleh {detail.created_by} · {formatDate(detail.created_at)}
              {detail.approved_at ? ` · disetujui ${formatDate(detail.approved_at)} oleh ${detail.approved_by}` : ""}
            </p>
          </div>
        )}
      </Modal>

      <InvoiceDetailModal
        invoice={invoiceDetailId ? invoices.find((i) => i.id === invoiceDetailId) ?? null : null}
        onClose={() => setInvoiceDetailId(null)}
      />
    </div>
  );
}

function SessionGroup({
  title,
  empty,
  sessions,
  onView,
  onApprove,
}: {
  title: string;
  empty: string;
  sessions: CollectionSession[];
  onView: (id: string) => void;
  onApprove?: (session: CollectionSession) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="section-title">{title}</p>
      {sessions.length === 0 && <div className="card text-sm text-brand-gray-light">{empty}</div>}
      {sessions.map((session) => (
        <div key={session.id} className="card p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold text-brand-black">{session.session_code}</p>
                <Badge variant={session.status === "APPROVED" ? "success" : session.status === "CLOSED" ? "warning" : "info"}>
                  {session.status === "APPROVED" ? "Disetujui" : session.status === "CLOSED" ? "Menunggu Approval" : "Terbuka"}
                </Badge>
              </div>
              <p className="text-xs text-brand-gray-mid mt-0.5">
                {formatDate(session.date)} · {session.entries.length} penerimaan
                {session.sales_name ? ` · ${session.sales_name}` : ""}
              </p>
              <p className="text-[10px] text-brand-gray-light mt-0.5">
                Dibuat oleh {session.created_by}
                {session.approved_at ? ` · disetujui ${formatDate(session.approved_at)}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="secondary" icon={<Eye className="w-3.5 h-3.5" />} onClick={() => onView(session.id)}>
                Lihat
              </Button>
              {onApprove && session.status === "CLOSED" && (
                <Button size="sm" icon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => onApprove(session)}>
                  Approve
                </Button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Amount label="Diterima" value={session.total_received} icon={<Wallet className="w-3 h-3" />} />
            <Amount label="Transfer" value={session.total_transfer} icon={<Landmark className="w-3 h-3" />} />
            <Amount label="Cash" value={session.total_cash} icon={<Banknote className="w-3 h-3" />} />
            <Amount label="Giro" value={session.total_giro} icon={<BadgeCheck className="w-3 h-3" />} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Amount({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div>
      <p className="text-[9px] text-brand-gray-light uppercase flex items-center gap-1">
        {icon}
        {label}
      </p>
      <p className="text-xs font-bold text-brand-black">{formatCurrency(value)}</p>
    </div>
  );
}
