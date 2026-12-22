import type { CustomerType, Product, ProductPrice } from "@/types";

// Tier bawaan mengikuti contoh sistem lama: harga berubah di atas 20 dus,
// lalu berubah lagi di atas 100 dus. User bisa menambah tier lain di form produk.
export const QUANTITY_TIERS = [1, 20, 100] as const;

export function minQtyOf(price: ProductPrice): number {
  const qty = Number(price.min_quantity ?? 1);
  return Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 1;
}

function normalizeQty(qty: number): number {
  return Number.isFinite(qty) && qty > 0 ? Math.max(1, Math.floor(qty)) : 1;
}

function bestTier(prices: ProductPrice[], qty: number): ProductPrice | undefined {
  return prices
    .filter((p) => minQtyOf(p) <= qty)
    .sort((a, b) => minQtyOf(b) - minQtyOf(a))[0];
}

// Ambil harga sesuai tipe customer, payment term, dan quantity yang dipesan.
// Harga Jual reguler sudah dihapus dan tidak dipakai lagi. Customer REGULAR /
// tanpa tipe memakai harga Freelance; Distributor memakai harga Distributor.
export function priceForQuantity(
  product: Product,
  term: string,
  customerType: CustomerType | undefined,
  qty: number
): number {
  const quantity = normalizeQty(qty);
  const typed =
    customerType === "DISTRIBUTOR"
      ? product.distributor_prices
      : product.freelance_prices;
  const typedTerm = (typed ?? []).filter((p) => p.payment_term_id === term);

  const chosen =
    bestTier(typedTerm, quantity) ?? typedTerm[0] ?? (typed ?? [])[0];

  return chosen?.price ?? 0;
}
