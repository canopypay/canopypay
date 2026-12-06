import { INDEXER_LOGS_URL } from '@/lib/chain';

const MAX_BODY_BYTES = 4096;

/** Passes a browser's `eth_getLogs` to the indexer, which only listens inside the server. */
export async function POST(request: Request): Promise<Response> {
  const body = await request.text();
  if (INDEXER_LOGS_URL === undefined || body.length > MAX_BODY_BYTES) {
    return Response.json({ error: 'Unavailable' }, { status: 503 });
  }
  try {
    const answer = await fetch(INDEXER_LOGS_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      signal: AbortSignal.timeout(4000),
    });
    return new Response(answer.body, {
      status: answer.status,
      headers: { 'content-type': 'application/json' },
    });
  } catch {
    return Response.json({ error: 'Unavailable' }, { status: 503 });
  }
}
