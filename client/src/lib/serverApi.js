const INTERNAL_API_BASE = (process.env.INTERNAL_API_URL || 'http://localhost:5000').replace(
  /\/$/,
  ''
);

export function getInternalApiUrl(path) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${INTERNAL_API_BASE}/api/v1${normalized}`;
}

export async function serverFetchJson(path, { revalidate = 60, tags, cache } = {}) {
  const fetchOptions = {
    headers: { Accept: 'application/json' },
  };

  if (cache === 'no-store') {
    fetchOptions.cache = 'no-store';
  } else {
    fetchOptions.next = {
      revalidate,
      ...(Array.isArray(tags) && tags.length > 0 ? { tags } : {}),
    };
  }

  try {
    const res = await fetch(getInternalApiUrl(path), fetchOptions);
    let body = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }

    return {
      ok: res.ok,
      status: res.status,
      data: body?.data ?? null,
      meta: body?.meta ?? null,
      payload: body,
      unreachable: false,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      meta: null,
      payload: null,
      unreachable: true,
    };
  }
}

export async function serverGet(path, options = {}) {
  const result = await serverFetchJson(path, options);
  return result.ok ? result.data : null;
}
