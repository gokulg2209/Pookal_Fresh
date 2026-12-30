import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const sqlite = new DatabaseSync(":memory:");
for (const name of [
  "0000_light_bullseye.sql",
  "0001_orders_index.sql",
  "0002_activity.sql",
  "0003_inventory_history.sql",
  "0004_product_images.sql",
  "0005_image_cleanup_lock.sql",
  "0006_product_price_history.sql",
  "0007_price_schedules.sql",
]) sqlite.exec(readFileSync(`drizzle/${name}`, "utf8"));

globalThis.actor = null;
const objects = new Map();
globalThis.testEnv = {
  OWNER_EMAIL: "owner@example.test",
  IMAGE_CLEANUP_GRACE_DAYS: "7",
  DB: {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        first(key) { const row = statement.get(...values); return key ? row?.[key] : row; },
        all() { return { results: statement.all(...values) }; },
        run() { return { meta: statement.run(...values) }; },
      };
    },
    batch(statements) {
      sqlite.exec("BEGIN");
      try { const result = statements.map((statement) => statement.run()); sqlite.exec("COMMIT"); return result; }
      catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  },
  BUCKET: {
    async put(id, body) { objects.set(id, new Uint8Array(body)); },
    async get(id) {
      const body = objects.get(id);
      return body ? { body: new ReadableStream({ start(controller) { controller.enqueue(body); controller.close(); } }) } : null;
    },
    async delete(id) { objects.delete(id); },
  },
};

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "cloudflare:workers")
      return next("data:text/javascript,export const env=globalThis.testEnv", context);
    if (specifier === "@/lib/identity")
      return next("data:text/javascript,export const getStaffIdentity=()=>globalThis.actor", context);
    if (specifier.startsWith("@/"))
      return next(new URL("../" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    return next(specifier, context);
  },
});
const imageRoute = await import("../app/api/image/route.ts");
const marketRoute = await import("../app/api/market/route.ts");
// A non-development route never initializes a missing catalogue.
const { seed } = await import("../lib/market.ts");
sqlite.prepare("INSERT INTO catalog(id,revision,body) VALUES(1,0,?)").run(JSON.stringify(seed));
const origin = "http://localhost";
const fixture = new Uint8Array(readFileSync("public/flower0.webp"));
function extendedWebp(canvasWidth) {
  const bytes = new Uint8Array(44);
  const write = (at, text) => { for (let i = 0; i < text.length; i++) bytes[at + i] = text.charCodeAt(i); };
  const put32 = (at, value) => new DataView(bytes.buffer).setUint32(at, value, true);
  const put24 = (at, value) => { bytes[at] = value & 255; bytes[at + 1] = (value >> 8) & 255; bytes[at + 2] = (value >> 16) & 255; };
  write(0, "RIFF"); put32(4, 36); write(8, "WEBP");
  write(12, "VP8X"); put32(16, 10); put24(24, canvasWidth - 1); put24(27, 0);
  write(30, "VP8L"); put32(34, 5); bytes.set([0x2f, 0, 0, 0, 0], 38);
  return bytes;
}
const requestUpload = (body = fixture, headers = {}) => imageRoute.POST(new Request(origin + "/api/image", {
  method: "POST", headers: { origin, "Content-Type": "image/webp", ...headers }, body,
}));
const readDesk = () => marketRoute.GET(new Request(origin + "/api/market?desk=1")).then((res) => res.json());
const saveProduct = (product, revision) => marketRoute.POST(new Request(origin + "/api/market", {
  method: "POST", headers: { origin, "Content-Type": "application/json" },
  body: JSON.stringify({ action: "product", product, revision }),
}));

test("WebP uploads validate bytes, size, dimensions, auth, and retrieve immutably", async () => {
  globalThis.actor = { email: "owner@example.test" };
  const valid = await requestUpload();
  assert.equal(valid.status, 200);
  const { image } = await valid.json();
  assert.match(image, /^\/api\/image\?id=[a-f0-9-]{36}$/);
  const id = image.split("=")[1];
  const fetched = await imageRoute.GET(new Request(origin + image));
  assert.equal(fetched.status, 200);
  assert.equal(fetched.headers.get("cache-control"), "public,max-age=31536000,immutable");
  assert.deepEqual(new Uint8Array(await fetched.arrayBuffer()), fixture);
  assert.equal((await requestUpload(new Uint8Array([1, 2, 3]))).status, 400);
  assert.equal((await requestUpload(fixture, { "Content-Type": "image/png" })).status, 415);
  assert.equal((await requestUpload(new Uint8Array(1_500_001), { "Content-Length": "1500001" })).status, 413);
  assert.equal((await imageRoute.GET(new Request(origin + "/api/image?id=" + crypto.randomUUID()))).status, 404);
  assert.equal(sqlite.prepare("SELECT status FROM product_images WHERE id=?").get(id).status, "pending");
  assert.equal((await requestUpload(extendedWebp(1201))).status, 400);
});

