"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { SearchInput, Select } from "@/components/ui/Input";
import { Table, Pagination } from "@/components/ui/Table";
import { SessionStatusBadge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { InvoiceDetailModal } from "@/components/InvoiceDetailModal";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useData } from "@/lib/store";
import { Eye, LockKeyhole } from "lucide-react";
import type { SalesSession } from "@/types";

// History hanya berisi session yang sudah selesai alurnya. Session yang masih
// berjalan (ACTIVE / SUBMITTED / REVIEWED) dikelola di menu Session Sales.
const FINAL_STATUS_OPTIONS = [
  { value: "APPROVED", label: "Disetujui" },
  { value: "CANCELLED", label: "Dibatalkan" },
];

const isHistorySession = (s: SalesSession) =>
  s.status === "APPROVED" || s.status === "CANCELLED";

export default function SalesHistoryPage() {
  const { sessions, invoices } = useData();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [invoiceDetailId, setInvoiceDetailId] = useState<string | null>(null);

  const history = useMemo(() => sessions.filter(isHistorySession), [sessions]);

  const filtered = useMemo(
    () =>
      history.filter((s) => {
        const matchSearch =
          !search ||
          s.session_code.toLowerCase().includes(search.toLowerCase()) ||
          s.sales_name.toLowerCase().includes(search.toLowerCase());
        const matchStatus = !statusFilter || s.status === statusFilter;
        return matchSearch && matchStatus;
      }),
    [history, search, statusFilter]
  );

  const perPage = 10;
  const paginated = filtered.slice((page - 1) * perPage, page * perPage);

  const columns = [
    {
      key: "session_code",
      label: "Session",
      render: (_: unknown, row: SalesSession) => (
        <div>
          <p className="text-xs font-bold text-brand-black">{row.session_code}</p>
          <p className="text-[10px] text-brand-gray-light">Periode {row.period}</p>
        </div>
      ),
    },
    {
      key: "sales_name",
      label: "Sales",
      render: (_: unknown, row: SalesSession) => (
        <div>
          <p className="text-xs font-semibold text-brand-black">{row.sales_name}</p>
          <p className="text-[10px] text-brand-gray-light">
            {row.supir_name ? `Supir: ${row.supir_name} · Kenek: ${row.kenek_name ?? "-"}` : "Belum ada kru"}
          </p>
        </div>
      ),
    },
    {
      key: "route_name",
      label: "Jalur",
      render: (v: unknown) => <span className="text-xs text-brand-gray-dark">{String(v || "—")}</span>,
    },
    {
      key: "start_day",
      label: "Mulai",
      render: (v: unknown) => <span className="text-xs text-brand-gray-mid">{formatDate(String(v))}</span>,
    },
    {
      key: "status",
      label: "Status",
      render: (v: unknown) => <SessionStatusBadge status={String(v)} />,
    },
    {
      key: "total_invoices",
      label: "Invoice",
      render: (v: unknown) => <span className="text-sm font-bold text-brand-black">{String(v)}</span>,
    },
    {
      key: "total_revenue",
      label: "Pendapatan",
      render: (v: unknown) => <span className="text-xs font-semibold text-brand-black">{formatCurrency(Number(v))}</span>,
    },
    {
      key: "total_collected",
      label: "Ditagih",
      render: (_: unknown, row: SalesSession) => (
        <div>
          <p className="text-xs font-semibold text-green-600">{formatCurrency(row.total_collected)}</p>
          {row.total_revenue > 0 && (
            <p className="text-[10px] text-brand-gray-light">
              {Math.round((row.total_collected / row.total_revenue) * 100)}%
            </p>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (_: unknown, row: SalesSession) => (
        <div className="flex justify-end">
          <button
            onClick={() => setDetailId(row.id)}
            className="p-1.5 rounded-lg hover:bg-blue-50 text-brand-gray-mid hover:text-blue-600 transition-colors"
            title="Lihat detail"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const detail = detailId ? history.find((s) => s.id === detailId) : null;
  const detailInvoices = detail
    ? invoices
        .filter((i) => i.session_id === detail.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="History Session Sales"
        breadcrumbs={[{ label: "Home", href: "/dashboard" }, { label: "Reports" }, { label: "History Penjualan" }]}
      />

      <div className="rounded-2xl border border-brand-gray-border bg-brand-bg/60 px-4 py-3 flex items-start gap-2 text-xs text-brand-gray-mid leading-relaxed">
        <LockKeyhole className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <p>
          Halaman ini <strong>read-only</strong>. Berisi session Sales yang sudah selesai alurnya
          (Disetujui / Dibatalkan). Tidak ada tombol Buat Sesi maupun Kirim — keduanya ada di menu{" "}
          <strong>Session</strong>.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total History", value: history.length },
          { label: "Disetujui", value: history.filter((s) => s.status === "APPROVED").length },
          { label: "Dibatalkan", value: history.filter((s) => s.status === "CANCELLED").length },
          { label: "Total Invoice", value: history.reduce((a, s) => a + (s.total_invoices || 0), 0) },
        ].map((s) => (
          <div key={s.label} className="card py-3">
            <p className="text-2xl font-bold text-brand-black">{s.value}</p>
            <p className="text-xs text-brand-gray-mid mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 p-4 border-b border-brand-gray-border">
          <SearchInput
            value={search}
            onChange={(v) => { setSearch(v); setPage(1); }}
            placeholder="Cari session / sales..."
            className="w-64"
          />
          <Select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            options={FINAL_STATUS_OPTIONS}
            placeholder="Semua Status"
            className="w-48"
          />
          {(search || statusFilter) && (
            <button
              className="text-xs text-brand-gray-mid hover:text-brand-black"
              onClick={() => { setSearch(""); setStatusFilter(""); setPage(1); }}
            >
              Reset
            </button>
          )}
          <span className="ml-auto text-xs text-brand-gray-light">{filtered.length} session</span>
        </div>
        <Table
          columns={columns as Parameters<typeof Table>[0]["columns"]}
          data={paginated as unknown as Record<string, unknown>[]}
          rowKey="id"
        />
        {filtered.length === 0 && (
          <p className="p-6 text-center text-xs text-brand-gray-light">
            Belum ada session yang selesai. Session yang masih berjalan ada di menu Session.
          </p>
        )}
        {filtered.length > perPage && (
          <div className="p-4 border-t border-brand-gray-border">
            <Pagination
              currentPage={page}
              totalPages={Math.ceil(filtered.length / perPage)}
              total={filtered.length}
              perPage={perPage}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      <Modal
        open={!!detail}
        onClose={() => setDetailId(null)}
        title={detail?.session_code ?? "Detail Session"}
        size="md"
        footer={<Button variant="secondary" onClick={() => setDetailId(null)}>Tutup</Button>}
      >
        {detail && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-brand-bg rounded-xl">
                <p className="text-[10px] text-brand-gray-light uppercase">Sales</p>
                <p className="text-xs font-bold text-brand-black">{detail.sales_name}</p>
              </div>
              <div className="p-3 bg-brand-bg rounded-xl">
                <p className="text-[10px] text-brand-gray-light uppercase">Jalur</p>
                <p className="text-xs font-bold text-brand-black">{detail.route_name ?? "—"}</p>
              </div>
              <div className="p-3 bg-brand-bg rounded-xl">
                <p className="text-[10px] text-brand-gray-light uppercase">Supir</p>
                <p className="text-xs font-bold text-brand-black">{detail.supir_name ?? "—"}</p>
              </div>
              <div className="p-3 bg-brand-bg rounded-xl">
                <p className="text-[10px] text-brand-gray-light uppercase">Kenek</p>
                <p className="text-xs font-bold text-brand-black">{detail.kenek_name ?? "—"}</p>
              </div>
            </div>
            <DetailRow label="Status" value={<SessionStatusBadge status={detail.status} />} />
            <DetailRow label="Periode" value={detail.period} />
            <DetailRow label="Pendapatan" value={formatCurrency(detail.total_revenue)} />
            <DetailRow label="Ditagih" value={formatCurrency(detail.total_collected)} />
            <DetailRow label="Komisi" value={formatCurrency(detail.total_commission)} />
            {detail.bonus_amount > 0 && <DetailRow label="Bonus" value={formatCurrency(detail.bonus_amount)} />}

            <div className="pt-2">
              <p className="text-xs font-bold text-brand-gray-mid uppercase tracking-wide mb-2">
                Invoice dalam Session ({detailInvoices.length})
              </p>
              <div className="rounded-xl border border-brand-gray-border divide-y divide-brand-gray-border overflow-hidden">
                {detailInvoices.map((inv) => (
                  <button
                    key={inv.id}
                    onClick={() => setInvoiceDetailId(inv.id)}
                    className="w-full text-left px-3 py-2.5 flex items-center gap-3 hover:bg-brand-bg transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-brand-black truncate">{inv.invoice_number}</p>
                      <p className="text-[10px] text-brand-gray-light">
                        {inv.store_name} · {formatDate(inv.created_at)} · {inv.payment_status}
                      </p>
                    </div>
                    <p className="text-xs font-bold text-brand-black">{formatCurrency(inv.total)}</p>
                    <Eye className="w-3.5 h-3.5 text-brand-gray-light" />
                  </button>
                ))}
                {detailInvoices.length === 0 && (
                  <p className="p-4 text-xs text-brand-gray-light text-center">
                    Belum ada invoice di session ini.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <InvoiceDetailModal
        invoice={invoiceDetailId ? invoices.find((i) => i.id === invoiceDetailId) ?? null : null}
        onClose={() => setInvoiceDetailId(null)}
      />
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between items-center text-xs">
      <span className="text-brand-gray-mid">{label}</span>
      <span className="font-bold text-brand-black">{value}</span>
    </div>
  );
}
