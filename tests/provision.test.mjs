import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Miniflare } from "miniflare";
import { businessCategories, businessProducts } from "../data/business-catalogue.mjs";
import { seed } from "../lib/market.ts";
import { planProvision, provision, target } from "../lib/provision-catalogue.mjs";
import { parseOptions, connect } from "../scripts/provision-catalogue.mjs";

// No Wrangler configuration, credentials, filesystem persistence or external requests.
const mf = new Miniflare({
  host: "127.0.0.1", modules: true, compatibilityDate: "2025-05-01",
  d1Databases: ["DB"], d1Persist: false,
  script: `export default {async fetch(request, env) {
    const statements = await request.json();
    try {
      return Response.json(await env.DB.batch(statements.map(sql => env.DB.prepare(sql))));
    } catch { return new Response("fixture batch failed", {status: 500}); }
  }}`,
});
after(() => mf.dispose());
const database = {
  async query(statements) {
    const response = await mf.dispatchFetch("http://localhost/", {
      method: "POST", body: JSON.stringify(statements),
    });
    assert.equal(response.status, 200);
    return response.json();
  },
};
const query = async sql => (await database.query([sql]))[0].results;
const paused = { ...seed.settings, zones: seed.settings.zones.slice(0, 1), open: false, deliveryEnabled: false };
const legacy = { updated: 123, products: [], settings: paused };
const apply = { apply: true, database: target, revision: "4" };
const silent = () => {};
const temporary = { temporary: true, "archive-samples": true, kgIds: [businessProducts[0].id] };
const sampleMarket = { ...legacy, products: seed.products, settings: { ...paused, cod: false } };
const row = market => ({ id: 1, revision: 4, body: JSON.stringify(market) });
const loadFixture = market => query(`INSERT INTO catalog VALUES(1,4,'${row(market).body.replaceAll("'", "''")}')
  ON CONFLICT(id) DO UPDATE SET body=excluded.body,revision=excluded.revision`);
const current = async () => (await query("SELECT * FROM catalog"))[0];
before(async () => {
  for (const migration of ["0000_light_bullseye", "0002_activity"]) {
    const sql = readFileSync("drizzle/" + migration + ".sql", "utf8");
    await database.query(sql.split("--> statement-breakpoint").map(s => s.trim()));
  }
  await query("INSERT INTO staff VALUES('fixture@example.invalid','Owner')");
  await query("INSERT INTO orders VALUES('held',1,'{}')");
});

test("temporary preparation rejects ambiguous units, unsafe flags and missing rows", () => {
  for (const args of [["--archive-samples"], ["--kg-file","ids.json"], ["--temporary","--verify","--apply"]])
    assert.throws(() => parseOptions(args));
  for (const kgIds of [null, "kg", ["unknown"], [...temporary.kgIds, ...temporary.kgIds],
    ...businessProducts.filter(p => p.availability).map(p => [p.id])])
    assert.throws(() => planProvision(row(sampleMarket), undefined, 123, { ...temporary, kgIds }), /kilogram/);
  assert.throws(() => planProvision(undefined, undefined, 123, temporary), /existing/);
  const { next } = planProvision(row(sampleMarket), undefined, 123, { temporary: true });
  assert.deepEqual(next.products, sampleMarket.products);
  assert.equal(next.catalogueDrafts.length, 69);
  assert.ok(next.catalogueDrafts.every(p => p.stock === 0 && p.price === undefined));
});

test("explicit apply, account-scoped target and revision confirmations fail closed", async () => {
  assert.equal(parseOptions([]).apply, undefined);
  for (const args of [["--apply"], ["--revision", "4"], ["--apply", "--database", "wrong", "--revision", "4"],
    ["--apply", "--database", target, "--revision", "-1"], ["--apply", "--apply"]])
    assert.throws(() => parseOptions(args));
  const id = crypto.randomUUID();
  const config = { name: "pookal", d1_databases: [{ binding: "DB", database_id: id, database_name: target }] };
  const env = { CLOUDFLARE_ACCOUNT_ID: "f".repeat(32), CLOUDFLARE_API_TOKEN: "fixture" };
  for (const result of [{ name: "other", uuid: id }, { name: target, uuid: crypto.randomUUID() }])
    await assert.rejects(connect(config, env, async () => Response.json({ success: true, result })), /identity/);
});

