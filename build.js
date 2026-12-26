import { cp, writeFile } from 'node:fs/promises';

const api = new URL(process.env.RENDER_API_URL);
if (api.protocol !== 'https:' || api.href !== api.origin + '/') {
  throw new Error('RENDER_API_URL must be the HTTPS origin of the Render API.');
}
await cp('public', 'dist', { recursive: true });
await writeFile('dist/_redirects', [
  '/api/* ' + api.origin + '/api/:splat 200',
  '/scenario/* /index.html 200',
  '/compare /index.html 200',
  '/how-we-decide /index.html 200',
].join('\n') + '\n');