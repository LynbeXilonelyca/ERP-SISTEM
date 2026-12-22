"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { InvoiceDocument } from "@/components/InvoiceDocument";
import { downloadInvoicePdf } from "@/lib/invoicePdf";
import { invoiceBill } from "@/lib/invoiceStage";
import { formatCurrency } from "@/lib/utils";
import { Download, Printer, X } from "lucide-react";
import type { Invoice } from "@/types";

interface PrintPackModalProps {
  invoices: Invoice[];
  title: string;
  open: boolean;
  onClose: () => void;
  onDone?: () => void;
  hint?: string;
}

// Preview dulu, seperti resi. Print membuka dialog cetak browser.
// Simpan mengunduh PDF. Keduanya baru menandai dokumen selesai.
export function PrintPackModal({
  invoices,
  title,
  open,
  onClose,
  onDone,
  hint,
}: PrintPackModalProps) {
  const [working, setWorking] = useState<"print" | "save" | null>(null);
  if (!open || invoices.length === 0) return null;

  const total = invoices.reduce((sum, inv) => sum + invoiceBill(inv), 0);

  const finish = async (kind: "print" | "save") => {
    setWorking(kind);
    try {
      if (kind === "save") {
        for (const inv of invoices) {
          await downloadInvoicePdf(inv);
        }
      } else {
        window.print();
      }
      onDone?.();
    } finally {
      setWorking(null);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} icon={<X className="w-4 h-4" />}>
            Tutup
          </Button>
          <Button
            variant="secondary"
            icon={<Download className="w-4 h-4" />}
            disabled={working !== null}
            onClick={() => finish("save")}
          >
            {working === "save" ? "Menyimpan..." : "Simpan PDF"}
          </Button>
          <Button
            icon={<Printer className="w-4 h-4" />}
            disabled={working !== null}
            onClick={() => finish("print")}
          >
            {working === "print" ? "Membuka cetak..." : "Print"}
          </Button>
        </>
      }
    >
      <div className="print-area space-y-4">
        <div className="rounded-xl border border-brand-yellow/40 bg-brand-yellow/10 px-3 py-2.5 text-xs text-brand-gray-dark">
          {hint ??
            "Periksa dulu seperti resi. Print mencetak lewat browser, Simpan PDF mengunduh file. Setelah salah satunya, daftar ini pindah ke tahap berikutnya."}
        </div>
        <div className="rounded-2xl bg-brand-black text-white p-4 flex items-end justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-white/60">Rangkuman</p>
            <p className="text-2xl font-bold mt-1">{formatCurrency(total)}</p>
          </div>
          <p className="text-xs text-white/70">{invoices.length} invoice</p>
        </div>
        {invoices.map((inv) => (
          <InvoiceDocument key={inv.id} invoice={inv} />
        ))}
      </div>
    </Modal>
  );
}
