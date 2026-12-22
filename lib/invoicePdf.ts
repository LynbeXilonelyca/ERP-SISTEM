import type { Invoice } from "@/types";
import { formatDate } from "@/lib/utils";

const rupiah = (n: number) =>
  `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(n || 0))}`;

// Generate PDF tagihan di sisi browser lalu unduh otomatis.
// Nama file selalu mengikuti nomor invoice.
export async function downloadInvoicePdf(invoice: Invoice): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 18;

  const line = (yy: number) => {
    doc.setDrawColor(190);
    doc.setLineWidth(0.3);
    doc.line(margin, yy, pageW - margin, yy);
  };

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(20);
  doc.text("TAGIHAN", margin, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text("ERP Sistem Distribusi", margin, y + 5.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(20);
  doc.text(invoice.invoice_number, pageW - margin, y, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(`Tanggal: ${formatDate(invoice.created_at)}`, pageW - margin, y + 5.5, {
    align: "right",
  });
  doc.text(
    `Jatuh tempo: ${invoice.due_date ? formatDate(invoice.due_date) : "-"}`,
    pageW - margin,
    y + 10.5,
    { align: "right" }
  );
  y += 16;
  line(y);
  y += 7;

  // Customer & sales
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text("KEPADA", margin, y);
  doc.text("SALES", pageW / 2 + 10, y);
  doc.setTextColor(20);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(invoice.store_name || invoice.customer_name, margin, y + 5.5);
  doc.text(invoice.sales_name, pageW / 2 + 10, y + 5.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(invoice.payment_term_label, pageW / 2 + 10, y + 10.5);
  y += 18;

  // Table header
  const colProduct = margin + 2;
  const colQty = pageW - margin - 42;
  const colPrice = pageW - margin - 24;
  const colSubtotal = pageW - margin;

  const tableHeader = () => {
    doc.setFillColor(244, 244, 245);
    doc.rect(margin, y, pageW - margin * 2, 7, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(90);
    doc.text("PRODUK", colProduct, y + 4.7);
    doc.text("QTY", colQty, y + 4.7, { align: "right" });
    doc.text("HARGA", colPrice, y + 4.7, { align: "right" });
    doc.text("SUBTOTAL", colSubtotal, y + 4.7, { align: "right" });
    y += 7;
    doc.setTextColor(20);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
  };

  tableHeader();

  invoice.items.forEach((it) => {
    if (y > pageH - 55) {
      doc.addPage();
      y = 18;
      tableHeader();
    }
    const nameLines = doc.splitTextToSize(it.product_name, 90) as string[];
    const rowH = Math.max(8, nameLines.length * 4.5 + 3);
    doc.text(nameLines, colProduct, y + 4.5);
    doc.text(String(it.quantity), colQty, y + 4.5, { align: "right" });
    doc.text(rupiah(it.selling_price), colPrice, y + 4.5, { align: "right" });
    doc.text(rupiah(it.subtotal), colSubtotal, y + 4.5, { align: "right" });
    y += rowH;
    line(y);
  });

  // Totals
  if (y > pageH - 70) {
    doc.addPage();
    y = 18;
  }
  y += 5;
  const labelX = pageW - margin - 55;
  const valueX = pageW - margin;
  const totalRow = (label: string, value: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 10 : 9);
    doc.setTextColor(bold ? 20 : 90);
    doc.text(label, labelX, y);
    doc.text(value, valueX, y, { align: "right" });
    y += 5.5;
  };

  totalRow("Subtotal", rupiah(invoice.subtotal));
  totalRow("Diskon", `-${rupiah(invoice.discount)}`);
  line(y - 2);
  y += 1;
  totalRow("Total", rupiah(invoice.total), true);
  if ((invoice.return_amount || 0) > 0) {
    totalRow("Retur", `-${rupiah(invoice.return_amount || 0)}`);
    totalRow("Total Tagihan", rupiah(invoiceBill(invoice)), true);
  }

  // Footer
  const footerY = pageH - 20;
  line(footerY - 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text(
    "Dokumen ini dicetak otomatis oleh sistem ERP. Simpan sebagai bukti penagihan.",
    margin,
    footerY
  );
  doc.setFont("helvetica", "bold");
  doc.text(invoice.invoice_number, pageW - margin, footerY, { align: "right" });

  doc.save(`${invoice.invoice_number}.pdf`);
}

// Dipakai untuk ringkasan total di PDF.
function invoiceBill(invoice: Invoice): number {
  return Math.max(0, (invoice.total || 0) - (invoice.return_amount || 0));
}
