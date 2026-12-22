"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { BillingInvoiceModal } from "@/components/BillingInvoiceModal";
import { InvoiceDetailModal } from "@/components/InvoiceDetailModal";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useData } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { invoiceBill, invoiceStage } from "@/lib/invoiceStage";
import { Check, Eye, Pencil } from "lucide-react";

// Antrian admin sales: bon yang sudah dicetak dari Invoice Kirim.
// Edit merapikan coretan sales. Konfirmasi mengirim bon bersih ke Finance dan History.
export default function SalesApprovalPage() {
  const { invoices, setDB, notify, addAudit } = useData();
  const { user } = useAuth();
  const [editId, setEditId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      invoices
        .filter((inv) => invoiceStage(inv) === "SALES_APPROVAL")
        .sort((a, b) => (a.created_at || "").localeCompare(b.created_at || "")),
    [invoices]
  );

  const editTarget = editId ? invoices.find((i) => i.id === editId) ?? null : null;
  const detailTarget = detailId ? invoices.find((i) => i.id === detailId) ?? null : null;
  const total = rows.reduce((sum, inv) => sum + invoiceBill(inv), 0);

  const confirm = (id: string) => {
    const inv = invoices.find((i) => i.id === id);
    if (!inv) return;
    const now = new Date().toISOString();
    const by = user?.name ?? "Admin Sales";
    setDB((db) => ({
      ...db,
      invoices: db.invoices.map((i) =>
        i.id === id
          ? { ...i, sales_approved_at: now, sales_approved_by: by, updated_at: now }
          : i
      ),
    }));
    addAudit({
      user_name: by,
      user_role: user?.role ?? "SALES_ADMIN",
      action: "APPROVE",
      module: "INVOICE",
      record_id: inv.invoice_number,
      old_value: "SALES_APPROVAL",
      new_value: "PRINT_TAGIHAN",
      ip_address: "local",
      device: "Web",
    });
    notify({
      title: "Bon Dikonfirmasi",
      message: `${inv.invoice_number} masuk Finance dan History.`,
      type: "SUCCESS",
      target_role: "FINANCE",
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Approval"
        breadcrumbs={[{ label: "Home", href: "/dashboard" }, { label: "Sales" }, { label: "Approval" }]}
      />

      <div className="rounded-2xl border border-brand-yellow/50 bg-brand-yellow/10 px-4 py-3 text-xs text-brand-gray-dark">
        Bon yang dicoret sales dirapikan di sini: edit item, retur, dan barcode. Setelah{" "}
        <strong>Konfirmasi</strong>, baris hilang dari daftar ini lalu masuk{" "}
        <strong>Finance → Print Tagihan</strong> dan <strong>Reports → History</strong>.
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="card py-3">
          <p className="text-2xl font-bold text-orange-600">{rows.length}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Menunggu Konfirmasi</p>
        </div>
        <div className="card py-3">
          <p className="text-2xl font-bold text-brand-black">{formatCurrency(total)}</p>
          <p className="text-xs text-brand-gray-mid mt-0.5">Nilai Tagihan</p>
        </div>
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="divide-y divide-brand-gray-border">
          {rows.map((inv) => (
            <div key={inv.id} className="p-4 flex flex-col md:flex-row md:items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-brand-black">{inv.invoice_number}</p>
                  <Badge variant="warning">Perlu dirapikan</Badge>
                </div>
                <p className="text-[11px] text-brand-gray-mid mt-0.5">
                  {inv.store_name} · {inv.sales_name} · {formatDate(inv.created_at)}
                </p>
                <p className="text-xs font-bold text-brand-black mt-1">{formatCurrency(invoiceBill(inv))}</p>
              </div>
              <div className="flex items-center gap-1 justify-end">
                <button
                  onClick={() => setDetailId(inv.id)}
                  className="p-1.5 rounded-lg hover:bg-blue-50 text-brand-gray-mid hover:text-blue-600"
                  title="Lihat"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                <Button size="sm" variant="secondary" icon={<Pencil className="w-3.5 h-3.5" />} onClick={() => setEditId(inv.id)}>
                  Edit
                </Button>
                <Button size="sm" icon={<Check className="w-3.5 h-3.5" />} onClick={() => confirm(inv.id)}>
                  Konfirmasi
                </Button>
              </div>
            </div>
          ))}
          {rows.length === 0 && (
            <p className="p-8 text-sm text-brand-gray-light text-center">
              Tidak ada bon yang menunggu. Invoice muncul di sini setelah Print di Invoice Kirim.
            </p>
          )}
        </div>
      </div>

      <BillingInvoiceModal invoice={editTarget} mode="CLEAN" onClose={() => setEditId(null)} />
      <InvoiceDetailModal invoice={detailTarget} onClose={() => setDetailId(null)} />
    </div>
  );
}
