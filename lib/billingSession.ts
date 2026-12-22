import type { BillingSession, Invoice, Payment } from "@/types";
import { invoiceBill, paymentMethodLabel } from "@/lib/invoiceStage";

// Kumpulan invoice yang tergabung dalam satu session penagihan.
export function invoicesOfSession(session: BillingSession, invoices: Invoice[]): Invoice[] {
  const ids = new Set(session.invoice_ids);
  return invoices.filter((i) => ids.has(i.id));
}

export function paymentsOfInvoice(invoiceId: string, payments: Payment[]): Payment[] {
  return payments.filter((p) => p.invoice_id === invoiceId);
}

export function paidOfInvoice(invoiceId: string, payments: Payment[]): number {
  return paymentsOfInvoice(invoiceId, payments).reduce((a, p) => a + (p.amount || 0), 0);
}

export type MethodTotal = { label: string; amount: number };

// Rekap metode pembayaran aktual dari transaksi, bukan tebakan.
export function paymentBreakdown(invoiceIds: string[], payments: Payment[]): MethodTotal[] {
  const ids = new Set(invoiceIds);
  const map = new Map<string, number>();
  payments
    .filter((p) => ids.has(p.invoice_id))
    .forEach((p) => {
      const label = paymentMethodLabel(p.payment_method);
      map.set(label, (map.get(label) || 0) + (p.amount || 0));
    });
  return Array.from(map.entries())
    .map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => b.amount - a.amount);
}

export interface SessionSummary {
  invoices: Invoice[];
  totalInvoices: number;
  totalAmount: number;
  totalReturn: number;
  totalBill: number;
  totalPaid: number;
  totalOutstanding: number;
  cash: number;
  transfer: number;
  giro: number;
  percentage: number;
  breakdown: MethodTotal[];
}

export function sessionSummary(
  session: BillingSession,
  invoices: Invoice[],
  payments: Payment[]
): SessionSummary {
  const list = invoicesOfSession(session, invoices);
  const totalAmount = list.reduce((a, i) => a + (i.total || 0), 0);
  const totalReturn = list.reduce((a, i) => a + (i.return_amount || 0), 0);
  const totalBill = list.reduce((a, i) => a + invoiceBill(i), 0);
  const totalPaid = list.reduce((a, i) => a + paidOfInvoice(i.id, payments), 0);
  const breakdown = paymentBreakdown(list.map((i) => i.id), payments);
  const amountOf = (label: string) =>
    breakdown.find((b) => b.label === label)?.amount ?? 0;

  return {
    invoices: list,
    totalInvoices: list.length,
    totalAmount,
    totalReturn,
    totalBill,
    totalPaid,
    totalOutstanding: Math.max(0, totalBill - totalPaid),
    cash: amountOf("Cash"),
    transfer: amountOf("Transfer"),
    giro: amountOf("Giro"),
    percentage: totalBill > 0 ? Math.min(100, Math.round((totalPaid / totalBill) * 100)) : 0,
    breakdown,
  };
}

export interface StoreGroup {
  key: string;
  store_name: string;
  sales_name: string;
  invoices: Invoice[];
  totalAmount: number;
  totalReturn: number;
  totalBill: number;
  totalPaid: number;
  totalOutstanding: number;
  breakdown: MethodTotal[];
  hasPayment: boolean;
}

// Tampilan session dikelompokkan per toko.
export function groupByStore(invoices: Invoice[], payments: Payment[]): StoreGroup[] {
  const map = new Map<string, Invoice[]>();
  invoices.forEach((inv) => {
    const key = inv.customer_id || inv.store_name;
    map.set(key, [...(map.get(key) || []), inv]);
  });

  return Array.from(map.entries())
    .map(([key, list]) => {
      const totalAmount = list.reduce((a, i) => a + (i.total || 0), 0);
      const totalReturn = list.reduce((a, i) => a + (i.return_amount || 0), 0);
      const totalBill = list.reduce((a, i) => a + invoiceBill(i), 0);
      const totalPaid = list.reduce((a, i) => a + paidOfInvoice(i.id, payments), 0);
      const breakdown = paymentBreakdown(list.map((i) => i.id), payments);
      return {
        key,
        store_name: list[0].store_name,
        sales_name: list[0].sales_name,
        invoices: list.sort((a, b) => (a.due_date || "").localeCompare(b.due_date || "")),
        totalAmount,
        totalReturn,
        totalBill,
        totalPaid,
        totalOutstanding: Math.max(0, totalBill - totalPaid),
        breakdown,
        hasPayment: totalPaid > 0,
      };
    })
    .sort((a, b) => a.store_name.localeCompare(b.store_name));
}
