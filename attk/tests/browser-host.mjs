import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {preview} from '../tools/preview-server.mjs';

export async function browserHost() {
  const host = resolve(process.platform === 'win32' ? 'bin/attk-server.exe' : 'bin/attk-server');
  if (!existsSync(host)) {
    console.log('No native host for this platform. Using loopback preview with the tracked WASM.');
    return preview();
  }
  const child = spawn(host, ['--root', process.cwd(), '--port', '0', '--no-open']);
  let output = '';
  const base = await new Promise((ok, fail) => {
    const timer = setTimeout(() => { child.kill(); fail(Error('Server startup timeout')); }, 15000);
    child.once('error', error => { clearTimeout(timer); fail(error); });
    child.once('exit', code => { clearTimeout(timer); fail(Error('Server exited ' + code)); });
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/Rust server: (http:\/\/\S+)\/index.html/);
      if (match) { clearTimeout(timer); ok(match[1]); }
    });
  });
  return {base, close: () => child.kill()};
}
