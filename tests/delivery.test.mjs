import { test } from "node:test";
import assert from "node:assert/strict";
import {
  seed,
  calendar,
  settings,
  quote,
  deliveryFee,
  address,
} from "../lib/market.ts";
const base = seed.settings;
test("guest mobile normalization and rejection", () => {
  for (const phone of ["+91 90000 00000", "09000000000", "9000000000"])
    assert.equal(address.shape.phone.parse(phone), "9000000000");
  for (const phone of ["5000000000", "999", "90000abc00"])
    assert.equal(address.shape.phone.safeParse(phone).success, false);
});
test("independent minimums use gross merchandise and maximum kg", () => {
  const shop = {
    ...seed,
    settings: {
      ...base,
      min: 500,
      minEnabled: true,
      minWeight: 3,
      weightEnabled: true,
      limit: 5,
      coupon: "SAVE",
      percent: 50,
    },
  };
  assert.throws(() => quote(shop, { f0: 4 }), /value/);
  assert.throws(() => quote(shop, { f1: 1 }), /weight/);
  assert.throws(() => quote(shop, { f0: 6 }), /Maximum/);
  assert.equal(quote(shop, { f0: 5 }, "600001", "SAVE").total, 360);
  shop.settings.minEnabled = false;
  assert.equal(quote(shop, { f0: 3 }).total, 420);
  shop.settings.weightEnabled = false;
  assert.equal(quote(shop, { f0: 1 }).total, 180);
});
test("inclusive fee bands, overrides, free threshold and PIN restrictions", () => {
  const s = {
    ...base,
    mode: "distance",
    ranges: [
      { from: 0, to: 5, fee: 40, enabled: true },
      { from: 5, to: 40, fee: 100, enabled: true },
    ],
    zones: [{ pin: "600001", km: 5 }],
  };
  assert.ok(settings.safeParse(s).success);
  for (const [km, fee] of [
    [0, 40],
    [5, 40],
    [6, 100],
    [40, 100],
  ]) {
    s.zones[0].km = km;
    assert.equal(deliveryFee(s, "600001"), fee);
  }
  assert.throws(() => deliveryFee(s, "600002"));
  assert.throws(() => deliveryFee({ ...s, radius: 39 }, "600001"));
  assert.equal(deliveryFee({ ...s, mode: "fixed", rate: 10 }, "600001"), 60);
  s.zones[0].override = 22;
  assert.equal(deliveryFee(s, "600001"), 22);
  assert.equal(deliveryFee({ ...s, free: 200 }, "600001", 200), 0);
  s.zones[0].enabled = false;
  assert.throws(() => deliveryFee(s, "600001"));
  for (const from of [4, 6]) {
    s.ranges[1].from = from;
    assert.ok(!settings.safeParse(s).success);
  }
});
test("server IST cutoff, preparation, next day, blocked dates and capacity", () => {
  const weekdays = [0, 1, 2, 3, 4, 5, 6];
  const schedule = {
    enabled: true,
    same: true,
    next: true,
    future: true,
    days: 2,
    weekdays,
    preparation: 0,
    cutoff: "12:00",
    blocked: ["2027-01-03"],
    slots: [
      {
        id: "a",
        title: "Afternoon",
        enabled: true,
        start: "13:00",
        end: "14:00",
        weekdays,
        capacity: 1,
      },
    ],
  };
  const days = () =>
    calendar({ ...base, schedule }, Date.parse("2027-01-01T06:30:00Z"));
  assert.equal(days()[0].slots[0].reason, "Cutoff passed");
  assert.equal(days()[1].slots[0].reason, "");
  assert.equal(days()[2].slots[0].reason, "Unavailable");
  schedule.cutoff = "14:00";
  schedule.preparation = 61;
  assert.equal(days()[0].slots[0].reason, "Too soon");
  assert.equal(
    calendar({ ...base, schedule }, Date.parse("2027-01-01T06:30:00Z"), {
      "2027-01-02a": 1,
    })[1].slots[0].reason,
    "Fully booked",
  );
  assert.deepEqual(calendar(base, 0), []);
});
