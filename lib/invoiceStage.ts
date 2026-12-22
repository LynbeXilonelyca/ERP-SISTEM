import type { Invoice } from "@/types";

// Invoice yang boleh masuk proses penagihan Finance.
export function isBillingEligible(inv: Invoice): boolean {
  return inv.invoice_status === "CONFIRMED" || inv.invoice_status === "DELIVERED";
}

export type InvoiceStage =
  | "INVOICE_KIRIM"
  | "SALES_APPROVAL"
  | "PRINT_TAGIHAN"
  | "HISTORY"
  | "LAINNYA";

// Tahap ditentukan dari data yang tersimpan:
// - print_count 0                          -> Invoice Kirim (Belum Print)
// - sudah print && belum disetujui sales   -> Approval admin sales (rapikan bon)
// - sudah disetujui && belum masuk history lama -> Finance Print Tagihan
// - sent_at (data lama)                    -> History
export function invoiceStage(inv: Invoice): InvoiceStage {
  if (!isBillingEligible(inv)) return "LAINNYA";
  if ((inv.print_count ?? 0) === 0) return "INVOICE_KIRIM";
  if (!inv.sales_approved_at) return "SALES_APPROVAL";
  if (inv.sent_at) return "HISTORY";
  return "PRINT_TAGIHAN";
}

// Masuk history begitu admin sales mengonfirmasi, dan tetap tampil di Finance.
export function isHistoryInvoice(inv: Invoice): boolean {
  return !!inv.sales_approved_at || !!inv.sent_at;
}

// Nilai tagihan setelah retur yang dilampirkan.
export function invoiceBill(inv: Invoice): number {
  return Math.max(0, (inv.total || 0) - (inv.return_amount || 0));
}

// Metode pembayaran aktual dari transaksi. Jangan mengarang metode
// untuk invoice yang belum punya pembayaran.
export function paymentMethodLabel(method: string): string {
  const m = (method || "").toLowerCase();
  if (m.includes("giro")) return "Giro";
  if (m.includes("cash") || m.includes("tunai")) return "Cash";
  if (m.includes("transfer")) return "Transfer";
  return method || "Lainnya";
}

export function dayName(date: string): string {
  if (!date) return "";
  return new Intl.DateTimeFormat("id-ID", { weekday: "long" }).format(new Date(date));
}