test("empty D1 needs reviewed absent state and approved paused settings", async () => {
  const init = { ...apply, revision: "absent" };
  await assert.rejects(provision(database, init, silent), /Blocked/);
  await assert.rejects(provision(database, { ...init, initialSettings: seed.settings }, silent), /Initialization/);
  assert.equal(await current(), undefined);
  await provision(database, { ...init, initialSettings: paused }, silent);
  const saved = await current();
  assert.equal(saved.revision, 0);
  const market = JSON.parse(saved.body);
  assert.equal(market.settings.open, false);
  assert.equal(market.products.length, 0);
  assert.deepEqual(market.catalogueDrafts, JSON.parse(JSON.stringify(businessProducts)));
  assert.equal(market.categories.length, 7);
});

test("malformed, duplicate or ambiguous IDs never pass planning", () => {
  const sample = seed.products[0];
  for (const data of [null, {}, { ...legacy, products: [sample, sample] },
    { ...legacy, categories: [businessCategories[0], businessCategories[0]] },
    { ...legacy, products: [{ ...sample, id: businessProducts[0].id }], catalogueDrafts: [businessProducts[0]] },
    { ...legacy, catalogueDrafts: [{ ...businessProducts[0], visible: true }] },
    { ...legacy, products: [{ ...sample, stock: -1 }] }])
    assert.throws(() => planProvision(row(data)));
  assert.throws(() => planProvision({ ...row(legacy), body: "{" }), /JSON/);
  assert.throws(() => planProvision({ ...row(legacy), id: 2 }), /Unexpected/);
  assert.deepEqual(planProvision(row(legacy)).report.expected, { categories: 7, products: 0, drafts: 69 });
});

test("legacy samples, edits, existing drafts, settings and unrelated tables survive an idempotent merge", async () => {
  const published = { ...seed.products[0], ...businessProducts[0], name: "Private edit", image: "/flower3.webp" };
  delete published.status;
  const draft = { ...businessProducts[1], image: "/flower2.webp" };
  const market = { ...legacy, categories: [{ ...businessCategories[0], visible: false }],
    products: [...seed.products, published], catalogueDrafts: [draft], preserved: "not for display" };
  await loadFixture(market);
  let output;
  const original = await current();
  await provision(database, {}, value => { output = value; });
  const report = JSON.parse(output);
  assert.equal(report.sampleCount, 8);
  assert.ok(report.duplicateCandidates.length > 0);
  assert.equal(report.categoriesToAdd, 6);
  assert.equal(report.draftsToAdd, 67);
  assert.doesNotMatch(output, /Private edit|not for display|primaryPhone|fixture@example/);
  assert.deepEqual(await current(), original);
  await assert.rejects(provision(database, { ...apply, revision: "3" }, silent), /mismatch/);
  await assert.rejects(provision(database, { ...apply, database: "other" }, silent), /mismatch/);
  const otherTables = () => database.query(["SELECT * FROM orders", "SELECT * FROM staff"]).then(rs => rs.map(r => r.results));
  const before = await otherTables();
  await provision(database, apply, silent);
  const saved = await current();
  const result = JSON.parse(saved.body);
  assert.equal(saved.revision, 5);
  assert.deepEqual(result.products, JSON.parse(JSON.stringify(market.products)));
  assert.deepEqual(result.settings, market.settings);
  assert.equal(result.categories[0].visible, false);
  assert.equal(result.catalogueDrafts[0].image, draft.image);
  assert.equal(result.catalogueDrafts.length, 68);
  assert.ok(result.catalogueDrafts.every(p => p.status === "draft" && !p.visible));
  assert.deepEqual(await otherTables(), before);
  const events = await query("SELECT * FROM events");
  await provision(database, { ...apply, revision: "5" }, silent);
  assert.deepEqual(await current(), saved);
  assert.deepEqual(await query("SELECT * FROM events"), events);
});

test("missing category cannot expose a product and an audit error rolls back the batch", async () => {
  const linked = { ...seed.products[0], categoryId: businessCategories[0].id };
  const market = { ...legacy, products: [linked] };
  await loadFixture(market);
  const original = await current();
  await query("CREATE TRIGGER reject_audit BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT,'fixture'); END");
  await assert.rejects(provision(database, apply, silent), /unverified/);
  assert.deepEqual(await current(), original);
  await query("DROP TRIGGER reject_audit");
  await provision(database, apply, silent);
  const saved = JSON.parse((await current()).body);
  assert.equal(saved.categories.find(c => c.id === linked.categoryId).visible, false);
  assert.deepEqual(saved.products, market.products);
});

