"use client";
import { useStore } from "./ui/Store";
import { Flowers, CategoryList } from "./ui/Flowers";
import { TextReveal, Reveal } from "./ui/Motion";
import { ArrowRight, Flower2, Truck, ShieldCheck, Scale } from "lucide-react";
export default function Home() {
  const { d } = useStore(),
    popular = d.products
      .filter((p) => d.popularity[p.id])
      .sort((a, b) => d.popularity[b.id] - d.popularity[a.id]);
  return (
    <>
      <section className="hero">
        <Reveal immediate delay={40}>
          <div className="eyebrow">
            <span /> WHOLESALE FLOWER MARKET
          </div>
        </Reveal>
        <h1>
          <TextReveal text="Fresh Flowers." immediate delay={100} stagger={75} />
          <br />
          <TextReveal
            text="Wholesale Prices."
            immediate
            italic
            delay={260}
            stagger={75}
          />
        </h1>
        <TextReveal
          as="p"
          text="Freshly sourced flowers, delivered to your doorstep."
          immediate
          delay={400}
          stagger={30}
        />
        <Reveal immediate delay={520}>
          <div className="actions">
            <a className="sun" href="/shop">
              Shop Now <ArrowRight size={18} />
            </a>
            <a href="/categories">Explore Categories</a>
          </div>
        </Reveal>
      </section>
      <div className="heading row">
        <TextReveal as="h2" text="Shop by category" />
        <a href="/categories">
          View all <ArrowRight size={17} />
        </a>
      </div>
      <CategoryList />
      <div className="heading row">
        <TextReveal as="h2" text="Today’s fresh arrivals" />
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
          <TextReveal as="h3" text="Best sellers" />
          <Flowers list={popular.slice(0, 4)} />
        </>
      )}
      <Reveal>
        <section className="benefits">
          <TextReveal as="h2" text="Why choose Pookal?" />
          <div className="grid">
            {[Flower2, Scale, Truck, ShieldCheck].map((Icon, i) => (
              <div
                key={i}
                className="reveal-item"
                style={{ transitionDelay: `${i * 75}ms` }}
              >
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
      </Reveal>
      <TextReveal as="h2" text="How it works" />
      <Reveal>
        <div className="grid steps">
          {[
            "Choose your flowers",
            "Select your kilos",
            "Place your order",
            "Receive your delivery",
          ].map((s, i) => (
            <div
              key={s}
              className="reveal-item"
              style={{ transitionDelay: `${i * 75}ms` }}
            >
              <em>0{i + 1}</em>
              {s}
            </div>
          ))}
        </div>
      </Reveal>
      <Reveal>
        <div className="story">
          <TextReveal as="h2" text="About Pookal" />
          <p>
            Our wholesale market brings the morning’s flowers to local florists,
            decorators and event teams.
          </p>
          <a href="/about">Know more →</a>
        </div>
      </Reveal>
    </>
  );
}
