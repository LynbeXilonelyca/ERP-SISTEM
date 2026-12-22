// --- Supplier ---
export interface Supplier {
  id: string;
  supplier_code: string;
  name: string;
  contact_person: string;
  phone: string;
  email?: string;
  address?: string;
  status: "ACTIVE" | "INACTIVE";
  created_at: string;
}

// --- App Settings ---
export interface AppSettings {
  cut_off_enabled: boolean;
  own_brand_commission_rate: number;
  other_brand_commission_rate: number;
  commission_threshold_pct: number;
  bonus_enabled: boolean;
  bonus_amount: number;
  commission_due_days: number[];
  reminder_h1_enabled: boolean;
}

// --- Sales Order (Jalur Pengadaan → Penjualan) ---
export type OrderStatus =
  | "AWAITING_SALES"
  | "APPROVED_BY_SALES"
  | "REJECTED_BY_SALES"
  | "INVOICE_PENDING"
  | "COMPLETED"
  | "CANCELLED";

export interface SalesOrder {
  id: string;
  order_code: string;
  purchase_id: string;
  purchase_code: string;
  supplier_id: string;
  supplier_name: string;
  sales_id: string;
  sales_name: string;
  items: PurchaseItem[];
  total_amount: number;
  status: OrderStatus;
  created_at: string;
  completed_at?: string;
}

// --- Auth & Users ---
export type Role =
  | "SUPER_ADMIN"
  | "SALES"
  | "SALES_ADMIN"
  | "SHIPPING_ADMIN"
  | "FINANCE"
  | "PURCHASE_ADMIN";

export type Platform = "WEB" | "MOBILE" | "BOTH";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  allowed_platform: Platform;
  status: "ACTIVE" | "INACTIVE";
  created_at: string;
  updated_at: string;
}

// --- Product ---
export interface Brand {
  id: string;
  name: string;
  logo_url?: string;
}

export interface Category {
  id: string;
  name: string;
  sub_categories: SubCategory[];
}

export interface SubCategory {
  id: string;
  name: string;
  category_id: string;
}

export interface PaymentTerm {
  id: string;
  label: string;
  days: number;
}

export interface ProductPrice {
  payment_term_id: string;
  payment_term_label: string;
  price: number;
  effective_from: string;
  // Harga berlaku mulai quantity ini (tier). Data lama tanpa field ini
  // dianggap sebagai tier pertama, yaitu min_quantity = 1.
  min_quantity?: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  brand_id: string;
  brand_name: string;
  category_id: string;
  category_name: string;
  sub_category_id: string;
  sub_category_name: string;
  is_own_brand: boolean;
  minimum_order: number;
  maximum_order: number;
  multiple_order: number;
  warning_stock: number;
  cost_price: number;
  // Harga aktif hanya freelance_prices dan distributor_prices.
  // prices adalah field lama yang tidak dipakai lagi untuk perhitungan;
  // disimpan kosong pada produk baru dan hanya dibaca saat migrasi data lama.
  prices: ProductPrice[];
  freelance_prices: ProductPrice[];
  distributor_prices: ProductPrice[];
  // Nilai lama tetap disimpan sebagai fallback data sebelum migrasi.
  freelance_price?: number;
  distributor_price?: number;
  status: "ACTIVE" | "INACTIVE";
  image_url?: string;
  created_at: string;
}

// --- Inventory ---
export interface InventoryItem {
  product_id: string;
  product_name: string;
  sku: string;
  physical_stock: number;
  reserved_stock: number;
  available_stock: number;
  incoming_stock: number;
  damaged_stock: number;
  warning_stock: number;
}

export type MovementType =
  | "PURCHASE"
  | "SALE"
  | "RETURN_SELLABLE"
  | "RETURN_DAMAGED"
  | "ADJUSTMENT";

export interface StockMovement {
  id: string;
  product_id: string;
  product_name: string;
  sku: string;
  movement_type: MovementType;
  quantity: number;
  before_stock: number;
  after_stock: number;
  reference_type: string;
  reference_id: string;
  created_by: string;
  created_at: string;
}

// --- Customer ---
export type CustomerType = "REGULAR" | "RESELLER" | "DISTRIBUTOR";

export interface Customer {
  id: string;
  customer_code: string;
  store_name: string;
  owner_name: string;
  sales_id: string;
  sales_name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  customer_type: CustomerType;
  payment_term_id: string;
  payment_term_label: string;
  credit_limit: number;
  outstanding: number;
  minimum_order: number;
  maximum_order: number;
  status: "ACTIVE" | "INACTIVE";
  created_at: string;
}

// --- Employee (Karyawan: Supir & Kenek) ---
export type EmployeeType = "SUPER" | "KENEK";

export interface Employee {
  id: string;
  name: string;
  employee_type: EmployeeType;
  phone: string;
  route: string;
  status: "ACTIVE" | "INACTIVE";
  created_at: string;
}

// --- Shipping Route (Jalur) ---
export type RouteStatus = "OPEN" | "CLOSED";

