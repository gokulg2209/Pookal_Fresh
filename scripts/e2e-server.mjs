import { spawn, execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { businessCategories, businessProducts } from "../data/business-catalogue.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const runDir = mkdtempSync(path.join(os.tmpdir(), "pookal-e2e-"));
const sourceRoot = path.join(runDir, "project");
cpSync(root, sourceRoot, { recursive: true, filter: (source) => {
  const relative = path.relative(root, source);
  if (!relative) return true;
  return ![".git", "node_modules", ".wrangler", ".vinext", "dist", "test-results", "playwright-report", "artifacts"].some((name) => relative === name || relative.startsWith(name + path.sep)) && !/^\.dev\.vars(?:\.|$)/.test(path.basename(source)) && !/^\.env(?:\.|$)/.test(path.basename(source));
} });
symlinkSync(path.join(root, "node_modules"), path.join(sourceRoot, "node_modules"), "junction");
mkdirSync(path.join(sourceRoot, ".wrangler"), { recursive: true });

const stateDir = ".wrangler/e2e-state";
const configPath = path.join(sourceRoot, "wrangler.e2e.jsonc");
const config = {
  $schema: path.join(sourceRoot, "node_modules/wrangler/config-schema.json"),
  name: "pookal-e2e-local",
  main: "worker/index.ts",
  compatibility_date: "2026-05-15",
  compatibility_flags: ["nodejs_compat"],
  workers_dev: false,
  d1_databases: [{ binding: "DB", database_name: "pookal-e2e-local", database_id: randomUUID(), migrations_dir: "drizzle" }],
  r2_buckets: [{ binding: "BUCKET", bucket_name: "pookal-e2e-local-images" }],
  vars: { PAYMENTS: "demo", OWNER_EMAIL: "owner@e2e.test", IMAGE_CLEANUP_GRACE_DAYS: "7" },
};
writeFileSync(configPath, JSON.stringify(config, null, 2), "utf8");
writeFileSync(path.join(sourceRoot, ".dev.vars"), "LOCAL_DEV_AUTH=true\nLOCAL_DEV_AUTH_EMAIL=owner@e2e.test\nLOCAL_DEV_AUTH_ROLE=Owner\nPAYMENTS=demo\nLOCAL_DEMO_CHECKOUT=true\nIMAGE_CLEANUP_GRACE_DAYS=7\n", "utf8");

const wrangler = path.join(root, "node_modules/wrangler/bin/wrangler.js");
function wranglerRun(args, capture = false) {
  const result = execFileSync(process.execPath, [wrangler, ...args, "--local", "--config", configPath, "--persist-to", stateDir], { cwd: sourceRoot, encoding: capture ? "utf8" : undefined, stdio: capture ? "pipe" : "inherit", env: { ...process.env, CLOUDFLARE_CF_FETCH_ENABLED: "false", WRANGLER_SEND_METRICS: "false" } });
  return capture ? JSON.parse(result) : undefined;
}

try {
  wranglerRun(["d1", "migrations", "apply", "DB"]);
  wranglerRun([
    "d1",
    "execute",
    "DB",
    "--file",
    path.join(sourceRoot, "db/local-seed.sql"),
  ]);
  const row = wranglerRun(
    [
      "d1",
      "execute",
      "DB",
      "--json",
      "--command",
      "SELECT body FROM catalog WHERE id=1;",
    ],
    true,
  )[0].results[0];
  const fixtureMarket = JSON.parse(row.body);
  fixtureMarket.categories = businessCategories;
  fixtureMarket.catalogueDrafts = businessProducts;
  fixtureMarket.products = businessProducts.map((source, index) => ({
    id: `e2e-${source.id}`,
    name: source.name,
    tamilName: source.tamilName,
    category: source.category,
    categoryId: source.categoryId,
    image: "/product-placeholder.svg",
    description: "Isolated browser fixture. Not commercial catalogue data.",
    availability: source.availability || "regular",
    price: 100 + index,
    stock: index === 0 ? 5 : index === 50 ? 0 : index === 51 ? 2 : 20,
    min: 1,
    max: 5,
    low: 3,
    visible: true,
    created: Date.now() + index,
  }));
  const fixtureFile = path.join(runDir, "fixtures.sql");
  // Synthetic sales exist only inside this disposable D1 copy.
  const sales = [];
  for (let day = 14; day >= 0; day--) {
    for (let i = 0; i < 2 + ((day * 5) % 7); i++) {
      const p =
        fixtureMarket.products[
          (day * 7 + i * 11) % fixtureMarket.products.length
        ];
      const kg = 1 + ((day + i) % 5),
        id = randomUUID(),
        created = Date.now() - day * 86400000 - i * 60000;
      const status = [
        "Paid",
        "Accepted",
        "Packed",
        "Dispatched",
        "Delivered",
        "Delivered",
        "Cancelled",
        "Pending",
      ][(day + i) % 8];
      const order = {
        id,
        created,
        status,
        demo: true,
        method: i === 3 ? "COD" : "Online",
        expires: created + 600000,
        name: ["Demo Florist", "Sample Blooms", "Test Gardens", "Demo Flowers"][
          i % 4
        ],
        phone: "9000000000",
        address: "Fixture Street",
        pin: "600001",
        fee: 60,
        discount: 0,
        total: p.price * kg + 60,
        deliveryDate: new Date(created + 86400000 + 19800000)
          .toISOString()
          .slice(0, 10),
        slotLabel: "Morning · 09:00–11:00",
        lines: [{ id: p.id, name: p.name, price: p.price, kg }],
      };
      if (status === "Pending" && day > 0) order.status = "Cancelled";
      sales.push(
        "('" +
          id +
          "'," +
          created +
          ",'" +
          JSON.stringify(order).replaceAll("'", "''") +
          "')",
      );
    }
  }
  writeFileSync(
    fixtureFile,
    "UPDATE catalog SET body='" +
      JSON.stringify(fixtureMarket).replaceAll("'", "''") +
      "', revision=revision+1 WHERE id=1;\n" +
      "INSERT INTO orders VALUES " +
      sales.join(",") +
      ";",
    "utf8",
  );
  wranglerRun(["d1", "execute", "DB", "--file", fixtureFile]);
} catch (error) {
  rmSync(runDir, { recursive: true, force: true });
  throw error;
}

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const server = spawn(npm, ["run", "dev", "--", "--host", "127.0.0.1", "--port", "5174", "--strictPort"], {
  cwd: sourceRoot,
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, INIT_CWD: sourceRoot, POOKAL_E2E: "1", POOKAL_E2E_CONFIG: configPath, POOKAL_E2E_STATE: stateDir, LOCAL_DEV_AUTH: "true", LOCAL_DEV_AUTH_EMAIL: "owner@e2e.test", LOCAL_DEV_AUTH_ROLE: "Owner", LOCAL_DEMO_CHECKOUT: "true", PAYMENTS: "demo", CLOUDFLARE_CF_FETCH_ENABLED: "false", WRANGLER_SEND_METRICS: "false" },
});
const stop = () => { if (!server.killed) server.kill(); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
server.on("exit", (code) => { rmSync(runDir, { recursive: true, force: true }); process.exit(code ?? 0); });
