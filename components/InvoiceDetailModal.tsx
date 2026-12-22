"use client";

import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Badge, InvoiceStatusBadge, PaymentStatusBadge } from "@/components/ui/Badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useData } from "@/lib/store";
import { ArrowDownToLine, ArrowUpFromLine, Wallet } from "lucide-react";
import type { Invoice } from "@/types";

interface InvoiceDetailModalProps {
  invoice: Invoice | null;
  onClose: () => void;
}

function InfoCell({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="p-3 bg-brand-bg rounded-xl">
      <p className="text-[10px] text-brand-gray-light uppercase tracking-wide">{label}</p>
      <div className="text-xs font-bold text-brand-black mt-0.5">{value}</div>
    </div>
  );
}

export function InvoiceDetailModal({ invoice, onClose }: InvoiceDetailModalProps) {
  const { payments, movements, orders, purchases } = useData();

  if (!invoice) return null;

  const invoicePayments = payments.filter((p) => p.invoice_id === invoice.id);
  const paid = invoicePayments.reduce((a, p) => a + (p.amount || 0), 0);
  const outstanding = Math.max(0, invoice.total - paid);
  const isOrder = invoice.source === "ORDER";

  const order = invoice.order_id ? orders.find((o) => o.id === invoice.order_id) : undefined;
  const purchase = order ? purchases.find((p) => p.id === order.purchase_id) : undefined;

  const productIds = new Set(invoice.items.map((it) => it.product_id));

  // Barang masuk: kalau invoice berasal dari order, ambil item pembelian order tersebut.
  // Kalau invoice penjualan biasa, tampilkan riwayat stok masuk untuk produk yang dijual.
  const incoming = purchase
    ? purchase.items.map((it, idx) => ({
        key: `purchase-${idx}-${it.product_id}`,
        product_name: it.product_name,
        sku: it.sku,
        quantity: it.quantity,
        source: `${purchase.purchase_code} · ${purchase.supplier_name}`,
        date: purchase.created_at,
      }))
    : movements
        .filter((m) => m.movement_type === "PURCHASE" && productIds.has(m.product_id))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 8)
        .map((m) => ({
          key: `mv-${m.id}`,
          product_name: m.product_name,
          sku: m.sku,
          quantity: m.quantity,
          source: `Stok masuk · ${m.reference_id}`,
          date: m.created_at,
        }));

  // Barang keluar: item invoice + info pergerakan stok keluar bila tercatat.
  const outgoing = invoice.items.map((it) => {
    const mv = movements.find(
      (m) =>
        m.movement_type === "SALE" &&
        m.product_id === it.product_id &&
        (m.reference_id === invoice.invoice_number || m.reference_id === invoice.id)
    );
    return { ...it, movement: mv };
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Detail Invoice — ${invoice.invoice_number}`}
      size="xl"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Tutup
        </Button>
      }
    >
      <div className="space-y-4">
        {/* Ringkasan nilai + status */}
        <div className="rounded-2xl bg-brand-black text-white p-5 flex flex-col md:flex-row md:items-end gap-4">
          <div className="flex-1">
            <p className="text-[10px] uppercase tracking-wider text-white/60">Total Invoice</p>
            <p className="text-3xl font-bold mt-1">{formatCurrency(invoice.total)}</p>
            <p className="text-[11px] text-white/60 mt-1">
              {invoice.items.length} item · {invoice.store_name} · {invoice.sales_name}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-right">
            <div>
              <p className="text-[10px] uppercase text-white/60">Terbayar</p>
              <p className="text-sm font-bold text-green-300">{formatCurrency(paid)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-white/60">Sisa</p>
              <p className="text-sm font-bold text-brand-yellow">{formatCurrency(outstanding)}</p>
            </div>
          </div>
        </div>

        {/* Info utama */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <InfoCell label="Customer" value={invoice.store_name} />
          <InfoCell label="Sales" value={invoice.sales_name} />
          <InfoCell label="Tanggal Invoice" value={formatDate(invoice.created_at)} />
          <InfoCell label="Jatuh Tempo" value={invoice.due_date ? formatDate(invoice.due_date) : "—"} />
          <InfoCell label="Termin" value={invoice.payment_term_label} />
          <InfoCell label="Sumber" value={isOrder ? "Order / Pengadaan" : "Sesi Penjualan"} />
          <InfoCell label="Status Invoice" value={<InvoiceStatusBadge status={invoice.invoice_status} />} />
          <InfoCell label="Pembayaran" value={<PaymentStatusBadge status={invoice.payment_status} />} />
        </div>

        {order && (
          <div className="rounded-xl border border-brand-gray-border bg-brand-bg px-3 py-2.5 text-[11px] text-brand-gray-dark flex flex-wrap items-center gap-x-3 gap-y-1">
            <Badge variant="info">Order</Badge>
            <span>
              <strong>{order.order_code}</strong> · {order.supplier_name}
            </span>
            <span className="text-brand-gray-light">Pembelian {order.purchase_code}</span>
          </div>
        )}

        {/* Barang keluar */}
        <div>
          <p className="text-xs font-bold text-brand-gray-mid uppercase tracking-wide mb-2 flex items-center gap-1.5">
            <ArrowUpFromLine className="w-3.5 h-3.5 text-red-500" /> Barang Keluar
          </p>
          <div className="rounded-xl border border-brand-gray-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px]">
                <thead>
                  <tr className="bg-brand-bg border-b border-brand-gray-border">
                    <th className="table-head text-left py-2 px-3">Produk</th>
                    <th className="table-head text-right py-2 px-3">Qty</th>
                    <th className="table-head text-right py-2 px-3">Harga</th>
                    <th className="table-head text-right py-2 px-3">Subtotal</th>
                    <th className="table-head text-right py-2 px-3">Stok</th>
                  </tr>
                </thead>
                <tbody>
                  {outgoing.map((it) => (
                    <tr key={it.id} className="border-b border-brand-gray-border last:border-0">
                      <td className="py-2 px-3">
                        <p className="text-xs font-semibold text-brand-black">{it.product_name}</p>
                        <p className="text-[10px] text-brand-gray-light">{it.sku}</p>
                      </td>
                      <td className="py-2 px-3 text-xs text-right font-semibold">{it.quantity}</td>
                      <td className="py-2 px-3 text-xs text-right">{formatCurrency(it.selling_price)}</td>
                      <td className="py-2 px-3 text-xs text-right font-bold">{formatCurrency(it.subtotal)}</td>
                      <td className="py-2 px-3 text-[10px] text-right text-brand-gray-mid">
                        {it.movement ? `${it.movement.before_stock} → ${it.movement.after_stock}` : "—"}
                      </td>
                    </tr>
                  ))}
                  {outgoing.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-xs text-brand-gray-light">
                        Tidak ada barang pada invoice ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Barang masuk */}
        <div>
          <p className="text-xs font-bold text-brand-gray-mid uppercase tracking-wide mb-2 flex items-center gap-1.5">
            <ArrowDownToLine className="w-3.5 h-3.5 text-green-600" /> Barang Masuk
          </p>
          <p className="text-[10px] text-brand-gray-light mb-2">
            {purchase
              ? "Barang yang masuk dari pembelian untuk order ini."
              : "Riwayat stok masuk untuk produk yang ada di invoice ini."}
          </p>
          <div className="rounded-xl border border-brand-gray-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px]">
                <thead>
                  <tr className="bg-brand-bg border-b border-brand-gray-border">
                    <th className="table-head text-left py-2 px-3">Produk</th>
                    <th className="table-head text-right py-2 px-3">Qty Masuk</th>
                    <th className="table-head text-left py-2 px-3">Sumber</th>
                    <th className="table-head text-right py-2 px-3">Tanggal</th>
                  </tr>
                </thead>
                <tbody>
                  {incoming.map((it) => (
                    <tr key={it.key} className="border-b border-brand-gray-border last:border-0">
                      <td className="py-2 px-3">
                        <p className="text-xs font-semibold text-brand-black">{it.product_name}</p>
                        <p className="text-[10px] text-brand-gray-light">{it.sku}</p>
                      </td>
                      <td className="py-2 px-3 text-xs text-right font-semibold text-green-600">{it.quantity}</td>
                      <td className="py-2 px-3 text-[10px] text-brand-gray-dark">{it.source}</td>
                      <td className="py-2 px-3 text-[10px] text-right text-brand-gray-mid">{formatDate(it.date)}</td>
                    </tr>
                  ))}
                  {incoming.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-4 text-center text-xs text-brand-gray-light">
                        Belum ada catatan barang masuk untuk produk di invoice ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Riwayat pembayaran */}
        <div>
          <p className="text-xs font-bold text-brand-gray-mid uppercase tracking-wide mb-2 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-blue-600" /> Pembayaran Diterima
          </p>
          <div className="rounded-xl border border-brand-gray-border divide-y divide-brand-gray-border overflow-hidden">
            {invoicePayments.map((p) => (
              <div key={p.id} className="px-3 py-2.5 flex items-center gap-3">
                <Badge variant={p.payment_method.toLowerCase().includes("giro") ? "warning" : p.payment_method.toLowerCase().includes("cash") || p.payment_method.toLowerCase().includes("tunai") ? "success" : "info"}>
                  {p.payment_method}
                </Badge>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-brand-black truncate">{p.customer_name}</p>
                  <p className="text-[10px] text-brand-gray-light">
                    {formatDate(p.created_at)} · dicatat {p.created_by}
                  </p>
                </div>
                <p className="text-xs font-bold text-green-600">{formatCurrency(p.amount)}</p>
              </div>
            ))}
            {invoicePayments.length === 0 && (
              <p className="p-4 text-xs text-brand-gray-light text-center">
                Belum ada pembayaran yang tercatat untuk invoice ini.
              </p>
            )}
          </div>
        </div>

        {/* Total */}
        <div className="flex justify-end">
          <div className="w-60 space-y-1 text-xs">
            <div className="flex justify-between text-brand-gray-mid">
              <span>Subtotal</span>
              <span>{formatCurrency(invoice.subtotal)}</span>
            </div>
            <div className="flex justify-between text-brand-gray-mid">
              <span>Diskon</span>
              <span>-{formatCurrency(invoice.discount)}</span>
            </div>
            <div className="flex justify-between font-bold text-brand-black text-sm pt-1 border-t border-brand-gray-border">
              <span>Total</span>
              <span>{formatCurrency(invoice.total)}</span>
            </div>
            <div className="flex justify-between text-brand-gray-mid">
              <span>Sudah dibayar</span>
              <span>{formatCurrency(paid)}</span>
            </div>
            <div className="flex justify-between font-bold text-red-500">
              <span>Sisa tagihan</span>
              <span>{formatCurrency(outstanding)}</span>
            </div>
          </div>
        </div>

        {invoice.notes && (
          <p className="text-[11px] text-brand-gray-mid bg-brand-bg rounded-xl p-3">
            Catatan: {invoice.notes}
          </p>
        )}
      </div>
    </Modal>
  );
}
