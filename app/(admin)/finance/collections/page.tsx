"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { InvoiceDetailModal } from "@/components/InvoiceDetailModal";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { useData } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { invoiceBill } from "@/lib/invoiceStage";
import {
  CalendarDays,
  Wallet,
  Banknote,
  Landmark,
  ArrowDownToLine,
  Plus,
  Trash2,
  Lock,
  CheckCircle2,
  History as HistoryIcon,
  FileText,
  CircleDot,
} from "lucide-react";
import type {
  CollectionEntry,
  CollectionSession,
  CollectionSessionStatus,
  Invoice,
  PaymentMethod,
} from "@/types";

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

const STATUS_VARIANT: Record<CollectionSessionStatus, "success" | "warning" | "info"> = {
  OPEN: "warning",
  CLOSED: "info",
  APPROVED: "success",
};

const STATUS_LABEL: Record<CollectionSessionStatus, string> = {
  OPEN: "Terbuka",
  CLOSED: "Ditutup",
  APPROVED: "Disetujui",
};

function totalsOf(entries: CollectionEntry[]) {
  return {
    total_received: entries.reduce((a, e) => a + e.amount, 0),
    total_transfer: entries.filter((e) => e.method === "TRANSFER").reduce((a, e) => a + e.amount, 0),
    total_cash: entries.filter((e) => e.method === "CASH").reduce((a, e) => a + e.amount, 0),
    total_giro: entries.filter((e) => e.method === "GIRO").reduce((a, e) => a + e.amount, 0),
  };
}

