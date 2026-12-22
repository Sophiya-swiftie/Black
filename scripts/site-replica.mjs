import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';

const [name, port] = process.argv.slice(2);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};
const files = new Map();
for (const dir of ['', 'assets/']) {
  for (const entry of await readdir(join('dist', dir), { withFileTypes: true })) {
    if (entry.isFile() && mime[extname(entry.name)])
      files.set('/' + dir + entry.name, join('dist', dir, entry.name));
  }
}
// Only the supervisor can supply peers. A request can name a route, never a URL.
let mesh;
let active = 0;
process.on('message', (config) => {
  mesh = config;
  process.send('ready');
});
async function forward(req, res, route) {
  const next = route[1];
  if (
    !mesh ||
    req.headers['x-lab-key'] !== mesh.key ||
    route[0] !== name ||
    !/^[ABC]{1,3}$/.test(route) ||
    new Set(route).size !== route.length
  ) {
    res.writeHead(403);
    res.end();
    return;
  }
  if (next && mesh.cut && [name, next].sort().join('') === 'AC') {
    res.writeHead(503);
    res.end();
    return;
  }
  if (active >= mesh.cap) {
    res.writeHead(429);
    res.end();
    return;
  }
  active++;
  try {
    let data,
      trail = name + ':' + process.pid;
    if (next) {
      const r = await fetch(mesh.urls[next] + '/hop/' + route.slice(1), {
        headers: { 'x-lab-key': mesh.key },
        redirect: 'error',
        signal: AbortSignal.timeout(2000),
      });
      data = Buffer.from(await r.arrayBuffer());
      if (!r.ok) {
        res.writeHead(r.status);
        res.end();
        return;
      }
      trail += ',' + r.headers.get('x-hops');
    } else data = await readFile(files.get('/index.html'));
    res.writeHead(200, {
      'X-Hops': trail,
      'Cache-Control': 'no-store',
      'Content-Type': 'text/html',
      'Content-Length': data.length,
    });
    res.end(data);
  } catch {
    res.writeHead(502);
    res.end();
  } finally {
    active--;
  }
}
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (path.startsWith('/hop/') && req.method === 'GET') return forward(req, res, path.slice(5));
  const file = files.get(path === '/' ? '/index.html' : path);
  if (!file || req.method !== 'GET') {
    res.writeHead(404);
    res.end();
    return;
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, {
      'Content-Type': mime[extname(file)],
      'Content-Length': data.length,
      'Cache-Control': 'no-store',
      'X-Replica': name,
      'X-Process-Id': process.pid,
    });
    res.end(data);
  } catch {
    res.writeHead(503);
    res.end();
  }
});
process.once('disconnect', () => server.close());
server.listen(Number(port), '127.0.0.1', () => process.send(server.address().port));
