"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import type {
  User,
  Product,
  ProductPrice,
  Category,
  Brand,
  Supplier,
  Customer,
  InventoryItem,
  StockMovement,
  SalesSession,
  Invoice,
  Payment,
  PurchaseRequest,
  SalesOrder,
  CommissionTransaction,
  BillingSession,
  InvoiceReturn,
  PriceChangeRequest,
  Employee,
  ShippingRoute,
  AppSettings,
  AuditLog,
  Notification,
  CollectionSession,
  CollectionReport,
} from "@/types";
import {
  seedUsers,
  seedBrands,
  seedCategories,
  seedProducts,
  seedSuppliers,
  seedInventory,
  seedCustomers,
  seedSessions,
  seedInvoices,
  seedPayments,
  seedPurchases,
  seedOrders,
  seedEmployees,
  seedShippingRoutes,
  seedCommissions,
  seedMovements,
  seedSettings,
  seedAuditLogs,
  seedNotifications,
  seedPriceChangeRequests,
  seedCollectionSessions,
} from "./seed";
import { minQtyOf } from "@/lib/productPricing";
import { cn } from "@/lib/utils";

type DB = {
  users: User[];
  brands: Brand[];
  categories: Category[];
  products: Product[];
  suppliers: Supplier[];
  inventory: InventoryItem[];
  customers: Customer[];
  sessions: SalesSession[];
  invoices: Invoice[];
  payments: Payment[];
  purchases: PurchaseRequest[];
  orders: SalesOrder[];
  employees: Employee[];
  shipping_routes: ShippingRoute[];
  commissions: CommissionTransaction[];
  billing_sessions: BillingSession[];
  invoice_returns: InvoiceReturn[];
  collection_sessions: CollectionSession[];
  collection_reports: CollectionReport[];
  price_change_requests: PriceChangeRequest[];
  settings: AppSettings;
  movements: StockMovement[];
  auditLogs: AuditLog[];
  notifications: Notification[];
};

// Naik versi saat struktur invoice berubah (tahap print tagihan & session).
// Tanpa ini browser dengan data lama tetap memakai seed lama sehingga menu
// Print Tagihan / Buat Tagihan terlihat kosong dan perubahan tidak tampak.
const STORAGE_KEY = "erp_admin_db_v12";

// Sesi penerimaan disimpan maksimal 2 tahun, lalu terhapus otomatis.
const RETENTION_MS = 2 * 365 * 24 * 60 * 60 * 1000;
function pruneCollectionSessions(list: CollectionSession[]): CollectionSession[] {
  const cutoff = Date.now() - RETENTION_MS;
  return list.filter((s) => new Date(s.date).getTime() >= cutoff);
}

export type ToastItem = {
  id: string;
  title: string;
  message: string;
  type: Notification["type"];
};

