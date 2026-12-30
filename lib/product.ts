import type { Category, Product } from "./market";

export function normalizeSearchText(value: string) {
  return value.normalize("NFC").trim().toLocaleLowerCase();
}

export function productMatches(product: Product, term: string, category?: Pick<Category, "name" | "tamilName" | "slug">) {
  const needle = normalizeSearchText(term);
  if (!needle) return true;
  return [product.name, product.tamilName, product.category, product.id, category?.name, category?.tamilName, category?.slug]
    .filter(Boolean)
    .some((value) => normalizeSearchText(value || "").includes(needle));
}

export function productAvailability(product: Product) {
  if (product.availability === "preorder") return "preorder" as const;
  if (product.availability === "unavailable") return "unavailable" as const;
  if (product.stock < product.min) return "unavailable" as const;
  if (product.stock <= (product.low ?? 5)) return "low" as const;
  return "available" as const;
}

export function availablePurchaseMaximum(product: Product, otherCartKg: number, cartLimit: number) {
  return Math.max(0, Math.min(product.stock, product.max ?? product.stock, cartLimit - otherCartKg));
}
