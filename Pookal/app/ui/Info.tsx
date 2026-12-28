"use client";
import { CategoryList } from "./Flowers";
import { Crumb, Contact, useStore } from "./Store";
export function Categories() {
  return (
    <>
      <Crumb name="Categories" />
      <h2>Flower categories</h2>
      <CategoryList />
    </>
  );
}
export function Info({ name }: { name: string }) {
  const {
    d: { settings: s, demo },
  } = useStore();
  const text: Record<string, string[]> = {
    "About Us": [
      "Pookal is a local wholesale flower shop for florists, decorators and families buying by the kilo.",
      "Each morning our staff update prices and available kilos. Choose flowers, check delivery and review the total before placing an order.",
    ],
    "Contact Us": [
      "For help with availability or an existing delivery, have your order number handy.",
    ],
    FAQ: [
      "How do I order? Choose whole kilos within the range shown for each flower.",
      "Where do you deliver? We serve listed PIN codes within " +
        s.radius +
        " km.",
      "When is stock reserved? When you place your order, for up to " +
        (s.hold || 10) +
        " minutes during payment.",
    ],
    "Privacy Policy": [
      "The store saves order details including your name, phone and delivery address to fulfil orders. The cart and receipt access keys are stored on your device.",
      "Use a personal device. Clearing browser storage removes access to previous receipts. Contact the shop about data requests.",
    ],
    Terms: [
      "Orders use the price, stock and delivery rules verified at checkout. Flowers are sold by whole kilograms and colours may vary.",
      "Review the final amount before submitting. Contact the shop if a payment is unclear.",
    ],
    "Shipping Policy": [
      "Delivery is limited to listed PIN codes within " +
        s.radius +
        " km. Distance is based on the shop’s delivery list.",
      "Base fee ₹" +
        s.fee +
        " plus ₹" +
        (s.rate || 0) +
        " per km. " +
        (s.free ? "Free delivery from ₹" + s.free + " after discounts. " : "") +
        (s.eta || "Check with the shop for timing."),
    ],
    "Refund Policy": [
      "For cancellation, payment issues or damaged flowers, contact the shop with your order number and photographs where relevant.",
      "Refund requests require manual review. Do not share card details or UPI PINs.",
    ],
  };
  return (
    <section className="narrow">
      <Crumb name={name} />
      <h2>{name}</h2>
      {demo && (
        <p className="hint">Preview store · Sample information for review.</p>
      )}
      {text[name].map((p) => (
        <p key={p}>{p}</p>
      ))}
      <Contact />
      <p>
        <a className="primary" href="/shop">
          Shop flowers
        </a>
      </p>
    </section>
  );
}
