"use client";
import { useEffect, useRef, useState } from "react";
import { validateImageFile } from "@/lib/upload";

export function ImageField({
  image,
  file,
  removed,
  onChange,
  progress,
  onProgress,
}: {
  image?: string;
  file: File | null;
  removed: boolean;
  onChange: (file: File | null, removed: boolean) => void;
  progress: number | null;
  onProgress: (value: number | null) => void;
}) {
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [localUrl, setLocalUrl] = useState("");
  useEffect(() => {
    if (!file) { setLocalUrl(""); return; }
    const url = URL.createObjectURL(file);
    setLocalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const preview = file ? localUrl || image || "/product-placeholder.svg" : removed ? "/product-placeholder.svg" : image || "/product-placeholder.svg";
  async function choose(next?: File) {
    if (!next) return;
    setError("");
    try { await validateImageFile(next); }
    catch (reason) { setError((reason as Error).message); return; }
    onProgress(null);
    onChange(next, false);
  }
  return (
    <section className="image-editor" aria-label="Product photograph">
      <div
        className={`image-drop ${dragging ? "dragging" : ""}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files[0]); }}
      >
        <img className="image-editor-preview" src={preview} alt={file ? `Preview of ${file.name}` : "Current flower photograph"} />
        <div className="image-editor-actions">
          <strong>{file ? file.name : removed ? "Fallback image selected" : image ? "Current product image" : "No product image"}</strong>
          <div className="row image-buttons">
            <button type="button" onClick={() => gallery.current?.click()}>{image && !removed ? "Replace image" : "Upload image"}</button>
            <button type="button" onClick={() => camera.current?.click()}>Take photo</button>
            {file && <button type="button" onClick={() => { onChange(null, removed); onProgress(null); }}>Cancel selection</button>}
            {!file && image && !removed && <button type="button" onClick={() => {
              if (confirm("Remove this product photograph? The flower will use the branded fallback image.")) onChange(null, true);
            }}>Remove image</button>}
            {removed && <button type="button" onClick={() => onChange(null, false)}>Undo removal</button>}
          </div>
          <p>JPEG, PNG, or WebP. iPhone HEIC is accepted when your browser can decode it. Maximum original size: 10 MB. Images are resized to at most 1200 × 1200 and saved as WebP.</p>
          <span className="image-drop-hint">Drop a photo here or choose from gallery</span>
        </div>
        <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif" onChange={(event) => { void choose(event.target.files?.[0]); event.currentTarget.value = ""; }} hidden aria-label="Choose a flower image from gallery" />
        <input ref={camera} type="file" accept="image/*" capture="environment" onChange={(event) => { void choose(event.target.files?.[0]); event.currentTarget.value = ""; }} hidden aria-label="Take a flower photo with camera" />
      </div>
      {progress !== null && <div className="image-progress" role="status" aria-live="polite">
        <span>{progress < 35 ? "Optimizing image" : progress < 100 ? `Uploading image · ${Math.max(0, progress - 35)}%` : "Image uploaded; save the flower to publish it"}</span>
        <progress max="100" value={progress} aria-label="Image upload progress" />
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
      <span className="sr-only" aria-live="polite">{removed ? "Image will be removed when the product is saved." : ""}</span>
    </section>
  );
}
