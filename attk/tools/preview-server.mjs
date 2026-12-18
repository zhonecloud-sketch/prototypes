// A loopback-only preview for checkouts without a native host build.
import {createServer} from 'node:http';
import {readFile, realpath} from 'node:fs/promises';
import {extname, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const types = {
  '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.yaml': 'text/plain',
  '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.md': 'text/plain'
};

export async function preview(port = 0) {
  const server = createServer(async (request, response) => {
    if (!['GET','HEAD'].includes(request.method)) return response.writeHead(405).end();
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      const path = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
      if (!/^\/(?:(?:index\.html|style\.css|attk\.css)$|(?:mjs|assets|config|vendor|wasm|docs)\/)/.test(path)
          || path.includes('..') || path.includes('\\')) return response.writeHead(404).end();
      const file = await realpath(resolve(root, '.' + path));
      const mime = types[extname(file)];
      if (!file.startsWith(root + sep) || !mime) return response.writeHead(404).end();
      const data = await readFile(file);
      response.writeHead(200, {'Content-Type': mime, 'Cache-Control': 'no-cache',
        'Content-Length': data.length});
      response.end(data);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok));
  return {base: 'http://127.0.0.1:' + server.address().port, close: () => server.close()};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = await preview(Number(process.argv[2] ?? 8765));
  console.log('ATTK preview at ' + host.base + '/index.html');
}
