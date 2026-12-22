"use client";

import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Barcode } from "@/components/Barcode";
import { downloadInvoicePdf } from "@/lib/invoicePdf";
import { invoiceBill, paymentMethodLabel } from "@/lib/invoiceStage";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useData } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import {
  CheckCircle2,
  Printer,
  RotateCcw,
  ScanLine,
  Send,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import type { Invoice, InvoiceItem, InvoiceReturn } from "@/types";

interface BillingInvoiceModalProps {
  invoice: Invoice | null;
  onClose: () => void;
  onSent?: (invoice: Invoice) => void;
  mode?: "BUAT" | "PRINT" | "CLEAN";
}

// Popup editable untuk tahap Print Tagihan dan Buat Tagihan.
// Di Print Tagihan, Kirim memindahkan invoice ke Buat Tagihan.
// Di Buat Tagihan, Kirim memindahkan invoice ke History.
export function BillingInvoiceModal({
  invoice,
  onClose,
  onSent,
  mode = "BUAT",
}: BillingInvoiceModalProps) {
  const { payments, invoice_returns, setDB, notify, addAudit } = useData();
  const { user } = useAuth();

  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [discount, setDiscount] = useState(0);
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [scanValue, setScanValue] = useState("");
  const [scanned, setScanned] = useState(false);
  const [showRetur, setShowRetur] = useState(false);
  const [newRetur, setNewRetur] = useState({ amount: "", note: "" });
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!invoice) return;
    setItems(invoice.items.map((it) => ({ ...it })));
    setDiscount(invoice.discount || 0);
    setDueDate(invoice.due_date || "");
    setNotes(invoice.notes || "");
    setScanValue("");
    setScanned(false);
    setShowRetur(false);
    setNewRetur({ amount: "", note: "" });
  }, [invoice?.id]);

  const subtotal = useMemo(
    () => items.reduce((a, it) => a + (it.quantity || 0) * (it.selling_price || 0), 0),
    [items]
  );
  const total = Math.max(0, subtotal - (discount || 0));
  const returnAmount = invoice?.return_amount || 0;
  const bill = Math.max(0, total - returnAmount);
  const paid = useMemo(
    () =>
      payments
        .filter((p) => p.invoice_id === invoice?.id)
        .reduce((a, p) => a + (p.amount || 0), 0),
    [payments, invoice?.id]
  );

  const availableReturns = useMemo(
    () =>
      invoice_returns
        .filter((r) => r.customer_id === invoice?.customer_id && r.remaining_amount > 0)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [invoice_returns, invoice?.customer_id]
  );

  if (!invoice) return null;

  const updateItem = (id: string, patch: Partial<InvoiceItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const nowIso = () => new Date().toISOString();

  const persistEdits = (extra?: Partial<Invoice>) => {
    const now = nowIso();
    setDB((db) => ({
      ...db,
      invoices: db.invoices.map((i) =>
        i.id === invoice.id
          ? {
              ...i,
              items,
              subtotal,
              discount,
              total,
              due_date: dueDate,
              notes,
              updated_at: now,
              ...extra,
            }
          : i
      ),
    }));
  };

  const validate = (): boolean => {
    if (items.length === 0) {
      notify({ title: "Invoice Kosong", message: "Minimal harus ada satu barang.", type: "ERROR" });
      return false;
    }
    if (total < returnAmount) {
      notify({
        title: "Total Terlalu Kecil",
        message: "Total invoice tidak boleh lebih kecil dari nilai retur yang sudah dilampirkan.",
        type: "ERROR",
      });
      return false;
    }
    return true;
  };

  const saveEdits = () => {
    if (!validate()) return;
    persistEdits();
    addAudit({
      user_name: user?.name ?? "Finance",
      user_role: user?.role ?? "FINANCE",
      action: "UPDATE",
      module: "INVOICE",
      record_id: invoice.invoice_number,
      old_value: formatCurrency(invoice.total),
      new_value: formatCurrency(total),
      ip_address: "local",
      device: "Web",
    });
    notify({
      title: "Invoice Diperbarui",
      message: `Perubahan ${invoice.invoice_number} tersimpan.`,
      type: "SUCCESS",
    });
  };

  const handlePrint = async () => {
    setPrinting(true);
    try {
      await downloadInvoicePdf({
        ...invoice,
        items,
        subtotal,
        discount,
        total,
        due_date: dueDate,
        notes,
      });
      const now = nowIso();
      setDB((db) => ({
        ...db,
        invoices: db.invoices.map((i) =>
          i.id === invoice.id
            ? {
                ...i,
                print_count: (i.print_count || 0) + 1,
                printed_at: now,
                printed_by: user?.name ?? "Finance",
                updated_at: now,
              }
            : i
        ),
      }));
      notify({
        title: "PDF Dibuat",
        message: `${invoice.invoice_number}.pdf berhasil diunduh.`,
        type: "SUCCESS",
      });
    } finally {
      setPrinting(false);
    }
  };

  const createReturn = () => {
    const amount = Number(newRetur.amount);
    if (!amount || amount <= 0) {
      notify({ title: "Nominal Retur", message: "Isi nominal retur lebih dari 0.", type: "ERROR" });
      return;
    }
    const now = nowIso();
    const ret: InvoiceReturn = {
      id: `ret${Date.now()}`,
      customer_id: invoice.customer_id,
      customer_name: invoice.store_name,
      amount,
      used_amount: 0,
      remaining_amount: amount,
      status: "AVAILABLE",
      note: newRetur.note,
      created_by: user?.name ?? "Finance",
      created_at: now,
    };
    setDB((db) => ({ ...db, invoice_returns: [ret, ...db.invoice_returns] }));
    setNewRetur({ amount: "", note: "" });
    notify({
      title: "Retur Disimpan",
      message:
        amount <= total
          ? `Retur ${formatCurrency(amount)} bisa dilampirkan ke invoice ini.`
          : `Retur ${formatCurrency(amount)} tersimpan, menunggu invoice dengan nominal yang cukup.`,
      type: "SUCCESS",
    });
  };

  const attachReturn = (ret: InvoiceReturn) => {
    if (ret.remaining_amount <= 0) return;
    if (returnAmount > 0) {
      notify({
        title: "Retur Sudah Ada",
        message: "Invoice ini sudah memiliki retur yang dilampirkan.",
        type: "WARNING",
      });
      return;
    }
    if (ret.remaining_amount > total) {
      notify({
        title: "Nominal Belum Cukup",
        message: `Retur ${formatCurrency(ret.remaining_amount)} lebih besar dari total invoice ${formatCurrency(total)}. Retur tetap tersimpan.`,
        type: "WARNING",
      });
      return;
    }
    const now = nowIso();
    setDB((db) => ({
      ...db,
      invoices: db.invoices.map((i) =>
        i.id === invoice.id
          ? { ...i, return_amount: ret.remaining_amount, updated_at: now }
          : i
      ),
      invoice_returns: db.invoice_returns.map((r) =>
        r.id === ret.id
          ? {
              ...r,
              used_amount: r.amount,
              remaining_amount: 0,
              status: "USED" as const,
              invoice_id: invoice.id,
              invoice_number: invoice.invoice_number,
              attached_at: now,
            }
          : r
      ),
    }));
    notify({
      title: "Retur Dilampirkan",
      message: `Retur ${formatCurrency(ret.remaining_amount)} dilampirkan ke ${invoice.invoice_number}.`,
      type: "SUCCESS",
    });
  };

  const handleScan = (value: string) => {
    setScanValue(value);
    const ok = value.trim().toUpperCase() === invoice.invoice_number.toUpperCase();
    setScanned(ok);
    if (ok) {
      notify({
        title: "Barcode Cocok",
        message: "Invoice terverifikasi. Tombol Kirim sudah tersedia.",
        type: "SUCCESS",
      });
    }
  };

  const handleSend = () => {
    if (!scanned) return;
    if (!validate()) return;
    const now = nowIso();
    const by = user?.name ?? "Finance";

    if (mode === "PRINT") {
      // Dari menu Print Tagihan, Kirim berarti lanjut ke Buat Tagihan.
      persistEdits({ tagihan_printed_at: now, tagihan_printed_by: by });
      addAudit({
        user_name: by,
        user_role: user?.role ?? "FINANCE",
        action: "SEND",
        module: "INVOICE",
        record_id: invoice.invoice_number,
        old_value: "PRINT_TAGIHAN",
        new_value: "BUAT_TAGIHAN",
        ip_address: "local",
        device: "Web",
      });
      notify({
        title: "Dikirim ke Buat Tagihan",
        message: `${invoice.invoice_number} dipindahkan ke Buat Tagihan.`,
        type: "SUCCESS",
      });
      onSent?.({ ...invoice, tagihan_printed_at: now });
    } else {
      // Dari menu Buat Tagihan, Kirim berarti selesai masuk ke History.
      persistEdits({ sent_at: now, sent_by: by });
      addAudit({
        user_name: by,
        user_role: user?.role ?? "FINANCE",
        action: "SEND",
        module: "INVOICE",
        record_id: invoice.invoice_number,
        old_value: "BUAT_TAGIHAN",
        new_value: "HISTORY",
        ip_address: "local",
        device: "Web",
      });
      notify({
        title: "Invoice Dikirim",
        message: `${invoice.invoice_number} dipindahkan ke History.`,
        type: "SUCCESS",
      });
      onSent?.({ ...invoice, sent_at: now });
    }
    onClose();
  };

  const invoicePayments = payments.filter((p) => p.invoice_id === invoice.id);

  return (
    <Modal
      open
      onClose={onClose}
      title={`${mode === "CLEAN" ? "Rapikan Bon" : mode === "PRINT" ? "Edit Tagihan" : "Buat Tagihan"} — ${invoice.invoice_number}`}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} icon={<X className="w-4 h-4" />}>
            Tutup
          </Button>
          {mode !== "PRINT" && (
            <Button
              variant="secondary"
              onClick={handlePrint}
              disabled={printing}
              icon={<Printer className="w-4 h-4" />}
            >
              {printing ? "Menyiapkan PDF..." : "Print Ulang"}
            </Button>
          )}
          <Button variant="secondary" onClick={saveEdits}>
            Simpan Perubahan
          </Button>
          {mode !== "CLEAN" && (
            <Button onClick={handleSend} disabled={!scanned} icon={<Send className="w-4 h-4" />}>
              {mode === "PRINT" ? "Kirim ke Buat Tagihan" : "Kirim"}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {mode === "CLEAN" && (
          <div className="rounded-xl border border-brand-yellow/40 bg-brand-yellow/10 px-3 py-2.5 text-xs text-brand-gray-dark">
            Rapikan bon yang dicoret sales: ubah item, scan barcode, dan catat retur. Simpan di sini.
            Konfirmasi ada di daftar Approval, lalu invoice pindah ke Finance dan History.
          </div>
        )}
        {/* Ringkasan */}
        <div className="rounded-2xl bg-brand-black text-white p-5 flex flex-col md:flex-row md:items-end gap-4">
          <div className="flex-1">
            <p className="text-[10px] uppercase tracking-wider text-white/60">Total Tagihan</p>
            <p className="text-3xl font-bold mt-1">{formatCurrency(bill)}</p>
            <p className="text-[11px] text-white/60 mt-1">
              {invoice.store_name} · {invoice.sales_name} · {invoice.payment_term_label}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 text-right">
            <div>
              <p className="text-[10px] uppercase text-white/60">Invoice</p>
              <p className="text-sm font-bold">{formatCurrency(total)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-white/60">Retur</p>
              <p className="text-sm font-bold text-brand-yellow">{formatCurrency(returnAmount)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-white/60">Terbayar</p>
              <p className="text-sm font-bold text-green-300">{formatCurrency(paid)}</p>
            </div>
          </div>
        </div>

        {/* Info + edit tanggal */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3 bg-brand-bg rounded-xl">
            <p className="text-[10px] text-brand-gray-light uppercase">Customer</p>
            <p className="text-xs font-bold text-brand-black mt-0.5">{invoice.store_name}</p>
          </div>
          <div className="p-3 bg-brand-bg rounded-xl">
            <p className="text-[10px] text-brand-gray-light uppercase">Sales</p>
            <p className="text-xs font-bold text-brand-black mt-0.5">{invoice.sales_name}</p>
          </div>
          <div className="p-3 bg-brand-bg rounded-xl">
            <p className="text-[10px] text-brand-gray-light uppercase">Tanggal Invoice</p>
            <p className="text-xs font-bold text-brand-black mt-0.5">{formatDate(invoice.created_at)}</p>
          </div>
          <Input
            label="Jatuh Tempo"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>

        {/* Edit barang */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-brand-gray-mid uppercase tracking-wide">
              Barang & Harga (bisa diedit)
            </p>
            <Badge variant="info">Tahap edit invoice</Badge>
          </div>
          <div className="rounded-xl border border-brand-gray-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px]">
                <thead>
                  <tr className="bg-brand-bg border-b border-brand-gray-border">
                    <th className="table-head text-left py-2 px-3">Produk</th>
                    <th className="table-head text-right py-2 px-3 w-24">Qty</th>
                    <th className="table-head text-right py-2 px-3 w-36">Harga</th>
                    <th className="table-head text-right py-2 px-3">Subtotal</th>
                    <th className="table-head w-8" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => (
                    <tr key={it.id} className="border-b border-brand-gray-border last:border-0">
                      <td className="py-2 px-3">
                        <p className="text-xs font-semibold text-brand-black">{it.product_name}</p>
                        <p className="text-[10px] text-brand-gray-light">{it.sku}</p>
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          className="form-input text-right"
                          value={it.quantity}
                          onChange={(e) =>
                            updateItem(it.id, { quantity: Number(e.target.value) })
                          }
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          className="form-input text-right"
                          value={it.selling_price}
                          onChange={(e) =>
                            updateItem(it.id, { selling_price: Number(e.target.value) })
                          }
                        />
                      </td>
                      <td className="py-2 px-3 text-xs text-right font-bold text-brand-black">
                        {formatCurrency((it.quantity || 0) * (it.selling_price || 0))}
                      </td>
                      <td className="py-2 px-3">
                        <button
                          onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                          className="p-1 rounded-lg hover:bg-red-50 text-brand-gray-light hover:text-red-500"
                          title="Hapus barang"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-xs text-brand-gray-light">
                        Tidak ada barang. Invoice tidak bisa dikirim.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3 mt-3">
            <div className="w-40">
              <Input
                label="Diskon"
                type="number"
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value))}
              />
            </div>
            <div className="text-right text-xs space-y-1">
              <p className="text-brand-gray-mid">
                Subtotal <span className="font-bold text-brand-black ml-2">{formatCurrency(subtotal)}</span>
              </p>
              <p className="text-brand-gray-mid">
                Total <span className="font-bold text-brand-black ml-2">{formatCurrency(total)}</span>
              </p>
              <p className="text-brand-gray-mid">
                Total Tagihan <span className="font-bold text-brand-black ml-2">{formatCurrency(bill)}</span>
              </p>
            </div>
          </div>
        </div>

        <Textarea
          label="Catatan Invoice"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Catatan tambahan untuk tagihan ini"
        />

        {/* Retur */}
        <div className="rounded-xl border border-brand-gray-border p-3">
          <div className="flex flex-wrap items-center gap-2">
            <RotateCcw className="w-4 h-4 text-orange-500" />
            <p className="text-xs font-bold text-brand-gray-mid uppercase tracking-wide">
              Retur Invoice
            </p>
            <Badge variant={returnAmount > 0 ? "success" : "default"}>
              {returnAmount > 0 ? `Dilampirkan ${formatCurrency(returnAmount)}` : "Belum ada retur"}
            </Badge>
            <Button
              size="sm"
              variant="secondary"
              className="ml-auto"
              onClick={() => setShowRetur((v) => !v)}
            >
              Tambah Retur
            </Button>
          </div>

          {showRetur && (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <Input
                  label="Nominal Retur Baru"
                  type="number"
                  value={newRetur.amount}
                  onChange={(e) => setNewRetur({ ...newRetur, amount: e.target.value })}
                  placeholder="0"
                  hint="Boleh lebih besar dari invoice saat ini."
                />
                <Input
                  label="Keterangan"
                  value={newRetur.note}
                  onChange={(e) => setNewRetur({ ...newRetur, note: e.target.value })}
                  placeholder="Contoh: retur barang rusak"
                />
                <Button variant="secondary" onClick={createReturn}>
                  Simpan Retur
                </Button>
              </div>

              <div>
                <p className="text-[10px] font-bold text-brand-gray-mid uppercase tracking-wide mb-1.5">
                  Saldo Retur Tersedia ({invoice.store_name})
                </p>
                <div className="rounded-xl border border-brand-gray-border divide-y divide-brand-gray-border overflow-hidden">
                  {availableReturns.map((r) => {
                    const canAttach = r.remaining_amount <= total && returnAmount === 0;
                    return (
                      <div key={r.id} className="px-3 py-2.5 flex flex-wrap items-center gap-3">
                        <div className="flex-1 min-w-[160px]">
                          <p className="text-xs font-bold text-brand-black">
                            {formatCurrency(r.remaining_amount)}
                          </p>
                          <p className="text-[10px] text-brand-gray-light">
                            {formatDate(r.created_at)} · {r.note || "Tanpa keterangan"}
                          </p>
                        </div>
                        <Badge variant={canAttach ? "success" : "warning"}>
                          {returnAmount > 0
                            ? "Invoice sudah memakai retur"
                            : canAttach
                            ? "Bisa dilampirkan"
                            : "Nominal invoice belum mencukupi"}
                        </Badge>
                        <Button
                          size="sm"
                          disabled={!canAttach}
                          onClick={() => attachReturn(r)}
                        >
                          Lampirkan
                        </Button>
                      </div>
                    );
                  })}
                  {availableReturns.length === 0 && (
                    <p className="p-3 text-xs text-brand-gray-light text-center">
                      Belum ada saldo retur untuk toko ini. Retur baru tetap bisa disimpan.
                    </p>
                  )}
                </div>
                <p className="text-[10px] text-brand-gray-light mt-1.5">
                  Retur hanya bisa dipakai satu kali. Jika nominal retur lebih besar dari invoice,
                  retur tetap tersimpan dan bisa dipakai pada invoice berikutnya.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Pembayaran aktual */}
        <div className="rounded-xl border border-brand-gray-border overflow-hidden">
          <div className="px-3 py-2 bg-brand-bg flex items-center gap-2">
            <Wallet className="w-3.5 h-3.5 text-blue-600" />
            <p className="text-[10px] font-bold text-brand-gray-mid uppercase tracking-wide">
              Pembayaran Aktual
            </p>
          </div>
          {invoicePayments.map((p) => (
            <div key={p.id} className="px-3 py-2 flex items-center gap-3 border-t border-brand-gray-border">
              <Badge variant="info">{paymentMethodLabel(p.payment_method)}</Badge>
              <p className="text-xs text-brand-gray-dark flex-1">{p.created_by}</p>
              <p className="text-xs font-bold text-green-600">{formatCurrency(p.amount)}</p>
            </div>
          ))}
          {invoicePayments.length === 0 && (
            <p className="px-3 py-3 text-xs text-brand-gray-light text-center">
              Belum ada informasi pembayaran.
            </p>
          )}
        </div>

        {/* Barcode & scan */}
        <div className="rounded-xl border border-brand-gray-border p-3">
          <div className="flex items-center gap-2 mb-2">
            <ScanLine className="w-4 h-4 text-brand-black" />
            <p className="text-xs font-bold text-brand-gray-mid uppercase tracking-wide">
              Scan Barcode Invoice
            </p>
            {scanned && (
              <Badge variant="success">
                <CheckCircle2 className="w-3 h-3 mr-0.5" /> Cocok
              </Badge>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <Barcode value={invoice.invoice_number} />
            <div className="space-y-2">
              <Input
                label="Hasil Scan / Nomor Invoice"
                value={scanValue}
                onChange={(e) => handleScan(e.target.value)}
                placeholder="Scan barcode atau ketik nomor invoice"
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleScan(invoice.invoice_number)}
                >
                  Simulasi Scan
                </Button>
                {scanned && <Badge variant="success">Tombol Kirim aktif</Badge>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
