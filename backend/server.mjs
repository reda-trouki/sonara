// Minimal Spotify metadata proxy. Keeps client credentials off the device.
//   SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=... node backend/server.mjs
// Node 18+. No dependencies. Deploy anywhere that runs Node (Fly, Render, Cloud Run...).
//
// Security: GET only, allow-list of metadata paths, no user tokens, no audio.
import http from 'node:http';

const { SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, PORT = '8787' } = process.env;
if (!SPOTIFY_CLIENT_ID || !SPOTIFY_CLIENT_SECRET) {
  console.error('Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET.');
  process.exit(1);
}

const ALLOWED = /^\/v1\/(tracks|albums|playlists)\/[A-Za-z0-9]{22}(\/tracks)?$/;

let token = null; // { value, expiresAt }

async function getToken() {
  if (token && token.expiresAt > Date.now() + 30_000) return token.value;
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: 'Basic ' + Buffer.from(`${SPOTIFY_CLIENT_ID}:${SPOTIFY_CLIENT_SECRET}`).toString('base64'),
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) throw new Error(`Spotify token request failed: ${res.status}`);
  const json = await res.json();
  token = { value: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
  return token.value;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const send = (status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
    res.end(JSON.stringify(body));
  };

  if (req.method !== 'GET') return send(405, { error: 'GET only' });
  if (url.pathname === '/health') return send(200, { ok: true });
  if (!ALLOWED.test(url.pathname)) return send(404, { error: 'Not found' });

  try {
    const upstream = await fetch(`https://api.spotify.com${url.pathname}${url.search}`, {
      headers: { Authorization: `Bearer ${await getToken()}` },
    });
    const text = await upstream.text();
    const headers = {};
    const retry = upstream.headers.get('retry-after');
    if (retry) headers['Retry-After'] = retry;
    res.writeHead(upstream.status, { 'Content-Type': 'application/json', ...headers });
    res.end(text);
  } catch (e) {
    send(502, { error: e instanceof Error ? e.message : 'Upstream error' });
  }
});

server.listen(Number(PORT), () => console.log(`Spotify proxy on :${PORT}`));
