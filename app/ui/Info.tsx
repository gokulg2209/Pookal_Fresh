"use client";
import { useState } from "react";
import {
  ArrowUpRight,
  Clock3,
  Copy,
  Flower2,
  Languages,
  MapPin,
  Phone,
  PackageCheck,
  Scale,
} from "lucide-react";
import { CategoryList } from "./Flowers";
import { Crumb, Logo, useStore } from "./Store";
import { WhatsAppIcon } from "./BrandIcons";
import {
  formatBusinessTime,
  formatTelephone,
  telephoneHref,
  whatsappHref,
} from "@/lib/business";

export function Categories() {
  return (
    <>
      <Crumb name="Categories" />
      <h2>Flower categories</h2>
      <CategoryList />
    </>
  );
}

function ContactPage() {
  const { d } = useStore();
  const info = d.settings.businessInfo;
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const phones = [info.primaryPhone, ...info.additionalPhones];
  const hours = `${formatBusinessTime(info.openingTime)} – ${formatBusinessTime(info.closingTime)} IST`;
  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(info.address);
      setCopied(true);
      setCopyFailed(false);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  }
  return (
    <section className="contact-page">
      <Crumb name="Contact Us" />
      <div className="contact-intro">
        <div>
          <Logo />
          <p className="eyebrow">Pookal · Koyambedu Flower Market</p>
          <h1>Get in touch with Pookal</h1>
          <p className="contact-lede">Have questions about today&apos;s flowers, wholesale prices or availability? Contact our team or visit our shop at Koyambedu Flower Market.</p>
        </div>
        <img src="/hero.webp" alt="Fresh flowers available from Pookal" width="560" height="360" />
      </div>
      <div className="contact-layout">
        <section className="contact-card contact-phone-card" aria-labelledby="contact-call-heading">
          <div className="contact-card-heading"><span className="contact-icon"><Phone size={20} aria-hidden="true" /></span><div><p className="eyebrow">Talk to our team</p><h2 id="contact-call-heading">Call Pookal</h2></div></div>
          <div className="contact-phone-list">
            {phones.map((phone, index) => <div className={index === 0 ? "contact-phone primary-phone" : "contact-phone"} key={phone}>
              <a href={telephoneHref(phone)}>{formatTelephone(phone)}</a>
              {index === 0 && info.whatsappVisible && <a className="whatsapp-link" href={whatsappHref(info.whatsappNumber)} aria-label={`Open WhatsApp conversation with ${info.displayName}`} target="_blank" rel="noreferrer"><WhatsAppIcon /><span>WhatsApp</span></a>}
            </div>)}
          </div>
          <div className="contact-hours"><Clock3 size={18} aria-hidden="true" /><span>Business hours <strong>{hours}</strong></span></div>
        </section>
        <section className="contact-card contact-address-card" aria-labelledby="contact-address-heading">
          <div className="contact-card-heading"><span className="contact-icon"><MapPin size={20} aria-hidden="true" /></span><div><p className="eyebrow">Visit the shop</p><h2 id="contact-address-heading">Find Pookal</h2></div></div>
          <address>{info.address}</address>
          <div className="contact-address-actions">
            <button type="button" onClick={copyAddress}><Copy size={16} aria-hidden="true" />{copied ? "Address copied" : copyFailed ? "Could not copy address" : "Copy address"}</button>
            <a className="primary" href={info.mapsUrl} target="_blank" rel="noreferrer">Get directions <ArrowUpRight size={16} aria-hidden="true" /></a>
          </div>
          <span role="status" className="visually-hidden">{copied ? "Shop address copied to clipboard" : copyFailed ? "Unable to copy address. You can select and copy the address above." : ""}</span>
        </section>
      </div>
    </section>
  );
}

function AboutPage() {
  const info = useStore().d.settings.businessInfo;
  return (
    <section className="about-page">
      <Crumb name="About Us" />
      <div className="about-hero">
        <div><p className="eyebrow">Wholesale flowers · Chennai</p><h1>Fresh flowers from Koyambedu to your doorstep</h1><p>Pookal is a wholesale flower business at Kamarajar Flower Market in Koyambedu, Chennai. Browse the catalogue, check the day&apos;s prices and availability, and order flowers by the kilogram for supported delivery locations.</p><div className="about-actions"><a className="primary" href="/shop">Shop flowers</a><a className="secondary" href="/contact">Contact us</a></div></div>
        <img src="/hero.webp" alt="Flower varieties in the Pookal catalogue" width="640" height="440" />
      </div>
      <div className="about-sections">
        <article><span className="about-icon"><Flower2 size={20} /></span><h2>About Pookal</h2><p>We serve wholesale flower buyers from Koyambedu Flower Market. Prices and availability are updated by the business, so the catalogue reflects the details currently provided by the shop.</p></article>
        <article><span className="about-icon"><PackageCheck size={20} /></span><h2>What we offer</h2><p>Explore flowers and related catalogue products, with product names in English and Tamil where supplied. Products are offered by whole kilograms, subject to current stock and purchase limits.</p></article>
        <article><span className="about-icon"><Scale size={20} /></span><h2>How ordering works</h2><p>Choose products and kilogram quantities, enter your delivery details, and review the current price, availability and delivery charge before submitting. Delivery is available only to supported locations.</p></article>
        <article><span className="about-icon"><Languages size={20} /></span><h2>Visit our shop</h2><p>{info.address}</p><div className="about-actions"><a className="secondary" href="/contact">Contact us</a><a className="text-action" href={info.mapsUrl} target="_blank" rel="noreferrer">Get directions <ArrowUpRight size={15} /></a></div></article>
      </div>
      <div className="about-contact-note"><span>Questions about today&apos;s prices or availability?</span><a href={telephoneHref(info.primaryPhone)}>Call {formatTelephone(info.primaryPhone)}</a></div>
    </section>
  );
}

export function Info({ name }: { name: string }) {
  const { d } = useStore();
  const { settings: s, demo } = d;
  if (name === "Contact Us") return <ContactPage />;
  if (name === "About Us") return <AboutPage />;
  const text: Record<string, string[]> = {
    FAQ: [
      "How do I order? Choose whole kilos within the range shown for each flower.",
      "Where do you deliver? We serve listed PIN codes within " + s.radius + " km.",
      "When is stock reserved? When you place your order, for up to " + (s.hold || 10) + " minutes during payment.",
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
      "Delivery is limited to listed PIN codes within " + s.radius + " km. Distance is based on the shop’s delivery list.",
      "Delivery charges depend on the selected PIN. " + (s.free ? "Free delivery from ₹" + s.free + " after discounts. " : "") + (s.eta || "Check with the shop for timing."),
    ],
    "Refund Policy": [
      "For cancellation, payment issues or damaged flowers, contact the shop with your order number and photographs where relevant.",
      "Refund requests require manual review. Do not share card details or UPI PINs.",
    ],
  };
  return (
    <section className="narrow info-page">
      <Crumb name={name} />
      <h1>{name}</h1>
      {demo && <p className="hint">Preview store · Sample information for review.</p>}
      {(text[name] || []).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      <p><a className="primary" href="/shop">Shop flowers</a></p>
      {name === "FAQ" && <p><a href="/contact">Contact Pookal with other questions</a></p>}
    </section>
  );
}
