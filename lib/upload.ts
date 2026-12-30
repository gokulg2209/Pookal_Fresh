import { MAX_IMAGE_DIMENSION, MAX_IMAGE_UPLOAD } from "./image";

const MAX_ORIGINAL = 10 * 1024 * 1024;
const acceptedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence"]);

function sniff(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => bytes[i] === v)) return "image/png";
  if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  if (String.fromCharCode(...bytes.slice(4, 8)) === "ftyp") {
    const brand = String.fromCharCode(...bytes.slice(8, 12)).toLowerCase();
    if (brand.includes("hei") || brand === "mif1") return "image/heic";
  }
  return "";
}

export async function validateImageFile(file: File) {
  if (file.size <= 0) throw Error("Choose an image file first.");
  if (file.size > MAX_ORIGINAL) throw Error("Choose an image smaller than 10 MB.");
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const detected = sniff(header);
  if (!detected || (file.type && !acceptedTypes.has(file.type.toLowerCase())))
    throw Error("Choose a JPEG, PNG, WebP, or supported iPhone HEIC photo.");
  return detected;
}

async function optimize(file: File) {
  await validateImageFile(file);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw Error("This photo could not be decoded. For iPhone HEIC, export or select JPEG, PNG, or WebP.");
  }
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 50_000_000)
      throw Error("This photo is too large to process safely. Choose a smaller image.");
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw Error("Your browser could not prepare this image.");
    context.fillStyle = "#FAF8F3";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    for (const quality of [0.86, 0.8, 0.74, 0.68, 0.62]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (blob && blob.size <= 300_000) return { blob, width, height };
      if (blob && blob.size <= MAX_IMAGE_UPLOAD && quality === 0.62) return { blob, width, height };
      if (blob && blob.size > MAX_IMAGE_UPLOAD && quality === 0.62)
        throw Error("This photo could not be compressed below the upload limit. Choose another photo.");
    }
    throw Error("Your browser could not create a WebP image. Try a current version of Chrome or Safari.");
  } finally {
    bitmap.close();
  }
}

export async function upload(file: File, progress: (value: number) => void = () => {}) {
  progress(5);
  const optimized = await optimize(file);
  if (optimized.blob.size > MAX_IMAGE_UPLOAD) throw Error("The optimized image is larger than 1.5 MB.");
  progress(35);
  return new Promise<string>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/image");
    request.setRequestHeader("Content-Type", "image/webp");
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) progress(35 + Math.round((event.loaded / event.total) * 60));
    };
    request.onerror = () => reject(Error("Image upload failed. Check your connection and retry."));
    request.onload = () => {
      let result: { image?: string; error?: string } = {};
      try { result = JSON.parse(request.responseText); } catch { /* safe generic error below */ }
      if (request.status < 200 || request.status >= 300 || !result.image)
        reject(Error(result.error || "Image upload failed. Check your connection and retry."));
      else {
        progress(100);
        resolve(result.image);
      }
    };
    request.send(optimized.blob);
  });
}