test("saved ordering gate, racing revision and racing reopen prevent writes and false audits", async () => {
  const events = await query("SELECT * FROM events");
  for (const change of ["revision=revision+1", "body=json_set(body,'$.settings.open',json('true'))"]) {
    await loadFixture(legacy);
    const racing = { async query(steps) {
      if (steps.length > 1) await query("UPDATE catalog SET " + change);
      return database.query(steps);
    } };
    await assert.rejects(provision(racing, apply, silent), /conflict/);
    assert.equal(JSON.parse((await current()).body).catalogueDrafts, undefined);
  }
  await assert.rejects(provision(database, apply, silent), /Blocked/);
  assert.deepEqual(await query("SELECT * FROM events"), events);
});

test("CLI adapter dry run reads only and explicit apply sends one guarded mutation request", async () => {
  await loadFixture(legacy);
  const uuid = crypto.randomUUID();
  const config = { name: "pookal", d1_databases: [{ binding: "DB", database_id: uuid, database_name: target }] };
  const requests = [];
  // Model the REST envelope in memory. Only the isolated D1 Worker executes SQL.
  const local = await connect(config, {
    CLOUDFLARE_ACCOUNT_ID: "a".repeat(32), CLOUDFLARE_API_TOKEN: "fixture",
  }, async (_url, options) => {
    if (options.method === "GET") return Response.json({ success: true, result: { name: target, uuid } });
    const { sql } = JSON.parse(options.body);
    requests.push(sql);
    return Response.json({ success: true, result: await database.query(sql.split(";\n")) });
  });
  await provision(local, parseOptions([]), silent);
  assert.equal(requests.length, 1);
  assert.match(requests[0], /^SELECT [^;]+$/);
  await provision(local, parseOptions(["--apply", "--database", target, "--revision", "4"]), silent);
  assert.equal(requests.filter(sql => sql.startsWith("UPDATE catalog")).length, 1);
  assert.equal((await current()).revision, 5);
});

test("temporary archive blocks changed sample identity, unpaused settings and stale approvals", async () => {
  for (const settings of [{ cod: true }, { open: true }, { cod: undefined }, {}]) {
    const fixture = structuredClone(sampleMarket);
    Object.assign(fixture.settings, settings);
    if (!Object.keys(settings).length) fixture.products[2].name = "Edited";
    await loadFixture(fixture);
    await assert.rejects(provision(database, { ...temporary, ...apply }, silent), /Blocked/);
    assert.deepEqual(await current(), row(fixture));
  }
  await loadFixture(sampleMarket);
  await assert.rejects(provision(database, { ...temporary, ...apply, revision: "3" }, silent), /mismatch/);
});

test("hidden preparation preserves all identities, archives only samples and protects subsequent edits", async () => {
  await loadFixture(sampleMarket);
  await provision(database, temporary, silent);
  assert.deepEqual(await current(), row(sampleMarket));
  await provision(database, { ...temporary, ...apply }, silent);
  const saved = await current();
  assert.equal(saved.revision, 5);
  const m = JSON.parse(saved.body);
  assert.deepEqual(m.settings, JSON.parse(JSON.stringify(sampleMarket.settings)));
  assert.deepEqual(m.categories, businessCategories.map(c => ({ ...c, visible: false, image: "/product-placeholder.svg" })));
  assert.equal(m.products.length, 9);
  assert.equal(m.catalogueDrafts.length, 68);
  for (const [i, p] of sampleMarket.products.entries())
    assert.deepEqual(m.products[i], { ...p, archived: true, updatedAt: m.updated });
  const kg = m.products[8];
  assert.equal(kg.price, 100);
  assert.match(kg.description, /TEMPORARY/);
  assert.equal(kg.visible, false);
  for (const p of businessProducts) {
    const record = [kg, ...m.catalogueDrafts].find(item => item.id === p.id);
    for (const key of ["name","tamilName","categoryId","category","availability"]) assert.equal(record[key], p[key]);
    assert.equal(record.stock, 0);
    if (record !== kg) assert.equal(record.price, undefined);
  }
  await provision(database, { ...temporary, verify: true }, silent);
  await query("UPDATE catalog SET revision=6, body=json_set(body,'$.products[0].archived',json('false'),'$.products[8].price',127,'$.products[8].stock',5,'$.products[8].name','Staff edit','$.products[8].image','/flower2.webp')");
  const edited = await current();
  assert.match(await provision(database, { ...temporary, ...apply, revision: "6" }, silent), /No changes/);
  await assert.rejects(provision(database, { ...temporary, verify: true }, silent), /differs/);
  assert.deepEqual(await current(), edited);
});

