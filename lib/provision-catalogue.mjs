import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { businessCategories, businessProducts } from "../data/business-catalogue.mjs";
import { category, catalogueDraft, flower, settings, seed } from "./market.ts";
import { mergeCatalogueImport, planCatalogueImport } from "./catalogue-import.mjs";
import { demonstrationContent, approvedForExit } from "./demonstration.mjs";

export const target = "pookal-db";
const counts = {
  "fragrant-flowers": 16, samanthi: 6, roses: 7, lotus: 4, leaves: 16,
  "decorative-flowers": 17, "decoration-items": 3,
};

// Only explicitly authored messages are safe to forward to the terminal.
export class ProvisionError extends Error {}
export function requireSafe(condition, message) {
  if (!condition) throw new ProvisionError(message);
}

function unique(items, key = "id") {
  return new Set(items.map(item => item[key])).size === items.length;
}

function validateSource() {
  requireSafe(businessCategories.length === 7 && businessProducts.length === 69 &&
    unique(businessCategories) && unique(businessProducts) &&
    businessCategories.every(c => category.strict().safeParse(c).success && !c.image &&
      businessProducts.filter(p => p.categoryId === c.id && p.category === c.name).length === counts[c.id]) &&
    businessProducts.every(p => catalogueDraft.strict().safeParse(p).success && !p.image &&
      !p.name.includes("\uFFFD") && !p.tamilName?.includes("\uFFFD")),
  "Client source failed the seven-category, 69-draft integrity check.");
}

function validateMarket(market) {
  const { products, categories = [], catalogueDrafts = [] } = market ?? {};
  requireSafe(Array.isArray(products) && products.every(p => flower.safeParse(p).success) &&
    Array.isArray(categories) && categories.every(c => category.safeParse(c).success) &&
    Array.isArray(catalogueDrafts) && catalogueDrafts.every(d =>
      catalogueDraft.safeParse(d).success && d.visible !== true && d.published !== true),
  "Invalid product, category or draft data. No write allowed.");
  requireSafe(unique(categories) && unique(categories, "slug") && unique([...products, ...catalogueDrafts]),
    "Duplicate category ID, slug or product/draft ID. Reconcile manually.");
  const parsed = settings.safeParse(market.settings);
  requireSafe(parsed.success, "Invalid or incomplete saved settings. Review privately.");
  // Validation must never strip unrecognized fields from a saved catalogue.
  return parsed.data;
}

function initialMarket(input) {
  if (!input) return { products: [] };
  const parsed = settings.safeParse(input);
  requireSafe(parsed.success && input.open === false && input.deliveryEnabled === false &&
    input.minEnabled === false && !input.cod && !input.schedule?.enabled,
  "Initialization requires valid approved settings with ordering, delivery, COD, scheduling and minimum value off.");
  return { products: [], settings: parsed.data };
}

const totals = market => ({
  categories: market.categories?.length ?? 0, products: market.products.length,
  drafts: market.catalogueDrafts?.length ?? 0,
});

const placeholder = "/product-placeholder.svg";
const temporaryNote = "TEMPORARY ₹100/kg — replace price and image before approving publication.";

function prepareTemporary(market, plan, options, conflicts, blockers) {
  const kg = options.kgIds === undefined ? [] : options.kgIds;
  requireSafe(Array.isArray(kg) && new Set(kg).size === kg.length &&
    kg.every(id => businessProducts.some(p => p.id === id && !p.availability && !p.unit && !p.sellingUnit)),
    "Supply unique approved kilogram IDs from the regular client catalogue only.");
  if (market.settings.cod !== false) blockers.push("Disable cash on delivery in saved settings.");
  plan.categoryAdditions = plan.categoryAdditions.map(c => ({ ...c, visible: false, image: placeholder }));
  // The deployed editor reads price and stock only on actual product records.
  // Never convert an existing draft or assume an unconfirmed unit is kg.
  plan.hidden = [];
  plan.productAdditions = plan.productAdditions.filter(item => {
    if (!kg.includes(item.id)) return true;
    const { status, ...product } = item;
    plan.hidden.push({ ...product, price: 100, stock: 0, min: 1, max: null, visible: false,
      image: placeholder, description: temporaryNote });
    return false;
  }).map(item => ({ ...item, stock: 0 }));
  return {
    ...archivePlan(market, plan, options, conflicts, blockers),
    temporaryKgToAdd: plan.hidden.map(p => p.id),
    unitReview: businessProducts.filter(p => !p.availability && !kg.includes(p.id)).map(p => p.id),
    enquiryOnly: businessProducts.filter(p => p.availability === "preorder").map(p => p.id),
  };
}

