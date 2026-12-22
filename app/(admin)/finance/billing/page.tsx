"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { SearchInput, Select, Input } from "@/components/ui/Input";
import { Table } from "@/components/ui/Table";
import { PaymentStatusBadge, Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { InvoiceDetailModal } from "@/components/InvoiceDetailModal";
import { BillingInvoiceModal } from "@/components/BillingInvoiceModal";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { useData } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { dayName, invoiceBill, invoiceStage } from "@/lib/invoiceStage";
import {
  CalendarDays,
  Eye,
  FilePlus2,
  Pencil,
  PlayCircle,
  Printer,
} from "lucide-react";
import type { BillingSession, SalesOrder } from "@/types";

const DAY_OPTIONS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

function monthLabel(period: string): string {
  if (!period || period === "ALL") return "Semua Bulan";
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
    new Date(`${period}-01T00:00:00`)
  );
}

const sessionStatus: Record<
  BillingSession["status"],
  { label: string; variant: "warning" | "info" | "success" | "gray" }
> = {
  DRAFT: { label: "Draft", variant: "gray" },
  ONGOING: { label: "Berlangsung", variant: "warning" },
  COMPLETED: { label: "Menunggu Approval", variant: "info" },
  APPROVED: { label: "Disetujui", variant: "success" },
};

// Draft hanya ada selama halaman session dibuka. Draft tidak ditampilkan
// sebagai session penagihan dan dibuang saat user menekan Kembali.
const isDraftSession = (s: BillingSession) => s.status === "DRAFT" || s.status === "ONGOING";