test("only Owner and Manager can upload; other staff and cross-origin requests are denied", async () => {
  sqlite.prepare("INSERT OR IGNORE INTO staff(email,role) VALUES('inventory@example.test','Inventory'),('manager@example.test','Manager')").run();
  globalThis.actor = { email: "inventory@example.test" };
  assert.equal((await requestUpload()).status, 403);
  globalThis.actor = { email: "manager@example.test" };
  assert.equal((await requestUpload(fixture, { origin: "https://evil.example" })).status, 403);
  assert.equal((await requestUpload()).status, 200);
});

test("catalogue image save, replacement, removal, concurrency, audit, and safe cleanup references", async () => {
  globalThis.actor = { email: "owner@example.test" };
  const firstUpload = await requestUpload();
  const first = (await firstUpload.json()).image;
  let desk = await readDesk();
  const base = desk.products[0];
  const product = { ...base, id: "image-test-flower", name: "Image Test Flower", image: first, images: [] };
  assert.equal((await saveProduct(product, desk.revision)).status, 200);
  desk = await readDesk();
  assert.equal(desk.products.find((p) => p.id === product.id).image, first);
  assert.equal(sqlite.prepare("SELECT status FROM product_images WHERE id=?").get(first.split("=")[1]).status, "attached");

  // A shared reference remains protected while another product still points at it.
  const shared = { ...product, id: "image-test-shared", name: "Image Test Shared" };
  assert.equal((await saveProduct(shared, desk.revision)).status, 200);
  desk = await readDesk();
  const second = (await (await requestUpload()).json()).image;
  const replacement = { ...desk.products.find((p) => p.id === product.id), image: second };
  assert.equal((await saveProduct(replacement, desk.revision)).status, 200);
  assert.equal(sqlite.prepare("SELECT status FROM product_images WHERE id=?").get(first.split("=")[1]).status, "attached");
  desk = await readDesk();
  const stale = desk.revision;
  const third = (await (await requestUpload()).json()).image;
  const noImage = { ...desk.products.find((p) => p.id === product.id), image: "/flower0.webp" };
  assert.equal((await saveProduct(noImage, stale)).status, 200);
  assert.notEqual(noImage.image, second);
  assert.equal((await saveProduct({ ...noImage, image: third }, stale)).status, 409);
  const afterConflict = await readDesk();
  assert.equal(afterConflict.products.find((p) => p.id === product.id).image, "/flower0.webp");
  assert.ok(objects.has(second.split("=")[1]));
  assert.ok(sqlite.prepare("SELECT id FROM events WHERE detail LIKE 'Product image %'").all().length >= 3);

  // Explicitly aged pending and retired rows can be reported, but referenced objects cannot.
  const sharedId = first.split("=")[1];
  sqlite.prepare("UPDATE product_images SET eligible_after=0 WHERE id IN (?,?)").run(sharedId, second.split("=")[1]);
  sqlite.prepare("UPDATE product_images SET eligible_after=0 WHERE id=?").run(third.split("=")[1]);
  sqlite.prepare("INSERT INTO orders(id,created,body) VALUES('image-history-order',1,?)").run(JSON.stringify({ image: second }));
  const report = await imageRoute.GET(new Request(origin + "/api/image?cleanup=1")).then((res) => res.json());
  assert.equal(report.dryRun, true);
  assert.equal(report.candidates.some((candidate) => candidate.id === sharedId), false);
  assert.equal(report.candidates.some((candidate) => candidate.id === second.split("=")[1]), false);
  assert.ok(report.candidates.some((candidate) => candidate.id === third.split("=")[1]));
  const cleanupRequest = () => imageRoute.POST(new Request(origin + "/api/image?cleanup=1", {
    method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify({ dryRun: false }),
  })).then(async (response) => ({ status: response.status, body: await response.json() }));
  const removeObject = globalThis.testEnv.BUCKET.delete;
  let failOneDelete = true;
  globalThis.testEnv.BUCKET.delete = async (id) => {
    if (id === third.split("=")[1] && failOneDelete) { failOneDelete = false; throw Error("temporary R2 failure"); }
    return removeObject(id);
  };
  await assert.rejects(cleanupRequest(), /temporary R2 failure/);
  const cleanup = await cleanupRequest();
  assert.equal(cleanup.status, 200);
  assert.ok(cleanup.body.removed.includes(third.split("=")[1]));
  assert.equal(objects.has(third.split("=")[1]), false);
  globalThis.actor = { email: "inventory@example.test" };
  assert.equal((await imageRoute.GET(new Request(origin + "/api/image?cleanup=1")).then((res) => res.status)), 403);
});
