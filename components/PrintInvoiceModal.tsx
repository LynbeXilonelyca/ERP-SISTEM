"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { InvoiceDocument } from "@/components/InvoiceDocument";
import { downloadInvoicePdf } from "@/lib/invoicePdf";
import { Download, Printer, X } from "lucide-react";
import type { Invoice } from "@/types";

interface PrintInvoiceModalProps {
  invoice: Invoice | null;
  onClose: () => void;
  onPrinted?: (invoice: Invoice) => void;
  printLabel?: string;
  mode?: "INVOICE" | "TAGIHAN";
}

// Semua proses print wajib lewat popup ini. Tombol Print ada di bawah
// dokumen, lalu PDF otomatis dibuat dan diunduh sesuai nomor invoice.
export function PrintInvoiceModal({
  invoice,
  onClose,
  onPrinted,
  printLabel = "Print",
  mode = "INVOICE",
}: PrintInvoiceModalProps) {
  const [working, setWorking] = useState<"print" | "save" | null>(null);

  if (!invoice) return null;

  const isTagihan = mode === "TAGIHAN";
  const title = isTagihan ? "Print Tagihan" : "Print Invoice";
  const nextStage = isTagihan ? "Finance" : "Approval";

  const finish = async (kind: "print" | "save") => {
    setWorking(kind);
    try {
      if (kind === "save") await downloadInvoicePdf(invoice);
      else window.print();
      onPrinted?.(invoice);
    } finally {
      setWorking(null);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`${title} — ${invoice.invoice_number}`}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} icon={<X className="w-4 h-4" />}>
            Tutup
          </Button>
          <Button
            variant="secondary"
            icon={<Download className="w-4 h-4" />}
            onClick={() => finish("save")}
            disabled={working !== null}
          >
            {working === "save" ? "Menyimpan..." : "Simpan PDF"}
          </Button>
          <Button
            icon={<Printer className="w-4 h-4" />}
            onClick={() => finish("print")}
            disabled={working !== null}
          >
            {working === "print" ? "Membuka cetak..." : printLabel}
          </Button>
        </>
      }
    >
      <div className="print-area space-y-3">
        <div className="rounded-xl border border-brand-yellow/40 bg-brand-yellow/10 px-3 py-2.5 text-xs text-brand-gray-dark">
          Periksa dokumen di bawah, seperti resi. <strong>Print</strong> membuka dialog cetak
          browser, <strong>Simpan PDF</strong> mengunduh <strong>{invoice.invoice_number}.pdf</strong>.
          Setelah salah satunya, invoice pindah ke tahap <strong>{nextStage}</strong>.
        </div>
        <InvoiceDocument invoice={invoice} />
      </div>
    </Modal>
  );
}
