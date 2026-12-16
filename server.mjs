import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, 'web');
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive'
};

function readDatabaseIdFromXml() {
  try {
    const xmlPath = path.resolve(__dirname, 'app', 'src', 'main', 'res', 'values', 'firebase_applet_config.xml');
    if (!fs.existsSync(xmlPath)) return '';
    const xml = fs.readFileSync(xmlPath, 'utf-8');
    const match = xml.match(/name="firestore_database_id"[^>]*>([^<]+)</);
    const dbId = match ? match[1].trim() : '';
    return dbId === '(default)' ? '' : dbId;
  } catch {
    return '';
  }
}

function buildFirebaseWebConfig() {
  const staticPath = path.join(WEB_ROOT, 'firebase-config.json');
  if (fs.existsSync(staticPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(staticPath, 'utf-8'));
      if (parsed && parsed.apiKey && parsed.projectId) {
        return parsed;
      }
    } catch {
      // Fall through to applet config
    }
  }

  try {
    const appletConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(appletConfigPath)) {
      const parsed = JSON.parse(fs.readFileSync(appletConfigPath, 'utf-8'));
      if (parsed && parsed.apiKey && parsed.projectId) {
        const isProdProject = parsed.projectId === 'gen-lang-client-0478206806';
        const resolvedDbId =
          (process.env.FIRESTORE_DATABASE_ID || '').trim() ||
          readDatabaseIdFromXml() ||
          (isProdProject
            ? 'ai-studio-android-duetoday-35bd3707-3e5f-4150-9d57-74cf43f3b6eb'
            : parsed.firestoreDatabaseId || parsed.databaseId || '');
        const defaultWebAppId = isProdProject ? '1:657237958495:web:4a1b433d3a59917ebd60ea' : '';
        const defaultRecaptchaEnterpriseKey = isProdProject
          ? '6LdC5UMuAAAAAMbjVkR4_AnJxxZirobLebtam8-p'
          : '';
        return {
          apiKey: (process.env.FIREBASE_WEB_API_KEY || '').trim() || parsed.apiKey,
          authDomain: parsed.authDomain || `${parsed.projectId}.firebaseapp.com`,
          projectId: parsed.projectId,
          storageBucket: parsed.storageBucket || '',
          messagingSenderId: parsed.messagingSenderId || '',
          appId: parsed.appId || '',
          webAppId: (process.env.FIREBASE_WEB_APP_ID || '').trim() || parsed.webAppId || defaultWebAppId || parsed.appId || '',
          recaptchaSiteKey: (process.env.RECAPTCHA_V3_SITE_KEY || '').trim() || parsed.recaptchaSiteKey || '',
          recaptchaEnterpriseSiteKey:
            (process.env.RECAPTCHA_ENTERPRISE_SITE_KEY || '').trim() || defaultRecaptchaEnterpriseKey,
          databaseId: resolvedDbId === '(default)' ? '' : resolvedDbId,
          canvasProxyUrl:
            process.env.CANVAS_PROXY_URL || 'https://duetoday-canvas-proxy.jeffreythepie.workers.dev'
        };
      }
    }
  } catch {
    // Ignore malformed local config
  }

  return {};
}

function sendJson(res, statusCode, payload, isHead = false) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(isHead ? undefined : body);
}

function serveFile(res, filePath, isHead = false) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const stat = fs.statSync(filePath);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
  });
  if (isHead) {
    res.end();
    return;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Internal Server Error');
  });
  stream.pipe(res);
}

const server = http.createServer((req, res) => {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
    res.end('Method Not Allowed');
    return;
  }
  const isHead = method === 'HEAD';

  let pathname;
  try {
    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    pathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (pathname === '/firebase-config.json') {
    sendJson(res, 200, buildFirebaseWebConfig(), isHead);
    return;
  }

  const normalizedRel = pathname === '/' ? '/index.html' : pathname;
  const segments = normalizedRel.split('/').filter(Boolean);
  if (segments.some((seg) => seg.startsWith('.') || seg.includes('\0'))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const candidatePath = path.resolve(WEB_ROOT, `.${normalizedRel}`);
  if (candidatePath !== WEB_ROOT && !candidatePath.startsWith(WEB_ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let fileToServe = null;
  try {
    if (fs.existsSync(candidatePath)) {
      const stat = fs.statSync(candidatePath);
      if (stat.isFile()) {
        fileToServe = candidatePath;
      } else if (stat.isDirectory()) {
        const indexInDir = path.join(candidatePath, 'index.html');
        if (fs.existsSync(indexInDir) && fs.statSync(indexInDir).isFile()) {
          fileToServe = indexInDir;
        }
      }
    }
  } catch {
    fileToServe = null;
  }

  if (!fileToServe) {
    const hasExtension = Boolean(path.extname(normalizedRel));
    const acceptsHtml = String(req.headers.accept || '').includes('text/html');
    const fallbackIndex = path.join(WEB_ROOT, 'index.html');
    if (!hasExtension && acceptsHtml && fs.existsSync(fallbackIndex)) {
      fileToServe = fallbackIndex;
    }
  }

  if (!fileToServe) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
    res.end('Not Found');
    return;
  }

  serveFile(res, fileToServe, isHead);
});

server.listen(PORT, HOST, () => {
  console.log(`DueToday web dev server listening on http://${HOST}:${PORT}`);
});