export interface ShippingRoute {
  id: string;
  name: string;
  status: RouteStatus;
  closed_reason?: string;
  created_at: string;
}

// --- Sales Session ---
export type SessionStatus =
  | "ACTIVE"
  | "SUBMITTED"
  | "REVIEWED"
  | "APPROVED"
  | "CANCELLED";

export interface SalesSession {
  id: string;
  session_code: string;
  sales_id: string;
  sales_name: string;
  period: string;
  start_date: string;
  start_day: string;
  end_date?: string;
  status: SessionStatus;
  route_id?: string;
  route_name?: string;
  supir_id?: string;
  supir_name?: string;
  kenek_id?: string;
  kenek_name?: string;
  total_invoices: number;
  total_revenue: number;
  total_collected: number;
  total_commission: number;
  bonus_amount: number;
  created_at: string;
  submitted_at?: string;
  reviewed_at?: string;
  approved_at?: string;
  finance_note?: string;
  super_note?: string;
}

// --- Invoice ---
export type InvoiceStatus =
    | "DRAFT"
    | "CANCELLED"
    | "PENDING_SUPER"
    | "PENDING_SHIPPING"
    | "PENDING_FINANCE"
    | "CONFIRMED"
    | "PRINTED"
    | "READY_TO_SHIP"
    | "SENDING"
    | "DELIVERED"
    | "RETURNED";

export type PaymentStatus = "UNPAID" | "PARTIAL" | "PAID" | "OVERDUE";
export type ShippingStatus =
  | "PENDING"
  | "READY"
  | "SENDING"
  | "DELIVERED"
  | "RETURNED";
export type DeliveryProofStatus = "PENDING" | "VERIFIED" | "REJECTED";

export interface InvoiceItem {
  id: string;
  product_id: string;
  product_name: string;
  sku: string;
  quantity: number;
  cost_at_transaction: number;
  standard_price: number;
  selling_price: number;
  subtotal: number;
  payment_term: string;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  session_id: string;
  sales_id: string;
  sales_name: string;
  customer_id: string;
  customer_name: string;
  store_name: string;
  items: InvoiceItem[];
  payment_term_id: string;
  payment_term_label: string;
  subtotal: number;
  discount: number;
  total: number;
  invoice_status: InvoiceStatus;
  payment_status: PaymentStatus;
  shipping_status: ShippingStatus;
  // Bukti pengiriman (foto) — diunggah Admin Shipping / Kepala Gudang,
  // lalu diverifikasi Admin Pembelian.
  delivery_proof_url?: string;
  delivery_proof_by?: string;
  delivery_proof_at?: string;
  delivery_proof_status?: DeliveryProofStatus;
  delivery_proof_checked_by?: string;
  delivery_proof_checked_at?: string;
  delivery_proof_note?: string;
  source?: "SALES" | "ORDER";
  order_id?: string;
  due_date?: string;
  printed_at?: string;
  printed_by?: string;
  // Diisi admin sales saat bon yang dicoret sales sudah dirapikan dan dikonfirmasi.
  // Setelah ini invoice masuk Finance (bon bersih) dan History.
  sales_approved_at?: string;
  sales_approved_by?: string;
  // Tahap penagihan:
  // print_count = 0                                  -> Invoice Kirim (Belum Print)
  // print_count > 0 && !tagihan_printed_at           -> Print Tagihan
  // tagihan_printed_at terisi && !sent_at            -> Buat Tagihan
  // sent_at terisi                                   -> History
  tagihan_printed_at?: string;
  tagihan_printed_by?: string;
  sent_at?: string;
  sent_by?: string;
  billing_session_id?: string;
  return_amount?: number;
    print_count: number;
    notes?: string;
    change_note?: string;
    shipping_date?: string;
    created_at: string;
    updated_at: string;
  }

// --- Purchase ---
export type PurchaseStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";

export interface PurchaseItem {
  product_id: string;
  product_name: string;
  sku: string;
  quantity: number;
  cost_price: number;
  subtotal: number;
}

export interface PurchaseRequest {
  id: string;
  purchase_code: string;
  supplier_id: string;
  supplier_name: string;
  for_sales_id?: string;
  for_sales_name?: string;
  items: PurchaseItem[];
  total_amount: number;
  status: PurchaseStatus;
  invoice_url?: string;
  proof_url?: string;
  notes?: string;
  requested_by: string;
  requested_by_name: string;
  approved_by?: string;
  approved_by_name?: string;
  created_at: string;
  approved_at?: string;
}

// --- Finance ---
export interface Payment {
  id: string;
  invoice_id: string;
  invoice_number: string;
  customer_name: string;
  amount: number;
  payment_method: string;
  proof_url?: string;
  created_by: string;
  created_at: string;
}

// --- Retur Invoice ---
// Retur disimpan sebagai saldo. Satu retur hanya boleh dilampirkan satu kali
// ke invoice yang nominalnya mencukupi.
export type InvoiceReturnStatus = "AVAILABLE" | "USED";

