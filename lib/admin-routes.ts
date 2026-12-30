const routeSegments: Record<string, string> = {
  "inventory-history": "inventory/history",
};

export function adminHref(page: string) {
  return "/admin/" + (routeSegments[page] || page);
}
