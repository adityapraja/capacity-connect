export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parseSort(sortStr = '-createdAt', fallback = { createdAt: -1 }) {
  const sort = {};
  for (const raw of String(sortStr || '').split(',')) {
    const token = raw.trim();
    if (!token) continue;
    if (token.startsWith('-')) {
      sort[token.slice(1)] = -1;
    } else {
      sort[token] = 1;
    }
  }
  return Object.keys(sort).length ? sort : fallback;
}

export function buildPaginationMeta(page, limit, total) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}