const showcase = { demonstration: true, "archive-samples": true };
test("demonstration is explicit, refuses ambiguous catalogue state and never bypasses ordering gates", async () => {
  for (const args of [["--demonstration"], ["--demonstration", "--archive-samples", "--temporary"],
    ["--demonstration", "--archive-samples", "--kg-file", "ids"], ["--finish-demo", "file", "--verify"]])
    assert.throws(() => parseOptions(args));
  for (const changes of [{ settings: { ...sampleMarket.settings, cod: true } },
    { settings: { ...sampleMarket.settings, open: true } }, { categories: businessCategories, catalogueDrafts: businessProducts },
    { categories: businessCategories }, { products: seed.products.slice(1) }]) {
    const fixture = { ...sampleMarket, ...changes };
    await loadFixture(fixture);
    await assert.rejects(provision(database, { ...showcase, ...apply }, silent), /Blocked/);
    assert.deepEqual(await current(), row(fixture));
  }
});

test("public demo saves stable prices, zero stock, named assets, reversible archive and reviewed exit", async () => {
  await loadFixture(sampleMarket);
  await provision(database, showcase, silent);
  assert.deepEqual(await current(), row(sampleMarket));
  await provision(database, { ...showcase, ...apply }, silent);
  const saved = await current();
  await provision(database, { ...showcase, verify: true }, silent);
  const m = JSON.parse(saved.body);
  assert.equal(m.catalogueDemo, true);
  assert.deepEqual(m.settings, JSON.parse(JSON.stringify(sampleMarket.settings)));
  assert.equal(m.products.filter(p => p.archived).length, 8);
  assert.equal(m.categories.length, 7);
  const ranges = [[100,600],[80,250],[100,350],[30,150],[20,150],[80,500],[50,300]];
  const products = m.products.filter(p => !p.archived);
  assert.equal(products.length, 69);
  for (const [i, c] of m.categories.entries()) {
    assert.deepEqual({ ...c, image: undefined }, { ...businessCategories[i], image: undefined });
    assert.ok(c.visible && c.image.startsWith("/catalogue/"));
    for (const p of products.filter(p => p.categoryId === c.id)) {
      assert.ok(p.visible && p.stock === 0 && p.price % 5 === 0 && p.price >= ranges[i][0] && p.price <= ranges[i][1]);
      const { status, ...source } = businessProducts.find(item => item.id === p.id);
      for (const key of Object.keys(source)) assert.equal(p[key], source[key]);
    }
  }
  for (const item of [...products, ...m.categories])
    assert.ok(readFileSync("public" + item.image).length > 0);
  assert.equal(products.filter(p => p.image.startsWith("/catalogue/")).length, 8);
  assert.deepEqual(planProvision(row(sampleMarket), undefined, 42, showcase).next.products.slice(8), products);
  assert.match(await provision(database, { ...showcase, ...apply, revision: "5" }, silent), /No changes/);
  assert.deepEqual(await current(), saved);
  const approvals = products.map(p => ({ id: p.id, name: p.name, price: p.price,
    unit: p.availability === "preorder" ? "enquiry" : "kg" }));
  await query("UPDATE catalog SET revision=6,body=json_set(body,'$.products[8].price',177,'$.products[8].visible',json('false'),'$.categories[0].name','Staff edit','$.products[0].archived',json('false'))");
  const edited = await current();
  const reviewed = { ...apply, revision: "6" };
  await provision(database, { ...showcase, ...reviewed }, silent);
  assert.deepEqual(await current(), edited);
  const finish = { ...reviewed, "finish-demo": "fixture", approvals };
  await assert.rejects(provision(database, finish, silent), /Blocked/);
  approvals[0].price = 177;
  await provision(database, finish, silent);
  const final = JSON.parse((await current()).body);
  assert.equal(final.catalogueDemo, false);
  assert.deepEqual(final.products, JSON.parse(edited.body).products);
  assert.deepEqual(final.settings, m.settings);
  await assert.rejects(provision(database, { ...showcase, ...apply, revision: "7" }, silent), /Blocked/);
});