function archivePlan(market, plan, options, conflicts, blockers) {
  plan.archive = [];
  if (options["archive-samples"] && !Object.hasOwn(market, "sampleArchiveCompletedAt")) {
    for (const sample of seed.products) {
      const index = plan.products.findIndex(p => p.id === sample.id);
      const item = plan.products[index];
      if (!item || item.name !== sample.name || item.image !== sample.image ||
          item.category !== sample.category || item.categoryId) {
        blockers.push("Missing or changed sample identity " + sample.id);
      } else if (!item.archived) {
        plan.archive.push(index);
      }
    }
    plan.markArchive = !blockers.length;
  }
  if (market.sampleArchiveCompletedAt && plan.products.some(p =>
    !p.archived && seed.products.some(sample => sample.id === p.id)))
    conflicts.push("Previously archived sample restored. Preserved administrator decision.");
  return {
    codDisabled: market.settings.cod === false,
    archiveIds: plan.archive.map(i => plan.products[i].id),
    archiveRecorded: Object.hasOwn(market, "sampleArchiveCompletedAt"),
  };
}

function demoPlan(market, plan, options, conflicts, blockers) {
  const finish = !!options["finish-demo"];
  const existing = Object.hasOwn(market, "catalogueDemo");
  if (market.settings.cod !== false) blockers.push("Disable cash on delivery first.");
  plan.categoryAdditions = [];
  plan.productAdditions = [];
  plan.archive = [];
  plan.demoProducts = [];
  let archive = {};
  if (finish) {
    if (market.catalogueDemo !== true || !approvedForExit(market, options.approvals))
      blockers.push("Active demonstration and explicit name, price and unit approval for all 69 records required.");
    else plan.demoMode = false;
  } else if (existing) {
    if (market.catalogueDemo !== true) blockers.push("Demonstration already retired. No reinitialization allowed.");
  } else {
    requireSafe(options["archive-samples"], "Explicit sample archive required.");
    if (plan.categories.length || plan.drafts.length || plan.products.length !== 8 ||
        Object.hasOwn(market, "sampleArchiveCompletedAt"))
      blockers.push("Expected only eight legacy samples. Existing catalogue requires manual review.");
    if (!blockers.length) {
      archive = archivePlan(market, plan, options, conflicts, blockers);
      const content = demonstrationContent();
      plan.categoryAdditions = content.categories;
      plan.demoProducts = content.products;
      plan.demoMode = true;
    }
  }
  return { ...archive, codDisabled: market.settings.cod === false, active: market.catalogueDemo === true,
    demoProductsToAdd: plan.demoProducts.length, retiring: finish };
}

