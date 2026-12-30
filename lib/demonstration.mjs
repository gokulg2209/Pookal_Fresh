import { businessCategories, businessProducts } from "../data/business-catalogue.mjs";

const ranges = {
  "fragrant-flowers": [100, 600, "jasmine"],
  samanthi: [80, 250, "samanthi"],
  roses: [100, 350, "rose"],
  lotus: [30, 150, "lotus"],
  leaves: [20, 150, "tulsi"],
  "decorative-flowers": [80, 500, "gerbera"],
  "decoration-items": [50, 300, "amaranth"],
};
const photos = {
  "biz-fragrant-flowers-jasmine": "jasmine",
  "biz-fragrant-flowers-crossandra": "crossandra",
  "biz-lotus-pink-lotus": "lotus",
  "biz-leaves-thulasi": "tulsi",
  "biz-decorative-flowers-gerbera": "gerbera",
  "biz-decorative-flowers-rose": "rose",
  "biz-decoration-items-vaada-malli": "amaranth",
  "biz-decoration-items-kozhikonda": "cockscomb",
};
const image = name => name ? "/catalogue/" + name + ".webp" : "/product-placeholder.svg";

// Only used for first provisioning and read-only comparisons. No runtime repricing.
export function demonstrationContent() {
  return {
    categories: businessCategories.map(c => ({ ...c, image: image(ranges[c.id][2]) })),
    products: businessProducts.map(({ status, ...p }) => {
      const [min, max] = ranges[p.categoryId];
      let hash = 2166136261;
      for (const ch of p.id) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
      const price = min + 5 * ((hash >>> 0) % (1 + (max - min) / 5));
      return { ...p, price, stock: 0, min: 1, max: null, visible: true, image: image(photos[p.id]) };
    }),
  };
}

// A review acknowledges existing values only. A hidden item cannot be silently
// promoted or retain an unreviewed price when the global notice is retired.
export function approvedForExit(market, approvals) {
  if (!Array.isArray(approvals) || approvals.length !== businessProducts.length) return false;
  return businessProducts.every(source => {
    const p = market.products.find(item => item.id === source.id);
    const approval = approvals.find(item => item?.id === source.id);
    return p && approval && approval.price === p.price && approval.name === p.name &&
      approval.unit === (p.availability === "preorder" ? "enquiry" : "kg") &&
      (source.availability !== "preorder" || p.availability === "preorder");
  });
}
