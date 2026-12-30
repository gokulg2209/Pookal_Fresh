import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { provision, ProvisionError, requireSafe, target } from "../lib/provision-catalogue.mjs";

export function parseOptions(args) {
  const { values, tokens } = parseArgs({ args, tokens: true, options: {
    apply: { type: "boolean" }, database: { type: "string" },
    revision: { type: "string" }, settings: { type: "string" },
    temporary: { type: "boolean" }, "archive-samples": { type: "boolean" },
    "kg-file": { type: "string" }, verify: { type: "boolean" },
    demonstration: { type: "boolean" }, "finish-demo": { type: "string" },
  } });
  requireSafe(tokens.length === Object.keys(values).length, "Repeated options are not accepted.");
  requireSafe(!values.temporary || values.settings === undefined, "Temporary preparation needs an existing row.");
  requireSafe(!values.demonstration || (!values.temporary && values.settings === undefined &&
    values["kg-file"] === undefined && values["archive-samples"] && values["finish-demo"] === undefined),
    "Use --demonstration with --archive-samples and no other mode.");
  requireSafe(values["finish-demo"] === undefined || (values["finish-demo"] && !values.temporary &&
    !values.verify && !values["archive-samples"] && values.settings === undefined),
    "Use --finish-demo with a reviewed approvals file only.");
  requireSafe(values.temporary || values.demonstration ||
    !(values["archive-samples"] || values["kg-file"] !== undefined || values.verify),
    "Choose the preparation mode before specifying its options.");
  requireSafe(!values.verify || !values.apply, "Verification is read-only.");
  if (values.apply) {
    requireSafe(values.database === target && /^(absent|0|[1-9]\d*)$/.test(values.revision ?? ""),
      "Apply requires --database pookal-db and --revision followed by the reviewed revision or absent.");
  } else requireSafe(!("database" in values || "revision" in values), "Confirmations are only valid with --apply.");
  return values;
}

// Pin both the local binding and the account-scoped D1 metadata before reading data.
export async function connect(config, env, request = fetch) {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = env;
  const bindings = config.d1_databases?.filter(d => d.binding === "DB");
  const binding = bindings?.[0];
  requireSafe(config.name === "pookal" && bindings?.length === 1 && binding.database_name === target &&
    /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(binding.database_id),
  "Unexpected Wrangler Worker or DB binding.");
  requireSafe(/^[a-f\d]{32}$/i.test(account ?? "") && token,
    "Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN privately.");
  const url = `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${binding.database_id}`;
  async function call(sql) {
    const response = await request(url + (sql ? "/query" : ""), {
      method: sql ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(30000),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: sql ? JSON.stringify({ sql }) : undefined,
    });
    requireSafe(response.ok, "D1 request failed. Verify account and access.");
    const payload = await response.json();
    requireSafe(payload.success === true, "D1 did not confirm success.");
    return payload.result;
  }
  const remote = await call();
  requireSafe(remote.name === target && remote.uuid === binding.database_id, "Remote database identity mismatch.");
  return {
    async query(statements) {
      const result = await call(statements.join(";\n"));
      requireSafe(Array.isArray(result) && result.length === statements.length &&
        result.every(r => r.success === true), "Unexpected D1 query result.");
      return result;
    },
  };
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  if (options["finish-demo"]) options.approvals = JSON.parse(readFileSync(options["finish-demo"], "utf8"));
  if (options["kg-file"] !== undefined)
    options.kgIds = JSON.parse(readFileSync(options["kg-file"], "utf8"));
  if (options.settings !== undefined) {
    options.initialSettings = JSON.parse(readFileSync(options.settings, "utf8"));
  }
  const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  const database = await connect(config, process.env);
  console.log(await provision(database, options));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error instanceof ProvisionError ? error.message :
      "Provisioning stopped. Check arguments, configuration, catalogue and D1 access privately.");
    process.exitCode = 1;
  });
}