export function planProvision(row, initialSettings, now = Date.now(), options = {}) {
  validateSource();
  const demo = options.demonstration || options["finish-demo"];
  requireSafe(!demo || (row && !options.temporary), "Demonstration requires an existing catalogue.");
  requireSafe(!options.temporary || !!row, "Temporary preparation requires existing catalogue row 1.");
  requireSafe(!row || (row.id === 1 && Number.isSafeInteger(row.revision) && row.revision >= 0 &&
    row.revision < Number.MAX_SAFE_INTEGER && typeof row.body === "string"), "Unexpected catalogue row or revision.");
  requireSafe(!row || initialSettings === undefined, "Initialization settings cannot be used on an existing row.");
  let market;
  if (row) {
    try { market = JSON.parse(row.body); }
    catch { throw new ProvisionError("Invalid catalogue JSON. Review privately."); }
  } else market = initialMarket(initialSettings);
  const config = row ? validateMarket(market) : market.settings;
  const plan = planCatalogueImport(market, businessCategories, businessProducts);
  const conflicts = [];
  const blockers = [];
  // A visible product with a missing category is excluded by the public API.
  // Adding its category must not make that product public as a side effect.
  plan.categoryAdditions = plan.categoryAdditions.map(c => {
    if (!plan.products.some(p => p.categoryId === c.id && p.visible && !p.archived)) return c;
    conflicts.push("New category kept hidden to prevent product exposure " + c.id);
    return { ...c, visible: false };
  });
  const preparation = demo ? demoPlan(market, plan, options, conflicts, blockers)
    : options.temporary ? prepareTemporary(market, plan, options, conflicts, blockers) : undefined;
  const next = mergeCatalogueImport(market, plan, now);
  if (preparation) {
    next.products = [...plan.products.map((p, i) => plan.archive.includes(i)
      ? { ...p, archived: true, updatedAt: now } : p), ...(plan.demoProducts ?? plan.hidden)];
    if (plan.demoMode !== undefined) next.catalogueDemo = plan.demoMode;
    if (plan.markArchive) next.sampleArchiveCompletedAt = now;
  }
  if (!config) blockers.push("Missing catalogue row. Supply approved initialization settings.");
  else {
    if (config.open !== false) blockers.push("Pause ordering in saved settings before applying.");
    const info = config.businessInfo;
    if (info.displayName !== "Pookal" || info.openingTime !== "08:00" ||
      info.closingTime !== "20:00" || info.workingDays.length !== 7)
      conflicts.push("Business name or display hours differ from confirmed defaults.");
    if (config.minEnabled !== false && config.min > 0) conflicts.push("Monetary minimum enabled.");
    if (config.deliveryEnabled !== false) conflicts.push("Delivery enabled. Verify approved Chennai PINs and pricing.");
    if (config.zones.some(zone => zone.enabled !== false && zone.km > config.radius))
      conflicts.push("Enabled delivery entries exceed the service radius.");
    if (!row && conflicts.length) blockers.push("Correct initialization conflicts first.");
  }
  const all = [...plan.products, ...plan.drafts];
  const samples = [];
  for (const item of all) {
    const sample = seed.products.find(p => p.id === item.id);
    if (sample) {
      if (sample.name === item.name || sample.image === item.image) samples.push(sample.id);
      else conflicts.push("Unverified sample identifier " + sample.id);
    }
    const source = businessProducts.find(p => p.id === item.id);
    if (source && (item.name !== source.name || item.categoryId !== source.categoryId ||
        item.tamilName !== source.tamilName || (item.availability === "preorder") !== (source.availability === "preorder")))
      conflicts.push("Preserved edited client record " + source.id);
  }
  const limits = plan.products.filter(p => p.min !== 1 || p.max !== null).length;
  if (limits) conflicts.push(limits + " products have custom quantity limits.");
  for (const c of plan.categories) {
    const source = businessCategories.find(item => item.id === c.id);
    if (source && (source.slug !== c.slug || source.name !== c.name || source.tamilName !== c.tamilName))
      conflicts.push("Preserved edited category " + source.id);
  }
  if (config) {
    validateMarket(next);
    const ids = new Set(next.categories.map(c => c.id));
    requireSafe([...next.products, ...next.catalogueDrafts].every(p => !p.categoryId || ids.has(p.categoryId)),
      "Missing category reference. Reconcile manually.");
  }
  const report = {
    database: target, revision: row?.revision ?? "absent",
    ordering: !config ? "unconfigured" : config.open ? "open" : "paused",
    existing: totals(market), categoriesToAdd: plan.categoryAdditions.length,
    draftsToAdd: plan.productAdditions.length, sampleCount: samples.length, sampleIds: samples,
    duplicateCandidates: plan.duplicateCandidates.map(pair => ({
      clientId: pair.incomingId, existingRecordNumber: all.findIndex(p => p.id === pair.existingId) + 1,
    })),
    preparation, conflicts, blockers, expected: totals(next),
  };
  return { report, next, plan };
}

