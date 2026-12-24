import { CATALOGUE, SONGS } from '../src/deck/kevin';

/**
 * Passes on Kevin MacLeod's music, because browsers don't let one website read files from another
 * unless it says so, and his doesn't. It only ever asks for his list and his tracks, and
 * Cloudflare keeps a copy for a while, so that it isn't his website doing all the work.
 */
export async function passOnMusic(request: Request, path: string): Promise<Response> {
  const from = request.headers.get('Sec-Fetch-Site');
  if (from !== null && from !== 'same-origin') return new Response('Wrong site', { status: 403 });
  if (request.method !== 'GET') return new Response('This only gives out music', { status: 405 });
  const song = path.startsWith(SONGS) ? path.slice(SONGS.length) : null;
  if (path !== CATALOGUE && !(song && /^(?!\.)(?:[^/\\%]|%(?!2f|5c)[0-9a-f]{2})+\.mp3$/i.test(song))) return new Response('No such music', { status: 404 });
  const reply = await fetch(`https://incompetech.com/music/royalty-free/${path}`, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 86400, '300-599': 0 } } } as RequestInit);
  if (!reply.ok) { await reply.body?.cancel(); return new Response('The music is not there at the moment', { status: 502 }); }
  const headers = new Headers({ 'Content-Type': song ? 'audio/mpeg' : 'application/json', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
  const size = reply.headers.get('Content-Length');
  if (size && !reply.headers.has('Content-Encoding')) headers.set('Content-Length', size);
  return new Response(reply.body, { headers });
}
