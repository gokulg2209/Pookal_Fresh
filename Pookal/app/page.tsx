"use client";
import { useStore } from "./ui/Store";
import { Flowers, CategoryList } from "./ui/Flowers";
import { ArrowRight, Flower2, Truck, ShieldCheck, Scale } from "lucide-react";
export default function Home() {
  const { d } = useStore(),
    popular = d.products
      .filter((p) => d.popularity[p.id])
      .sort((a, b) => d.popularity[b.id] - d.popularity[a.id]);
  return (
    <>
      <section className="hero">
        <div className="eyebrow">
          <span /> WHOLESALE FLOWER MARKET
        </div>
        <h1>
          Fresh Flowers.
          <br />
          <em>Wholesale Prices.</em>
        </h1>
        <p>Freshly sourced flowers, delivered to your doorstep.</p>
        <div className="actions">
          <a className="sun" href="/shop">
            Shop Now <ArrowRight size={18} />
          </a>
          <a href="/categories">Explore Categories</a>
        </div>
      </section>
      <div className="heading row">
        <h2>Shop by category</h2>
        <a href="/categories">
          View all <ArrowRight size={17} />
        </a>
      </div>
      <CategoryList />
      <div className="heading row">
        <h2>Today’s fresh arrivals</h2>
        <a href="/shop">
          View all products <ArrowRight size={17} />
        </a>
      </div>
      <Flowers
        list={[...d.products]
          .sort((a, b) => (b.created || 0) - (a.created || 0))
          .slice(0, 4)}
      />
      {popular.length > 0 && (
        <>
          <h3>Best sellers</h3>
          <Flowers list={popular.slice(0, 4)} />
        </>
      )}
      <section className="benefits">
        <h2>Why choose Pookal?</h2>
        <div className="grid">
          {[Flower2, Scale, Truck, ShieldCheck].map((Icon, i) => (
            <div key={i}>
              <Icon />
              <b>
                {
                  [
                    "Fresh daily stock",
                    "Wholesale pricing",
                    "Local delivery",
                    "Secure payments",
                  ][i]
                }
              </b>
            </div>
          ))}
        </div>
      </section>
      <h2>How it works</h2>
      <div className="grid steps">
        {[
          "Choose your flowers",
          "Select your kilos",
          "Place your order",
          "Receive your delivery",
        ].map((s, i) => (
          <div key={s}>
            <em>0{i + 1}</em>
            {s}
          </div>
        ))}
      </div>
      <div className="story">
        <h2>About Pookal</h2>
        <p>
          Our wholesale market brings the morning’s flowers to local florists,
          decorators and event teams.
        </p>
        <a href="/about">Know more →</a>
      </div>
    </>
  );
}