// Only new source records enter the update SQL. Never interpolate the stored body.
function literal(value) {
  return "'" + JSON.stringify(value).replaceAll("'", "''").replaceAll(";", "\\u003b") + "'";
}

function mutation(row, next, plan) {
  if (!row) return `INSERT INTO catalog(id,revision,body)
    SELECT 1,0,${literal(next)} WHERE NOT EXISTS (SELECT 1 FROM catalog)`;
  // Keep each JSON call below SQLite's argument limit. json_insert never replaces
  // existing array elements. The matching revision protects the reviewed snapshot.
  let body = "json_insert(body,'$.categories',json('[]'),'$.catalogueDrafts',json('[]'))";
  if (plan.demoMode !== undefined) body = `json_set(${body},'$.catalogueDemo',json('${plan.demoMode}'))`;
  for (const [key, values] of [["categories", plan.categoryAdditions], ["catalogueDrafts", plan.productAdditions], ["products", plan.demoProducts ?? plan.hidden ?? []]]) {
    for (let i = 0; i < values.length; i += 20) {
      const args = values.slice(i, i + 20).map(v => `'$.${key}[#]',json(${literal(v)})`);
      body = `json_insert(${body},${args.join(",")})`;
    }
  }
  if (plan.markArchive) {
    const changes = plan.archive.map(i =>
      `'$.products[${i}].archived',json('true'),'$.products[${i}].updatedAt',${next.updated}`);
    body = `json_set(${body},'$.sampleArchiveCompletedAt',${next.updated}${changes.length ? "," + changes.join(",") : ""})`;
  }
  const guards = plan.archive?.map(i => `AND json_extract(body,'$.products[${i}].id')='${plan.products[i].id}'`) ?? [];
  return `UPDATE catalog SET revision=revision+1, body=json_set(${body},'$.updated',${next.updated})
    WHERE id=1 AND revision=${row.revision} AND json_type(body,'$.settings.open')='false'
    ${plan.hidden || plan.demoProducts ? "AND json_type(body,'$.settings.cod')='false'" : ""}
    ${plan.demoMode === true ? "AND json_type(body,'$.catalogueDemo') IS NULL" : ""}
    ${plan.demoMode === false ? "AND json_type(body,'$.catalogueDemo')='true'" : ""}
    ${plan.markArchive ? "AND json_type(body,'$.sampleArchiveCompletedAt') IS NULL" : ""}
    ${guards.join(" ")}
    AND NOT EXISTS (SELECT 1 FROM catalog WHERE id<>1)`;
}

