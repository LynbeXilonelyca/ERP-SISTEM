"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { SearchInput, Select } from "@/components/ui/Input";
import { Table } from "@/components/ui/Table";
import { Badge, PaymentStatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { InvoiceDetailModal } from "@/components/InvoiceDetailModal";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useData } from "@/lib/store";
import { invoiceBill, isHistoryInvoice } from "@/lib/invoiceStage";
import { paidOfInvoice } from "@/lib/billingSession";
import { Eye, History as HistoryIcon, Lock } from "lucide-react";

// History hanya untuk Admin dan bersifat read-only mutlak.
// Tidak ada aksi edit, kirim ulang, atau mengembalikan invoice.
export default function FinanceHistoryPage() {
  const { invoices, payments } = useData();
  const [search, setSearch] = useState("");
  const [salesFilter, setSalesFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      invoices
        .filter((i) => isHistoryInvoice(i))
        .sort((a, b) =>
          (b.sales_approved_at || b.sent_at || "").localeCompare(a.sales_approved_at || a.sent_at || "")
        ),
    [invoices]
  );

  const salesOptions = useMemo(() => {
    const names = Array.from(new Set(rows.map((i) => i.sales_name))).sort((a, b) => a.localeCompare(b));
    return [{ value: "", label: "Semua Sales" }, ...names.map((n) => ({ value: n, label: n }))];
  }, [rows]);

  const monthOptions = useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach((i) => {
      if (!i.sent_at) return;
      const key = i.sent_at.slice(0, 7);
      if (!map.has(key)) {
        map.set(
          key,
          new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
            new Date(`${key}-01T00:00:00`)
          )
        );
      }
    });
    return [
      { value: "", label: "Semua Bulan" },
      ...Array.from(map.entries())
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([value, label]) => ({ value, label })),
    ];
  }, [rows]);

  const filtered = useMemo(
    () =>
      rows
        .filter((i) => !salesFilter || i.sales_name === salesFilter)
        .filter((i) => !monthFilter || (i.sent_at ?? "").startsWith(monthFilter))
        .filter(
          (i) =>
            !search ||
            i.invoice_number.toLowerCase().includes(search.toLowerCase()) ||
            i.store_name.toLowerCase().includes(search.toLowerCase()) ||
            i.sales_name.toLowerCase().includes(search.toLowerCase())
        ),
    [rows, salesFilter, monthFilter, search]
  );

  const detailTarget = detailId ? invoices.find((i) => i.id === detailId) ?? null : null;

  const totalBill = filtered.reduce((a, i) => a + invoiceBill(i), 0);
  const totalPaid = filtered.reduce((a, i) => a + paidOfInvoice(i.id, payments), 0);

  const columns = [
    {
      key: "invoice_number",
      label: "Invoice",
      render: (_: unknown, row: (typeof rows)[0]) => (
        <div>
          <p className="text-xs font-bold text-brand-black">{row.invoice_number}</p>
          <p className="text-[10px] text-brand-gray-light">{formatDate(row.created_at)}</p>
        </div>
      ),
    },
    {
      key: "store_name",
      label: "Customer",
      render: (_: unknown, row: (typeof rows)[0]) => (
        <div>
          <p className="text-xs font-semibold text-brand-black">{row.store_name}</p>
          <p className="text-[10px] text-brand-gray-light">{row.sales_name}</p>
        </div>
      ),
    },
    {
      key: "due_date",
      label: "Jatuh Tempo",
      render: (_: unknown, row: (typeof rows)[0]) => (
        <span className="text-xs text-brand-gray-dark">
          {row.due_date ? formatDate(row.due_date) : "—"}
        </span>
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
      key: "bill",
      label: "Total Tagihan",
      render: (_: unknown, row: (typeof rows)[0]) => (
        <span className="text-xs font-bold text-brand-black">{formatCurrency(invoiceBill(row))}</span>
      ),
    },
    {
      key: "payment_status",
      label: "Pembayaran",
      render: (v: unknown) => <PaymentStatusBadge status={String(v)} />,
    },
    {
      key: "sent_at",
      label: "Dikirim",
      render: (v: unknown, row: (typeof rows)[0]) => (
        <div>
          <p className="text-xs text-brand-gray-dark">
            {v ? formatDate(String(v)) : "—"}
          </p>
          <p className="text-[10px] text-brand-gray-light">{row.sent_by || "—"}</p>
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (_: unknown, row: (typeof rows)[0]) => (
        <Button
          size="sm"
          variant="secondary"
          icon={<Eye className="w-3.5 h-3.5" />}
          onClick={(e) => {
            e.stopPropagation();
            setDetailId(row.id);
          }}
        >
          Lihat
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="History"
        breadcrumbs={[
          { label: "Home", href: "/dashboard" },
          { label: "Reports" },
          { label: "History Tagihan" },
        ]}
        actions={
          <Badge variant="gray">
            <Lock className="w-3 h-3 mr-1" /> Read-only
          </Badge>
        }
      />

      <div className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-xs text-brand-gray-dark flex items-start gap-2">
        <HistoryIcon className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <p>
          History berisi invoice yang sudah <strong>dikirim</strong>. Halaman ini hanya dapat
          diakses Admin dan bersifat <strong>read-only mutlak</strong>: invoice tidak bisa diedit,
          dikirim ulang, atau dikembalikan ke tahap sebelumnya.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card py-3">
          <p className="text-2xl font-bold text-brand-black">{filtered.length}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Invoice Terkirim</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-brand-black">{formatCurrency(totalBill)}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Total Tagihan</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-green-600">{formatCurrency(totalPaid)}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Sudah Tertagih</p>
        </div>
        <div className="card py-3 bg-brand-yellow/10">
          <p className="text-2xl font-bold text-brand-black">
            {formatCurrency(Math.max(0, totalBill - totalPaid))}
          </p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Belum Tertagih</p>
        </div>
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 p-4 border-b border-brand-gray-border">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari invoice / customer / sales..."
            className="w-64"
          />
          <div className="w-40">
            <Select
              value={salesFilter}
              onChange={(e) => setSalesFilter(e.target.value)}
              options={salesOptions}
            />
          </div>
          <div className="w-44">
            <Select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              options={monthOptions}
            />
          </div>
          <span className="ml-auto text-xs text-brand-gray-light">
            {filtered.length} invoice di history
          </span>
        </div>
        <Table
          columns={columns as Parameters<typeof Table>[0]["columns"]}
          data={filtered as unknown as Record<string, unknown>[]}
          rowKey="id"
          emptyMessage="Belum ada invoice yang dikirim ke History."
          onRowClick={(row) => setDetailId(String(row.id))}
        />
      </div>

      <InvoiceDetailModal invoice={detailTarget} onClose={() => setDetailId(null)} />
    </div>
  );
}
