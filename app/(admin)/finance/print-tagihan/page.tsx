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
import { invoiceBill, invoiceStage } from "@/lib/invoiceStage";
import { Eye, Printer, PrinterCheck, Send } from "lucide-react";

// Finance hanya menerima bon yang sudah dirapikan admin sales.
// Print di sini adalah paket tagihan (rangkuman + invoice) untuk sales menagih.
export default function PrintTagihanPage() {
  const { invoices, setDB, notify, addAudit } = useData();
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [printId, setPrintId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [showPack, setShowPack] = useState(false);

  const rows = useMemo(
    () =>
      invoices
        .filter((inv) => invoiceStage(inv) === "PRINT_TAGIHAN")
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

  const printTarget = printId ? invoices.find((i) => i.id === printId) ?? null : null;
  const detailTarget = detailId ? invoices.find((i) => i.id === detailId) ?? null : null;
  const totalBill = rows.reduce((sum, inv) => sum + invoiceBill(inv), 0);

  const markPrinted = (ids: string[]) => {
    if (ids.length === 0) return;
    const now = new Date().toISOString();
    const by = user?.name ?? "Finance";
    const idSet = new Set(ids);
    setDB((db) => ({
      ...db,
      invoices: db.invoices.map((i) =>
        idSet.has(i.id)
          ? {
              ...i,
              tagihan_printed_at: now,
              tagihan_printed_by: by,
              updated_at: now,
            }
          : i
      ),
    }));
    addAudit({
      user_name: by,
      user_role: user?.role ?? "FINANCE",
      action: "PRINT",
      module: "INVOICE",
      record_id: ids.length === 1 ? ids[0] : `${ids.length} tagihan`,
      old_value: "PRINT_TAGIHAN",
      new_value: "TAGIHAN_DICETAK",
      ip_address: "local",
      device: "Web",
    });
  };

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
      key: "bill",
      label: "Tagihan",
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
      key: "stage",
      label: "Cetak",
      render: (_: unknown, row: (typeof rows)[0]) =>
        row.tagihan_printed_at ? (
          <Badge variant="success">Sudah dicetak</Badge>
        ) : (
          <Badge variant="info">Siap cetak</Badge>
        ),
    },
    {
      key: "actions",
      label: "",
      render: (_: unknown, row: (typeof rows)[0]) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setDetailId(row.id);
            }}
            className="p-1.5 rounded-lg hover:bg-blue-50 text-brand-gray-mid hover:text-blue-600"
            title="Lihat"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <Button
            size="sm"
            icon={<Printer className="w-3.5 h-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              setPrintId(row.id);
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
        title="Print Tagihan"
        breadcrumbs={[{ label: "Home", href: "/dashboard" }, { label: "Finance" }, { label: "Print Tagihan" }]}
        actions={
          <Button
            icon={<PrinterCheck className="w-4 h-4" />}
            disabled={filtered.length === 0}
            onClick={() => setShowPack(true)}
          >
            {`Print Semua (${filtered.length})`}
          </Button>
        }
      />

      <div className="rounded-2xl border border-brand-yellow/50 bg-brand-yellow/10 px-4 py-3 text-xs text-brand-gray-dark flex items-start gap-2">
        <Send className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <p>
          Daftar ini hanya <strong>bon bersih</strong> yang sudah dikonfirmasi admin sales.
          Print menghasilkan rangkuman dan invoice untuk sales menagih. Hasil tagihan dicatat
          di menu <strong>Session</strong>.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="card py-3">
          <p className="text-2xl font-bold text-brand-black">{rows.length}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Invoice Bersih</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-brand-black">{formatCurrency(totalBill)}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Total Harus Ditagih</p>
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
          <span className="ml-auto text-xs text-brand-gray-light">{filtered.length} invoice</span>
        </div>
        <Table
          columns={columns as Parameters<typeof Table>[0]["columns"]}
          data={filtered as unknown as Record<string, unknown>[]}
          rowKey="id"
          emptyMessage="Belum ada bon bersih. Menunggu konfirmasi admin sales."
          onRowClick={(row) => setDetailId(String(row.id))}
        />
      </div>

      <PrintPackModal
        open={showPack}
        invoices={filtered}
        title={`Paket Tagihan — ${filtered.length} invoice`}
        hint="Ini paket yang diberikan ke sales: rangkuman di atas, lalu tiap invoice. Print atau Simpan PDF."
        onClose={() => setShowPack(false)}
        onDone={() => {
          markPrinted(filtered.map((i) => i.id));
          setShowPack(false);
          notify({
            title: "Tagihan Dicetak",
            message: `${filtered.length} invoice siap dibawa sales. Pembayaran dicatat di Session.`,
            type: "SUCCESS",
          });
        }}
      />

      <PrintInvoiceModal
        invoice={printTarget}
        mode="TAGIHAN"
        onClose={() => setPrintId(null)}
        onPrinted={(inv) => {
          markPrinted([inv.id]);
          setPrintId(null);
          notify({
            title: "Tagihan Dicetak",
            message: `${inv.invoice_number} siap dibawa sales.`,
            type: "SUCCESS",
          });
        }}
      />
      <InvoiceDetailModal invoice={detailTarget} onClose={() => setDetailId(null)} />
    </div>
  );
}
