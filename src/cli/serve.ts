/** Local editor server: serves the built editor and saves one project file. Loopback only. */
import { randomBytes } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';

const MAX_BODY = 5 * 1024 * 1024;

export async function serve(projectPath: string, editorPath: string, port = 4173): Promise<{ server: Server; url: string; token: string }> {
  const editor = await readFile(editorPath, 'utf8');
  const token = randomBytes(16).toString('hex');
  let listening = port;
  const server = createServer(async (req, res) => {
    const send = (status: number, body: string, type = 'text/plain') => {
      res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' });
      res.end(body);
    };
    // Reject other Host names (DNS rebinding).
    const host = req.headers.host ?? '';
    if (host !== `127.0.0.1:${listening}` && host !== `localhost:${listening}`) return send(403, 'host não permitido');
    const url = new URL(req.url ?? '/', `http://${host}`);
    try {
      if (req.method === 'GET' && url.pathname === '/') {
        return send(200, editor.replace('/*__SERVER__*/null', JSON.stringify({ token })), 'text/html');
      }
      if (url.pathname === '/project') {
        // A custom header forces a CORS preflight, which is never granted.
        if (req.headers['x-powerdiagram-token'] !== token) return send(403, 'token inválido');
        if (req.method === 'GET') return send(200, await readFile(projectPath, 'utf8'), 'application/json');
        if (req.method === 'PUT') {
          const chunks: Buffer[] = [];
          let size = 0;
          for await (const chunk of req) {
            size += chunk.length;
            if (size > MAX_BODY) return send(413, 'projeto grande demais');
            chunks.push(chunk);
          }
          const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (data?.format !== 'powerdiagram') return send(400, 'não é um projeto PowerDiagram');
          await writeFile(projectPath + '.tmp', JSON.stringify(data, null, 2) + '\n');
          await rename(projectPath + '.tmp', projectPath);
          return send(200, 'salvo');
        }
      }
      send(404, 'não encontrado');
    } catch (e) {
      send(500, (e as Error).message);
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (address && typeof address === 'object') listening = address.port;
  return { server, url: `http://127.0.0.1:${listening}/`, token };
}
