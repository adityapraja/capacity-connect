export const dynamic = 'force-dynamic';

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
  'accept-encoding',
  'content-encoding',
]);

function getUpstreamBaseUrl() {
  return (process.env.INTERNAL_API_URL || 'http://localhost:5000').replace(/\/$/, '');
}

function buildTargetUrl(req) {
  const url = req.nextUrl || new URL(req.url);
  return `${getUpstreamBaseUrl()}${url.pathname}${url.search}`;
}

function buildForwardHeaders(incomingHeaders) {
  const headers = new Headers();
  incomingHeaders.forEach((value, key) => {
    if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });
  return headers;
}

function buildResponseHeaders(upstreamHeaders) {
  const headers = new Headers();
  upstreamHeaders.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (!HOP_BY_HOP_HEADERS.has(lower) && lower !== 'set-cookie') {
      headers.append(key, value);
    }
  });

  const setCookies =
    typeof upstreamHeaders.getSetCookie === 'function' ? upstreamHeaders.getSetCookie() : [];
  for (const cookie of setCookies) {
    headers.append('set-cookie', cookie);
  }
  if (!setCookies.length) {
    const singleCookie = upstreamHeaders.get('set-cookie');
    if (singleCookie) {
      headers.append('set-cookie', singleCookie);
    }
  }
  return headers;
}

export async function proxyApiRequest(req) {
  const targetUrl = buildTargetUrl(req);
  const method = req.method || 'GET';
  const hasBody = method !== 'GET' && method !== 'HEAD';

  const init = {
    method,
    headers: buildForwardHeaders(req.headers),
    cache: 'no-store',
    redirect: 'manual',
  };

  if (hasBody) {
    const body = await req.arrayBuffer();
    if (body.byteLength > 0) {
      init.body = body;
    }
  }

  try {
    const upstreamRes = await fetch(targetUrl, init);
    const resHeaders = buildResponseHeaders(upstreamRes.headers);
    const resBody = method === 'HEAD' ? null : await upstreamRes.arrayBuffer();

    return new Response(resBody, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: resHeaders,
    });
  } catch {
    return Response.json(
      {
        success: false,
        error: {
          code: 'BAD_GATEWAY',
          message: 'Upstream API unavailable',
        },
      },
      { status: 502 }
    );
  }
}

export const GET = proxyApiRequest;
export const POST = proxyApiRequest;
export const PUT = proxyApiRequest;
export const PATCH = proxyApiRequest;
export const DELETE = proxyApiRequest;
export const OPTIONS = proxyApiRequest;
export const HEAD = proxyApiRequest;