export default function CollectionsPage() {
  const {
    collection_sessions,
    collection_reports,
    invoices,
    payments,
    setDB,
    notify,
    addAudit,
    recalcCustomerOutstanding,
  } = useData();
  const { user } = useAuth();

  const today = new Date().toISOString().slice(0, 10);
  const [tab, setTab] = useState<"open" | "history">("open");
  const [date, setDate] = useState(today);
  const [monthFilter, setMonthFilter] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [invoiceDetailId, setInvoiceDetailId] = useState<string | null>(null);
  const [form, setForm] = useState<{
    invoice_id: string;
    amount: string;
    method: PaymentMethod;
    note: string;
    proof: string;
  }>({ invoice_id: "", amount: "", method: "TRANSFER", note: "", proof: "" });

  const paidFor = (invoiceId: string) =>
    payments.filter((p) => p.invoice_id === invoiceId).reduce((a, p) => a + (p.amount || 0), 0);

  const outstandingOf = (inv: Invoice) => Math.max(0, invoiceBill(inv) - paidFor(inv.id));

  const daySessions = useMemo(
    () =>
      collection_sessions
        .filter((s) => s.date === date)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [collection_sessions, date]
  );

  const editing = editingId ? collection_sessions.find((s) => s.id === editingId) ?? null : null;

  const invoiceOptions = useMemo(
    () =>
      invoices
        .filter(
          (i) =>
            !!i.sales_approved_at &&
            (i.invoice_status === "CONFIRMED" || i.invoice_status === "DELIVERED")
        )
        .map((i) => ({ inv: i, outstanding: outstandingOf(i) }))
        .filter((x) => x.outstanding > 0)
        .sort((a, b) => a.inv.invoice_number.localeCompare(b.inv.invoice_number)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [invoices, payments]
  );

  const monthSessions = useMemo(
    () => collection_sessions.filter((s) => s.date.startsWith(today.slice(0, 7))),
    [collection_sessions, today]
  );

  const historyRows = useMemo(
    () =>
      collection_sessions
        .filter((s) => !monthFilter || s.date.startsWith(monthFilter))
        .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)),
    [collection_sessions, monthFilter]
  );

  const openSession = () => {
    const existingOpen = collection_sessions.find((s) => s.date === date && s.status === "OPEN");
    if (existingOpen) {
      setEditingId(existingOpen.id);
      notify({
        title: "Sesi Sudah Terbuka",
        message: `${existingOpen.session_code} untuk ${formatDate(date)} masih terbuka.`,
        type: "INFO",
      });
      return;
    }
    const now = new Date().toISOString();
    const seq =
      collection_sessions
        .map((s) => {
          const m = s.session_code.match(/CS-\d{4}-(\d+)/);
          return m ? Number(m[1]) : 0;
        })
        .reduce((a, b) => Math.max(a, b), 0) + 1;
    const session: CollectionSession = {
      id: `cs${Date.now()}`,
      session_code: `CS-${date.slice(0, 4)}-${String(seq).padStart(3, "0")}`,
      date,
      status: "OPEN",
      entries: [],
      total_received: 0,
      total_transfer: 0,
      total_cash: 0,
      total_giro: 0,
      created_by: user?.name ?? "Finance",
      created_at: now,
    };
    setDB((db) => ({ ...db, collection_sessions: [...db.collection_sessions, session] }));
    setEditingId(session.id);
    addAudit({
      user_name: user?.name ?? "Finance",
      user_role: user?.role ?? "FINANCE",
      action: "OPEN_SESSION",
      module: "COLLECTION_SESSION",
      record_id: session.session_code,
      old_value: "NONE",
      new_value: "OPEN",
      ip_address: "local",
      device: "Web",
    });
    notify({
      title: "Sesi Dibuka",
      message: `${session.session_code} untuk ${formatDate(date)}.`,
      type: "SUCCESS",
    });
  };

  const selectInvoice = (invoiceId: string) => {
    const opt = invoiceOptions.find((x) => x.inv.id === invoiceId);
    setForm((f) => ({
      ...f,
      invoice_id: invoiceId,
      amount: opt ? String(opt.outstanding) : "",
      proof: f.proof,
    }));
  };

  const readProof = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_500_000) {
      notify({ title: "Foto Terlalu Besar", message: "Pakai foto di bawah 1,5 MB.", type: "ERROR" });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, proof: String(reader.result || "") }));
    reader.readAsDataURL(file);
  };

  const addEntry = () => {
    if (!editing || editing.status !== "OPEN") return;
    const inv = invoices.find((i) => i.id === form.invoice_id);
    const amount = Number(form.amount);
    if (!inv || !Number.isFinite(amount) || amount <= 0) return;
    if (form.method === "GIRO" && !form.proof) {
      notify({ title: "Foto Giro", message: "Pembayaran giro wajib unggah foto.", type: "ERROR" });
      return;
    }

    const now = new Date().toISOString();
    const paymentId = `pay${Date.now()}`;
    const entry: CollectionEntry = {
      id: `ce${Date.now()}`,
      invoice_id: inv.id,
      invoice_number: inv.invoice_number,
      customer_name: inv.store_name || inv.customer_name,
      amount,
      method: form.method,
      payment_id: paymentId,
      note: form.note.trim() || undefined,
      proof_url: form.proof || undefined,
      created_at: now,
    };
    const entries = [...editing.entries, entry];
    const t = totalsOf(entries);
    const newPaid = paidFor(inv.id) + amount;
    const payment = {
      id: paymentId,
      invoice_id: inv.id,
      invoice_number: inv.invoice_number,
      customer_name: inv.customer_name,
      amount,
      payment_method: METHOD_LABEL[form.method],
      proof_url: form.proof || undefined,
      created_by: user?.name ?? "Finance",
      created_at: now,
    };

    setDB((db) => ({
      ...db,
      collection_sessions: db.collection_sessions.map((s) =>
        s.id === editing.id ? { ...s, entries, ...t } : s
      ),
      payments: [...db.payments, payment],
      invoices: db.invoices.map((i) =>
        i.id === inv.id
          ? {
              ...i,
              payment_status: (newPaid >= invoiceBill(i) ? "PAID" : "PARTIAL") as Invoice["payment_status"],
              updated_at: now,
            }
          : i
      ),
    }));
    recalcCustomerOutstanding(inv.customer_id);
    addAudit({
      user_name: user?.name ?? "Finance",
      user_role: user?.role ?? "FINANCE",
      action: "ADD_PAYMENT",
      module: "COLLECTION_SESSION",
      record_id: editing.session_code,
      old_value: "",
      new_value: `${inv.invoice_number} · ${METHOD_LABEL[form.method]} · ${amount}`,
      ip_address: "local",
      device: "Web",
    });
    notify({
      title: "Penerimaan Dicatat",
      message: `${formatCurrency(amount)} (${METHOD_LABEL[form.method]}) untuk ${inv.invoice_number}.`,
      type: "SUCCESS",
    });
    setForm({ invoice_id: "", amount: "", method: "TRANSFER", note: "", proof: "" });
  };

  const emptyForm = { invoice_id: "", amount: "", method: "TRANSFER" as PaymentMethod, note: "", proof: "" };

  const submitReport = () => {
    const pending = collection_sessions.filter((s) => s.status === "CLOSED" && !s.report_id);
    if (pending.length === 0) {
      notify({
        title: "Belum Ada Sesi Selesai",
        message: "Tutup sesi minggu ini dulu. Rangkuman dikirim setelah penagihan selesai.",
        type: "WARNING",
      });
      return;
    }
    const invoiceIds = Array.from(new Set(pending.flatMap((s) => s.entries.map((e) => e.invoice_id))));
    const related = invoices.filter((i) => invoiceIds.includes(i.id));
    const now = new Date().toISOString();
    const seq =
      collection_reports
        .map((r) => {
          const m = r.report_code.match(/TAG-\d{4}-(\d+)/);
          return m ? Number(m[1]) : 0;
        })
        .reduce((a, b) => Math.max(a, b), 0) + 1;
    const year = now.slice(0, 4);
    const report = {
      id: `cr${Date.now()}`,
      report_code: `TAG-${year}-${String(seq).padStart(3, "0")}`,
      session_ids: pending.map((s) => s.id),
      invoice_ids: invoiceIds,
      sales_names: Array.from(new Set(related.map((i) => i.sales_name))),
      total_tagihan: related.reduce((a, i) => a + invoiceBill(i), 0),
      total_cash: pending.reduce((a, s) => a + s.total_cash, 0),
      total_giro: pending.reduce((a, s) => a + s.total_giro, 0),
      total_transfer: pending.reduce((a, s) => a + s.total_transfer, 0),
      total_received: pending.reduce((a, s) => a + s.total_received, 0),
      status: "PENDING" as const,
      created_by: user?.name ?? "Finance",
      created_at: now,
    };
    const idSet = new Set(pending.map((s) => s.id));
    setDB((db) => ({
      ...db,
      collection_reports: [...db.collection_reports, report],
      collection_sessions: db.collection_sessions.map((s) =>
        idSet.has(s.id) ? { ...s, report_id: report.id } : s
      ),
    }));
    addAudit({
      user_name: user?.name ?? "Finance",
      user_role: user?.role ?? "FINANCE",
      action: "SUBMIT",
      module: "COLLECTION_REPORT",
      record_id: report.report_code,
      old_value: "CLOSED",
      new_value: "PENDING",
      ip_address: "local",
      device: "Web",
    });
    notify({
      title: "Rangkuman Dikirim",
      message: `${report.report_code} menunggu approval Super Admin. Komisi dihitung setelah disetujui.`,
      type: "SUCCESS",
      target_role: "SUPER_ADMIN",
    });
  };

  const removeEntry = (entryId: string) => {
    if (!editing || editing.status !== "OPEN") return;
    const entry = editing.entries.find((e) => e.id === entryId);
    if (!entry) return;
    const entries = editing.entries.filter((e) => e.id !== entryId);
    const t = totalsOf(entries);
    const inv = invoices.find((i) => i.id === entry.invoice_id);
    const remainingPaid = inv ? Math.max(0, paidFor(inv.id) - entry.amount) : 0;

    setDB((db) => ({
      ...db,
      collection_sessions: db.collection_sessions.map((s) =>
        s.id === editing.id ? { ...s, entries, ...t } : s
      ),
      payments: entry.payment_id ? db.payments.filter((p) => p.id !== entry.payment_id) : db.payments,
      invoices: inv
        ? db.invoices.map((i) =>
            i.id === inv.id
              ? {
                  ...i,
                  payment_status: (remainingPaid <= 0
                    ? "UNPAID"
                    : remainingPaid >= invoiceBill(i)
                    ? "PAID"
                    : "PARTIAL") as Invoice["payment_status"],
                  updated_at: new Date().toISOString(),
                }
              : i
          )
        : db.invoices,
    }));
    if (inv) recalcCustomerOutstanding(inv.customer_id);
    notify({ title: "Penerimaan Dihapus", message: `${entry.invoice_number} dikeluarkan dari sesi.`, type: "INFO" });
  };

  const setStatus = (id: string, status: CollectionSessionStatus) => {
    const now = new Date().toISOString();
    setDB((db) => ({
      ...db,
      collection_sessions: db.collection_sessions.map((s) =>
        s.id === id
          ? {
              ...s,
              status,
              closed_at: status === "CLOSED" ? now : s.closed_at,
              approved_by: status === "APPROVED" ? user?.name ?? "Super Admin" : s.approved_by,
              approved_at: status === "APPROVED" ? now : s.approved_at,
            }
          : s
      ),
    }));
    addAudit({
      user_name: user?.name ?? "Finance",
      user_role: user?.role ?? "FINANCE",
      action: status === "CLOSED" ? "CLOSE_SESSION" : "APPROVE_SESSION",
      module: "COLLECTION_SESSION",
      record_id: collection_sessions.find((s) => s.id === id)?.session_code ?? id,
      old_value: "OPEN",
      new_value: status,
      ip_address: "local",
      device: "Web",
    });
    notify({
      title: status === "CLOSED" ? "Sesi Ditutup" : "Sesi Disetujui",
      message:
        status === "CLOSED"
          ? "Penerimaan pada sesi ini sudah dikunci."
          : "Sesi penerimaan disetujui dan masuk history.",
      type: "SUCCESS",
    });
  };

  const statToday = collection_sessions.filter((s) => s.date === today).length;
  const statMonth = monthSessions.reduce((a, s) => a + s.total_received, 0);
  const statOpen = collection_sessions.filter((s) => s.status === "OPEN").length;
  const statGiro = collection_sessions.reduce((a, s) => a + s.total_giro, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Session"
        breadcrumbs={[{ label: "Home", href: "/dashboard" }, { label: "Finance" }, { label: "Session" }]}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card py-3">
          <p className="text-2xl font-bold text-brand-black">{statToday}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Sesi Hari Ini</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-green-600">{formatCurrency(statMonth)}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Diterima Bulan Ini</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-orange-600">{statOpen}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Sesi Terbuka</p>
        </div>
        <div className="card py-3 bg-brand-yellow/10">
          <p className="text-2xl font-bold text-brand-black">{formatCurrency(statGiro)}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Total Giro</p>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => setTab("open")}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5",
            tab === "open" ? "bg-brand-black text-white" : "bg-white text-brand-gray-mid border border-brand-gray-border hover:bg-brand-bg"
          )}
        >
          <CalendarDays className="w-3.5 h-3.5" /> Buka Sesi
        </button>
        <button
          onClick={() => setTab("history")}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5",
            tab === "history" ? "bg-brand-black text-white" : "bg-white text-brand-gray-mid border border-brand-gray-border hover:bg-brand-bg"
          )}
        >
          <HistoryIcon className="w-3.5 h-3.5" /> History
        </button>
      </div>

      {tab === "open" && (
        <div className="space-y-4">
          <div className="card p-4 flex flex-col md:flex-row md:items-end gap-3">
            <div className="w-full md:w-52">
              <Input
                label="Tanggal Sesi"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <Button icon={<Plus className="w-4 h-4" />} onClick={openSession}>
              Buka Sesi Baru
            </Button>
            <Button variant="secondary" icon={<CheckCircle2 className="w-4 h-4" />} onClick={submitReport}>
              Kirim Rangkuman ke Super Admin
            </Button>
            <p className="text-[10px] text-brand-gray-light md:ml-auto max-w-sm">
              Tiap Senin buka sesi, catat yang benar-benar dibayar (boleh sebagian), lalu tutup.
              Minggu depan buka sesi baru untuk sisa tagihan. Kalau penagihan sudah selesai,
              kirim rangkuman. Komisi dihitung setelah Super Admin menyetujui.
            </p>
          </div>

          <div className="card p-0 overflow-hidden">
            <div className="p-4 border-b border-brand-gray-border flex items-center justify-between">
              <div>
                <p className="section-title">Sesi pada {formatDate(date)}</p>
                <p className="text-xs text-brand-gray-light mt-0.5">{daySessions.length} sesi dibuat pada tanggal ini.</p>
              </div>
            </div>
            <div className="divide-y divide-brand-gray-border">
              {daySessions.map((s) => (
                <div key={s.id} className="p-4 flex flex-col md:flex-row md:items-center gap-3">
                  <div className="flex-1 min-w-[160px]">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-brand-black">{s.session_code}</p>
                      <Badge variant={STATUS_VARIANT[s.status]}>{STATUS_LABEL[s.status]}</Badge>
                    </div>
                    <p className="text-[10px] text-brand-gray-light mt-0.5">
                      {s.entries.length} penerimaan · dibuka oleh {s.created_by}
                      {s.sales_name ? ` · Sales ${s.sales_name}` : ""}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-right">
                    <div>
                      <p className="text-[9px] text-brand-gray-light uppercase">Diterima</p>
                      <p className="text-xs font-bold text-brand-black">{formatCurrency(s.total_received)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-brand-gray-light uppercase">Transfer</p>
                      <p className="text-xs font-semibold text-blue-600">{formatCurrency(s.total_transfer)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-brand-gray-light uppercase">Cash</p>
                      <p className="text-xs font-semibold text-green-600">{formatCurrency(s.total_cash)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-brand-gray-light uppercase">Giro</p>
                      <p className="text-xs font-semibold text-orange-600">{formatCurrency(s.total_giro)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 justify-end">
                    <Button size="sm" variant="secondary" icon={<FileText className="w-3.5 h-3.5" />} onClick={() => setEditingId(s.id)}>
                      Edit
                    </Button>
                    {s.status === "OPEN" && (
                      <Button size="sm" variant="secondary" icon={<Lock className="w-3.5 h-3.5" />} onClick={() => setStatus(s.id, "CLOSED")}>
                        Tutup
                      </Button>
                    )}
                    {s.report_id && <Badge variant="info">Di rangkuman</Badge>}
                  </div>
                </div>
              ))}
              {daySessions.length === 0 && (
                <p className="p-8 text-sm text-brand-gray-light text-center">
                  Belum ada sesi pada tanggal ini. Klik “Buka Sesi Baru”.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "history" && (
        <div className="space-y-4">
          <div className="card p-4 flex flex-wrap items-center gap-3">
            <div className="w-44">
              <Input label="Bulan" type="month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} />
            </div>
            {monthFilter && (
              <button className="text-xs text-brand-gray-mid hover:text-brand-black" onClick={() => setMonthFilter("")}>
                Semua Bulan
              </button>
            )}
            <span className="ml-auto text-xs text-brand-gray-light">{historyRows.length} sesi</span>
          </div>

          <div className="card p-0 overflow-hidden">
            <div className="p-4 border-b border-brand-gray-border">
              <p className="section-title">Seluruh History Sesi</p>
              <p className="text-xs text-brand-gray-light mt-0.5">
                Tersimpan permanen, otomatis dihapus setelah 2 tahun.
              </p>
            </div>
            <div className="divide-y divide-brand-gray-border">
              {historyRows.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setEditingId(s.id)}
                  className="w-full text-left p-4 flex flex-col md:flex-row md:items-center gap-3 hover:bg-brand-bg transition-colors"
                >
                  <div className="flex-1 min-w-[160px]">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-brand-black">{s.session_code}</p>
                      <Badge variant={STATUS_VARIANT[s.status]}>{STATUS_LABEL[s.status]}</Badge>
                    </div>
                    <p className="text-[10px] text-brand-gray-light mt-0.5">
                      {formatDate(s.date)} · {s.entries.length} penerimaan
                      {s.sales_name ? ` · Sales ${s.sales_name}` : ""}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-right">
                    <div>
                      <p className="text-[9px] text-brand-gray-light uppercase">Diterima</p>
                      <p className="text-xs font-bold text-brand-black">{formatCurrency(s.total_received)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-brand-gray-light uppercase">Transfer</p>
                      <p className="text-xs font-semibold text-blue-600">{formatCurrency(s.total_transfer)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-brand-gray-light uppercase">Cash</p>
                      <p className="text-xs font-semibold text-green-600">{formatCurrency(s.total_cash)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-brand-gray-light uppercase">Giro</p>
                      <p className="text-xs font-semibold text-orange-600">{formatCurrency(s.total_giro)}</p>
                    </div>
                  </div>
                </button>
              ))}
              {historyRows.length === 0 && (
                <p className="p-8 text-sm text-brand-gray-light text-center">Belum ada history sesi.</p>
              )}
            </div>
          </div>
        </div>
      )}

      <Modal
        open={!!editing}
        onClose={() => {
          setEditingId(null);
          setForm(emptyForm);
        }}
        title={editing ? `${editing.session_code} · ${formatDate(editing.date)}` : "Detail Sesi"}
        size="xl"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setEditingId(null);
                setForm(emptyForm);
              }}
            >
              Tutup
            </Button>
            {editing?.status === "OPEN" && (
              <Button variant="secondary" icon={<Lock className="w-4 h-4" />} onClick={() => setStatus(editing.id, "CLOSED")}>
                Tutup Sesi
              </Button>
            )}
          </>
        }
      >
        {editing && (
          <div className="space-y-4">
            {/* Headline total uang diterima */}
            <div className="rounded-2xl bg-brand-black text-white p-5">
              <p className="text-[10px] uppercase tracking-wider text-white/60">Total Uang Diterima</p>
              <p className="text-3xl font-bold mt-1">{formatCurrency(editing.total_received)}</p>
              <p className="text-[11px] text-white/60 mt-1">
                {editing.entries.length} penerimaan · {STATUS_LABEL[editing.status]}
              </p>
            </div>

            {/* Rangkuman per metode */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-blue-100 bg-blue-50 p-3">
                <div className="flex items-center gap-1.5 text-blue-600">
                  <Landmark className="w-3.5 h-3.5" />
                  <p className="text-[10px] font-bold uppercase">Transfer</p>
                </div>
                <p className="text-base font-bold text-blue-700 mt-1">{formatCurrency(editing.total_transfer)}</p>
              </div>
              <div className="rounded-xl border border-green-100 bg-green-50 p-3">
                <div className="flex items-center gap-1.5 text-green-600">
                  <Banknote className="w-3.5 h-3.5" />
                  <p className="text-[10px] font-bold uppercase">Cash</p>
                </div>
                <p className="text-base font-bold text-green-700 mt-1">{formatCurrency(editing.total_cash)}</p>
              </div>
              <div className="rounded-xl border border-orange-100 bg-orange-50 p-3">
                <div className="flex items-center gap-1.5 text-orange-600">
                  <Wallet className="w-3.5 h-3.5" />
                  <p className="text-[10px] font-bold uppercase">Giro</p>
                </div>
                <p className="text-base font-bold text-orange-700 mt-1">{formatCurrency(editing.total_giro)}</p>
              </div>
            </div>

            {/* Daftar penerimaan */}
            <div>
              <p className="text-xs font-bold text-brand-gray-mid uppercase tracking-wide mb-2">Rincian Penerimaan</p>
              <div className="rounded-xl border border-brand-gray-border divide-y divide-brand-gray-border overflow-hidden">
                {editing.entries.map((e) => (
                  <div
                    key={e.id}
                    onClick={() => setInvoiceDetailId(e.invoice_id)}
                    className="px-3 py-2.5 flex items-center gap-3 cursor-pointer hover:bg-brand-bg transition-colors"
                    title="Lihat detail invoice"
                  >
                    <Badge variant={METHOD_VARIANT[e.method]}>{METHOD_LABEL[e.method]}</Badge>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-brand-black truncate">{e.customer_name}</p>
                      <p className="text-[10px] text-brand-gray-light">
                        {e.invoice_number}
                        {e.note ? ` · ${e.note}` : ""}
                      </p>
                    </div>
                    {e.proof_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={e.proof_url} alt="Bukti giro" className="w-8 h-8 rounded object-cover border border-brand-gray-border" />
                    )}
                    <p className="text-xs font-bold text-brand-black">{formatCurrency(e.amount)}</p>
                    <FileText className="w-3.5 h-3.5 text-brand-gray-light" />
                    {editing.status === "OPEN" && (
                      <button
                        onClick={(ev) => {
                          ev.stopPropagation();
                          removeEntry(e.id);
                        }}
                        className="p-1 rounded-lg text-brand-gray-light hover:text-red-500 hover:bg-red-50 transition-colors"
                        title="Hapus penerimaan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                {editing.entries.length === 0 && (
                  <p className="p-6 text-xs text-brand-gray-light text-center">Belum ada penerimaan di sesi ini.</p>
                )}
              </div>
            </div>

            {/* Tambah penerimaan */}
            {editing.status === "OPEN" ? (
              <div className="rounded-xl bg-brand-bg p-3 space-y-3">
                <p className="text-xs font-bold text-brand-gray-mid uppercase tracking-wide flex items-center gap-1.5">
                  <ArrowDownToLine className="w-3.5 h-3.5" /> Tambah Penerimaan
                </p>
                <Select
                  label="Invoice"
                  value={form.invoice_id}
                  onChange={(e) => selectInvoice(e.target.value)}
                  options={invoiceOptions.map(({ inv, outstanding }) => ({
                    value: inv.id,
                    label: `${inv.invoice_number} · ${inv.store_name} · sisa ${formatCurrency(outstanding)}`,
                  }))}
                  placeholder={invoiceOptions.length === 0 ? "Tidak ada invoice outstanding" : "Pilih invoice"}
                />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <Input
                    label="Jumlah Diterima"
                    type="number"
                    value={form.amount}
                    onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                    placeholder="0"
                  />
                  <Select
                    label="Metode"
                    value={form.method}
                    onChange={(e) => setForm((f) => ({ ...f, method: e.target.value as PaymentMethod }))}
                    options={[
                      { value: "TRANSFER", label: "Transfer" },
                      { value: "CASH", label: "Cash / Tunai" },
                      { value: "GIRO", label: "Giro" },
                    ]}
                  />
                  <Input
                    label="Catatan (opsional)"
                    value={form.note}
                    onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                    placeholder="Contoh: transfer BCA"
                  />
                </div>
                {form.method === "GIRO" && (
                  <div>
                    <p className="text-[10px] font-bold text-brand-gray-mid uppercase mb-1">Foto Giro</p>
                    <input
                      type="file"
                      accept="image/*"
                      className="text-xs"
                      onChange={(e) => readProof(e.target.files?.[0])}
                    />
                    {form.proof && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={form.proof} alt="Preview giro" className="mt-2 h-16 rounded-lg border border-brand-gray-border" />
                    )}
                  </div>
                )}
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    icon={<Plus className="w-3.5 h-3.5" />}
                    disabled={!form.invoice_id || Number(form.amount) <= 0 || (form.method === "GIRO" && !form.proof)}
                    onClick={addEntry}
                  >
                    Tambah ke Sesi
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-[10px] text-brand-gray-light flex items-center gap-1.5">
                <CircleDot className="w-3 h-3" /> Sesi sudah ditutup — penerimaan terkunci. Buka sesi baru untuk mencatat pembayaran lain.
              </p>
            )}

            <div className="text-[10px] text-brand-gray-light">
              Dibuka oleh {editing.created_by} · {formatDate(editing.created_at)}
              {editing.approved_at ? ` · disetujui ${formatDate(editing.approved_at)}` : ""}
            </div>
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
