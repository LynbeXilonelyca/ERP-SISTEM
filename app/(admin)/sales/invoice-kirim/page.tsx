"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { SearchInput } from "@/components/ui/Input";
import { Table } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { Badge, PaymentStatusBadge } from "@/components/ui/Badge";
import { PrintInvoiceModal } from "@/components/PrintInvoiceModal";
import { PrintPackModal } from "@/components/PrintPackModal";
import { InvoiceDetailModal } from "@/components/InvoiceDetailModal";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useData } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { invoiceStage } from "@/lib/invoiceStage";
import { Eye, Printer, Send, PrinterCheck } from "lucide-react";

// Menu Invoice Kirim (Sales): invoice yang belum pernah dicetak (print_count = 0).
// Tahap ini masih milik Sales. Setelah dicetak, invoice baru masuk Finance
// lewat menu Print Tagihan.
export default function InvoiceKirimPage() {
  const { invoices, setDB, notify, addAudit } = useData();
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [printTargetId, setPrintTargetId] = useState<string | null>(null);
  const [detailTargetId, setDetailTargetId] = useState<string | null>(null);
  const [showPack, setShowPack] = useState(false);

  const rows = useMemo(
    () =>
      invoices
        .filter((inv) => invoiceStage(inv) === "INVOICE_KIRIM")
        .sort((a, b) => (a.due_date || "").localeCompare(b.due_date || "")),
    [invoices]
  );

  const filtered = useMemo(
    () =>
      rows.filter(
        (inv) =>
          !search ||
          inv.invoice_number.toLowerCase().includes(search.toLowerCase()) ||
          inv.store_name.toLowerCase().includes(search.toLowerCase()) ||
          inv.sales_name.toLowerCase().includes(search.toLowerCase())
      ),
    [rows, search]
  );

  const printTarget = printTargetId
    ? invoices.find((i) => i.id === printTargetId) ?? null
    : null;
  const detailTarget = detailTargetId
    ? invoices.find((i) => i.id === detailTargetId) ?? null
    : null;

  const markPrinted = (ids: string[]) => {
    if (ids.length === 0) return;
    const now = new Date().toISOString();
    const by = user?.name ?? "Sales";
    const idSet = new Set(ids);
    setDB((db) => ({
      ...db,
      invoices: db.invoices.map((i) =>
        idSet.has(i.id)
          ? {
              ...i,
              print_count: (i.print_count || 0) + 1,
              printed_at: now,
              printed_by: by,
              updated_at: now,
            }
          : i
      ),
    }));
    addAudit({
      user_name: by,
      user_role: user?.role ?? "SALES",
      action: "PRINT",
      module: "INVOICE",
      record_id: ids.length === 1 ? ids[0] : `${ids.length} invoice`,
      old_value: "INVOICE_KIRIM",
      new_value: "SALES_APPROVAL",
      ip_address: "local",
      device: "Web",
    });
  };

  const handlePrinted = (invoiceId: string, invoiceNumber: string) => {
    markPrinted([invoiceId]);
    setPrintTargetId(null);
    notify({
      title: "Invoice Dicetak",
      message: `${invoiceNumber} pindah ke Approval admin sales.`,
      type: "SUCCESS",
    });
  };

  const handlePackDone = () => {
    const ids = filtered.map((i) => i.id);
    const count = ids.length;
    markPrinted(ids);
    setShowPack(false);
    notify({
      title: "Print Semua Selesai",
      message: `${count} invoice pindah ke Approval admin sales.`,
      type: "SUCCESS",
    });
  };

  const total = rows.reduce((a, i) => a + (i.total || 0), 0);
  const stores = new Set(rows.map((i) => i.customer_id || i.store_name)).size;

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
      label: "Total",
      render: (v: unknown) => (
        <span className="text-xs font-bold text-brand-black">{formatCurrency(Number(v))}</span>
      ),
    },
    {
      key: "payment_status",
      label: "Pembayaran",
      render: (v: unknown) => <PaymentStatusBadge status={String(v)} />,
    },
    {
      key: "stage",
      label: "Status",
      render: () => <Badge variant="warning">Belum Print</Badge>,
    },
    {
      key: "actions",
      label: "",
      render: (_: unknown, row: (typeof rows)[0]) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setDetailTargetId(row.id);
            }}
            className="p-1.5 rounded-lg hover:bg-blue-50 text-brand-gray-mid hover:text-blue-600 transition-colors"
            title="Lihat detail invoice"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <Button
            size="sm"
            icon={<Printer className="w-3.5 h-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              setPrintTargetId(row.id);
            }}
          >
            Print
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Invoice Kirim"
        breadcrumbs={[
          { label: "Home", href: "/dashboard" },
          { label: "Sales" },
          { label: "Invoice Kirim" },
        ]}
        actions={
          <Button
            icon={<PrinterCheck className="w-4 h-4" />}
            onClick={() => setShowPack(true)}
            disabled={filtered.length === 0}
          >
            {`Print Semua (${filtered.length})`}
          </Button>
        }
      />

      <div className="rounded-2xl border border-brand-yellow/50 bg-brand-yellow/10 px-4 py-3 text-xs text-brand-gray-dark flex items-start gap-2">
        <Send className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <p>
          Invoice pada menu ini <strong>belum pernah dicetak</strong>. Print membuka popup
          seperti resi: bisa dicetak atau disimpan PDF. Setelah itu daftar pindah ke{" "}
          <strong>Approval</strong> admin sales untuk dirapikan, belum masuk Finance.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card py-3">
          <p className="text-2xl font-bold text-orange-600">{rows.length}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Invoice Belum Print</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-brand-black">{formatCurrency(total)}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Total Nilai Invoice</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-blue-600">{stores}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Toko Tujuan</p>
        </div>
        <div className="card py-3 bg-brand-yellow/10">
          <p className="text-2xl font-bold text-brand-black">{filtered.length}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Tampil Setelah Filter</p>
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
          <span className="ml-auto text-xs text-brand-gray-light">
            {filtered.length} invoice siap dikirim
          </span>
        </div>
        <Table
          columns={columns as Parameters<typeof Table>[0]["columns"]}
          data={filtered as unknown as Record<string, unknown>[]}
          rowKey="id"
          emptyMessage="Tidak ada invoice yang menunggu print."
          onRowClick={(row) => setDetailTargetId(String(row.id))}
        />
      </div>

      <PrintPackModal
        open={showPack}
        invoices={filtered}
        title={`Print Semua — ${filtered.length} invoice`}
        onClose={() => setShowPack(false)}
        onDone={handlePackDone}
        hint="Periksa semua invoice di bawah. Print atau Simpan PDF, lalu semuanya pindah ke Approval."
      />

      <PrintInvoiceModal
        invoice={printTarget}
        onClose={() => setPrintTargetId(null)}
        onPrinted={(inv) => handlePrinted(inv.id, inv.invoice_number)}
      />

      <InvoiceDetailModal invoice={detailTarget} onClose={() => setDetailTargetId(null)} />
    </div>
  );
}
