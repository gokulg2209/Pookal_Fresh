"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Observes when an element enters the viewport (once) to trigger reveal animations.
 */
export function useInView(immediate = false, threshold = 0.15) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (immediate) {
      const id = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(id);
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      const id = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(id);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold, rootMargin: "0px 0px -40px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [immediate, threshold]);

  return { ref, visible };
}

/**
 * Tracks whether the page has scrolled past a threshold for navbar styling.
 */
export function useScrolled(offset = 16) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > offset);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [offset]);

  return scrolled;
}

type TextRevealProps = {
  text: string;
  as?: "h1" | "h2" | "h3" | "p" | "span" | "div";
  className?: string;
  delay?: number;
  stagger?: number;
  immediate?: boolean;
  /** Render emphasized italic styling on all words */
  italic?: boolean;
};

/**
 * Masked word-by-word upward text reveal animation.
 * Each word sits inside an overflow-hidden mask and slides up with cubic-bezier easing.
 */
export function TextReveal({
  text,
  as: Tag = "span",
  className = "",
  delay = 0,
  stagger = 55,
  immediate = false,
  italic = false,
}: TextRevealProps) {
  const { ref, visible } = useInView(immediate);
  const words = text.split(/\s+/).filter(Boolean);

  return (
    <Tag
      ref={ref as React.RefObject<never>}
      className={`text-reveal ${visible ? "is-visible" : ""} ${className}`.trim()}
    >
      {words.map((word, i) => (
        <span className="tr-mask" key={`${word}-${i}`}>
          <span
            className={`tr-word ${italic ? "tr-em" : ""}`}
            style={{ transitionDelay: `${delay + i * stagger}ms` }}
          >
            {word}
          </span>
          {i < words.length - 1 ? "\u00A0" : ""}
        </span>
      ))}
    </Tag>
  );
}

type RevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  immediate?: boolean;
};

/**
 * Smooth upward fade-and-rise reveal for cards, sections, and action groups.
 */
export function Reveal({
  children,
  className = "",
  delay = 0,
  immediate = false,
}: RevealProps) {
  const { ref, visible } = useInView(immediate);

  return (
    <div
      ref={ref}
      className={`reveal-block ${visible ? "is-visible" : ""} ${className}`.trim()}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}
