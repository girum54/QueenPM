/**
 * The only web part: a read-only feed for the phone app.
 *
 *   GET /api/health          → { ok: true }
 *   GET /api/mobile/sprint   → the board (needs Authorization: Bearer <VIEW_TOKEN>)
 *   GET /api/app/<APP_DOWNLOAD_KEY>/queenpm.apk → the Android app, when APK_PATH is set
 *
 * `npm start`. On uib-server it runs on port 3001, which nginx already
 * serves as https://projects.theultimateinsurance.com/api/.
 */
import { timingSafeEqual } from 'crypto';
import { createReadStream, existsSync, statSync } from 'fs';
import { createServer } from 'http';
import { db } from './db/client';
import { sprintFeed } from './feed';

const port = Number(process.env.PORT ?? 3001);
const token = process.env.VIEW_TOKEN?.trim() ?? '';
const boardName = process.env.BOARD_NAME ?? 'QueenPM';
const apkPath = process.env.APK_PATH?.trim() ?? '';
const apkKey = process.env.APP_DOWNLOAD_KEY?.trim() ?? '';
if (!token) throw new Error('VIEW_TOKEN is not set; the feed stays closed without it.');

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const tokenOk = (header?: string) => same(header?.replace(/^Bearer\s+/i, '') ?? '', token);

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
    // The APK has the view token built in, so its address is a long secret.
    const apk = path.match(/^\/api\/app\/([^/]+)\/queenpm\.apk$/);
    if (apk && apkKey.length >= 32 && same(apk[1], apkKey) && existsSync(apkPath)) {
      res.writeHead(200, {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Disposition': 'attachment; filename="queenpm.apk"',
        'Content-Length': statSync(apkPath).size,
        'Cache-Control': 'no-store',
      });
      return void createReadStream(apkPath).pipe(res);
    }
    return send(404, { error: 'Not found.' });
  } catch (e) {
    console.error(e);
    return send(500, { error: 'Something went wrong.' });
  }
}).listen(port, '127.0.0.1', () => console.log(`QueenPM feed on http://127.0.0.1:${port}/api`));
