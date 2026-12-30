import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Lightweight Supabase health check for the Admin Panel Sleep Warning Banner
 * and external monitors (e.g. UptimeRobot).
 */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const checkedAt = new Date().toISOString();

  if (!url || !key) {
    return NextResponse.json(
      {
        ok: false,
        status: 'not_configured',
        message: 'NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not configured yet.',
        latencyMs: 0,
        checkedAt,
      },
      { status: 200 }
    );
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`${url}/rest/v1/sb_v1_app_config?select=id&limit=1`, {
      method: 'GET',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
      cache: 'no-store',
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;

    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          status: 'paused_or_unreachable',
          httpStatus: res.status,
          message: 'Supabase returned a non-2xx status. The project may be paused after 7 days of inactivity.',
          latencyMs,
          checkedAt,
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        status: 'healthy',
        latencyMs,
        checkedAt,
      },
      { status: 200 }
    );
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return NextResponse.json(
      {
        ok: false,
        status: 'paused_or_unreachable',
        message: isTimeout
          ? 'Supabase health check timed out after 5s. The project may be paused or waking up.'
          : 'Could not reach Supabase. Open the Supabase Dashboard and check project status.',
        latencyMs,
        checkedAt,
      },
      { status: 503 }
    );
  } finally {
    clearTimeout(timer);
  }
}
