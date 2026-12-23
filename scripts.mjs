import { createServer } from 'node:http';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const files = {
  'index.html': 'text/html; charset=utf-8',
  'style.css': 'text/css; charset=utf-8',
  'app.js': 'text/javascript; charset=utf-8',
  'operations.js': 'text/javascript; charset=utf-8',
  'roles.js': 'text/javascript; charset=utf-8',
  'admin.js': 'text/javascript; charset=utf-8',
  'tenant.js': 'text/javascript; charset=utf-8',
  'ui.js': 'text/javascript; charset=utf-8',
  'ops-demo.js': 'text/javascript; charset=utf-8',
  'operations.css': 'text/css; charset=utf-8',
  'data.js': 'text/javascript; charset=utf-8',
  'api.js': 'text/javascript; charset=utf-8',
  'config.js': 'text/javascript; charset=utf-8',
  'assets/kamar-kos.png': 'image/png'
};

function local(path) {
  return fileURLToPath(new URL(path, import.meta.url));
}

function apiConfig() {
  const base = process.env.KOSMATE_API_BASE_URL?.trim() ?? '';
  if (base) {
    const url = new URL(base);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error('KOSMATE_API_BASE_URL harus URL HTTP(S) tanpa kredensial, query, atau fragment.');
    }
  }
  return 'export const apiBaseUrl = ' + JSON.stringify(base) + ';\n';
}

const config = apiConfig();
if (process.argv[2] === 'build') {
  await mkdir(local('dist/assets'), { recursive: true });
  await Promise.all(Object.keys(files).map((file) => file === 'config.js'
    ? writeFile(local('dist/config.js'), config)
    : copyFile(local(file), local('dist/' + file))));
  console.log('Build selesai di dist/');
} else if (process.argv[2] === 'serve') {
  createServer(async (request, response) => {
    const path = new URL(request.url, 'http://127.0.0.1').pathname;
    const file = path === '/' ? 'index.html' : path.slice(1);
    if (!Object.hasOwn(files, file)) {
      response.writeHead(404).end('Halaman tidak ditemukan');
      return;
    }
    try {
      const body = file === 'config.js' ? config : await readFile(local(file));
      response.writeHead(200, { 'Content-Type': files[file], 'X-Content-Type-Options': 'nosniff' }).end(body);
    } catch {
      response.writeHead(404).end('File tidak ditemukan');
    }
  }).listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173/'));
}
