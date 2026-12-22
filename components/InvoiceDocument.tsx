"use client";

import { formatCurrency, formatDate } from "@/lib/utils";
import { invoiceBill } from "@/lib/invoiceStage";
import { Barcode } from "@/components/Barcode";
import type { Invoice } from "@/types";

export function InvoiceDocument({
  invoice,
  showBarcode = true,
}: {
  invoice: Invoice;
  showBarcode?: boolean;
}) {
  return (
    <div className="bg-white p-6 rounded-xl border border-brand-gray-border">
      <div className="flex items-start justify-between border-b border-gray-300 pb-4">
        <div>
          <p className="text-xl font-bold text-brand-black">TAGIHAN</p>
          <p className="text-xs text-brand-gray-mid">ERP Sistem Distribusi</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold text-brand-black">{invoice.invoice_number}</p>
          <p className="text-xs text-brand-gray-light">{formatDate(invoice.created_at)}</p>
          <p className="text-[10px] text-brand-gray-light mt-0.5">
            Jatuh tempo {invoice.due_date ? formatDate(invoice.due_date) : "—"}
          </p>
        </div>
      </div>

      <div className="flex justify-between items-end py-4">
        <div>
          <p className="text-[10px] text-brand-gray-light uppercase">Kepada</p>
          <p className="text-sm font-bold text-brand-black">
            {invoice.customer_name || invoice.store_name}
          </p>
          <p className="text-xs text-brand-gray-mid">{invoice.store_name}</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] text-brand-gray-light uppercase">Sales</p>
          <p className="text-sm font-bold text-brand-black">{invoice.sales_name}</p>
          <p className="text-xs text-brand-gray-mid">{invoice.payment_term_label}</p>
        </div>
      </div>

      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-gray-300">
            <th className="text-left py-2 text-brand-gray-mid">Produk</th>
            <th className="text-right py-2 text-brand-gray-mid">Qty</th>
            <th className="text-right py-2 text-brand-gray-mid">Harga</th>
            <th className="text-right py-2 text-brand-gray-mid">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((it) => (
            <tr key={it.id} className="border-b border-gray-100">
              <td className="py-2 font-semibold text-brand-black">{it.product_name}</td>
              <td className="py-2 text-right">{it.quantity}</td>
              <td className="py-2 text-right">{formatCurrency(it.selling_price)}</td>
              <td className="py-2 text-right font-semibold">
                {formatCurrency(it.selling_price * it.quantity)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex justify-end mt-4">
        <div className="w-60 space-y-1 text-xs">
          <div className="flex justify-between text-brand-gray-mid">
            <span>Subtotal</span>
            <span>{formatCurrency(invoice.subtotal)}</span>
          </div>
          <div className="flex justify-between text-brand-gray-mid">
            <span>Diskon</span>
            <span>-{formatCurrency(invoice.discount)}</span>
          </div>
          <div className="flex justify-between font-bold text-brand-black text-sm pt-1 border-t border-gray-300">
            <span>Total</span>
            <span>{formatCurrency(invoice.total)}</span>
          </div>
          {(invoice.return_amount || 0) > 0 && (
            <>
              <div className="flex justify-between text-brand-gray-mid">
                <span>Retur</span>
                <span>-{formatCurrency(invoice.return_amount || 0)}</span>
              </div>
              <div className="flex justify-between font-bold text-brand-black">
                <span>Total Tagihan</span>
                <span>{formatCurrency(invoiceBill(invoice))}</span>
              </div>
            </>
          )}
        </div>
      </div>

      {showBarcode && (
        <div className="mt-5 flex justify-center">
          <Barcode value={invoice.invoice_number} className="w-full max-w-xs" />
        </div>
      )}
    </div>
  );
}
