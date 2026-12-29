export interface Choice {
  read?:boolean; destination?:string;
  id: string; title: string; detail: string; price: string; category: string;
}

// No array-index keys. A duplicate or missing ID makes comparisons ambiguous.
export function choices(data: unknown): Choice[] | undefined {
  if (!Array.isArray(data)) return undefined;
  const ids = new Set<string>();
  const rows: Choice[] = [];
  for (const item of data) {
    if (item?.id == null || !['string','number'].includes(typeof item.id) ||
      typeof item.title !== 'string' || !item.title.trim()) return undefined;
    const id = String(item.id);
    if (!id.trim() || ids.has(id)) return undefined;
    ids.add(id);
    rows.push({ id, title: item.title, detail: String(item.detail ?? ''),
      price: String(item.price ?? ''), category: String(item.category ?? '') });
  }
  return rows;
}

export function filterChoices(rows: Choice[], query: string, category: string) {
  const search = query.trim().toLowerCase();
  return rows.filter(row => (!category || row.category === category) &&
    [row.title, row.detail, row.price].some(text => text.toLowerCase().includes(search)));
}

export function toggleChoice(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter(key => key !== id) : ids.length < 2 ? [...ids, id] : ids;
}

export function resultCount(count: number, arabic: boolean) {
  if (!arabic) return count === 1 ? '1 result' : count + ' results';
  if (count === 1) return 'نتيجة واحدة';
  if (count === 2) return 'نتيجتان';
  const remainder = count % 100;
  return count + (remainder >= 3 && remainder <= 10 ? ' نتائج' : ' نتيجة');
}

export function rowWindow(count: number, offset: number, rowHeight: number, viewport: number) {
  const size = Math.ceil(viewport / rowHeight) + 6;
  const from = Math.max(0, Math.min(count - size, Math.floor(offset / rowHeight) - 3));
  return { from, to: Math.min(count, from + size) };
}
