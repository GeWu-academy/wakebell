export function consumeSearchParam(search: string, key: string): { value: string | null; search: string } {
  const params = new URLSearchParams(search);
  const value = params.get(key);
  params.delete(key);
  const next = params.toString();
  return { value, search: next ? `?${next}` : '' };
}
