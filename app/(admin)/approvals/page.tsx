"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { InvoiceDetailModal } from "@/components/InvoiceDetailModal";
import { Textarea } from "@/components/ui/Input";
import { useData } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { formatCurrency, formatDate } from "@/lib/utils";
import { minQtyOf } from "@/lib/productPricing";
import type { ProductPrice } from "@/types";
import {
  FileText,
  ShoppingCart,
  Tag,
  CalendarClock,
  Check,
  X,
  Eye,
  Wallet,
} from "lucide-react";

type Tab = "invoice" | "purchase" | "price" | "session" | "tagihan";

type Decision =
  | { type: "INVOICE"; approve: boolean; id: string }
  | { type: "PURCHASE"; approve: boolean; id: string }
  | { type: "PRICE"; approve: boolean; id: string }
  | { type: "SESSION"; approve: boolean; id: string }
  | { type: "COLLECTION"; approve: boolean; id: string };

export default function ApprovalsPage() {
  const {
    purchases,
    sessions,
    invoices,
    price_change_requests,
    orders,
    products,
    settings,
    payments,
    commissions,
    collection_reports,
    setDB,
    addAudit,
    notify,
    recalcInventory,
    recalcSessionTotals,
  } = useData();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("invoice");
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState<{ type: "INVOICE" | "PURCHASE"; id: string } | null>(null);
  const [invoiceDetailId, setInvoiceDetailId] = useState<string | null>(null);

  const pendingInvoices = useMemo(
    () => invoices.filter((i) => i.invoice_status === "PENDING_SUPER").sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [invoices]
  );
  const pendingPurchases = useMemo(() => purchases.filter((p) => p.status === "SUBMITTED"), [purchases]);
  const pendingPrice = useMemo(() => price_change_requests.filter((r) => r.status === "PENDING"), [price_change_requests]);
  const pendingSessions = useMemo(
    () => sessions.filter((s) => s.status === "SUBMITTED" || s.status === "REVIEWED"),
    [sessions]
  );
  const pendingReports = useMemo(
    () => collection_reports.filter((r) => r.status === "PENDING"),
    [collection_reports]
  );

  const counts = {
    invoice: pendingInvoices.length,
    purchase: pendingPurchases.length,
    price: pendingPrice.length,
    session: pendingSessions.length,
    tagihan: pendingReports.length,
  };
  const totalPending = counts.invoice + counts.purchase + counts.price + counts.session + counts.tagihan;

  const paidFor = (invId: string) =>
    payments.filter((p) => p.invoice_id === invId).reduce((a, p) => a + (p.amount || 0), 0);

  const computeCommissionForInvoice = (inv: (typeof invoices)[number]) => {
    let ownGross = 0;
    let otherGross = 0;
    inv.items.forEach((it) => {
      const cost = it.cost_at_transaction ?? 0;
      const profit = (it.selling_price - cost) * it.quantity;
      const product = products.find((p) => p.id === it.product_id);
      if (product?.is_own_brand) ownGross += profit;
      else otherGross += profit;
    });
    const total = inv.total || 1;
    const paid = Math.min(total, paidFor(inv.id));
    const ratio = paid / total;
    const isLate = inv.due_date && paid < total && new Date(inv.due_date).getTime() < Date.now();
    const allow = isLate ? 0 : 1;
    const ownRate = settings.own_brand_commission_rate;
    const otherRate = settings.other_brand_commission_rate;
    const ownCommission = Math.max(0, ownGross) * (ownRate / 100) * ratio * allow;
    const otherCommission = Math.max(0, otherGross) * (otherRate / 100) * ratio * allow;
    return {
      gross_profit: Math.max(0, ownGross + otherGross),
      collected_amount: paid,
      own_brand_rate: ownRate,
      own_brand_commission: ownCommission,
      other_brand_rate: otherRate,
      other_brand_commission: otherCommission,
      total_commission: ownCommission + otherCommission,
    };
  };

  const confirm = () => {
    if (!decision) return;
    const now = new Date().toISOString();
    const approve = decision.approve;
    const who = user?.name ?? "Super Admin";
    const role = user?.role ?? "SUPER_ADMIN";

    if (decision.type === "INVOICE") {
      const inv = invoices.find((i) => i.id === decision.id);
      if (!inv) return;
      if (inv.source === "ORDER") {
        // Invoice dari jalur order/Finance — approve → CONFIRMED, tolak → kembali ke finance
        setDB((db) => ({
          ...db,
          invoices: db.invoices.map((i) =>
            i.id === inv.id
              ? {
                  ...i,
                  invoice_status: approve ? "CONFIRMED" : "CANCELLED",
                  payment_status: approve ? "PAID" : i.payment_status,
                  updated_at: now,
                }
              : i
          ),
          orders: db.orders.map((o) =>
            o.id === inv.order_id
              ? { ...o, status: approve ? ("COMPLETED" as const) : ("APPROVED_BY_SALES" as const), completed_at: approve ? now : undefined }
              : o
          ),
        }));
        addAudit({ user_name: who, user_role: role, action: approve ? "APPROVE" : "REJECT", module: "INVOICE", record_id: inv.invoice_number, old_value: "PENDING_SUPER", new_value: approve ? "CONFIRMED" : "CANCELLED", ip_address: "local", device: "Web" });
        notify(
          approve
            ? { title: "Invoice Order Disetujui", message: `${inv.invoice_number} dikonfirmasi & tercatat di history.`, type: "SUCCESS", target_role: "FINANCE" }
            : { title: "Invoice Order Ditolak", message: `${inv.invoice_number} dibatalkan — order kembali ke Finance untuk diperbaiki.`, type: "ERROR", target_role: "FINANCE" }
        );
        return;
      }
      setDB((db) => ({
        ...db,
        invoices: db.invoices.map((i) =>
          i.id === inv.id
            ? { ...i, invoice_status: approve ? "PENDING_SHIPPING" : "CANCELLED", updated_at: now }
            : i
        ),
      }));
      addAudit({ user_name: who, user_role: role, action: approve ? "APPROVE" : "REJECT", module: "INVOICE", record_id: inv.invoice_number, old_value: "PENDING_SUPER", new_value: approve ? "PENDING_SHIPPING" : "CANCELLED", ip_address: "local", device: "Web" });
      notify(
        approve
          ? { title: "Invoice Disetujui", message: `${inv.invoice_number} diteruskan ke Admin Pengiriman.`, type: "SUCCESS", target_role: "SHIPPING_ADMIN" }
          : { title: "Invoice Ditolak", message: `${inv.invoice_number} dibatalkan.`, type: "ERROR" }
      );
    } else if (decision.type === "PURCHASE") {
      const pr = purchases.find((p) => p.id === decision.id);
      if (!pr) return;
      setDB((db) => ({
        ...db,
        purchases: db.purchases.map((p) =>
          p.id === pr.id
            ? { ...p, status: approve ? "APPROVED" : "REJECTED", approved_by: user?.id ?? "u1", approved_by_name: user?.name, approved_at: now }
            : p
        ),
      }));
      if (approve) {
        pr.items.forEach((item) => {
          setDB((db) => ({
            ...db,
            inventory: db.inventory.map((inv) =>
              inv.product_id === item.product_id
                ? { ...inv, physical_stock: inv.physical_stock + item.quantity }
                : inv
            ),
            movements: [
              ...db.movements,
              {
                id: `m${Date.now()}-${item.product_id}`,
                product_id: item.product_id,
                product_name: item.product_name,
                sku: item.sku,
                movement_type: "PURCHASE" as const,
                quantity: item.quantity,
                before_stock: 0,
                after_stock: 0,
                reference_type: "PURCHASE",
                reference_id: pr.purchase_code,
                created_by: who,
                created_at: now,
              },
            ],
          }));
          recalcInventory(item.product_id);
        });
        if (pr.for_sales_id) {
          const forSalesId = pr.for_sales_id;
          const forSalesName = pr.for_sales_name ?? "";
          setDB((db) => ({
            ...db,
            orders: [
              ...db.orders,
              {
                id: `ord${Date.now()}`,
                order_code: `ORD-2026-${String(db.orders.length + 1).padStart(3, "0")}`,
                purchase_id: pr.id,
                purchase_code: pr.purchase_code,
                supplier_id: pr.supplier_id,
                supplier_name: pr.supplier_name,
                sales_id: forSalesId,
                sales_name: forSalesName,
                items: pr.items,
                total_amount: pr.total_amount,
                status: "AWAITING_SALES" as const,
                created_at: now,
              },
            ],
          }));
          notify({
            title: "Ada Orderan Masuk",
            message: `Order ${pr.purchase_code} dari supplier ${pr.supplier_name} menunggu cek ketersediaan barang oleh ${forSalesName}.`,
            type: "SUCCESS",
            target_role: "SALES",
          });
        }
      }
      addAudit({ user_name: who, user_role: role, action: approve ? "APPROVE" : "REJECT", module: "PURCHASE", record_id: pr.purchase_code, old_value: "SUBMITTED", new_value: approve ? "APPROVED" : "REJECTED", ip_address: "local", device: "Web" });
      notify({ title: approve ? "Purchase Disetujui" : "Purchase Ditolak", message: `${pr.purchase_code} ${approve ? "disetujui — stok bertambah" : "ditolak — stok tidak berubah"}`, type: approve ? "SUCCESS" : "ERROR", target_role: "PURCHASE_ADMIN" });
    } else if (decision.type === "PRICE") {
      const req = price_change_requests.find((r) => r.id === decision.id);
      if (!req) return;
      // Harga Jual reguler tidak dipakai lagi. Perubahan harga yang disetujui
      // diterapkan ke kedua harga aktif (Freelance & Distributor) dengan
      // perbandingan yang sama untuk semua tier quantity.
      const applyNewPrice = (list: ProductPrice[] = []) => {
        const base =
          list.find(
            (x) => x.payment_term_id === req.payment_term_id && minQtyOf(x) === 1
          )?.price ?? req.old_price;
        const ratio = base > 0 ? req.new_price / base : 1;
        return list.map((x) =>
          x.payment_term_id === req.payment_term_id
            ? { ...x, price: Math.round(x.price * ratio), effective_from: now }
            : x
        );
      };
      setDB((db) => ({
        ...db,
        price_change_requests: db.price_change_requests.map((r) =>
          r.id === req.id
            ? { ...r, status: approve ? "APPROVED" : "REJECTED", decided_at: now, notes: reason || r.notes }
            : r
        ),
        products: approve
          ? db.products.map((p) =>
              p.id === req.product_id
                ? {
                    ...p,
                    prices: [],
                    freelance_prices: applyNewPrice(p.freelance_prices),
                    distributor_prices: applyNewPrice(p.distributor_prices),
                  }
                : p
            )
          : db.products,
      }));
      addAudit({ user_name: who, user_role: role, action: approve ? "APPROVE" : "REJECT", module: "PRICE", record_id: req.sku, old_value: String(req.old_price), new_value: String(req.new_price), ip_address: "local", device: "Web" });
      notify({ title: approve ? "Perubahan Harga Disetujui" : "Perubahan Harga Ditolak", message: `${req.product_name} (${req.payment_term_label}): ${formatCurrency(req.old_price)} → ${formatCurrency(req.new_price)}`, type: approve ? "SUCCESS" : "ERROR", target_role: req.requested_by_role });
    } else if (decision.type === "SESSION") {
      const s = sessions.find((x) => x.id === decision.id);
      if (!s) return;
      if (approve) {
        const sessionInvoices = invoices.filter(
          (i) => i.session_id === s.id && (i.invoice_status === "CONFIRMED" || i.invoice_status === "DELIVERED")
        );
        const salesInvoices = invoices.filter((i) => i.session_id === s.id && i.invoice_status !== "CANCELLED");
        const totalRevenue = salesInvoices.reduce((a, i) => a + i.total, 0);
        const totalCollected = salesInvoices.reduce((a, i) => a + paidFor(i.id), 0);
        const pct = totalRevenue > 0 ? totalCollected / totalRevenue : 0;
        const newCommissions = sessionInvoices.map((inv) => {
          const c = computeCommissionForInvoice(inv);
          return {
            id: `cm${Date.now()}-${inv.id}`,
            session_id: inv.session_id,
            sales_id: inv.sales_id,
            sales_name: inv.sales_name,
            invoice_id: inv.id,
            invoice_number: inv.invoice_number,
            gross_profit: c.gross_profit,
            own_brand_rate: c.own_brand_rate,
            own_brand_commission: c.own_brand_commission,
            other_brand_rate: c.other_brand_rate,
            other_brand_commission: c.other_brand_commission,
            total_commission: c.total_commission,
            collected_amount: c.collected_amount,
            status: "APPROVED" as const,
            created_at: now,
          };
        });
        let sessionCommission = newCommissions.reduce((a, c) => a + c.total_commission, 0);
        let bonus = 0;
        if (pct >= settings.commission_threshold_pct / 100 && settings.bonus_enabled && pct >= 1) {
          bonus = settings.bonus_amount;
          sessionCommission += bonus;
        }
        if (pct < settings.commission_threshold_pct / 100) {
          sessionCommission = 0;
        }
        setDB((db) => ({
          ...db,
          sessions: db.sessions.map((x) =>
            x.id === s.id
              ? {
                  ...x,
                  status: "APPROVED" as const,
                  total_collected: totalCollected,
                  total_commission: sessionCommission,
                  bonus_amount: bonus,
                  approved_at: now,
                }
              : x
          ),
          commissions: sessionCommission > 0 ? [...db.commissions, ...newCommissions] : db.commissions,
        }));
        recalcSessionTotals(s.id);
        addAudit({ user_name: who, user_role: role, action: "APPROVE", module: "SESSION", record_id: s.session_code, old_value: "REVIEWED", new_value: "APPROVED", ip_address: "local", device: "Web" });
        notify({
          title: approve ? "Sesi Disetujui" : "Sesi Ditolak",
          message:
            pct < settings.commission_threshold_pct / 100
              ? `${s.session_code} disetujui tapi penagihan ${Math.round(pct * 100)}% belum capai ${settings.commission_threshold_pct}% — komisi belum cair.`
              : `${s.session_code} dikunci & komisi ${formatCurrency(sessionCommission)} final${bonus > 0 ? ` (+ bonus ${formatCurrency(bonus)})` : ""}.`,
          type: approve ? "SUCCESS" : "ERROR",
        });
      } else {
        setDB((db) => ({
          ...db,
          sessions: db.sessions.map((x) => (x.id === s.id ? { ...x, status: "CANCELLED" as const } : x)),
        }));
        addAudit({ user_name: who, user_role: role, action: "REJECT", module: "SESSION", record_id: s.session_code, old_value: "SUBMITTED", new_value: "CANCELLED", ip_address: "local", device: "Web" });
        notify({ title: "Sesi Ditolak", message: `${s.session_code} dibatalkan`, type: "ERROR" });
      }
    } else if (decision.type === "COLLECTION") {
      const report = collection_reports.find((r) => r.id === decision.id);
      if (!report) return;
      if (approve) {
        const existing = new Set(commissions.map((c) => c.invoice_id));
        const reportInvoices = invoices.filter(
          (i) =>
            report.invoice_ids.includes(i.id) &&
            !existing.has(i.id) &&
            (i.invoice_status === "CONFIRMED" || i.invoice_status === "DELIVERED")
        );
        const newCommissions = reportInvoices.map((inv) => {
          const c = computeCommissionForInvoice(inv);
          return {
            id: `cm${Date.now()}-${inv.id}`,
            session_id: inv.session_id,
            sales_id: inv.sales_id,
            sales_name: inv.sales_name,
            invoice_id: inv.id,
            invoice_number: inv.invoice_number,
            gross_profit: c.gross_profit,
            own_brand_rate: c.own_brand_rate,
            own_brand_commission: c.own_brand_commission,
            other_brand_rate: c.other_brand_rate,
            other_brand_commission: c.other_brand_commission,
            total_commission: c.total_commission,
            collected_amount: c.collected_amount,
            status: "APPROVED" as const,
            created_at: now,
          };
        });
        const sessionIds = new Set(report.session_ids);
        setDB((db) => ({
          ...db,
          collection_reports: db.collection_reports.map((r) =>
            r.id === report.id
              ? { ...r, status: "APPROVED" as const, approved_by: who, approved_at: now }
              : r
          ),
          collection_sessions: db.collection_sessions.map((s) =>
            sessionIds.has(s.id)
              ? { ...s, status: "APPROVED" as const, approved_by: who, approved_at: now }
              : s
          ),
          commissions: [...db.commissions, ...newCommissions],
        }));
        const sum = newCommissions.reduce((a, c) => a + c.total_commission, 0);
        addAudit({
          user_name: who,
          user_role: role,
          action: "APPROVE",
          module: "COLLECTION_REPORT",
          record_id: report.report_code,
          old_value: "PENDING",
          new_value: "APPROVED",
          ip_address: "local",
          device: "Web",
        });
        notify({
          title: "Penagihan Disetujui",
          message: `${report.report_code} disetujui. Komisi ${formatCurrency(sum)} dihitung untuk ${newCommissions.length} invoice.`,
          type: "SUCCESS",
          target_role: "FINANCE",
        });
      } else {
        const sessionIds = new Set(report.session_ids);
        setDB((db) => ({
          ...db,
          collection_reports: db.collection_reports.map((r) =>
            r.id === report.id ? { ...r, status: "REJECTED" as const, note: reason || r.note } : r
          ),
          collection_sessions: db.collection_sessions.map((s) =>
            sessionIds.has(s.id) ? { ...s, report_id: undefined } : s
          ),
        }));
        addAudit({
          user_name: who,
          user_role: role,
          action: "REJECT",
          module: "COLLECTION_REPORT",
          record_id: report.report_code,
          old_value: "PENDING",
          new_value: "REJECTED",
          ip_address: "local",
          device: "Web",
        });
        notify({
          title: "Rangkuman Ditolak",
          message: `${report.report_code} dikembalikan ke Finance.`,
          type: "ERROR",
          target_role: "FINANCE",
        });
      }
    }
    setDecision(null);
    setReason("");
  };

  const anyApproval = (id: string, approve: boolean) => {
    if (tab === "price") setDecision({ type: "PRICE", approve, id });
    else if (tab === "purchase") setDecision({ type: "PURCHASE", approve, id });
    else if (tab === "session") setDecision({ type: "SESSION", approve, id });
    else if (tab === "tagihan") setDecision({ type: "COLLECTION", approve, id });
    else setDecision({ type: "INVOICE", approve, id });
  };

  const decisionMessage = (() => {
    if (!decision) return "";
    const noun = decision.type === "PURCHASE" ? "purchase (stok akan bertambah jika disetujui)" : decision.type === "PRICE" ? "perubahan harga" : decision.type === "SESSION" ? "sesi penjualan (komisi dihitung dari penagihan)" : decision.type === "COLLECTION" ? "rangkuman penagihan (komisi sales dihitung setelah disetujui)" : "invoice penjualan";
    return `${decision.approve ? "Anda akan menyetujui" : "Anda akan menolak"} ${noun}.${decision.type === "PRICE" ? " Ada catatan untuk ditambahkan?" : " Lanjutkan?"}`;
  })();

  const invoiceDetail = detail?.type === "INVOICE" ? invoices.find((i) => i.id === detail.id) ?? null : null;
  const purchaseDetail = detail?.type === "PURCHASE" ? purchases.find((p) => p.id === detail.id) ?? null : null;

  const tabs: { key: Tab; label: string; count: number; icon: React.ReactNode }[] = [
    { key: "invoice", label: "Invoice", count: counts.invoice, icon: <FileText className="w-4 h-4" /> },
    { key: "purchase", label: "Stok / Purchase", count: counts.purchase, icon: <ShoppingCart className="w-4 h-4" /> },
    { key: "price", label: "Perubahan Harga", count: counts.price, icon: <Tag className="w-4 h-4" /> },
    { key: "session", label: "Sesi Penjualan", count: counts.session, icon: <CalendarClock className="w-4 h-4" /> },
    { key: "tagihan", label: "Rangkuman Tagihan", count: counts.tagihan, icon: <Wallet className="w-4 h-4" /> },
  ];

  const Row = ({ children }: { children: React.ReactNode }) => (
    <div className="flex items-center gap-3 p-4 hover:bg-brand-bg transition-colors">{children}</div>
  );

  const Actions = ({ id }: { id: string }) => (
    <div className="flex gap-2 shrink-0">
      <Button size="sm" variant="secondary" icon={<X className="w-3.5 h-3.5" />} onClick={() => anyApproval(id, false)}>
        Tolak
      </Button>
      <Button size="sm" icon={<Check className="w-3.5 h-3.5" />} onClick={() => anyApproval(id, true)}>
        Approve
      </Button>
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Approvals"
        breadcrumbs={[{ label: "Home", href: "/dashboard" }, { label: "Approvals" }]}
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className="card py-3 text-left transition-transform hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="p-2 rounded-xl bg-brand-yellow/20 text-brand-yellow-dark">{t.icon}</span>
              <Badge variant={t.count > 0 ? "danger" : "default"}>{t.count}</Badge>
            </div>
            <p className="text-2xl font-bold text-brand-black mt-2">{t.count}</p>
            <p className="text-xs text-brand-gray-mid mt-0.5">{t.label}</p>
          </button>
        ))}
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 p-4 border-b border-brand-gray-border">
          <p className="text-xs font-bold text-brand-black">
            Menunggu Persetujuan - {totalPending} item
          </p>
        </div>

        <div className="divide-y divide-brand-gray-border">
          {tab === "invoice" &&
            (pendingInvoices.length === 0 ? (
              <EmptyState />
            ) : (
              pendingInvoices.map((inv) => (
                <Row key={inv.id}>
                  <span className="p-2 rounded-xl bg-blue-100 text-blue-600">
                    <FileText className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-brand-black">
                      {inv.invoice_number}
                      {inv.source === "ORDER" && (
                        <span className="ml-2 text-[9px] font-bold uppercase bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded-md">Jalur Order</span>
                      )}
                    </p>
                    <p className="text-[10px] text-brand-gray-mid">
                      {inv.store_name} · {inv.sales_name} · {formatCurrency(inv.total)}
                    </p>
                    {inv.change_note && (
                      <p className="text-[10px] text-orange-600 mt-0.5">Ubah: {inv.change_note}</p>
                    )}
                  </div>
                  <button
                    className="p-1.5 rounded-lg hover:bg-brand-bg text-brand-gray-mid hover:text-brand-black transition-colors shrink-0"
                    title="Detail"
                    onClick={() => setInvoiceDetailId(inv.id)}
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <Actions id={inv.id} />
                </Row>
              ))
            ))}

          {tab === "purchase" &&
            (pendingPurchases.length === 0 ? (
              <EmptyState />
            ) : (
              pendingPurchases.map((p) => (
                <Row key={p.id}>
                  <span className="p-2 rounded-xl bg-emerald-100 text-emerald-600">
                    <ShoppingCart className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-brand-black">{p.purchase_code}</p>
                    <p className="text-[10px] text-brand-gray-mid">
                      {p.requested_by_name} · {p.items.length} item · {formatCurrency(p.total_amount)}
                    </p>
                    <p className="text-[10px] text-brand-gray-light">
                      Supplier: {p.supplier_name || "—"}
                      {p.for_sales_name ? ` · Untuk: ${p.for_sales_name}` : ""}
                    </p>
                  </div>
                  <button
                    className="p-1.5 rounded-lg hover:bg-brand-bg text-brand-gray-mid hover:text-blue-600 transition-colors shrink-0"
                    title="Lihat bukti & detail"
                    onClick={() => setDetail({ type: "PURCHASE", id: p.id })}
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <Actions id={p.id} />
                </Row>
              ))
            ))}

          {tab === "price" &&
            (pendingPrice.length === 0 ? (
              <EmptyState />
            ) : (
              pendingPrice.map((r) => (
                <Row key={r.id}>
                  <span className="p-2 rounded-xl bg-purple-100 text-purple-600">
                    <Tag className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-brand-black">
                      {r.product_name} — {r.sku}
                    </p>
                    <p className="text-[10px] text-brand-gray-mid">
                      {r.payment_term_label}: {formatCurrency(r.old_price)} →{" "}
                      <span className="font-bold text-brand-yellow-dark">{formatCurrency(r.new_price)}</span> · diajukan {r.requested_by_name}
                    </p>
                  </div>
                  <Actions id={r.id} />
                </Row>
              ))
            ))}

          {tab === "session" &&
            (pendingSessions.length === 0 ? (
              <EmptyState />
            ) : (
              pendingSessions.map((s) => (
                <Row key={s.id}>
                  <span className="p-2 rounded-xl bg-green-100 text-green-600">
                    <CalendarClock className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-brand-black">{s.session_code}</p>
                    <p className="text-[10px] text-brand-gray-mid">
                      {s.sales_name} · Periode {s.period} · {s.total_invoices} invoice · {formatCurrency(s.total_revenue)}
                    </p>
                    <p className="text-[10px] text-brand-gray-light">
                      Supir: {s.supir_name ?? "—"} · Kenek: {s.kenek_name ?? "—"} · Jalur: {s.route_name ?? "—"}
                    </p>
                  </div>
                  <Actions id={s.id} />
                </Row>
              ))
            ))}

          {tab === "tagihan" &&
            (pendingReports.length === 0 ? (
              <EmptyState />
            ) : (
              pendingReports.map((r) => {
                const listed = invoices.filter((i) => r.invoice_ids.includes(i.id));
                return (
                  <Row key={r.id}>
                    <span className="p-2 rounded-xl bg-amber-100 text-amber-700">
                      <Wallet className="w-4 h-4" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-brand-black">{r.report_code}</p>
                      <p className="text-[10px] text-brand-gray-mid">
                        {r.sales_names.join(", ") || "—"} · {r.invoice_ids.length} invoice · diajukan {r.created_by}
                      </p>
                      <p className="text-[10px] text-brand-gray-dark mt-1">
                        Tagihan {formatCurrency(r.total_tagihan)} · Cash {formatCurrency(r.total_cash)} · Giro{" "}
                        {formatCurrency(r.total_giro)} · Transfer {formatCurrency(r.total_transfer)}
                      </p>
                      <p className="text-[10px] text-brand-gray-light mt-0.5 truncate">
                        {listed.map((i) => i.invoice_number).join(", ") || "Tidak ada invoice"}
                      </p>
                    </div>
                    <Actions id={r.id} />
                  </Row>
                );
              })
            ))}
        </div>
      </div>

      {/* Detail invoice / purchase */}
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.type === "INVOICE" ? `Detail — ${invoiceDetail?.invoice_number}` : detail?.type === "PURCHASE" ? `Detail — ${purchaseDetail?.purchase_code}` : "Detail"}
        size="md"
        footer={<Button variant="secondary" onClick={() => setDetail(null)}>Tutup</Button>}
      >
        {invoiceDetail && (
          <div className="space-y-3 text-sm">
            <DetailRow label="Customer" value={invoiceDetail.store_name} />
            <DetailRow label="Sales" value={invoiceDetail.sales_name} />
            <DetailRow label="Term Pembayaran" value={invoiceDetail.payment_term_label} />
            <div className="space-y-1.5">
              {invoiceDetail.items.map((it, i) => (
                <div key={i} className="flex justify-between text-xs">
                  <span className="text-brand-gray-dark">
                    {it.product_name} × {it.quantity}
                  </span>
                  <span className="font-bold">{formatCurrency(it.selling_price * it.quantity)}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-brand-gray-border pt-2 flex justify-between font-bold">
              <span>Total</span>
              <span>{formatCurrency(invoiceDetail.total)}</span>
            </div>
            {invoiceDetail.change_note && (
              <div className="bg-orange-50 rounded-xl p-3 text-xs">
                <p className="font-bold text-orange-600 mb-1">Catatan Perubahan (dari Sales Admin)</p>
                <p className="text-brand-gray-mid">{invoiceDetail.change_note}</p>
              </div>
            )}
          </div>
        )}
        {purchaseDetail && (
          <div className="space-y-3 text-sm">
            <DetailRow label="Diajukan" value={purchaseDetail.requested_by_name} />
            <DetailRow label="Supplier" value={purchaseDetail.supplier_name} />
            <DetailRow label="Ditujukan Untuk Sales" value={purchaseDetail.for_sales_name} />
            <DetailRow label="Tanggal" value={formatDate(purchaseDetail.created_at)} />
            {purchaseDetail.notes && <DetailRow label="Catatan" value={purchaseDetail.notes} />}
            <div className="space-y-1.5">
              {purchaseDetail.items.map((it, i) => (
                <div key={i} className="flex justify-between text-xs">
                  <span className="text-brand-gray-dark">
                    {it.product_name} × {it.quantity} @ {formatCurrency(it.cost_price)}
                  </span>
                  <span className="font-bold">{formatCurrency(it.subtotal)}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-brand-gray-border pt-2 flex justify-between font-bold">
              <span>Total</span>
              <span>{formatCurrency(purchaseDetail.total_amount)}</span>
            </div>
            {purchaseDetail.invoice_url && (
              <div>
                <p className="text-xs font-bold text-brand-gray-mid uppercase mb-2">Bukti Foto Invoice</p>
                <img src={purchaseDetail.invoice_url} alt="bukti" className="max-h-48 rounded-xl border border-brand-gray-border" />
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={!!decision}
        onClose={() => setDecision(null)}
        title={decision?.approve ? "Approve" : "Reject"}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDecision(null)}>Batal</Button>
            <Button variant={decision?.approve ? "primary" : "danger"} onClick={confirm}>
              {decision?.approve ? "Ya, Approve" : "Ya, Tolak"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-brand-gray-dark">{decisionMessage}</p>
          {decision?.type === "PRICE" && (
            <Textarea label="Catatan keputusan (opsional)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Alasan keputusan" />
          )}
        </div>
      </Modal>

      <InvoiceDetailModal
        invoice={invoiceDetailId ? invoices.find((i) => i.id === invoiceDetailId) ?? null : null}
        onClose={() => setInvoiceDetailId(null)}
      />
    </div>
  );
}

function EmptyState() {
  return <div className="py-12 text-center text-brand-gray-light text-sm">Tidak ada approval yang menunggu.</div>;
}

function DetailRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between text-xs">
      <span className="text-brand-gray-mid">{label}</span>
      <span className="font-bold text-brand-black">{value}</span>
    </div>
  );
}
