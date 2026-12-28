import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_HOSTS = new Set([
  'bin.bnbstatic.com',
  'public.bnbstatic.com',
  'static.bnbstatic.com',
  'assets.coingecko.com',
  'coin-images.coingecko.com',
]);

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('url') || '';
  if (!raw) {
    return NextResponse.json({ error: 'Missing url' }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid url' }, { status: 400 });
  }

  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
    return NextResponse.json({ error: 'Host not allowed' }, { status: 403 });
  }

  try {
    const res = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; CoinDekho/1.0)',
        Referer: 'https://www.binance.com/',
        Accept: 'image/avif,image/webp,image/png,image/*,*/*;q=0.8',
      },
      next: { revalidate: 86400 },
    });

    if (!res.ok) {
      return NextResponse.json({ error: `Upstream ${res.status}` }, { status: 404 });
    }

    const buf = new Uint8Array(await res.arrayBuffer());
    let contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();

    if (!contentType.startsWith('image/')) {
      // S3 often serves token logos as application/octet-stream; sniff magic bytes or extension
      if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
        contentType = 'image/png';
      } else if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
        contentType = 'image/jpeg';
      } else if (buf.length >= 4 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
        contentType = 'image/gif';
      } else if (buf.length >= 12 && buf[0] === 0x52 && buf[1] === 0x49 && buf[8] === 0x57 && buf[9] === 0x45) {
        contentType = 'image/webp';
      } else if (parsed.pathname.endsWith('.png')) {
        contentType = 'image/png';
      } else if (parsed.pathname.endsWith('.jpg') || parsed.pathname.endsWith('.jpeg')) {
        contentType = 'image/jpeg';
      } else if (parsed.pathname.endsWith('.webp')) {
        contentType = 'image/webp';
      } else {
        return NextResponse.json({ error: 'Not an image' }, { status: 415 });
      }
    }

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Failed to fetch logo' }, { status: 502 });
  }
}
