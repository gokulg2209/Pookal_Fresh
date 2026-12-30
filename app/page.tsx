"use client";
import { useStore } from "./ui/Store";
import { CategoryList, ProductSection } from "./ui/Flowers";
import { ArrowRight } from "lucide-react";

export default function Home() {
  const { d } = useStore();
  const fresh = [...d.products]
    .sort((a, b) => (b.created || 0) - (a.created || 0))
    .slice(0, 8);
  const freshIds = new Set(fresh.map((p) => p.id));
  const popular = Object.entries(d.popularity)
    .filter(([id, count]) => count > 0 && !freshIds.has(id))
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => d.products.find((p) => p.id === id))
    .filter((p) => p !== undefined)
    .slice(0, 8);

  return (
    <>
      <section className="hero hero-compact">
        <img className="hero-photography" src="/hero.webp" alt="" fetchPriority="high" loading="eager" />
        <div className="hero-copy">
          <span className="hero-kicker">Pookal flower market</span>
          <h1>Fresh flowers.<br /><em>{d.catalogueDemo ? "Explore the range." : "Wholesale prices."}</em></h1>
          <p>Freshly sourced flowers for your daily needs.</p>
          <a className="sun" href="/shop">{d.catalogueDemo ? "View catalogue" : "Shop now"} <ArrowRight size={17} /></a>
        </div>
      </section>

      {d.products.length > 0 && <section className="home-categories" id="categories">
        <div className="heading section-heading"><h2>Shop by category</h2><a href="/categories">All categories <ArrowRight size={16} /></a></div>
        <CategoryList />
      </section>}

      <ProductSection title={d.catalogueDemo ? "Featured flowers" : "Today’s fresh flowers"} list={fresh} action="Browse all" />
      <ProductSection title="Popular flowers" list={popular} href="/shop?sort=Popularity" action="View all" />

      {d.products.length > 0 && <a className="browse-all-panel" href="/shop">
        <span><strong>Browse all flowers</strong><small>{d.products.length} flowers in the current catalogue</small></span>
        <span className="browse-arrow"><ArrowRight size={19} /></span>
      </a>}
    </>
  );
}
