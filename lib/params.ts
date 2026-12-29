export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export function textParam(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

export function numberParam(value: string | string[] | undefined) {
  return /^\d{1,10}$/.test(textParam(value)) ? Number(value) : 0;
}

export function mailUrl(path: string, params: Record<string, string | number>) {
  const query = Object.entries(params)
    .filter(([, value]) => value !== "" && value !== 0)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  return query ? `${path}?${query}` : path;
}

export function formatSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.ceil(bytes / 1024)} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