export default function BillingPage() {
  const {
    invoices,
    orders,
    customers,
    sessions,
    billing_sessions,
    setDB,
    notify,
    addAudit,
    recalcSessionTotals,
  } = useData();
  const { user } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<"tagihan" | "orderan">("tagihan");

  // Filter berdasarkan Due Date, bukan tanggal pembuatan invoice.
  const [search, setSearch] = useState("");
  const [salesFilter, setSalesFilter] = useState("");
  const [dayFilter, setDayFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");

  const [billingTargetId, setBillingTargetId] = useState<string | null>(null);
  const [detailInvoiceId, setDetailInvoiceId] = useState<string | null>(null);

  // --- Orderan (jalur purchase → sales → finance) ---
  const readyOrders = useMemo(
    () =>
      orders
        .filter((o) => o.status === "APPROVED_BY_SALES")
        .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [orders]
  );
  const orderHistory = useMemo(
    () =>
      orders
        .filter((o) => o.status !== "APPROVED_BY_SALES")
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [orders]
  );

  const [orderTarget, setOrderTarget] = useState<SalesOrder | null>(null);
  const [orderCustomerId, setOrderCustomerId] = useState("");
  const [orderPrices, setOrderPrices] = useState<number[]>([]);
  const [dueDate, setDueDate] = useState("");

  const openOrderInvoice = (o: SalesOrder) => {
    setOrderTarget(o);
    setOrderCustomerId("");
    setOrderPrices(o.items.map((it) => it.cost_price));
    const d = new Date();
    d.setDate(d.getDate() + 30);
    setDueDate(d.toISOString().slice(0, 10));
  };

  const orderCustomers = useMemo(() => {
    if (!orderTarget) return [];
    return customers
      .filter((c) => c.sales_id === orderTarget.sales_id && c.status === "ACTIVE")
      .sort((a, b) => a.store_name.localeCompare(b.store_name));
  }, [customers, orderTarget]);

  const orderSubtotal = useMemo(() => {
    if (!orderTarget) return 0;
    return orderTarget.items.reduce((acc, it, i) => acc + (orderPrices[i] ?? 0) * it.quantity, 0);
  }, [orderTarget, orderPrices]);

  const createOrderInvoice = () => {
    if (!orderTarget || !orderCustomerId) return;
    const cust = orderCustomers.find((c) => c.id === orderCustomerId);
    if (!cust) return;
    const sessionId =
      sessions.find((s) => s.sales_id === orderTarget.sales_id && s.status === "ACTIVE")?.id ??
      [...sessions]
        .filter((s) => s.sales_id === orderTarget.sales_id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.id ??
      "";
    const items = orderTarget.items.map((it, i) => {
      const price = orderPrices[i] ?? it.cost_price;
      return {
        id: `ii${Date.now()}-${i}`,
        product_id: it.product_id,
        product_name: it.product_name,
        sku: it.sku,
        quantity: it.quantity,
        cost_at_transaction: it.cost_price,
        standard_price: it.cost_price,
        selling_price: price,
        subtotal: price * it.quantity,
        payment_term: cust.payment_term_id,
      };
    });
    const now = new Date();
    const num = `INV-O-${now.getFullYear()}-${String(6000 + invoices.length + 1).padStart(4, "0")}`;
    setDB((db) => ({
      ...db,
      invoices: [
        ...db.invoices,
        {
          id: `inv${Date.now()}`,
          invoice_number: num,
          session_id: sessionId,
          sales_id: orderTarget.sales_id,
          sales_name: orderTarget.sales_name,
          customer_id: cust.id,
          customer_name: cust.store_name,
          store_name: cust.store_name,
          items,
          payment_term_id: cust.payment_term_id,
          payment_term_label: cust.payment_term_label,
          subtotal: orderSubtotal,
          discount: 0,
          total: orderSubtotal,
          invoice_status: "PENDING_SUPER" as const,
          payment_status: "UNPAID" as const,
          shipping_status: "PENDING" as const,
          source: "ORDER" as const,
          order_id: orderTarget.id,
          due_date: dueDate,
          print_count: 0,
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
        },
      ],
      orders: db.orders.map((o) =>
        o.id === orderTarget.id ? { ...o, status: "INVOICE_PENDING" as const } : o
      ),
    }));
    if (sessionId) recalcSessionTotals(sessionId);
    addAudit({
      user_name: user?.name ?? "Finance",
      user_role: user?.role ?? "FINANCE",
      action: "CREATE",
      module: "INVOICE",
      record_id: num,
      old_value: "ORDER_APPROVED",
      new_value: "PENDING_SUPER",
      ip_address: "local",
      device: "Web",
    });
    notify({
      title: "Invoice Order Dibuat",
      message: `${num} untuk ${cust.store_name} menunggu persetujuan Super Admin.`,
      type: "SUCCESS",
      target_role: "SUPER_ADMIN",
    });
    setOrderTarget(null);
    setOrderCustomerId("");
  };

  const orderStatusBadge = (s: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      AWAITING_SALES: { label: "Menunggu Sales", cls: "bg-orange-100 text-orange-600" },
      APPROVED_BY_SALES: { label: "Barang Ada — Siap Tagih", cls: "bg-blue-100 text-blue-600" },
      REJECTED_BY_SALES: { label: "Barang Tidak Ada", cls: "bg-red-100 text-red-500" },
      INVOICE_PENDING: { label: "Invoice Menunggu Approval", cls: "bg-purple-100 text-purple-600" },
      COMPLETED: { label: "Selesai", cls: "bg-green-100 text-green-600" },
      CANCELLED: { label: "Dibatalkan", cls: "bg-gray-100 text-brand-gray-mid" },
    };
    const m = map[s] ?? { label: s.replace(/_/g, " "), cls: "bg-brand-bg text-brand-gray-mid" };
    return (
      <span className={`text-[9px] font-bold uppercase px-2 py-1 rounded-md ${m.cls}`}>
        {m.label}
      </span>
    );
  };

  // --- Tagihan: hanya invoice yang sudah print & belum dikirim ---
  const candidates = useMemo(
    () =>
      invoices.filter(
        (inv) => invoiceStage(inv) === "PRINT_TAGIHAN" && !inv.billing_session_id
      ),
    [invoices]
  );

  const salesOptions = useMemo(() => {
    const names = Array.from(new Set(candidates.map((i) => i.sales_name))).sort((a, b) =>
      a.localeCompare(b)
    );
    return [{ value: "", label: "Semua Sales" }, ...names.map((n) => ({ value: n, label: n }))];
  }, [candidates]);

  const monthOptions = useMemo(() => {
    const map = new Map<string, string>();
    candidates.forEach((i) => {
      if (!i.due_date) return;
      const key = i.due_date.slice(0, 7);
      if (!map.has(key)) map.set(key, monthLabel(key));
    });
    return [
      { value: "", label: "Semua Bulan" },
      ...Array.from(map.entries())
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([value, label]) => ({ value, label })),
    ];
  }, [candidates]);

  const scoped = useMemo(
    () =>
      candidates
        .filter((i) => !salesFilter || i.sales_name === salesFilter)
        .filter((i) => !dayFilter || dayName(i.due_date ?? "") === dayFilter)
        .filter((i) => !monthFilter || (i.due_date ?? "").startsWith(monthFilter))
        .sort((a, b) => (a.due_date || "").localeCompare(b.due_date || "")),
    [candidates, salesFilter, dayFilter, monthFilter]
  );

  const filtered = useMemo(
    () =>
      scoped.filter(
        (i) =>
          !search ||
          i.invoice_number.toLowerCase().includes(search.toLowerCase()) ||
          i.store_name.toLowerCase().includes(search.toLowerCase()) ||
          i.sales_name.toLowerCase().includes(search.toLowerCase())
      ),
    [scoped, search]
  );

  const billingTarget = billingTargetId
    ? invoices.find((i) => i.id === billingTargetId) ?? null
    : null;
  const detailTarget = detailInvoiceId
    ? invoices.find((i) => i.id === detailInvoiceId) ?? null
    : null;

  const sessionRows = useMemo(() => {
    const weight: Record<BillingSession["status"], number> = {
      DRAFT: 0,
      ONGOING: 1,
      COMPLETED: 2,
      APPROVED: 3,
    };
    return [...billing_sessions]
      .filter((s) => !isDraftSession(s))
      .sort(
        (a, b) => weight[a.status] - weight[b.status] || b.created_at.localeCompare(a.created_at)
      );
  }, [billing_sessions]);

  const startSession = () => {
    // "Semua Bulan" juga valid: session mengambil semua invoice sesuai filter
    // Sales + Hari yang sedang dipilih.
    if (scoped.length === 0) {
      notify({
        title: "Tidak Ada Invoice",
        message: "Tidak ada invoice pada filter ini. Ubah filter lalu coba lagi.",
        type: "WARNING",
      });
      return;
    }

    const now = new Date().toISOString();
    const salesName = salesFilter || "Semua Sales";
    const savedCount = billing_sessions.filter((s) => !isDraftSession(s)).length;
    const session: BillingSession = {
      id: `bs${Date.now()}`,
      session_code: `BILL-${new Date().getFullYear()}-${String(savedCount + 1).padStart(3, "0")}`,
      sales_id: salesFilter ? scoped[0].sales_id : undefined,
      sales_name: salesName,
      period: monthFilter || "ALL",
      day_label: dayFilter || "Semua Hari",
      invoice_ids: scoped.map((i) => i.id),
      total_invoices: scoped.length,
      total_amount: scoped.reduce((a, i) => a + (i.total || 0), 0),
      total_return: scoped.reduce((a, i) => a + (i.return_amount || 0), 0),
      total_bill: scoped.reduce((a, i) => a + invoiceBill(i), 0),
      // Baru draft. Invoice belum dikunci dan masih tampil di Buat Tagihan.
      status: "DRAFT",
      created_by: user?.name ?? "Finance",
      created_at: now,
    };

    // Buang draft lama (termasuk data lama ONGOING) supaya tidak menumpuk.
    const staleDraftIds = new Set(
      billing_sessions.filter(isDraftSession).map((s) => s.id)
    );
    setDB((db) => ({
      ...db,
      billing_sessions: [session, ...db.billing_sessions.filter((s) => !isDraftSession(s))],
      invoices: db.invoices.map((i) =>
        i.billing_session_id && staleDraftIds.has(i.billing_session_id)
          ? { ...i, billing_session_id: undefined }
          : i
      ),
    }));
    addAudit({
      user_name: user?.name ?? "Finance",
      user_role: user?.role ?? "FINANCE",
      action: "CREATE",
      module: "BILLING_SESSION",
      record_id: session.session_code,
      old_value: "",
      new_value: `DRAFT · ${session.total_invoices} invoice`,
      ip_address: "local",
      device: "Web",
    });
    notify({
      title: "Draft Session Dibuat",
      message: `${session.session_code} berisi ${session.total_invoices} invoice. Invoice tetap di Buat Tagihan sampai Selesaikan Session.`,
      type: "SUCCESS",
    });
    router.push(`/finance/billing/session/${session.id}`);
  };

  const scopedBill = scoped.reduce((a, i) => a + invoiceBill(i), 0);
  const scopedReturn = scoped.reduce((a, i) => a + (i.return_amount || 0), 0);

  const columns = [
    {
      key: "invoice_number",
      label: "Invoice",
      render: (_: unknown, row: (typeof scoped)[0]) => (
        <div>
          <p className="text-xs font-bold text-brand-black">{row.invoice_number}</p>
          <p className="text-[10px] text-brand-gray-light">{formatDate(row.created_at)}</p>
        </div>
      ),
    },
    {
      key: "store_name",
      label: "Customer",
      render: (_: unknown, row: (typeof scoped)[0]) => (
        <div>
          <p className="text-xs font-semibold text-brand-black">{row.store_name}</p>
          <p className="text-[10px] text-brand-gray-light">{row.sales_name}</p>
        </div>
      ),
    },
    {
      key: "due_date",
      label: "Jatuh Tempo",
      render: (_: unknown, row: (typeof scoped)[0]) => (
        <div>
          <p className="text-xs font-semibold text-brand-black">
            {row.due_date ? formatDate(row.due_date) : "—"}
          </p>
          <p className="text-[10px] text-brand-gray-light">
            {row.due_date ? dayName(row.due_date) : "Tanpa tanggal"}
          </p>
        </div>
      ),
    },
    {
      key: "total",
      label: "Total Invoice",
      render: (v: unknown) => (
        <span className="text-xs font-semibold text-brand-gray-dark">
          {formatCurrency(Number(v))}
        </span>
      ),
    },
    {
      key: "return_amount",
      label: "Retur",
      render: (v: unknown) => (
        <span className={cn("text-xs font-semibold", Number(v) > 0 ? "text-orange-600" : "text-brand-gray-light")}>
          {Number(v) > 0 ? `-${formatCurrency(Number(v))}` : "—"}
        </span>
      ),
    },
    {
      key: "bill",
      label: "Total Tagihan",
      render: (_: unknown, row: (typeof scoped)[0]) => (
        <span className="text-xs font-bold text-brand-black">{formatCurrency(invoiceBill(row))}</span>
      ),
    },
    {
      key: "payment_status",
      label: "Pembayaran",
      render: (v: unknown) => <PaymentStatusBadge status={String(v)} />,
    },
    {
      key: "actions",
      label: "",
      render: (_: unknown, row: (typeof scoped)[0]) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setDetailInvoiceId(row.id);
            }}
            className="p-1.5 rounded-lg hover:bg-blue-50 text-brand-gray-mid hover:text-blue-600 transition-colors"
            title="Lihat detail invoice"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <Button
            size="sm"
            variant="secondary"
            icon={<Pencil className="w-3.5 h-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              setBillingTargetId(row.id);
            }}
          >
            Edit
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Buat Tagihan"
        breadcrumbs={[
          { label: "Home", href: "/dashboard" },
          { label: "Finance" },
          { label: "Buat Tagihan" },
        ]}
      />

      <div className="flex gap-2">
        <button
          onClick={() => setTab("tagihan")}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-bold transition-colors",
            tab === "tagihan"
              ? "bg-brand-black text-white"
              : "bg-white text-brand-gray-mid border border-brand-gray-border hover:bg-brand-bg"
          )}
        >
          Tagihan
        </button>
        <button
          onClick={() => setTab("orderan")}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-bold transition-colors",
            tab === "orderan"
              ? "bg-brand-black text-white"
              : "bg-white text-brand-gray-mid border border-brand-gray-border hover:bg-brand-bg"
          )}
        >
          Orderan ({readyOrders.length} siap tagih)
        </button>
      </div>

      {tab === "orderan" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="card py-3">
              <p className="text-2xl font-bold text-blue-600">{readyOrders.length}</p>
              <p className="text-xs text-brand-gray-mid mt-0.5">Siap Dibuatkan Invoice</p>
            </div>
            <div className="card py-3">
              <p className="text-2xl font-bold text-purple-600">
                {orderHistory.filter((o) => o.status === "INVOICE_PENDING").length}
              </p>
              <p className="text-xs text-brand-gray-mid mt-0.5">Invoice Menunggu Approval</p>
            </div>
            <div className="card py-3">
              <p className="text-2xl font-bold text-green-600">
                {orderHistory.filter((o) => o.status === "COMPLETED").length}
              </p>
              <p className="text-xs text-brand-gray-mid mt-0.5">Orderan Selesai</p>
            </div>
            <div className="card py-3 bg-brand-yellow/10">
              <p className="text-2xl font-bold text-brand-black">
                {formatCurrency(readyOrders.reduce((a, o) => a + o.total_amount, 0))}
              </p>
              <p className="text-xs text-brand-gray-mid mt-0.5">Nilai Order Siap</p>
            </div>
          </div>

          <div className="card p-0 overflow-hidden">
            <div className="p-4 border-b border-brand-gray-border">
              <p className="section-title">Order Menunggu Invoice</p>
              <p className="text-xs text-brand-gray-light">
                Sales sudah mengonfirmasi barang tersedia. Buat invoice → Super Admin approve →
                tercatat di history.
              </p>
            </div>
            <div className="divide-y divide-brand-gray-border">
              {readyOrders.length === 0 && (
                <p className="p-4 text-sm text-brand-gray-light">
                  Tidak ada order yang siap ditagih.
                </p>
              )}
              {readyOrders.map((o) => (
                <div key={o.id} className="p-4 flex flex-col md:flex-row md:items-center gap-3">
                  <div className="flex-1 min-w-[180px]">
                    <p className="text-sm font-bold text-brand-black">{o.order_code}</p>
                    <p className="text-xs text-brand-gray-mid">
                      Supplier: {o.supplier_name} · Sales: {o.sales_name}
                    </p>
                  </div>
                  <div className="text-xs text-brand-gray-mid">{o.items.length} item</div>
                  <div className="text-sm font-bold text-brand-black w-32">
                    {formatCurrency(o.total_amount)}
                  </div>
                  <Button
                    size="sm"
                    icon={<FilePlus2 className="w-3.5 h-3.5" />}
                    onClick={() => openOrderInvoice(o)}
                  >
                    Buat Invoice
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {orderHistory.length > 0 && (
            <div className="card p-0 overflow-hidden">
              <div className="p-4 border-b border-brand-gray-border">
                <p className="section-title">Riwayat Orderan</p>
              </div>
              <div className="divide-y divide-brand-gray-border">
                {orderHistory.map((o) => (
                  <div key={o.id} className="p-4 flex flex-col md:flex-row md:items-center gap-3">
                    <div className="flex-1 min-w-[180px]">
                      <p className="text-sm font-bold text-brand-black">{o.order_code}</p>
                      <p className="text-xs text-brand-gray-mid">
                        Supplier: {o.supplier_name} · {formatDate(o.created_at)}
                      </p>
                    </div>
                    <div className="text-sm font-bold text-brand-black w-32">
                      {formatCurrency(o.total_amount)}
                    </div>
                    {orderStatusBadge(o.status)}
                  </div>
                ))}
              </div>
            </div>
          )}

          <Modal
            open={!!orderTarget}
            onClose={() => setOrderTarget(null)}
            title={orderTarget ? `Buat Invoice — ${orderTarget.order_code}` : "Buat Invoice"}
            size="lg"
            footer={
              <>
                <Button variant="secondary" onClick={() => setOrderTarget(null)}>
                  Batal
                </Button>
                <Button
                  icon={<FilePlus2 className="w-4 h-4" />}
                  disabled={!orderCustomerId || orderSubtotal <= 0}
                  onClick={createOrderInvoice}
                >
                  Buat Invoice & Kirim ke Super Admin
                </Button>
              </>
            }
          >
            {orderTarget && (
              <div className="space-y-4">
                <div className="p-3 bg-brand-yellow/10 rounded-xl text-xs text-brand-gray-dark">
                  Invoice dari <strong>{orderTarget.supplier_name}</strong> untuk sales{" "}
                  <strong>{orderTarget.sales_name}</strong>. Atur harga jual tiap barang, pilih
                  customer tujuan, lalu kirim ke Super Admin untuk persetujuan.
                </div>
                <Select
                  label="Customer (wajib)"
                  value={orderCustomerId}
                  onChange={(e) => setOrderCustomerId(e.target.value)}
                  options={orderCustomers.map((c) => ({
                    value: c.id,
                    label: `${c.store_name} (${c.payment_term_label})`,
                  }))}
                  placeholder="Pilih customer"
                />
                <div>
                  <p className="text-xs font-bold text-brand-gray-mid uppercase tracking-wide mb-2">
                    Barang & Harga
                  </p>
                  <div className="space-y-2">
                    {orderTarget.items.map((it, i) => (
                      <div
                        key={i}
                        className="grid grid-cols-12 gap-3 p-3 bg-brand-bg rounded-xl items-end"
                      >
                        <div className="col-span-6">
                          <p className="text-xs font-semibold text-brand-black">
                            {it.product_name}
                          </p>
                          <p className="text-[10px] text-brand-gray-light">
                            {it.sku} · Modal {formatCurrency(it.cost_price)}
                          </p>
                        </div>
                        <div className="col-span-2">
                          <p className="text-xs font-bold text-brand-black">× {it.quantity}</p>
                        </div>
                        <div className="col-span-4">
                          <Input
                            label="Harga"
                            type="number"
                            value={String(orderPrices[i] ?? "")}
                            onChange={(e) =>
                              setOrderPrices((prev) =>
                                prev.map((v, idx) => (idx === i ? Number(e.target.value) : v))
                              )
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <Input
                      label="Jatuh Tempo"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                    />
                  </div>
                  <div className="flex items-end justify-end">
                    <div className="text-right">
                      <p className="text-[10px] text-brand-gray-light uppercase">Total Invoice</p>
                      <p className="text-2xl font-bold text-brand-black">
                        {formatCurrency(orderSubtotal)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </Modal>
        </div>
      )}

      {tab === "tagihan" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-brand-yellow/50 bg-brand-yellow/10 px-4 py-3 text-xs text-brand-gray-dark flex items-start gap-2">
            <Printer className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <p>
              Daftar ini memakai <strong>Due Date</strong> sebagai dasar filter. Invoice di tahap
              ini sudah dicetak tagihannya dan <strong>boleh diedit</strong>. Buka Edit untuk
              mengubah barang, melampirkan retur, scan barcode, lalu Kirim ke History. Saat{" "}
              <strong>Mulai Session</strong>, invoice masih tetap tampil di sini — invoice baru
              terkunci ke session setelah <strong>Selesaikan Session</strong>. Kembali sebelum itu
              membatalkan draft.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="card py-3">
              <p className="text-2xl font-bold text-brand-black">{scoped.length}</p>
              <p className="text-xs text-brand-gray-mid mt-0.5">Invoice Pada Filter</p>
            </div>
            <div className="card py-3">
              <p className="text-2xl font-bold text-brand-black">{formatCurrency(scopedBill)}</p>
              <p className="text-xs text-brand-gray-mid mt-0.5">Total Tagihan</p>
            </div>
            <div className="card py-3">
              <p className="text-2xl font-bold text-orange-600">{formatCurrency(scopedReturn)}</p>
              <p className="text-xs text-brand-gray-mid mt-0.5">Total Retur</p>
            </div>
            <div className="card py-3 bg-brand-yellow/10">
              <p className="text-2xl font-bold text-brand-black">
                {sessionRows.filter((s) => s.status === "COMPLETED").length}
              </p>
              <p className="text-xs text-brand-gray-mid mt-0.5">Menunggu Approval</p>
            </div>
          </div>

          <div className="card p-0 overflow-hidden">
            <div className="flex flex-wrap items-end gap-3 p-4 border-b border-brand-gray-border">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Cari invoice / customer..."
                className="w-52"
              />
              <div className="w-40">
                <Select
                  value={salesFilter}
                  onChange={(e) => setSalesFilter(e.target.value)}
                  options={salesOptions}
                />
              </div>
              <div className="w-36">
                <Select
                  value={dayFilter}
                  onChange={(e) => setDayFilter(e.target.value)}
                  options={[
                    { value: "", label: "Semua Hari" },
                    ...DAY_OPTIONS.map((d) => ({ value: d, label: d })),
                  ]}
                />
              </div>
              <div className="w-44">
                <Select
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  options={monthOptions}
                />
              </div>
              <div className="ml-auto flex items-center gap-3">
                <span className="text-xs text-brand-gray-light">{filtered.length} invoice</span>
                <Button icon={<PlayCircle className="w-4 h-4" />} onClick={startSession}>
                  Mulai Session
                </Button>
              </div>
            </div>
            <div className="px-4 py-2 border-b border-brand-gray-border bg-brand-bg flex items-center gap-2 text-[11px] text-brand-gray-mid">
              <CalendarDays className="w-3.5 h-3.5" />
              Session dibuat dari filter Sales + Hari + Bulan jatuh tempo. Biarkan "Semua" untuk
              mengambil seluruh invoice pada filter tersebut.
            </div>
            <Table
              columns={columns as Parameters<typeof Table>[0]["columns"]}
              data={filtered as unknown as Record<string, unknown>[]}
              rowKey="id"
              emptyMessage="Tidak ada invoice pada filter ini."
              onRowClick={(row) => setBillingTargetId(String(row.id))}
            />
          </div>

          <div className="card p-0 overflow-hidden">
            <div className="p-4 border-b border-brand-gray-border flex items-center justify-between gap-2">
              <div>
                <p className="section-title">Session Penagihan</p>
                <p className="text-xs text-brand-gray-light">
                  Session digital dikelompokkan per toko. Setelah selesai, session masuk ke
                  Approval Session.
                </p>
              </div>
              <Badge variant="info">{sessionRows.length} session</Badge>
            </div>
            <div className="divide-y divide-brand-gray-border">
              {sessionRows.length === 0 && (
                <p className="p-4 text-sm text-brand-gray-light">
                  Belum ada session. Atur filter lalu tekan Mulai Session.
                </p>
              )}
              {sessionRows.map((s) => {
                const st = sessionStatus[s.status] ?? {
                  label: s.status,
                  variant: "gray" as const,
                };
                return (
                  <button
                    key={s.id}
                    onClick={() => router.push(`/finance/billing/session/${s.id}`)}
                    className="w-full text-left p-4 flex flex-col md:flex-row md:items-center gap-3 hover:bg-brand-bg transition-colors"
                  >
                    <div className="flex-1 min-w-[180px]">
                      <p className="text-sm font-bold text-brand-black">{s.session_code}</p>
                      <p className="text-xs text-brand-gray-mid">
                        {s.sales_name} · {monthLabel(s.period)} · {s.day_label}
                      </p>
                    </div>
                    <div className="text-xs text-brand-gray-mid">{s.total_invoices} invoice</div>
                    <div className="text-sm font-bold text-brand-black w-36">
                      {formatCurrency(s.total_bill)}
                    </div>
                    <Badge variant={st.variant}>{st.label}</Badge>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <BillingInvoiceModal
        invoice={billingTarget}
        onClose={() => setBillingTargetId(null)}
        onSent={() => setBillingTargetId(null)}
      />

      <InvoiceDetailModal invoice={detailTarget} onClose={() => setDetailInvoiceId(null)} />
    </div>
  );
}
