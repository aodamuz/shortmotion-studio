// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.svg']);
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v', '.ogv']);
const AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.ogg', '.aac', '.flac']);
const CATEGORIES = ['images', 'backgrounds', 'videos', 'audio'];
const MAX_UPLOAD_BYTES = 256 * 1024 * 1024;

function inferKind(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (AUDIO_EXTS.has(ext)) return 'audio';
  return null;
}

function normalizeCategory(folder, kind) {
  const clean = String(folder || '').trim().toLowerCase();
  if (clean === 'backgrounds' || clean === 'background' || clean === 'bg') return 'backgrounds';
  if (clean === 'videos' || clean === 'video') return 'videos';
  if (clean === 'audio' || clean === 'audios' || clean === 'music' || clean === 'sfx') return 'audio';
  if (clean === 'images' || clean === 'image' || clean === 'img') return 'images';
  if (kind === 'video') return 'videos';
  if (kind === 'audio') return 'audio';
  return 'images';
}

function sanitizeFileName(rawName) {
  const baseName = path.basename(String(rawName || 'asset')).replace(/[\0<>:"/\\|?*]+/g, '-');
  const rawExt = path.extname(baseName);
  const ext = rawExt.toLowerCase();
  const stemRaw = rawExt ? baseName.slice(0, -rawExt.length) : baseName;
  const stem =
    stemRaw
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'asset';
  return `${stem}${ext}`;
}

function formatDisplayName(fileName) {
  const withoutExt = fileName.replace(/\.[^.]+$/, '');
  const cleaned = withoutExt.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return fileName;
  return cleaned
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

function buildAssetId(category, relPath) {
  const withoutCat = relPath.toLowerCase().startsWith(`${category.toLowerCase()}/`)
    ? relPath.slice(category.length + 1)
    : relPath;
  return (
    `${category}-${withoutCat.replace(/\.[^.]+$/, '')}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `asset-${category}`
  );
}

function scanAssetsDir(baseDir, currentDir, topFolder, out) {
  if (!fs.existsSync(currentDir)) return;
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      scanAssetsDir(baseDir, fullPath, topFolder || entry.name, out);
      continue;
    }
    const kind = inferKind(entry.name);
    if (!kind) continue;
    const category = normalizeCategory(topFolder, kind);
    const relFromAssets = path.relative(baseDir, fullPath).split(path.sep).join('/');
    const url = `/assets/${relFromAssets.split('/').map(encodeURIComponent).join('/')}`;
    const stat = fs.statSync(fullPath);
    out.push({
      id: buildAssetId(category, relFromAssets),
      name: formatDisplayName(entry.name),
      fileName: entry.name,
      category,
      kind,
      url,
      relativePath: `assets/${relFromAssets}`,
      sizeBytes: stat.size,
      mtimeMs: Math.round(stat.mtimeMs),
      source: 'container',
    });
  }
}

function getMimeType(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  const map = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.avif': 'image/avif',
    '.svg': 'image/svg+xml',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.m4v': 'video/mp4',
    '.ogv': 'video/ogg',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.ogg': 'audio/ogg',
    '.aac': 'audio/aac',
    '.flac': 'audio/flac',
  };
  return map[ext] || 'application/octet-stream';
}

function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('File exceeds maximum allowed upload size.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      resolve(Buffer.concat(chunks));
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload, null, 2));
}

function attachAssetsMiddleware(middlewares) {
  const assetsRoot = path.resolve(process.cwd(), 'public', 'assets');

  middlewares.use(async (req, res, next) => {
    const rawUrl = (req.url || '').split('?')[0];

    if (req.method === 'GET' && rawUrl === '/api/assets.json') {
      const items = [];
      scanAssetsDir(assetsRoot, assetsRoot, '', items);
      items.sort((a, b) =>
        a.category !== b.category ? a.category.localeCompare(b.category) : a.name.localeCompare(b.name)
      );
      sendJson(res, 200, {
        root: 'public/assets',
        categories: [...CATEGORIES],
        items,
      });
      return;
    }

    if (req.method === 'POST' && rawUrl === '/api/upload-asset') {
      try {
        const contentType = String(req.headers['content-type'] || '').toLowerCase();
        let rawName = '';
        let rawCategory = '';
        let buffer;

        if (contentType.includes('application/octet-stream')) {
          const headerName = req.headers['x-file-name'];
          rawName = decodeURIComponent(String(Array.isArray(headerName) ? headerName[0] : headerName || '')).trim();
          const headerCat = req.headers['x-asset-category'];
          rawCategory = String(Array.isArray(headerCat) ? headerCat[0] : headerCat || '').trim();
          buffer = await readRawBody(req, MAX_UPLOAD_BYTES);
        } else {
          const rawBuf = await readRawBody(req, Math.ceil(MAX_UPLOAD_BYTES * 1.45));
          let body;
          try {
            body = JSON.parse(rawBuf.toString('utf8'));
          } catch {
            sendJson(res, 400, { error: 'Invalid JSON payload.' });
            return;
          }
          rawName = String(body?.fileName || '').trim();
          rawCategory = String(body?.category || '').trim();
          const dataBase64 = String(body?.dataBase64 || '').trim();
          if (!dataBase64) {
            sendJson(res, 400, { error: 'Missing fileName or dataBase64.' });
            return;
          }
          buffer = Buffer.from(dataBase64, 'base64');
        }

        if (!rawName || !buffer || buffer.length === 0) {
          sendJson(res, 400, { error: 'Missing fileName or file payload.' });
          return;
        }
        if (buffer.length > MAX_UPLOAD_BYTES) {
          sendJson(res, 413, { error: 'File exceeds maximum upload limit.' });
          return;
        }

        const safeName = sanitizeFileName(rawName);
        const kind = inferKind(safeName);
        if (!kind) {
          sendJson(res, 400, { error: `Unsupported file extension: ${safeName}` });
          return;
        }
        const category = normalizeCategory(rawCategory, kind);
        const targetDir = path.join(assetsRoot, category);
        fs.mkdirSync(targetDir, { recursive: true });

        const targetFile = path.join(targetDir, safeName);
        const resolvedTarget = path.resolve(targetFile);
        if (!resolvedTarget.startsWith(path.resolve(assetsRoot) + path.sep)) {
          sendJson(res, 400, { error: 'Invalid target path.' });
          return;
        }

        fs.writeFileSync(resolvedTarget, buffer);
        const stat = fs.statSync(resolvedTarget);

        const relFromAssets = `${category}/${safeName}`;
        sendJson(res, 200, {
          id: buildAssetId(category, relFromAssets),
          name: formatDisplayName(safeName),
          fileName: safeName,
          category,
          kind,
          url: `/assets/${category}/${encodeURIComponent(safeName)}`,
          relativePath: `assets/${relFromAssets}`,
          sizeBytes: buffer.length,
          mtimeMs: Math.round(stat.mtimeMs),
          source: 'container',
        });
      } catch (err) {
        sendJson(res, 500, {
          error: err instanceof Error ? err.message : 'Unable to persist uploaded asset.',
        });
      }
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && rawUrl.startsWith('/assets/')) {
      let decodedRel = '';
      try {
        decodedRel = rawUrl
          .slice('/assets/'.length)
          .split('/')
          .map((seg) => decodeURIComponent(seg))
          .join(path.sep);
      } catch {
        res.statusCode = 400;
        res.end('Bad Request');
        return;
      }

      const filePath = path.resolve(assetsRoot, decodedRel);
      if (
        filePath.startsWith(path.resolve(assetsRoot) + path.sep) &&
        fs.existsSync(filePath) &&
        fs.statSync(filePath).isFile()
      ) {
        const stat = fs.statSync(filePath);
        const totalSize = stat.size;
        const mimeType = getMimeType(filePath);
        const rangeHeader = req.headers.range;

        res.setHeader('Content-Type', mimeType);
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'no-cache');

        if (rangeHeader && typeof rangeHeader === 'string' && totalSize > 0) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
          if (match) {
            const start = match[1] ? Number.parseInt(match[1], 10) : 0;
            const end = match[2] ? Math.min(totalSize - 1, Number.parseInt(match[2], 10)) : totalSize - 1;
            if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= totalSize) {
              res.statusCode = 416;
              res.setHeader('Content-Range', `bytes */${totalSize}`);
              res.end();
              return;
            }
            const chunkSize = end - start + 1;
            res.statusCode = 206;
            res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
            res.setHeader('Content-Length', String(chunkSize));
            if (req.method === 'HEAD') {
              res.end();
              return;
            }
            fs.createReadStream(filePath, { start, end }).pipe(res);
            return;
          }
        }

        res.statusCode = 200;
        res.setHeader('Content-Length', String(totalSize));
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }

    next();
  });
}

function assetsContainerPlugin() {
  return {
    name: 'shortmotion-assets-container',
    configureServer(server) {
      attachAssetsMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachAssetsMiddleware(server.middlewares);
    },
  };
}

// https://astro.build/config
export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 3000,
  },
  vite: {
    plugins: [tailwindcss(), assetsContainerPlugin()],
    server: {
      allowedHosts: true,
    },
  },
});