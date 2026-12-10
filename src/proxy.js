import { bridgeScript } from './bridge.js';

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

function stripSecureFromCookie(cookie) {
  return cookie.replace(/;\s*Secure(?=\s*;|\s*$)/gi, '');
}

export async function proxyRequest(request, runtime) {
  const incomingUrl = new URL(request.url);
  if (incomingUrl.pathname === '/__dopame/bridge.js') {
    return new Response(bridgeScript, {
      headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  const targetUrl = `http://127.0.0.1:${runtime.app}${incomingUrl.pathname}${incomingUrl.search}`;
  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(lower) || lower === 'host' || lower === 'accept-encoding') return;
    headers.append(key, value);
  });
  headers.set('accept-encoding', 'identity');
  headers.set('host', incomingUrl.host || 'acde.local');
  headers.set('x-forwarded-host', incomingUrl.host || 'acde.local');
  headers.set('x-forwarded-proto', incomingUrl.protocol.replace(':', '') || 'http');
  headers.set('x-forwarded-for', '127.0.0.1');

  let upstream;
  try {
    upstream = await fetch(targetUrl, {
      method,
      headers,
      body: hasBody ? request.body : undefined,
      duplex: 'half',
      redirect: 'manual',
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return Response.json({ error: 'Teable backend is unavailable', detail }, { status: 502 });
  }

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (
      HOP_BY_HOP_HEADERS.has(lower) ||
      lower === 'set-cookie' ||
      lower === 'content-encoding' ||
      lower === 'content-length'
    ) return;
    if (lower === 'location') {
      const origins = [`http://127.0.0.1:${runtime.app}`, 'http://acde.local'];
      const matched = origins.find((origin) => value.startsWith(origin));
      responseHeaders.set('location', matched ? `${incomingUrl.origin}${value.slice(matched.length)}` : value);
      return;
    }
    responseHeaders.append(key, value);
  });

  const cookies = typeof upstream.headers.getSetCookie === 'function' ? upstream.headers.getSetCookie() : [];
  for (const cookie of cookies) {
    responseHeaders.append('set-cookie', incomingUrl.protocol === 'http:' ? stripSecureFromCookie(cookie) : cookie);
  }

  const contentType = upstream.headers.get('content-type') || '';
  if (method === 'GET' && contentType.includes('text/html')) {
    const html = await upstream.text();
    const tag = '<script src="/__dopame/bridge.js" defer></script>';
    const body = html.includes('</body>')
      ? html.replace('</body>', `${tag}</body>`)
      : html.includes('</head>')
        ? html.replace('</head>', `${tag}</head>`)
        : tag + html;
    responseHeaders.set('cache-control', 'no-store');
    return new Response(body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders });
  }

  return new Response(method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}