export interface InvoiceReturn {
  id: string;
  customer_id: string;
  customer_name: string;
  invoice_id?: string;
  invoice_number?: string;
  amount: number;
  used_amount: number;
  remaining_amount: number;
  status: InvoiceReturnStatus;
  note?: string;
  created_by: string;
  created_at: string;
  attached_at?: string;
}

// --- Billing Session (Session Penagihan) ---
// Dibuat dari hasil filter Buat Tagihan (Sales + Bulan + Hari jatuh tempo).
// DRAFT = baru dibuka dari Mulai Session; invoice belum terkunci dan masih
// tampil di Buat Tagihan. ONGOING hanya dipakai data lama dan ikut dibersihkan
// saat migrasi. Invoice benar-benar masuk session saat status COMPLETED.
export type BillingSessionStatus = "DRAFT" | "ONGOING" | "COMPLETED" | "APPROVED";

export interface BillingSession {
  id: string;
  session_code: string;
  sales_id?: string;
  sales_name: string;
  period: string; // YYYY-MM (bulan jatuh tempo)
  day_label: string; // nama hari jatuh tempo / "Semua Hari"
  due_date_filter?: string;
  invoice_ids: string[];
  total_invoices: number;
  total_amount: number;
  total_return: number;
  total_bill: number;
  status: BillingSessionStatus;
  created_by: string;
  created_at: string;
  completed_at?: string;
  approved_at?: string;
  approved_by?: string;
}

// --- Collection Session (Sesi Penerimaan Uang) ---
// Satu sesi = satu tanggal buka penerimaan. Dalam satu sesi bisa ada
// banyak pembayaran (toko bayar cepat / cash / transfer / giro).
export type PaymentMethod = "TRANSFER" | "CASH" | "GIRO";

export interface CollectionEntry {
  id: string;
  invoice_id: string;
  invoice_number: string;
  customer_name: string;
  amount: number;
  method: PaymentMethod;
  payment_id?: string;
  note?: string;
  // Foto bukti, wajib untuk pembayaran Giro.
  proof_url?: string;
  created_at: string;
}

export type CollectionSessionStatus = "OPEN" | "CLOSED" | "APPROVED";

export interface CollectionSession {
  id: string;
  session_code: string;
  date: string; // YYYY-MM-DD
  sales_id?: string;
  sales_name?: string;
  status: CollectionSessionStatus;
  entries: CollectionEntry[];
  total_received: number;
  total_transfer: number;
  total_cash: number;
  total_giro: number;
  created_by: string;
  created_at: string;
  closed_at?: string;
  approved_by?: string;
  approved_at?: string;
  note?: string;
  // Terisi saat sesi sudah digabung ke rangkuman yang dikirim ke Super Admin.
  report_id?: string;
}

// Rangkuman penagihan mingguan yang dikirim Finance ke Super Admin.
// Komisi sales baru dihitung setelah rangkuman ini disetujui.
export type CollectionReportStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface CollectionReport {
  id: string;
  report_code: string;
  session_ids: string[];
  invoice_ids: string[];
  sales_names: string[];
  total_tagihan: number;
  total_cash: number;
  total_giro: number;
  total_transfer: number;
  total_received: number;
  status: CollectionReportStatus;
  created_by: string;
  created_at: string;
  approved_by?: string;
  approved_at?: string;
  note?: string;
}

// --- Commission ---
export type CommissionStatus =
  | "PENDING"
  | "CALCULATED"
  | "APPROVED"
  | "PAID"
  | "ADJUSTED";

export interface CommissionTransaction {
  id: string;
  session_id: string;
  sales_id: string;
  sales_name: string;
  invoice_id: string;
  invoice_number: string;
  gross_profit: number;
  own_brand_rate: number;
  own_brand_commission: number;
  other_brand_rate: number;
  other_brand_commission: number;
  total_commission: number;
  collected_amount: number;
  status: CommissionStatus;
  created_at: string;
}

// --- Notification ---
export interface Notification {
  id: string;
  title: string;
  message: string;
  type: "INFO" | "WARNING" | "SUCCESS" | "ERROR";
  is_read: boolean;
  created_at: string;
  target_role?: Role;
}

// --- Price Change Request ---
export type PriceChangeStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface PriceChangeRequest {
  id: string;
  product_id: string;
  product_name: string;
  sku: string;
  payment_term_id: string;
  payment_term_label: string;
  old_price: number;
  new_price: number;
  requested_by: string;
  requested_by_name: string;
  requested_by_role: Role;
  status: PriceChangeStatus;
  notes?: string;
  created_at: string;
  decided_at?: string;
}

// --- Audit Log ---
export interface AuditLog {
  id: string;
  user_name: string;
  user_role: Role;
  action: string;
  module: string;
  record_id: string;
  old_value?: string;
  new_value?: string;
  ip_address: string;
  device: string;
  created_at: string;
}

// --- Table & Pagination ---
export interface PaginationMeta {
  current_page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface TableColumn<T> {
  key: keyof T | string;
  label: string;
  sortable?: boolean;
  render?: (value: unknown, row: T) => React.ReactNode;
  className?: string;
}
