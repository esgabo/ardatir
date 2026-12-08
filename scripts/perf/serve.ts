// What `vite preview` serves differently from GitHub Pages, put right for the run (#209): Pages
// gzips a `.glb` (checked on the live site: Balin's 105 kB are sent as 39 kB, the Trollshaws tile's
// 281 kB as 132 kB), preview sends it as it is, and on the emulated phone's slow line that was more
// than half of a scene's wait that no visitor has. Recordings are sent as they are by both, and
// preview already gzips the code and the JSON.

import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

/** Middleware that answers for the `.glb` files under `root`; everything else goes on to `next`. */
export function gzipModels(root: string): (req: IncomingMessage, res: ServerResponse, next: () => void) => void {
  const base = path.resolve(root);
  const packed = new Map<string, Buffer>();
  return (req, res, next) => {
    const file = path.join(base, decodeURIComponent((req.url ?? '').split('?')[0]));
    const gzipped = /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
    if (!gzipped || !file.endsWith('.glb') || !file.startsWith(base + path.sep) || !fs.existsSync(file)) return next();
    let body = packed.get(file);
    if (!body) packed.set(file, (body = gzipSync(fs.readFileSync(file))));
    res.writeHead(200, {
      'Content-Type': 'model/gltf-binary', 'Content-Encoding': 'gzip', 'Content-Length': body.length, Vary: 'Accept-Encoding',
    });
    res.end(body);
  };
}
