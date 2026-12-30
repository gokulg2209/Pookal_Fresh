import { test } from "node:test";
import assert from "node:assert/strict";
import {
  summary,
  ist,
  period,
  comparison,
  arrivals,
  delay,
  refreshDue,
  canReport,
  canOrder,
  newestFirst,
} from "../lib/dashboard.ts";
import { seed } from "../lib/market.ts";
test("IST midnight and equal previous ranges", () => {
  assert.equal(ist(Date.parse("2025-12-31T18:29:59Z")), "2025-12-31");
  assert.equal(ist(Date.parse("2025-12-31T18:30:00Z")), "2026-01-01");
  const r = period("2024-02-28", "2024-03-01");
  assert.equal(r.days, 3);
  assert.equal(r.end - r.start, r.start - r.previous);
  assert.throws(() => period("2025-02-29", "2025-03-01"));
  assert.throws(() => period("2020-02-01", "2025-03-01"));
  assert.equal(comparison(1, 0), null);
  assert.equal(comparison(0, 0), null);
  assert.equal(comparison(120, 100), 20);
});
test("inventory counts use product minimums, publication and low thresholds", () => {
  const p = seed.products[0];
  const stats = summary({
    ...seed,
    products: [
      { ...p, stock: 2, low: 2 },
      { ...p, stock: 1, min: 2 },
      { ...p, archived: true },
      { ...p, visible: false },
    ],
  });
  assert.equal(stats.low, 1);
  assert.equal(stats.out, 1);
  assert.equal(stats.stock, 3);
  assert.equal(stats.published, 2);
});
test("notification baseline, duplicate orders and bounded refresh backoff", () => {
  const orders = [{ id: "a" }, { id: "b" }, { id: "b" }];
  assert.deepEqual(arrivals(undefined, orders), []);
  const seen = new Set(["a"]);
  assert.deepEqual(arrivals(seen, orders), [{ id: "b" }]);
  assert.deepEqual(arrivals(seen, orders), []);
  assert.deepEqual(
    [0, 1, 2, 3, 10].map(delay),
    [30000, 30000, 60000, 120000, 240000],
  );
});
test("report and notification permissions", () => {
  for (const role of ["Inventory", "Orders", ""])
    assert.equal(canReport(role), false);
  assert.equal(canOrder("Inventory"), false);
  assert.equal(canOrder("Orders"), true);
  assert.equal(canReport("Manager"), true);
});

test("poll only on a visible idle dashboard after the backoff interval", () => {
  assert.equal(refreshDue(false, false, 60000, 0), false);
  assert.equal(refreshDue(true, true, 60000, 0), false);
  assert.equal(refreshDue(true, false, 29999, 0), false);
  assert.equal(refreshDue(true, false, 30000, 0), true);
  assert.equal(refreshDue(true, false, 30000, 2), false);
  assert.equal(refreshDue(true, false, 60000, 2), true);
});

test("recent orders sort newest first with a stable tie break", () => {
  const source = [
    { id: "older", created: 10 },
    { id: "newer", created: 20 },
    { id: "tie-a", created: 20 },
  ];
  assert.deepEqual(newestFirst(source).map((order) => order.id), ["tie-a", "newer", "older"]);
  assert.equal(source[0].id, "older", "sorting does not mutate API state");
});
