import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

test("local Tamil sample update is idempotent and preserves entered names and catalogue fields", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE catalog(id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL)");
  const body = {
    products: [
      { id: "f0", name: "Orange marigold", stock: 17 },
      { id: "f1", name: "Jasmine buds", tamilName: "மல்லிகைப் பூ", stock: 9 },
      { id: "other", name: "Other flower", stock: 3 },
    ],
    orders: [{ id: "order-preserved" }],
  };
  db.prepare("INSERT INTO catalog VALUES(1, 4, ?)").run(JSON.stringify(body));
  const sql = readFileSync("db/local-tamil-names.sql", "utf8");
  db.exec(sql);
  const once = db.prepare("SELECT revision,body FROM catalog WHERE id=1").get();
  const parsed = JSON.parse(once.body);
  assert.equal(parsed.products[0].tamilName, "ஆரஞ்சு சாமந்தி");
  assert.equal(parsed.products[0].stock, 17);
  assert.equal(parsed.products[1].tamilName, "மல்லிகைப் பூ");
  assert.equal(parsed.products[2].tamilName, undefined);
  assert.deepEqual(parsed.orders, body.orders);
  db.exec(sql);
  const twice = db.prepare("SELECT revision,body FROM catalog WHERE id=1").get();
  assert.equal(twice.revision, once.revision);
  assert.equal(twice.body, once.body);
  db.close();
});
