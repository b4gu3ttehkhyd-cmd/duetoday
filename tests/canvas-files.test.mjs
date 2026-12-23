import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  classifyExternalLink,
  extractCanvasFileRefFromUrl,
  isPreviewableMimeOrName,
  parseSafeAssignmentContent
} from '../web/js/assignment-content.js';
import {
  downloadCanvasFileBlob,
  fetchAssignmentDetailAndFiles,
  fetchCourseFiles,
  fetchCoursePageDetail,
  fetchCoursePages
} from '../web/js/canvas.js';
import worker, {
  isAllowedCanvasFileCdnHost,
  isAllowedCanvasFileCdnUrl,
  isCanvasFileDownloadPath,
  resetRateLimitsForTest
} from '../cloudflare-worker/worker.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function toBase64Url(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

let sharedTestFirebaseJwt = null;

async function createSignedFirebaseIdToken(projectId = 'gen-lang-client-0478206806') {
  if (sharedTestFirebaseJwt) return sharedTestFirebaseJwt;
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' });
  jwk.kid = 'canvas-files-test-kid';
  jwk.alg = 'RS256';
  jwk.use = 'sig';
  const nowSec = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: jwk.kid }));
  const payload = toBase64Url(
    JSON.stringify({
      aud: projectId,
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'student-uid-123',
      user_id: 'student-uid-123',
      auth_time: nowSec - 10,
      iat: nowSec - 10,
      exp: nowSec + 3600
    })
  );
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${payload}`), privateKey);
  sharedTestFirebaseJwt = {
    token: `${header}.${payload}.${toBase64Url(sig)}`,
    jwks: { keys: [jwk] }
  };
  return sharedTestFirebaseJwt;
}

test('Canvas description sanitizer strips scripts/unsafe HTML and extracts Google Slides, Docs, Drive links & Canvas files', () => {
  const maliciousHtml = `
    <p>Please read the lab instructions carefully.</p>
    <script>window.__xss = 'pwned';</script>
    <iframe src="https://evil.example.com/phish"></iframe>
    <img src="x" onerror="window.__xss = 'img-onerror'" />
    <a href="javascript:alert(1)">Bad JS Link</a>
    <p>Slides: <a href="https://docs.google.com/presentation/d/abc123/edit">Unit 4 Lecture Slides</a></p>
    <p>Worksheet: <a href="https://docs.google.com/document/d/doc456/edit">Lab Report Template</a></p>
    <p>Folder: <a href="https://drive.google.com/drive/folders/folder789">Shared Lab Drive</a></p>
    <p>Reference: <a href="https://www.khanacademy.org/science/chemistry">Chemistry Review</a></p>
    <p>Handout: <a href="https://hkaa.instructure.com/courses/101/files/555" data-api-endpoint="https://hkaa.instructure.com/api/v1/courses/101/files/555">Lab_Guide.pdf</a></p>
  `;

  const parsed = parseSafeAssignmentContent({
    descriptionHtml: maliciousHtml,
    schoolHost: 'hkaa.instructure.com',
    defaultCourseId: '101'
  });

  // Safe description text preserved without scripts or dangerous tags
  assert.match(parsed.plainText, /Please read the lab instructions carefully\./);
  assert.doesNotMatch(parsed.plainText, /window\.__xss/);
  assert.doesNotMatch(parsed.plainText, /<script/i);
  assert.doesNotMatch(parsed.plainText, /<iframe/i);
  assert.doesNotMatch(parsed.plainText, /javascript:/i);

  // Google Slides, Docs, Drive, and website links extracted cleanly as link cards
  const bySite = new Map(parsed.links.map((l) => [l.siteName, l]));
  assert.equal(bySite.get('Google Slides')?.title, 'Unit 4 Lecture Slides');
  assert.equal(bySite.get('Google Docs')?.title, 'Lab Report Template');
  assert.equal(bySite.get('Google Drive')?.title, 'Shared Lab Drive');
  assert.equal(bySite.get('Khan Academy')?.title, 'Chemistry Review');
  assert.ok(parsed.links.every((l) => l.url.startsWith('https://')));
  assert.ok(!parsed.links.some((l) => l.url.includes('hkaa.instructure.com/courses/101/files/555')));

  // Canvas file extracted separately from external links
  assert.equal(parsed.fileRefs.length, 1);
  assert.equal(parsed.fileRefs[0].fileId, '555');
  assert.equal(parsed.fileRefs[0].courseId, '101');
  assert.equal(parsed.fileRefs[0].displayName, 'Lab_Guide.pdf');

  // Previewable MIME/extension detection
  assert.equal(isPreviewableMimeOrName('application/pdf', 'Lab_Guide.pdf'), 'pdf');
  assert.equal(isPreviewableMimeOrName('image/png', 'Diagram.png'), 'image');
  assert.equal(isPreviewableMimeOrName('application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Notes.docx'), null);

  // Helpers sanity
  assert.equal(classifyExternalLink('javascript:alert(1)'), null);
  assert.deepEqual(extractCanvasFileRefFromUrl('https://hkaa.instructure.com/files/777/download?verifier=xyz', 'hkaa.instructure.com'), {
    fileId: '777',
    courseId: '',
    verifier: 'xyz'
  });
});

test('Cloudflare Worker Canvas proxy strips Authorization header on signed file download redirects and blocks Google/third-party redirects', async () => {
  resetRateLimitsForTest();
  const { token: firebaseToken, jwks } = await createSignedFirebaseIdToken();
  const originalFetch = globalThis.fetch;
  const recordedCalls = [];

  globalThis.fetch = async (url, init = {}) => {
    const urlStr = String(url);
    const headers = new Headers(init.headers || {});
    if (urlStr.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify(jwks), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    recordedCalls.push({ url: urlStr, auth: headers.get('Authorization') });

    // Case 1: Canvas file download redirects to Instructure S3 signed CDN
    if (urlStr === 'https://hkaa.instructure.com/courses/101/files/555/download?download_frd=1') {
      return new Response(null, {
        status: 302,
        headers: {
          Location: 'https://instructure-uploads.s3.amazonaws.com/account_1/attachments/555/Lab_Guide.pdf?X-Amz-Signature=signed'
        }
      });
    }
    if (urlStr.startsWith('https://instructure-uploads.s3.amazonaws.com/')) {
      return new Response('%PDF-1.4\n%TestPDF\n', {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Length': '18'
        }
      });
    }

    // Case 2: Malicious redirect toward Google Drive / third-party host must be blocked
    if (urlStr === 'https://hkaa.instructure.com/courses/101/files/999/download?download_frd=1') {
      return new Response(null, {
        status: 302,
        headers: {
          Location: 'https://drive.google.com/steal-token'
        }
      });
    }

    // Case 3: Multi-hop redirect chain: Canvas course route -> Canvas verifier route -> Inst-FS CDN (?token=signed-jwt) -> S3 dualstack -> 200 PDF
    if (urlStr === 'https://hkaa.instructure.com/courses/101/files/777/download?download_frd=1') {
      return new Response(null, {
        status: 302,
        headers: {
          Location: '/files/777/download?download_frd=1&verifier=short-lived-verifier'
        }
      });
    }
    if (urlStr === 'https://hkaa.instructure.com/files/777/download?download_frd=1&verifier=short-lived-verifier') {
      return new Response(null, {
        status: 302,
        headers: {
          Location: 'https://inst-fs-sin-prod.inscloudgate.net/files/777/download?download=1&token=eyJ.instfs.signed'
        }
      });
    }
    if (urlStr.startsWith('https://inst-fs-sin-prod.inscloudgate.net/files/777/')) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: 'https://instructure-uploads-sin.s3.dualstack.ap-southeast-1.amazonaws.com/account_1/777.pdf?X-Amz-Signature=sig'
        }
      });
    }
    if (urlStr.startsWith('https://instructure-uploads-sin.s3.dualstack.ap-southeast-1.amazonaws.com/')) {
      return new Response('%PDF-1.7\n%MultiHopPDF\n', {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Length': '22',
          'Content-Disposition': 'attachment; filename="MultiHop.pdf"'
        }
      });
    }

    // Case 4: Endless redirect loop must fail closed with 502 (never return raw 302)
    if (urlStr.startsWith('https://hkaa.instructure.com/courses/101/files/888/download')) {
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://hkaa.instructure.com/files/888/download?download_frd=1' }
      });
    }
    if (urlStr.startsWith('https://hkaa.instructure.com/files/888/download')) {
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://hkaa.instructure.com/courses/101/files/888/download?download_frd=1' }
      });
    }

    // Case 5: CDN redirect trying to echo back the student's Canvas token in query params must be blocked
    if (urlStr === 'https://hkaa.instructure.com/courses/101/files/666/download?download_frd=1') {
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://inst-fs-sin-prod.inscloudgate.net/files/666?token=canvas-secret-token-xyz' }
      });
    }

    // Case 6: Login redirect on same host returns clear 401
    if (urlStr === 'https://hkaa.instructure.com/courses/101/files/444/download?download_frd=1') {
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://hkaa.instructure.com/login/canvas' }
      });
    }

    // Case 7: CDN bouncing back to Canvas host must NOT re-attach Authorization
    if (urlStr === 'https://hkaa.instructure.com/courses/101/files/333/download?download_frd=1') {
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://cluster42.canvas-user-content.com/files/333/bounce' }
      });
    }
    if (urlStr === 'https://cluster42.canvas-user-content.com/files/333/bounce') {
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://hkaa.instructure.com/files/333/download?download_frd=1' }
      });
    }
    if (urlStr === 'https://hkaa.instructure.com/files/333/download?download_frd=1') {
      return new Response('%PDF-1.4\n%Bounce\n', {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' }
      });
    }

    // Case 8: Non-download Canvas API endpoint redirecting to Instructure CDN MUST still be blocked
    if (urlStr === 'https://hkaa.instructure.com/api/v1/courses') {
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://cdn.inst-fs-syd-prod.inscloudgate.net/files/777?token=eyJ.signed' }
      });
    }

    // Case 9: Direct redirect to cdn.inst-fs-syd-prod.inscloudgate.net (multi-level inscloudgate subdomain)
    if (urlStr === 'https://hkaa.instructure.com/courses/101/files/778/download?download_frd=1') {
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://cdn.inst-fs-syd-prod.inscloudgate.net/e82a158c/handout.pdf?token=eyJ.cdn.signed' }
      });
    }
    if (urlStr.startsWith('https://cdn.inst-fs-syd-prod.inscloudgate.net/e82a158c/')) {
      return new Response('%PDF-1.7\n%CdnInstFs\n', {
        status: 200,
        headers: { 'Content-Type': 'application/pdf', 'Content-Length': '20' }
      });
    }

    return new Response('Not found', { status: 404 });
  };

  try {
    assert.equal(isCanvasFileDownloadPath('/courses/101/files/555/download'), true);
    assert.equal(isAllowedCanvasFileCdnHost('instructure-uploads.s3.amazonaws.com', 'hkaa.instructure.com'), true);
    assert.equal(isAllowedCanvasFileCdnHost('instructure-uploads-apse1.s3.amazonaws.com', 'hkaa.instructure.com'), true);
    assert.equal(isAllowedCanvasFileCdnHost('instructure-uploads-sin.s3.dualstack.ap-southeast-1.amazonaws.com', 'hkaa.instructure.com'), true);
    assert.equal(isAllowedCanvasFileCdnHost('instructure-uploads-apse2.s3-accelerate.amazonaws.com', 'hkaa.instructure.com'), true);
    assert.equal(isAllowedCanvasFileCdnHost('inst-fs-sin-prod.inscloudgate.net', 'hkaa.instructure.com'), true);
    assert.equal(isAllowedCanvasFileCdnHost('cdn.inst-fs-syd-prod.inscloudgate.net', 'hkaa.instructure.com'), true);
    assert.equal(isAllowedCanvasFileCdnHost('cdn.inst-fs-iad-prod.inscloudgate.net', 'hkaa.instructure.com'), true);
    assert.equal(isAllowedCanvasFileCdnHost('inst-fs-syd-prod.s3.ap-southeast-2.amazonaws.com', 'hkaa.instructure.com'), true);
    assert.equal(isAllowedCanvasFileCdnHost('files.instructure-uploads.com', 'hkaa.instructure.com'), true);
    assert.equal(isAllowedCanvasFileCdnHost('cdn.instructuremedia.com', 'hkaa.instructure.com'), true);
    assert.equal(isAllowedCanvasFileCdnHost('notorious-prod-apse1.s3.amazonaws.com', 'hkaa.instructure.com'), true);
    assert.equal(isAllowedCanvasFileCdnHost('cluster42.canvas-user-content.com', 'hkaa.instructure.com'), true);
    assert.equal(
      isAllowedCanvasFileCdnUrl(new URL('https://s3.ap-southeast-1.amazonaws.com/instructure-uploads-apse1/attachments/555/file.pdf'), 'hkaa.instructure.com'),
      true
    );
    assert.equal(
      isAllowedCanvasFileCdnUrl(new URL('https://s3.amazonaws.com/attacker-bucket/secret.pdf'), 'hkaa.instructure.com'),
      false
    );
    assert.equal(isAllowedCanvasFileCdnHost('attacker.s3.amazonaws.com', 'hkaa.instructure.com'), false);
    assert.equal(isAllowedCanvasFileCdnHost('evil.canvas-user-content.com.attacker.com', 'hkaa.instructure.com'), false);
    assert.equal(isAllowedCanvasFileCdnHost('evil-inscloudgate.net', 'hkaa.instructure.com'), false);
    assert.equal(isAllowedCanvasFileCdnHost('inscloudgate.net.attacker.com', 'hkaa.instructure.com'), false);
    assert.equal(isAllowedCanvasFileCdnHost('drive.google.com', 'hkaa.instructure.com'), false);
    assert.equal(isAllowedCanvasFileCdnHost('docs.google.com', 'hkaa.instructure.com'), false);

    // 1. Valid PDF download redirect — Authorization MUST go only to hkaa.instructure.com and MUST be stripped before S3 CDN
    const pdfReq = new Request('https://proxy.duetodays.com/courses/101/files/555/download?download_frd=1', {
      method: 'GET',
      headers: {
        Origin: 'https://duetodays.com',
        'X-Firebase-Auth': `Bearer ${firebaseToken}`,
        'X-Canvas-Host': 'hkaa.instructure.com',
        Authorization: 'Bearer canvas-secret-token-xyz'
      }
    });
    const pdfRes = await worker.fetch(pdfReq, {});
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('Content-Type'), 'application/pdf');
    assert.match(pdfRes.headers.get('Access-Control-Expose-Headers') || '', /Content-Disposition/);
    const pdfBody = await pdfRes.text();
    assert.ok(pdfBody.startsWith('%PDF-1.4'));

    const canvasCall = recordedCalls.find((c) => c.url.startsWith('https://hkaa.instructure.com/courses/101/files/555/download'));
    const cdnCall = recordedCalls.find((c) => c.url.startsWith('https://instructure-uploads.s3.amazonaws.com/'));
    assert.equal(canvasCall?.auth, 'Bearer canvas-secret-token-xyz');
    assert.equal(cdnCall?.auth, null, 'Canvas token MUST be stripped before following signed file CDN redirect');

    // 2. Redirect to Google / third-party site MUST be blocked (502) and never fetched
    const blockedReq = new Request('https://proxy.duetodays.com/courses/101/files/999/download?download_frd=1', {
      method: 'GET',
      headers: {
        Origin: 'https://duetodays.com',
        'X-Firebase-Auth': `Bearer ${firebaseToken}`,
        'X-Canvas-Host': 'hkaa.instructure.com',
        Authorization: 'Bearer canvas-secret-token-xyz'
      }
    });
    const blockedRes = await worker.fetch(blockedReq, {});
    assert.equal(blockedRes.status, 502);
    assert.equal(
      recordedCalls.some((c) => c.url.includes('google.com')),
      false,
      'Canvas token MUST never be sent to Google or third-party hosts'
    );

    // 3. Multi-hop 302 chain through verifier -> Inst-FS (?token=signed-jwt) -> S3 dualstack MUST stream back 200 PDF
    const multiReq = new Request('https://proxy.duetodays.com/courses/101/files/777/download?download_frd=1', {
      method: 'GET',
      headers: {
        Origin: 'https://duetodays.com',
        'X-Firebase-Auth': `Bearer ${firebaseToken}`,
        'X-Canvas-Host': 'hkaa.instructure.com',
        Authorization: 'Bearer canvas-secret-token-xyz'
      }
    });
    const multiRes = await worker.fetch(multiReq, {});
    assert.equal(multiRes.status, 200);
    assert.equal(multiRes.headers.get('Content-Type'), 'application/pdf');
    assert.equal(multiRes.headers.get('Content-Disposition'), 'attachment; filename="MultiHop.pdf"');
    assert.ok((await multiRes.text()).startsWith('%PDF-1.7'));
    assert.equal(
      recordedCalls.find((c) => c.url.includes('/files/777/download?download_frd=1&verifier='))?.auth,
      null,
      'Authorization MUST be stripped on verifier hop'
    );
    assert.equal(
      recordedCalls.find((c) => c.url.includes('inscloudgate.net'))?.auth,
      null,
      'Authorization MUST be stripped before Inst-FS CDN hop'
    );
    assert.equal(
      recordedCalls.find((c) => c.url.includes('instructure-uploads-sin.s3.dualstack'))?.auth,
      null,
      'Authorization MUST be stripped before S3 dualstack hop'
    );

    // 4. Redirect loop MUST stop at MAX_CANVAS_REDIRECT_HOPS and return 502 (never raw 302)
    const loopReq = new Request('https://proxy.duetodays.com/courses/101/files/888/download?download_frd=1', {
      method: 'GET',
      headers: {
        Origin: 'https://duetodays.com',
        'X-Firebase-Auth': `Bearer ${firebaseToken}`,
        'X-Canvas-Host': 'hkaa.instructure.com',
        Authorization: 'Bearer canvas-secret-token-xyz'
      }
    });
    const loopRes = await worker.fetch(loopReq, {});
    assert.equal(loopRes.status, 502);
    assert.match((await loopRes.json()).error, /Too many Canvas redirects/i);

    // 5. CDN redirect echoing the student's Canvas token MUST be blocked
    const leakReq = new Request('https://proxy.duetodays.com/courses/101/files/666/download?download_frd=1', {
      method: 'GET',
      headers: {
        Origin: 'https://duetodays.com',
        'X-Firebase-Auth': `Bearer ${firebaseToken}`,
        'X-Canvas-Host': 'hkaa.instructure.com',
        Authorization: 'Bearer canvas-secret-token-xyz'
      }
    });
    const leakRes = await worker.fetch(leakReq, {});
    assert.equal(leakRes.status, 502);

    // 6. Login redirect on Canvas host returns clear 401
    const loginReq = new Request('https://proxy.duetodays.com/courses/101/files/444/download?download_frd=1', {
      method: 'GET',
      headers: {
        Origin: 'https://duetodays.com',
        'X-Firebase-Auth': `Bearer ${firebaseToken}`,
        'X-Canvas-Host': 'hkaa.instructure.com',
        Authorization: 'Bearer canvas-secret-token-xyz'
      }
    });
    const loginRes = await worker.fetch(loginReq, {});
    assert.equal(loginRes.status, 401);

    // 7. After leaving canvasHost, bouncing back to canvasHost MUST NOT re-attach Authorization
    const bounceReq = new Request('https://proxy.duetodays.com/courses/101/files/333/download?download_frd=1', {
      method: 'GET',
      headers: {
        Origin: 'https://duetodays.com',
        'X-Firebase-Auth': `Bearer ${firebaseToken}`,
        'X-Canvas-Host': 'hkaa.instructure.com',
        Authorization: 'Bearer canvas-secret-token-xyz'
      }
    });
    const bounceRes = await worker.fetch(bounceReq, {});
    assert.equal(bounceRes.status, 200);
    assert.equal(
      recordedCalls.find((c) => c.url === 'https://hkaa.instructure.com/files/333/download?download_frd=1')?.auth,
      null,
      'Authorization MUST NOT be re-attached after redirecting off canvasHost'
    );

    // 8. Non-download API route redirecting to Instructure CDN MUST still be blocked (502)
    const apiRedirectReq = new Request('https://proxy.duetodays.com/api/v1/courses', {
      method: 'GET',
      headers: {
        Origin: 'https://duetodays.com',
        'X-Firebase-Auth': `Bearer ${firebaseToken}`,
        'X-Canvas-Host': 'hkaa.instructure.com',
        Authorization: 'Bearer canvas-secret-token-xyz'
      }
    });
    const apiRedirectRes = await worker.fetch(apiRedirectReq, {});
    assert.equal(apiRedirectRes.status, 502);

    // 9. File download redirecting to cdn.inst-fs-syd-prod.inscloudgate.net MUST succeed with Authorization stripped
    const cdnInstFsReq = new Request('https://proxy.duetodays.com/courses/101/files/778/download?download_frd=1', {
      method: 'GET',
      headers: {
        Origin: 'https://duetodays.com',
        'X-Firebase-Auth': `Bearer ${firebaseToken}`,
        'X-Canvas-Host': 'hkaa.instructure.com',
        Authorization: 'Bearer canvas-secret-token-xyz'
      }
    });
    const cdnInstFsRes = await worker.fetch(cdnInstFsReq, {});
    assert.equal(cdnInstFsRes.status, 200);
    assert.ok((await cdnInstFsRes.text()).startsWith('%PDF-1.7'));
    assert.equal(
      recordedCalls.find((c) => c.url.startsWith('https://cdn.inst-fs-syd-prod.inscloudgate.net/e82a158c/'))?.auth,
      null,
      'Authorization MUST be stripped before cdn.inst-fs-* hop'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('server.mjs Canvas proxy strips Authorization on file download redirects, follows multi-hop CDN redirects, streams files, and never stores Canvas token in Firestore', () => {
  const serverSrc = fs.readFileSync(path.join(REPO_ROOT, 'server.mjs'), 'utf8');
  const firebaseSrc = fs.readFileSync(path.join(REPO_ROOT, 'web/js/firebase.js'), 'utf8');

  assert.ok(serverSrc.includes('/courses\\/\\d+\\/files\\/\\d+\\/download$/'));
  assert.match(serverSrc, /isAllowedCanvasFileCdnHost/);
  assert.match(serverSrc, /inscloudgate\\\.net/);
  assert.match(serverSrc, /MAX_CANVAS_REDIRECT_HOPS/);
  assert.match(serverSrc, /upstream\.body\.getReader\(\)/);
  assert.match(serverSrc, /NEVER forward the student's Canvas Authorization token on file download redirects/);
  assert.doesNotMatch(firebaseSrc, /accessToken\s*:\s*conn\.accessToken/);
});

test('downloadCanvasFileBlob streams progress & returns PDF blob, and fetchAssignmentDetailAndFiles degrades gracefully if older Cloudflare Worker has not been redeployed yet', async () => {
  const originalFetch = globalThis.fetch;
  const seenUrls = [];

  globalThis.fetch = async (url, init = {}) => {
    const urlStr = String(url);
    seenUrls.push({ url: urlStr, auth: new Headers(init.headers || {}).get('Authorization') });

    if (urlStr.endsWith('/health')) {
      return new Response(JSON.stringify({ ok: true, canvasAuthHeader: true }), { status: 200 });
    }
    if (urlStr.includes('/courses/101/files/555/download')) {
      const pdfBytes = new TextEncoder().encode('%PDF-1.4\n1 0 obj <<>> endobj\n%%EOF');
      return new Response(pdfBytes, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Length': String(pdfBytes.byteLength)
        }
      });
    }
    // Simulate an older Cloudflare Worker that has NOT been redeployed with /assignments/:id or /files/:id
    if (urlStr.includes('/api/v1/courses/101/assignments/202')) {
      return new Response(JSON.stringify({ error: 'Endpoint path is not allowlisted.' }), { status: 403 });
    }
    if (urlStr.includes('/api/v1/courses/101/assignments?per_page=100')) {
      return new Response(
        JSON.stringify([
          {
            id: 202,
            description:
              '<p>See handout <a href="https://hkaa.instructure.com/courses/101/files/555">Lab_Guide.pdf</a> and <a href="https://docs.google.com/presentation/d/xyz/edit">Deck</a></p>'
          }
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ error: 'Endpoint path is not allowlisted.' }), { status: 403 });
  };

  try {
    // 1. Instant PDF download with progress callback
    const progressUpdates = [];
    const downloaded = await downloadCanvasFileBlob({
      schoolHost: 'hkaa.instructure.com',
      accessToken: 'student-device-token',
      proxyUrl: 'https://proxy.duetodays.com',
      file: { fileId: '555', courseId: '101', filename: 'Lab_Guide.pdf', contentType: 'application/pdf', size: 34 },
      onProgress: (p) => progressUpdates.push(p),
      getFirebaseIdToken: async () => 'fake-firebase-id-token'
    });
    assert.equal(downloaded.filename, 'Lab_Guide.pdf');
    assert.equal(downloaded.contentType, 'application/pdf');
    assert.ok((await downloaded.blob.text()).startsWith('%PDF-1.4'));
    assert.ok(progressUpdates.some((p) => p.percent === 100));
    assert.ok(seenUrls.every((entry) => entry.url.startsWith('https://proxy.duetodays.com')));

    // 2. Older Cloudflare Worker fallback: website keeps working, extracts Google Slides link, and marks file with Open in Canvas fallback
    const fallbackResult = await fetchAssignmentDetailAndFiles({
      schoolHost: 'hkaa.instructure.com',
      accessToken: 'student-device-token',
      proxyUrl: 'https://proxy.duetodays.com',
      courseId: '101',
      assignmentId: '202',
      parseContentFn: parseSafeAssignmentContent,
      getFirebaseIdToken: async () => 'fake-firebase-id-token'
    });
    assert.equal(fallbackResult.proxyNeedsFilesUpdate, true);
    assert.equal(fallbackResult.links.length, 1);
    assert.equal(fallbackResult.links[0].siteName, 'Google Slides');
    assert.equal(fallbackResult.files.length, 1);
    assert.equal(fallbackResult.files[0].fetchable, false);
    assert.match(fallbackResult.files[0].fetchError, /Open in Canvas/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Course Pages & Files fetchers load pages, sanitize page HTML/links/files with source labels, load course files, and degrade gracefully on 403', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.endsWith('/health')) {
      return new Response(JSON.stringify({ ok: true, canvasAuthHeader: true }), { status: 200 });
    }
    if (u.includes('/api/v1/courses/101/pages?')) {
      return new Response(
        JSON.stringify([
          { url: 'unit-4-notes', title: 'Unit 4 Study Notes', published: true, front_page: true, updated_at: '2026-12-22T10:00:00Z' },
          { url: 'draft-page', title: 'Unpublished Draft', published: false }
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (u.includes('/api/v1/courses/101/pages/unit-4-notes')) {
      return new Response(
        JSON.stringify({
          url: 'unit-4-notes',
          title: 'Unit 4 Study Notes',
          body: '<p>Key formulas</p><script>window.__xss=9</script><a href="https://docs.google.com/presentation/d/p1/edit">Review Deck</a><a href="https://hkaa.instructure.com/courses/101/files/801">Formula_Sheet.pdf</a>'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (u.includes('/api/v1/courses/101/files/801')) {
      return new Response(
        JSON.stringify({ id: 801, display_name: 'Formula_Sheet.pdf', filename: 'Formula_Sheet.pdf', 'content-type': 'application/pdf', size: 24576 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (u.includes('/api/v1/courses/101/files?')) {
      return new Response(
        JSON.stringify([
          { id: 802, display_name: 'Syllabus.pdf', filename: 'Syllabus.pdf', 'content-type': 'application/pdf', size: 51200, locked_for_user: false },
          { id: 803, display_name: 'Hidden.pdf', filename: 'Hidden.pdf', hidden_for_user: true }
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ error: 'Endpoint path is not allowlisted.' }), { status: 403 });
  };

  try {
    const pagesRes = await fetchCoursePages({
      schoolHost: 'hkaa.instructure.com',
      accessToken: 'student-token',
      proxyUrl: 'https://proxy.duetodays.com',
      courseId: '101',
      getFirebaseIdToken: async () => 'mock-id-token'
    });
    assert.equal(pagesRes.error, '');
    assert.equal(pagesRes.pages.length, 1);
    assert.equal(pagesRes.pages[0].slug, 'unit-4-notes');

    const detailRes = await fetchCoursePageDetail({
      schoolHost: 'hkaa.instructure.com',
      accessToken: 'student-token',
      proxyUrl: 'https://proxy.duetodays.com',
      courseId: '101',
      pageSlug: 'unit-4-notes',
      parseContentFn: parseSafeAssignmentContent,
      getFirebaseIdToken: async () => 'mock-id-token'
    });
    assert.equal(detailRes.error, '');
    assert.doesNotMatch(detailRes.bodyPlain, /window\.__xss/);
    assert.equal(detailRes.links[0]?.siteName, 'Google Slides');
    assert.equal(detailRes.files.length, 1);
    assert.equal(detailRes.files[0].displayName, 'Formula_Sheet.pdf');
    assert.equal(detailRes.files[0].sourceLabel, 'From Page: Unit 4 Study Notes');
    assert.equal(detailRes.files[0].fetchable, true);

    const filesRes = await fetchCourseFiles({
      schoolHost: 'hkaa.instructure.com',
      accessToken: 'student-token',
      proxyUrl: 'https://proxy.duetodays.com',
      courseId: '101',
      getFirebaseIdToken: async () => 'mock-id-token'
    });
    assert.equal(filesRes.error, '');
    assert.equal(filesRes.files.length, 1);
    assert.equal(filesRes.files[0].displayName, 'Syllabus.pdf');
    assert.equal(filesRes.files[0].sourceLabel, 'Course Files');

    // Older Worker 403 fallback for course 202
    const blockedFilesRes = await fetchCourseFiles({
      schoolHost: 'hkaa.instructure.com',
      accessToken: 'student-token',
      proxyUrl: 'https://proxy.duetodays.com',
      courseId: '202',
      getFirebaseIdToken: async () => 'mock-id-token'
    });
    assert.equal(blockedFilesRes.proxyNeedsUpdate, true);
    assert.match(blockedFilesRes.error, /Open this course in Canvas/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Cloudflare Worker allowlists course Pages & Files and blocks path traversal slugs', async () => {
  resetRateLimitsForTest();
  const { token: firebaseToken, jwks } = await createSignedFirebaseIdToken();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify(jwks), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (u.startsWith('https://hkaa.instructure.com/api/v1/courses/101/pages')) {
      return new Response(JSON.stringify([{ url: 'unit-4-notes', title: 'Unit 4' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response('not found', { status: 404 });
  };
  try {
    const okReq = new Request('https://proxy.duetodays.com/api/v1/courses/101/pages/unit-4-notes', {
      method: 'GET',
      headers: {
        Origin: 'https://duetodays.com',
        'X-Firebase-Auth': `Bearer ${firebaseToken}`,
        'X-Canvas-Host': 'hkaa.instructure.com',
        Authorization: 'Bearer canvas-secret-token-xyz'
      }
    });
    const okRes = await worker.fetch(okReq, {});
    assert.equal(okRes.status, 200);

    const traversalReq = new Request('https://proxy.duetodays.com/api/v1/courses/101/pages/foo..bar', {
      method: 'GET',
      headers: {
        Origin: 'https://duetodays.com',
        'X-Firebase-Auth': `Bearer ${firebaseToken}`,
        'X-Canvas-Host': 'hkaa.instructure.com',
        Authorization: 'Bearer canvas-secret-token-xyz'
      }
    });
    const traversalRes = await worker.fetch(traversalReq, {});
    assert.equal(traversalRes.status, 403);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Course Pages & Files treat HTTP 404 as disabled tab instead of sync error while keeping real errors for other failures', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.endsWith('/health')) {
      return new Response(JSON.stringify({ ok: true, canvasAuthHeader: true }), { status: 200 });
    }
    if (u.includes('/courses/303/pages?') || u.includes('/courses/303/files?')) {
      return new Response(JSON.stringify({ message: 'That page has been disabled for this course' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (u.includes('/courses/404/pages?')) {
      return new Response('Not Found', { status: 404 });
    }
    if (u.includes('/courses/500/pages?') || u.includes('/courses/500/files?')) {
      return new Response(JSON.stringify({ error: 'Upstream Canvas timeout' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response('Unexpected', { status: 502 });
  };

  try {
    const disabledPages = await fetchCoursePages({
      schoolHost: 'hkaa.instructure.com',
      accessToken: 'student-token',
      proxyUrl: 'https://proxy.duetodays.com',
      courseId: '303',
      getFirebaseIdToken: async () => 'mock-id-token'
    });
    assert.equal(disabledPages.disabled, true);
    assert.equal(disabledPages.error, '');
    assert.deepEqual(disabledPages.pages, []);

    const disabledPlain404Pages = await fetchCoursePages({
      schoolHost: 'hkaa.instructure.com',
      accessToken: 'student-token',
      proxyUrl: 'https://proxy.duetodays.com',
      courseId: '404',
      getFirebaseIdToken: async () => 'mock-id-token'
    });
    assert.equal(disabledPlain404Pages.disabled, true);
    assert.equal(disabledPlain404Pages.error, '');

    const disabledFiles = await fetchCourseFiles({
      schoolHost: 'hkaa.instructure.com',
      accessToken: 'student-token',
      proxyUrl: 'https://proxy.duetodays.com',
      courseId: '303',
      getFirebaseIdToken: async () => 'mock-id-token'
    });
    assert.equal(disabledFiles.disabled, true);
    assert.equal(disabledFiles.error, '');
    assert.deepEqual(disabledFiles.files, []);

    const failedPages = await fetchCoursePages({
      schoolHost: 'hkaa.instructure.com',
      accessToken: 'student-token',
      proxyUrl: 'https://proxy.duetodays.com',
      courseId: '500',
      getFirebaseIdToken: async () => 'mock-id-token'
    });
    assert.equal(failedPages.disabled, false);
    assert.equal(failedPages.error, 'Upstream Canvas timeout');

    const failedFiles = await fetchCourseFiles({
      schoolHost: 'hkaa.instructure.com',
      accessToken: 'student-token',
      proxyUrl: 'https://proxy.duetodays.com',
      courseId: '500',
      getFirebaseIdToken: async () => 'mock-id-token'
    });
    assert.equal(failedFiles.disabled, false);
    assert.equal(failedFiles.error, 'Upstream Canvas timeout');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