export async function provision(database, options, print = console.log) {
  const read = async () => {
    const [result] = await database.query(["SELECT id,revision,body FROM catalog LIMIT 2"]);
    requireSafe(result.results.length <= 1, "Unexpected additional catalogue rows.");
    return result.results[0];
  };
  const row = await read();
  const { report, next, plan } = planProvision(row, options.initialSettings, Date.now(), options);
  print(JSON.stringify(report, null, 2));
  const changed = report.categoriesToAdd || report.draftsToAdd || plan.hidden?.length || plan.markArchive || plan.demoMode !== undefined;
  if (options.demonstration && options.verify) {
    const expected = demonstrationContent();
    requireSafe(!options.apply && !changed && !report.blockers.length && next.catalogueDemo === true &&
      seed.products.every(s => plan.products.some(p => p.id === s.id && p.archived)) &&
      expected.categories.every(c => isDeepStrictEqual(plan.categories.find(item => item.id === c.id), c)) &&
      expected.products.every(p => isDeepStrictEqual(plan.products.find(item => item.id === p.id), p)),
    "Initial demonstration differs. Check staff edits, never force a retry.");
    return "Verified seven categories, 69 visible indicative prices, zero stock, archived samples and disabled orders and COD.";
  }
  if (options.verify) {
    requireSafe(options.temporary && !options.apply && !changed && !report.blockers.length,
      "Preparation incomplete or blocked. Review the report.");
    verifyPrepared(JSON.parse(row.body), options);
    return "Verified paused ordering, disabled COD and 69 hidden client records.";
  }
  function verifyPrepared(market, options) {
    const records = [...market.products, ...market.catalogueDrafts];
    requireSafe(businessCategories.every(c => market.categories.some(item =>
      item.id === c.id && item.name === c.name && item.tamilName === c.tamilName &&
      item.slug === c.slug && item.visible === false)), "Review category identity or visibility.");
    for (const source of businessProducts) {
      const item = records.find(p => p.id === source.id);
      requireSafe(item && !item.visible && item.stock === 0 && item.name === source.name &&
        item.tamilName === source.tamilName && item.categoryId === source.categoryId &&
        item.availability === source.availability &&
        (options.kgIds?.includes(source.id)
          ? market.products.includes(item) && item.price === 100 && item.description === temporaryNote &&
            item.min === 1 && item.max === null && item.visible === false
          : item.price === undefined && item.status === "draft"),
      "Client record differs from the initial hidden plan. Review manually, never overwrite edits.");
    }
    requireSafe(!options["archive-samples"] || seed.products.every(s =>
      market.products.some(p => p.id === s.id && p.archived)), "Sample archive requires review.");
  }
  if (!options.apply) return "Read-only dry run.";
  requireSafe(options.database === target && options.revision === String(report.revision),
    "Database or revision confirmation mismatch. Repeat dry run.");
  requireSafe(!report.blockers.length, "Blocked. Review the dry-run report.");
  if (!changed) return "Already provisioned. No changes.";
  // Never partially stage an unexpected existing client catalogue.
  if (options.temporary) verifyPrepared(next, options);
  // Check the audit table and both schema contracts before sending any mutation.
  const [schema] = await database.query([`SELECT name,type,pk,"notnull" AS required FROM pragma_table_info('catalog') ORDER BY cid`]);
  requireSafe(schema.results.length === 3 && schema.results.every((column, i) =>
    column.name === ["id", "revision", "body"][i] &&
    column.type.toUpperCase() === (i === 2 ? "TEXT" : "INTEGER") &&
    (i === 0 ? column.pk === 1 : column.required === 1 && column.pk === 0)),
  "Unexpected catalogue schema. Check migration state.");
  await database.query(["SELECT id,at,actor,detail FROM events LIMIT 0"]);
  const revision = row ? row.revision + 1 : 0;
  const detail = `Catalogue provisioning ${randomUUID()} revision ${revision}, added ${report.categoriesToAdd} categories and ${report.draftsToAdd} drafts` +
    (options.temporary ? `, temporary hidden kg products: ${plan.hidden.length}, archived: ${report.preparation.archiveIds.join(",") || "none"}` : "") +
    (plan.demoMode === true ? ", began public demonstration, 69 indicative prices, legacy samples archived" :
      plan.demoMode === false ? ", retired demonstration after price and unit review, ordering remains paused" : "");
  const statements = [
    mutation(row, next, plan),
    `INSERT INTO events(at,actor,detail) SELECT ${next.updated},'Catalogue provisioner','${detail}'
      WHERE changes()=1 AND EXISTS (SELECT 1 FROM catalog WHERE id=1 AND revision=${revision})`,
  ];
  // Never retry a write on an ambiguous transport result.
  try {
    const results = await database.query(statements);
    requireSafe(results.length === 2 && results.every(r => r.meta?.changes === 1), "Write conflict.");
    const saved = await read();
    const [audit] = await database.query([`SELECT count(*) AS n FROM events WHERE detail='${detail}'`]);
    requireSafe(saved?.id === 1 && saved.revision === revision &&
      isDeepStrictEqual(JSON.parse(saved.body), next) && audit.results[0].n === 1, "Verification failed.");
  } catch {
    throw new ProvisionError("Write conflict or unverified result. Stop and check revision and audit before retrying.");
  }
  return "Verified catalogue and audit at revision " + revision + ".";
}
