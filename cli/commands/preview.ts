/** Serve the current module on loopback for local SDK previews. */
import * as fs from 'fs';
import * as path from 'path';
import * as http from 'http';

export async function previewCommand(port = 3456): Promise<void> {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid preview port');
  const root = process.cwd();
  const read = (file: string) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET') { res.writeHead(405).end(); return; }
    try {
      const manifest = read('manifest.json');
      const route = req.url?.split('?')[0];
      const prefix = '/api/modules/' + manifest.id;
      if (route === '/api/modules') return void res.end(JSON.stringify([manifest]));
      if (route === prefix + '/manifest') return void res.end(JSON.stringify(manifest));
      for (const id of manifest.screens) {
        if (typeof id === 'string' && /^[a-zA-Z0-9_.-]+$/.test(id) && route === prefix + '/screens/' + id)
          return void res.end(JSON.stringify(read('screens/' + id + '.screen.json')));
      }
      res.writeHead(404).end();
    } catch {
      res.writeHead(422).end(JSON.stringify({ error: 'Check the local manifest and screen JSON files' }));
    }
  });
  const manifest = read('manifest.json');
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      console.log('Previewing ' + manifest.id + ' at http://127.0.0.1:' + port + '/api/modules');
      resolve();
    });
  });
  const stop = () => { server.close(); };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}
