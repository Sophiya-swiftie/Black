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
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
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
