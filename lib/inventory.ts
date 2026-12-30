import { z } from "zod";

export const stockOperation = z.enum(["add", "reduce", "set"]);
export const stockReason = z.enum([
  "fresh_stock_received",
  "damaged_flowers",
  "wastage",
  "manual_correction",
  "other",
]);
export type StockOperation = z.infer<typeof stockOperation>;
export type StockReason = z.infer<typeof stockReason>;

export function adjustedStock(
  current: number,
  quantity: number,
  operation: StockOperation,
) {
  if (!Number.isInteger(current) || current < 0) {
    throw new Error("Current stock must be a non-negative whole kilogram value.");
  }
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 100000) {
    throw new Error("Enter a valid whole kilogram quantity.");
  }
  if (operation !== "set" && quantity < 1) {
    throw new Error("Add and reduce quantities must be at least 1 kg.");
  }
  const next =
    operation === "add"
      ? current + quantity
      : operation === "reduce"
        ? current - quantity
        : quantity;
  if (next < 0) throw new Error("Stock cannot be reduced below zero.");
  if (next > 100000) throw new Error("Stock cannot exceed 100,000 kg.");
  return next;
}

export function lowStock(stock: number, min: number, threshold = 5) {
  return stock < min || stock <= threshold;
}
