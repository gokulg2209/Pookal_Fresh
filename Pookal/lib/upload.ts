export async function upload(file: File) {
  const source = await createImageBitmap(file);
  const scale = Math.min(1, 960 / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = source.width * scale;
  canvas.height = source.height * scale;
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close();
  const body = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.86),
  );
  if (!body) throw Error("Choose another image.");
  const result = await fetch("/api/image", { method: "POST", body });
  if (!result.ok) throw Error("Image upload failed.");
  return ((await result.json()) as { image: string }).image;
}
