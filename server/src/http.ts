/**
 * The only web part: a read-only feed for the phone app.
 *
 *   GET /api/health          → { ok: true }
 *   GET /api/mobile/sprint   → the board (needs Authorization: Bearer <VIEW_TOKEN>)
 *
 * `npm start`. On uib-server it runs on port 3001, which nginx already
 * serves as https://projects.theultimateinsurance.com/api/.
 */
import { timingSafeEqual } from 'crypto';
import { createServer } from 'http';
import { db } from './db/client';
import { sprintFeed } from './feed';

const port = Number(process.env.PORT ?? 3001);
const token = process.env.VIEW_TOKEN?.trim() ?? '';
const boardName = process.env.BOARD_NAME ?? 'QueenPM';
if (!token) throw new Error('VIEW_TOKEN is not set; the feed stays closed without it.');

const tokenOk = (header?: string) => {
  const given = Buffer.from(header?.replace(/^Bearer\s+/i, '') ?? '');
  const want = Buffer.from(token);
  return given.length === want.length && timingSafeEqual(given, want);
};

createServer(async (req, res) => {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const path = (req.url ?? '').split('?')[0];
  try {
    if (req.method !== 'GET') return send(405, { error: 'Read-only.' });
    if (path === '/api/health') return send(200, { ok: true });
    if (path === '/api/mobile/sprint') {
      if (!tokenOk(req.headers.authorization)) return send(401, { error: 'A valid view token is required.' });
      return send(200, await sprintFeed(db, boardName));
    }
    return send(404, { error: 'Not found.' });
  } catch (e) {
    console.error(e);
    return send(500, { error: 'Something went wrong.' });
  }
}).listen(port, '127.0.0.1', () => console.log(`QueenPM feed on http://127.0.0.1:${port}/api`));
