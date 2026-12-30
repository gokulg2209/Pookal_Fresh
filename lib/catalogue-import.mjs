export function normalizeCatalogueName(value) {
  return value.normalize("NFC").trim().toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");
}

export function planCatalogueImport(market, businessCategories, businessProducts) {
  const categories = Array.isArray(market.categories) ? market.categories : [];
  const drafts = Array.isArray(market.catalogueDrafts) ? market.catalogueDrafts : [];
  const products = Array.isArray(market.products) ? market.products : [];
  const categoryIds = new Set(categories.map((item) => item.id));
  const knownIds = new Set([...products, ...drafts].map((item) => item.id));
  const categoryAdditions = businessCategories.filter((item) => !categoryIds.has(item.id));
  const productAdditions = businessProducts.filter((item) => !knownIds.has(item.id));
  const duplicateCandidates = [];
  const incomingIds = new Set(businessProducts.map((item) => item.id));
  for (const incoming of businessProducts) for (const existing of [...products, ...drafts]) {
    if (incoming.id === existing.id || incomingIds.has(existing.id)) continue;
    const left = normalizeCatalogueName(incoming.name), right = normalizeCatalogueName(existing.name);
    if (left && right && (left === right || left.includes(right) || right.includes(left)))
      duplicateCandidates.push({ incoming: incoming.name, incomingId: incoming.id, existing: existing.name, existingId: existing.id });
  }
  return { categories, drafts, products, categoryAdditions, productAdditions, duplicateCandidates };
}

export function mergeCatalogueImport(market, plan, now = Date.now()) {
  return { ...market, categories: [...plan.categories, ...plan.categoryAdditions], catalogueDrafts: [...plan.drafts, ...plan.productAdditions], updated: now };
}
