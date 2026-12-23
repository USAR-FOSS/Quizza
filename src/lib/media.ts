/** URLs are rendered by the browser only; never fetched by our server. */
export function isMediaUrl(value: string): boolean {
  if (isUploadUrl(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function mediaKind(value: string): "image" | "video" | "audio" {
  const path = new URL(value, "https://quizza.invalid").pathname.toLowerCase();
  if (/\.(mp4|webm|ogv)$/.test(path)) return "video";
  if (/\.(mp3|wav|ogg|m4a|aac)$/.test(path)) return "audio";
  return "image";
}

export function isUploadUrl(value: string): boolean {
  return /^\/api\/v1\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.[a-z0-9]+)?$/.test(
    value,
  );
}

/** Row id behind an upload URL; the optional extension only hints at the media kind. */
export function uploadId(url: string): string {
  return url.split("/").at(-1)!.split(".")[0];
}

/** URL for a copied upload, keeping the original's extension. */
export function uploadUrlLike(id: string, original: string): string {
  return `/api/v1/uploads/${id}${/\.[a-z0-9]+$/.exec(original)?.[0] ?? ""}`;
}
