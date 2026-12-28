import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_COUNTRIES = new Set(
  (process.env.ALLOWED_COUNTRIES || 'PK,SA')
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean)
);

const BYPASS_PATHS = new Set(['/api/diagnostics']);

function getDetectedCountry(req: NextRequest): string {
  const header =
    req.headers.get('cf-ipcountry') ||
    req.headers.get('x-vercel-ip-country') ||
    req.headers.get('x-country-code') ||
    req.headers.get('x-geo-country') ||
    '';
  return header.trim().toUpperCase();
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Keep health check endpoints reachable for uptime monitors
  if (BYPASS_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  const country = getDetectedCountry(req);

  // When no proxy country header is attached yet (e.g. direct local/IP access), allow through
  if (!country || country === 'XX' || country === 'T1') {
    return NextResponse.next();
  }

  if (ALLOWED_COUNTRIES.has(country)) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      {
        error: 'Access restricted. Coin Dekho is only available in Pakistan and Saudi Arabia.',
        country,
      },
      { status: 403 }
    );
  }

  return new NextResponse(
    `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Access Restricted — Coin Dekho</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0B0E11; color: #EAECEF; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 24px; }
    .card { max-width: 420px; background: #12161C; border: 1px solid #252B34; border-radius: 16px; padding: 32px; text-align: center; }
    h1 { color: #F0B90B; margin: 0 0 12px; font-size: 22px; }
    p { color: #848E9C; font-size: 14px; line-height: 1.5; margin: 0; }
    .code { margin-top: 16px; font-family: ui-monospace, monospace; font-size: 12px; color: #F6465D; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Access Restricted</h1>
    <p>Coin Dekho is currently only available in <strong>Pakistan</strong> and <strong>Saudi Arabia</strong>.</p>
    <div class="code">HTTP 403 · Region: ${country}</div>
  </div>
</body>
</html>`,
    {
      status: 403,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    }
  );
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|downloads/).*)'],
};