interface DataContextValue extends DB {
  reset: () => void;
  // generic helpers
  addAudit: (entry: Omit<AuditLog, "id" | "created_at">) => void;
  notify: (n: Omit<Notification, "id" | "created_at" | "is_read">) => void;
  toasts: ToastItem[];
  toast: (n: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
  markNotifRead: (id: string) => void;
  markAllNotifRead: () => void;
  clearNotifs: () => void;
  // computed helpers
  recalcInventory: (productId: string) => void;
  recalcCustomerOutstanding: (customerId: string) => void;
  recalcSessionTotals: (sessionId: string) => void;
  // mutation helpers exposed for pages
  setDB: (updater: (db: DB) => DB) => void;
}

const initialDB: DB = {
  users: seedUsers,
  brands: seedBrands,
  categories: seedCategories,
  products: seedProducts,
  suppliers: seedSuppliers,
  inventory: seedInventory,
  customers: seedCustomers,
  sessions: seedSessions,
  invoices: seedInvoices,
  payments: seedPayments,
  purchases: seedPurchases,
  orders: seedOrders,
  employees: seedEmployees,
  shipping_routes: seedShippingRoutes,
  commissions: seedCommissions,
  billing_sessions: [],
  invoice_returns: [],
  collection_sessions: seedCollectionSessions,
  collection_reports: [],
  price_change_requests: seedPriceChangeRequests,
  settings: seedSettings,
  movements: seedMovements,
  auditLogs: seedAuditLogs,
  notifications: seedNotifications,
};

const DataContext = createContext<DataContextValue | undefined>(undefined);

function normalizePriceList(list: ProductPrice[] | undefined): ProductPrice[] {
  return (list ?? []).map((price) => ({
    ...price,
    // Data sebelum fitur tier hanya punya satu harga per payment term.
    min_quantity: minQtyOf(price),
  }));
}

function migrateProduct(p: Product): Product {
  const base = normalizePriceList(p.prices);
  const fromTerm = (legacy?: number) =>
    base.map((price) => ({
      ...price,
      price: legacy && legacy > 0 ? legacy : price.price,
    }));
  return {
    ...p,
    prices: base,
    freelance_prices:
      p.freelance_prices && p.freelance_prices.length > 0
        ? normalizePriceList(p.freelance_prices)
        : fromTerm(p.freelance_price),
    distributor_prices:
      p.distributor_prices && p.distributor_prices.length > 0
        ? normalizePriceList(p.distributor_prices)
        : fromTerm(p.distributor_price),
  };
}

function migrateInvoice(inv: Invoice): Invoice {
  const alreadyClean = !!(inv.tagihan_printed_at || inv.sent_at || inv.billing_session_id);
  return {
    ...inv,
    print_count: inv.print_count ?? 0,
    return_amount: inv.return_amount ?? 0,
    // Invoice yang sudah melewati tahap lama dianggap bon bersih,
    // supaya tidak kembali mengantri di Approval admin sales.
    sales_approved_at:
      inv.sales_approved_at ??
      (alreadyClean ? inv.printed_at || inv.tagihan_printed_at || inv.updated_at : undefined),
    sales_approved_by: inv.sales_approved_by,
  };
}

// Data session lama (sebelum revisi) tidak memiliki invoice_ids dan memakai
// status yang berbeda. Data lama dibuang agar halaman session baru tidak
// membaca shape yang salah.
function migrateBillingSessions(list: unknown): BillingSession[] {
  if (!Array.isArray(list)) return [];
  const validStatus = ["DRAFT", "ONGOING", "COMPLETED", "APPROVED"];
  return (list as BillingSession[])
    .filter(
      (s) =>
        s &&
        typeof s === "object" &&
        Array.isArray(s.invoice_ids) &&
        validStatus.includes(s.status)
    )
    .map((s) => ({
      ...s,
      // Session lama berstatus ONGOING langsung mengunci invoice saat dibuat.
      // Sekarang semua session dimulai sebagai DRAFT, jadi samakan perilakunya.
      status: s.status === "ONGOING" ? ("DRAFT" as const) : s.status,
      total_invoices: s.total_invoices ?? s.invoice_ids.length,
      total_amount: s.total_amount ?? 0,
      total_return: s.total_return ?? 0,
      total_bill: s.total_bill ?? 0,
    }));
}

function loadDB(): DB {
  if (typeof window === "undefined") return initialDB;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialDB;
    const parsed = JSON.parse(raw);
    const billingSessions = migrateBillingSessions(parsed.billing_sessions);
    // Draft (termasuk session lama ONGOING) belum boleh mengunci invoice.
    const draftSessionIds = new Set(
      billingSessions.filter((s) => s.status === "DRAFT").map((s) => s.id)
    );
    return {
      ...initialDB,
      ...parsed,
      products: (parsed.products ?? initialDB.products).map(migrateProduct),
      invoices: ((parsed.invoices ?? initialDB.invoices) as Invoice[])
        .map(migrateInvoice)
        .map((i: Invoice) =>
          i.billing_session_id && draftSessionIds.has(i.billing_session_id)
            ? { ...i, billing_session_id: undefined }
            : i
        ),
      billing_sessions: billingSessions,
      invoice_returns: parsed.invoice_returns ?? [],
      collection_sessions: pruneCollectionSessions(
        parsed.collection_sessions ?? initialDB.collection_sessions
      ),
      collection_reports: parsed.collection_reports ?? [],
      notifications: (parsed.notifications ?? []).filter(
        (n: Notification) => n.target_role
      ),
    };
  } catch {
    return initialDB;
  }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB>(initialDB);
  // Jangan menulis ke localStorage sebelum data lama selesai dibaca,
  // supaya refresh tidak menimpa data tersimpan dengan seed.
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setDb(loadDB());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      /* ignore */
    }
  }, [db, loaded]);

  const setDB = useCallback((updater: (db: DB) => DB) => {
    setDb((prev) => updater(prev));
  }, []);

  const reset = useCallback(() => {
    setDb(initialDB);
  }, []);

  const addAudit = useCallback((entry: Omit<AuditLog, "id" | "created_at">) => {
    setDb((prev) => ({
      ...prev,
      auditLogs: [
        {
          ...entry,
          id: `a${Date.now()}`,
          created_at: new Date().toISOString(),
        },
        ...prev.auditLogs,
      ],
    }));
  }, [setDb]);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (n: Omit<ToastItem, "id">) => {
      const id = `t${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { ...n, id }]);
      window.setTimeout(() => dismissToast(id), 3500);
    },
    [dismissToast]
  );

  const notify = useCallback(
    (n: Omit<Notification, "id" | "created_at" | "is_read">) => {
      toast(n);
      if (!n.target_role) return;
      setDb((prev) => ({
        ...prev,
        notifications: [
          {
            ...n,
            id: `n${Date.now()}`,
            created_at: new Date().toISOString(),
            is_read: false,
          },
          ...prev.notifications,
        ],
      }));
    },
    [setDb, toast]
  );

  const markNotifRead = useCallback(
    (id: string) => {
      setDb((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === id ? { ...n, is_read: true } : n
        ),
      }));
    },
    [setDb]
  );

  const markAllNotifRead = useCallback(() => {
    setDb((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, is_read: true })),
    }));
  }, [setDb]);

  const clearNotifs = useCallback(() => {
    setDb((prev) => ({ ...prev, notifications: [] }));
  }, [setDb]);

  const recalcInventory = useCallback(
    (productId: string) => {
      setDb((prev) => ({
        ...prev,
        inventory: prev.inventory.map((inv) => {
          if (inv.product_id !== productId) return inv;
          const available =
            inv.physical_stock - inv.reserved_stock - inv.damaged_stock;
          return { ...inv, available_stock: Math.max(0, available) };
        }),
      }));
    },
    [setDb]
  );

  const recalcCustomerOutstanding = useCallback(
    (customerId: string) => {
      setDb((prev) => {
        const paidInvoices = prev.invoices.filter(
          (i) =>
            i.customer_id === customerId &&
            (i.invoice_status === "CONFIRMED" || i.invoice_status === "DELIVERED")
        );
        let paid = 0;
        prev.payments
          .filter((p) => {
            const inv = prev.invoices.find((i) => i.id === p.invoice_id);
            return inv && inv.customer_id === customerId;
          })
          .forEach((p) => (paid += p.amount || 0));
        const total = paidInvoices.reduce((a, i) => a + (i.total || 0), 0);
        const outstanding = Math.max(0, total - paid);
        return {
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === customerId ? { ...c, outstanding } : c
          ),
        };
      });
    },
    [setDb]
  );

  const recalcSessionTotals = useCallback(
    (sessionId: string) => {
      setDb((prev) => {
        // Semua invoice sesi (apa pun statusnya) dihitung sebagai riwayat,
        // sehingga invoice yang baru dibuat langsung tercatat di sesi.
        const sessionInvoices = prev.invoices.filter((i) => i.session_id === sessionId);
        const revenue = sessionInvoices
          .filter(
            (i) => i.invoice_status === "CONFIRMED" || i.invoice_status === "DELIVERED"
          )
          .reduce((a, i) => a + (i.total || 0), 0);
        const commissions = prev.commissions
          .filter((c) => c.session_id === sessionId)
          .reduce((a, c) => a + (c.total_commission || 0), 0);
        return {
          ...prev,
          sessions: prev.sessions.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  total_invoices: sessionInvoices.length,
                  total_revenue: revenue,
                  total_commission: commissions,
                }
              : s
          ),
        };
      });
    },
    [setDb]
  );

  const value: DataContextValue = {
    ...db,
    reset,
    addAudit,
    notify,
    toasts,
    toast,
    dismissToast,
    markNotifRead,
    markAllNotifRead,
    clearNotifs,
    recalcInventory,
    recalcCustomerOutstanding,
    recalcSessionTotals,
    setDB,
  };

  return (
    <DataContext.Provider value={value}>
      {children}
      <ToastViewport />
    </DataContext.Provider>
  );
}

function ToastViewport() {
  const { toasts, dismissToast } = useData();
  if (toasts.length === 0) return null;
  return (
    <div className="fixed top-16 right-4 z-[100] flex flex-col gap-2 w-80">
      {toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => dismissToast(t.id)}
          className={cn(
            "text-left px-3.5 py-2.5 rounded-xl shadow-xl border bg-white",
            t.type === "ERROR"
              ? "border-red-200"
              : t.type === "WARNING"
              ? "border-orange-200"
              : t.type === "SUCCESS"
              ? "border-green-200"
              : "border-blue-200"
          )}
        >
          <p
            className={cn(
              "text-xs font-bold",
              t.type === "ERROR"
                ? "text-red-600"
                : t.type === "WARNING"
                ? "text-orange-600"
                : t.type === "SUCCESS"
                ? "text-green-600"
                : "text-blue-600"
            )}
          >
            {t.title}
          </p>
          <p className="text-[11px] text-brand-gray-dark mt-0.5 leading-snug">
            {t.message}
          </p>
        </button>
      ))}
    </div>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used within DataProvider");
  return ctx;
}
