import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { businessCategories, businessProducts, catalogueCounts } from "../data/business-catalogue.mjs";
import { mergeCatalogueImport, planCatalogueImport } from "../lib/catalogue-import.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const apply = process.argv.includes("--apply");

function execute(sql) {
  const output = execFileSync(process.execPath, [
    wrangler, "d1", "execute", "DB", "--local", "--config", "wrangler.jsonc", "--json", "--command", sql,
  ], { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  return JSON.parse(output);
}

const rows = execute("SELECT revision, body FROM catalog WHERE id=1;")[0]?.results || [];
if (!rows.length) {
  console.error("Local catalogue is not initialized. Run npm run db:local:init first.");
  process.exit(1);
}
const row = rows[0];
const market = JSON.parse(row.body);
const plan = planCatalogueImport(market, businessCategories, businessProducts);

console.log(JSON.stringify({
  mode: apply ? "apply" : "dry-run",
  suppliedCategories: businessCategories.length,
  suppliedProducts: businessProducts.length,
  categoriesToAdd: plan.categoryAdditions.length,
  categoryCounts: catalogueCounts,
  productsToAddAsDrafts: plan.productAdditions.length,
  existingProductsPreserved: plan.products.length,
  existingDraftsPreserved: plan.drafts.length,
  duplicateCandidateCount: plan.duplicateCandidates.length,
  duplicateCandidates: plan.duplicateCandidates,
  pricesAssigned: 0,
  stockAssigned: 0,
  imagesAssigned: 0,
}, null, 2));

if (!apply || (!plan.categoryAdditions.length && !plan.productAdditions.length)) process.exit(0);

const body = JSON.stringify(mergeCatalogueImport(market, plan)).replaceAll("'", "''");
execute(`UPDATE catalog SET body='${body}', revision=revision+1 WHERE id=1 AND revision=${Number(row.revision)};`);
const verifyRows = execute("SELECT revision, body FROM catalog WHERE id=1;")[0]?.results || [];
const verify = verifyRows[0] && JSON.parse(verifyRows[0].body);
const imported = verify && businessCategories.every((item) => verify.categories?.some((existing) => existing.id === item.id)) && businessProducts.every((item) => [...(verify.products || []), ...(verify.catalogueDrafts || [])].some((existing) => existing.id === item.id));
if (!imported || Number(verifyRows[0]?.revision) <= Number(row.revision)) {
  console.error("The local catalogue changed during import. No overwrite was applied; rerun the dry run.");
  process.exit(1);
}
console.log("Local import applied. Existing products, orders, inventory history and image references were preserved.");
