import { createServer } from 'node:http';

// The parent starts independent processes on OS-assigned loopback ports.
const name = process.argv[2];
const server = createServer((req, res) => {
  const id = Number(req.url.slice(1));
  if (!Number.isSafeInteger(id) || id < 0 || id > 1000000) {
    res.writeHead(400);
    res.end();
    return;
  }
  // Deliberately inflate a known link capacity in otherwise valid telemetry.
  const corrupt = process.argv[3] === 'fault' && id > 0 && id % 7 === 0;
  const body = JSON.stringify({ id, name, capacity: corrupt ? 1000 : 100 });
  res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': body.length });
  res.end(body);
});
server.listen(0, '127.0.0.1', () => process.send(server.address().port));
process.once('disconnect', () => server.close());
