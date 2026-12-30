"use client";
import { useEffect, useState } from "react";

export function ProductImage({
  src,
  alt,
  className,
  loading = "lazy",
}: {
  src?: string;
  alt: string;
  className?: string;
  loading?: "eager" | "lazy";
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { setFailed(false); setLoaded(false); }, [src]);
  return (
    <img
      className={`${className || ""} ${loaded ? "image-loaded" : "image-loading"}`.trim()}
      src={failed ? "/product-placeholder.svg" : src || "/product-placeholder.svg"}
      alt={alt}
      width="640"
      height="640"
      loading={loading}
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={() => { setLoaded(false); setFailed(true); }}
    />
  );
}
