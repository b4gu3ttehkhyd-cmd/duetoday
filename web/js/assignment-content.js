import { isSafeExternalUrl } from './dom.js?v=87';

/**
 * Strict XSS-safe Canvas assignment content parser, HTML sanitizer,
 * external link card extractor, and Canvas file reference extractor.
 *
 * Security invariants:
 * - Never assigns untrusted strings to innerHTML in the live document.
 * - Parses HTML via an inert DOMParser (or pure-JS fallback in Node tests)
 *   and rebuilds safe DOM nodes with an explicit tag allowlist.
 * - Strips <script>, <style>, <iframe>, <object>, <embed>, <form>, <svg>,
 *   inline styles, event handlers (on*), and non-https URLs.
 * - Never attaches or forwards any Canvas token to external URLs.
 */

const ALLOWED_TAGS = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'sub', 'sup',
  'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'blockquote', 'pre', 'code', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'a', 'span', 'div'
]);

const DROP_SUBTREE_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'applet', 'form', 'input',
  'button', 'textarea', 'select', 'option', 'noscript', 'template', 'svg', 'math', 'meta', 'link', 'base'
]);

const SITE_BRANDS = [
  { match: /(^|\.)docs\.google\.com$/i, pathMatch: /^\/presentation\//i, name: 'Google Slides', kind: 'slides' },
  { match: /(^|\.)slides\.google\.com$/i, name: 'Google Slides', kind: 'slides' },
  { match: /(^|\.)docs\.google\.com$/i, pathMatch: /^\/spreadsheets\//i, name: 'Google Sheets', kind: 'sheets' },
  { match: /(^|\.)sheets\.google\.com$/i, name: 'Google Sheets', kind: 'sheets' },
  { match: /(^|\.)docs\.google\.com$/i, pathMatch: /^\/forms\//i, name: 'Google Forms', kind: 'forms' },
  { match: /(^|\.)docs\.google\.com$/i, name: 'Google Docs', kind: 'docs' },
  { match: /(^|\.)drive\.google\.com$/i, name: 'Google Drive', kind: 'drive' },
  { match: /(^|\.)(youtube\.com|youtu\.be)$/i, name: 'YouTube', kind: 'video' },
  { match: /(^|\.)khanacademy\.org$/i, name: 'Khan Academy', kind: 'web' },
  { match: /(^|\.)quizlet\.com$/i, name: 'Quizlet', kind: 'web' },
  { match: /(^|\.)desmos\.com$/i, name: 'Desmos', kind: 'web' },
  { match: /(^|\.)github\.com$/i, name: 'GitHub', kind: 'web' },
  { match: /(^|\.)canva\.com$/i, name: 'Canva', kind: 'slides' },
  { match: /(^|\.)padlet\.com$/i, name: 'Padlet', kind: 'web' },
  { match: /(^|\.)notion\.so$/i, name: 'Notion', kind: 'docs' },
  { match: /(^|\.)onedrive\.live\.com$/i, name: 'OneDrive', kind: 'drive' },
  { match: /(^|\.)sharepoint\.com$/i, name: 'SharePoint', kind: 'drive' }
];

export function classifyExternalLink(rawUrl, fallbackTitle = '') {
  if (!isSafeExternalUrl(rawUrl)) return null;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname || '/';
  let siteName = host.replace(/^www\./i, '');
  let kind = 'web';

  for (const rule of SITE_BRANDS) {
    if (rule.match.test(host) && (!rule.pathMatch || rule.pathMatch.test(pathname))) {
      siteName = rule.name;
      kind = rule.kind;
      break;
    }
  }

  const cleanFallback = String(fallbackTitle || '').replace(/\s+/g, ' ').trim();
  const looksLikeRawUrl = !cleanFallback || /^https?:\/\//i.test(cleanFallback);
  const title = looksLikeRawUrl ? siteName : cleanFallback.slice(0, 140);

  return {
    url: parsed.toString(),
    host,
    siteName,
    kind,
    title
  };
}

/**
 * Checks whether a URL points to a Canvas file on the student's school Canvas host.
 */
export function extractCanvasFileRefFromUrl(rawUrl, schoolHost = '') {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const normalizedHost = String(schoolHost || '').trim().toLowerCase().replace(/^https?:\/\//i, '').split('/')[0];
  let parsed;
  try {
    parsed = new URL(rawUrl.trim(), normalizedHost ? `https://${normalizedHost}` : 'https://hkaa.instructure.com');
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  if (normalizedHost && host !== normalizedHost) return null;

  // Match /courses/:cid/files/:fid or /api/v1/courses/:cid/files/:fid or /files/:fid or /api/v1/files/:fid
  const mCourse = parsed.pathname.match(/^\/(?:api\/v1\/)?courses\/(\d+)\/files\/(\d+)(?:\/(?:download|preview))?\/?$/i);
  if (mCourse) {
    return {
      fileId: mCourse[2],
      courseId: mCourse[1],
      verifier: parsed.searchParams.get('verifier') || ''
    };
  }
  const mDirect = parsed.pathname.match(/^\/(?:api\/v1\/)?files\/(\d+)(?:\/(?:download|preview))?\/?$/i);
  if (mDirect) {
    return {
      fileId: mDirect[1],
      courseId: '',
      verifier: parsed.searchParams.get('verifier') || ''
    };
  }
  return null;
}

export function isPreviewableMimeOrName(mimeType = '', fileName = '') {
  const mime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  const lower = String(fileName || '').toLowerCase();
  if (mime === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (
    mime === 'image/png' ||
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/webp' ||
    mime === 'image/gif' ||
    /\.(png|jpe?g|webp|gif)$/i.test(lower)
  ) {
    return 'image';
  }
  return null;
}

function normalizeUrlHref(rawHref, schoolHost = '') {
  if (!rawHref || typeof rawHref !== 'string') return '';
  const trimmed = rawHref.trim();
  if (!trimmed) return '';
  if (/^\s*(?:javascript|vbscript|data|file):/i.test(trimmed)) return '';
  if (trimmed.startsWith('/')) {
    const host = String(schoolHost || '').trim().toLowerCase().replace(/^https?:\/\//i, '').split('/')[0];
    if (!host) return '';
    return `https://${host}${trimmed}`;
  }
  return isSafeExternalUrl(trimmed) ? trimmed : '';
}

function decodeBasicEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

/**
 * Pure-JS fallback parser for Node unit tests (when DOMParser is unavailable)
 * and runtime extraction of links, Canvas file references, and safe HTML AST.
 */
function parseHtmlInFallbackMode(rawHtml, { schoolHost = '' } = {}) {
  const html = String(rawHtml || '');
  // Strip dangerous subtrees completely
  let cleaned = html
    .replace(/<(script|style|iframe|object|embed|applet|form|noscript|template|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|applet|form|input|button|meta|link|base)\b[^>]*\/?>/gi, '');

  const linksByUrl = new Map();
  const filesById = new Map();

  // Extract <a> tags
  const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = anchorRe.exec(cleaned)) !== null) {
    const attrs = m[1] || '';
    const innerText = decodeBasicEntities(String(m[2] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const apiMatch = attrs.match(/\bdata-api-endpoint\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const titleMatch = attrs.match(/\btitle\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const rawHref = decodeBasicEntities(hrefMatch ? (hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || '') : '');
    const apiEndpoint = decodeBasicEntities(apiMatch ? (apiMatch[1] || apiMatch[2] || apiMatch[3] || '') : '');
    const href = normalizeUrlHref(rawHref, schoolHost);

    const fileRef =
      extractCanvasFileRefFromUrl(apiEndpoint, schoolHost) ||
      extractCanvasFileRefFromUrl(href, schoolHost);
    if (fileRef) {
      if (!filesById.has(fileRef.fileId)) {
        filesById.set(fileRef.fileId, {
          fileId: fileRef.fileId,
          courseId: fileRef.courseId,
          verifier: fileRef.verifier,
          displayName: innerText || decodeBasicEntities(titleMatch?.[1] || titleMatch?.[2] || '') || `File ${fileRef.fileId}`,
          contentType: '',
          size: null,
          source: 'description_link'
        });
      }
      continue;
    }

    if (href) {
      const classified = classifyExternalLink(href, innerText);
      if (classified && !linksByUrl.has(classified.url)) {
        linksByUrl.set(classified.url, classified);
      }
    }
  }

  // Extract <img> tags pointing to Canvas files
  const imgRe = /<img\b([^>]*)>/gi;
  while ((m = imgRe.exec(cleaned)) !== null) {
    const attrs = m[1] || '';
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const apiMatch = attrs.match(/\bdata-api-endpoint\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const altMatch = attrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const src = normalizeUrlHref(decodeBasicEntities(srcMatch ? (srcMatch[1] || srcMatch[2] || srcMatch[3] || '') : ''), schoolHost);
    const apiEndpoint = decodeBasicEntities(apiMatch ? (apiMatch[1] || apiMatch[2] || apiMatch[3] || '') : '');
    const fileRef =
      extractCanvasFileRefFromUrl(apiEndpoint, schoolHost) ||
      extractCanvasFileRefFromUrl(src, schoolHost);
    if (fileRef && !filesById.has(fileRef.fileId)) {
      filesById.set(fileRef.fileId, {
        fileId: fileRef.fileId,
        courseId: fileRef.courseId,
        verifier: fileRef.verifier,
        displayName: decodeBasicEntities(altMatch?.[1] || altMatch?.[2] || '') || `Image ${fileRef.fileId}`,
        contentType: 'image/*',
        size: null,
        source: 'description_image'
      });
    }
  }

  // Also scan bare https:// URLs in plain text
  const plainText = decodeBasicEntities(
    cleaned
      .replace(/<\/(p|div|li|h[1-6]|tr|blockquote)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const bareUrlRe = /https:\/\/[^\s<>)"']+/gi;
  while ((m = bareUrlRe.exec(plainText)) !== null) {
    const candidate = m[0].replace(/[.,;:!?]+$/, '');
    if (extractCanvasFileRefFromUrl(candidate, schoolHost)) continue;
    const classified = classifyExternalLink(candidate, '');
    if (classified && !linksByUrl.has(classified.url)) {
      linksByUrl.set(classified.url, classified);
    }
  }

  return {
    plainText,
    links: Array.from(linksByUrl.values()),
    fileRefs: Array.from(filesById.values()),
    safeNodes: null
  };
}

/**
 * Safely parses Canvas assignment HTML (plus any raw attachments array) into:
 * - `safeFragment` (DocumentFragment built solely with createElement/textContent when DOM is present)
 * - `plainText` (cleaned fallback text)
 * - `links` (deduplicated safe external link cards: Google Slides/Docs/Drive & websites)
 * - `fileRefs` (deduplicated Canvas file references discovered in attachments + HTML)
 */
export function parseSafeAssignmentContent({
  descriptionHtml = '',
  descriptionPlain = '',
  attachments = [],
  schoolHost = '',
  defaultCourseId = ''
} = {}) {
  const linksByUrl = new Map();
  const filesById = new Map();

  // 1. Seed from structured Canvas attachments array first (most accurate metadata)
  for (const att of Array.isArray(attachments) ? attachments : []) {
    if (!att || typeof att !== 'object') continue;
    const rawId = att.id != null ? String(att.id).trim() : '';
    const refFromUrl = extractCanvasFileRefFromUrl(att.url || att.html_url || '', schoolHost);
    const fileId = /^\d+$/.test(rawId) ? rawId : (refFromUrl?.fileId || '');
    if (!fileId) continue;
    filesById.set(fileId, {
      fileId,
      courseId: refFromUrl?.courseId || String(defaultCourseId || ''),
      verifier: refFromUrl?.verifier || '',
      displayName: String(att.display_name || att.filename || `File ${fileId}`).trim(),
      filename: String(att.filename || att.display_name || `file-${fileId}`).trim(),
      contentType: String(att['content-type'] || att.content_type || att.mime_class || '').trim(),
      size: Number.isFinite(Number(att.size)) ? Number(att.size) : null,
      source: 'attachment'
    });
  }

  const rawSource = String(descriptionHtml || '').trim();

  // If no DOMParser (e.g. Node unit tests) or empty HTML, use pure-JS safe parser
  if (typeof DOMParser === 'undefined' || typeof document === 'undefined' || !rawSource) {
    const parsed = parseHtmlInFallbackMode(rawSource || descriptionPlain, { schoolHost });
    for (const l of parsed.links) {
      if (!linksByUrl.has(l.url)) linksByUrl.set(l.url, l);
    }
    for (const f of parsed.fileRefs) {
      if (!filesById.has(f.fileId)) {
        filesById.set(f.fileId, { ...f, courseId: f.courseId || String(defaultCourseId || '') });
      }
    }
    // Also scan bare URLs in descriptionPlain if HTML was empty
    if (!rawSource && descriptionPlain) {
      const bareUrlRe = /https:\/\/[^\s<>)"']+/gi;
      let m;
      while ((m = bareUrlRe.exec(String(descriptionPlain))) !== null) {
        const candidate = m[0].replace(/[.,;:!?]+$/, '');
        if (extractCanvasFileRefFromUrl(candidate, schoolHost)) continue;
        const classified = classifyExternalLink(candidate, '');
        if (classified && !linksByUrl.has(classified.url)) {
          linksByUrl.set(classified.url, classified);
        }
      }
    }
    return {
      safeFragment: null,
      plainText: parsed.plainText || String(descriptionPlain || '').trim(),
      links: Array.from(linksByUrl.values()),
      fileRefs: Array.from(filesById.values())
    };
  }

  // Browser DOM path: parse into an inert document (scripts never execute inside DOMParser)
  const doc = new DOMParser().parseFromString(rawSource, 'text/html');
  const safeFragment = document.createDocumentFragment();

  const walkNode = (node, targetParent) => {
    if (!node) return;
    if (node.nodeType === 3) {
      // Text node
      const text = node.nodeValue || '';
      if (text) {
        targetParent.appendChild(document.createTextNode(text));
      }
      return;
    }
    if (node.nodeType !== 1) return;

    const tag = String(node.tagName || '').toLowerCase();
    if (DROP_SUBTREE_TAGS.has(tag)) return;

    if (tag === 'img') {
      const src = normalizeUrlHref(node.getAttribute('src') || '', schoolHost);
      const apiEndpoint = node.getAttribute('data-api-endpoint') || '';
      const fileRef =
        extractCanvasFileRefFromUrl(apiEndpoint, schoolHost) ||
        extractCanvasFileRefFromUrl(src, schoolHost);
      if (fileRef && !filesById.has(fileRef.fileId)) {
        filesById.set(fileRef.fileId, {
          fileId: fileRef.fileId,
          courseId: fileRef.courseId || String(defaultCourseId || ''),
          verifier: fileRef.verifier,
          displayName: String(node.getAttribute('alt') || node.getAttribute('title') || `Image ${fileRef.fileId}`).trim(),
          contentType: 'image/*',
          size: null,
          source: 'description_image'
        });
      }
      return;
    }

    if (tag === 'a') {
      const rawHref = node.getAttribute('href') || '';
      const apiEndpoint = node.getAttribute('data-api-endpoint') || '';
      const href = normalizeUrlHref(rawHref, schoolHost);
      const label = String(node.textContent || '').replace(/\s+/g, ' ').trim();

      const fileRef =
        extractCanvasFileRefFromUrl(apiEndpoint, schoolHost) ||
        extractCanvasFileRefFromUrl(href, schoolHost);
      if (fileRef) {
        if (!filesById.has(fileRef.fileId)) {
          filesById.set(fileRef.fileId, {
            fileId: fileRef.fileId,
            courseId: fileRef.courseId || String(defaultCourseId || ''),
            verifier: fileRef.verifier,
            displayName: label || String(node.getAttribute('title') || '').trim() || `File ${fileRef.fileId}`,
            contentType: '',
            size: null,
            source: 'description_link'
          });
        }
        // Keep readable inline text without an authenticated broken anchor
        if (label) {
          const span = document.createElement('span');
          span.className = 'assignment-inline-file-ref';
          span.textContent = label;
          targetParent.appendChild(span);
        }
        return;
      }

      if (href) {
        const classified = classifyExternalLink(href, label);
        if (classified && !linksByUrl.has(classified.url)) {
          linksByUrl.set(classified.url, classified);
        }
        const safeA = document.createElement('a');
        safeA.href = href;
        safeA.target = '_blank';
        safeA.rel = 'noopener noreferrer';
        safeA.className = 'assignment-inline-link';
        safeA.textContent = label || classified?.siteName || href;
        targetParent.appendChild(safeA);
      } else if (label) {
        targetParent.appendChild(document.createTextNode(label));
      }
      return;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      // Unwrap unknown tags safely, preserving their safe children
      for (const child of Array.from(node.childNodes)) {
        walkNode(child, targetParent);
      }
      return;
    }

    const safeTag = tag === 'h1' || tag === 'h2' ? 'h3' : tag;
    const outEl = document.createElement(safeTag);
    for (const child of Array.from(node.childNodes)) {
      walkNode(child, outEl);
    }
    targetParent.appendChild(outEl);
  };

  for (const child of Array.from(doc.body.childNodes)) {
    walkNode(child, safeFragment);
  }

  // Extract plain text from the sanitized tree + scan for bare https:// URLs
  const plainHolder = document.createElement('div');
  plainHolder.appendChild(safeFragment.cloneNode(true));
  const plainText = String(plainHolder.textContent || '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const bareUrlRe = /https:\/\/[^\s<>)"']+/gi;
  let m;
  while ((m = bareUrlRe.exec(plainText)) !== null) {
    const candidate = m[0].replace(/[.,;:!?]+$/, '');
    if (extractCanvasFileRefFromUrl(candidate, schoolHost)) continue;
    const classified = classifyExternalLink(candidate, '');
    if (classified && !linksByUrl.has(classified.url)) {
      linksByUrl.set(classified.url, classified);
    }
  }

  return {
    safeFragment: plainText ? safeFragment : null,
    plainText: plainText || String(descriptionPlain || '').trim(),
    links: Array.from(linksByUrl.values()),
    fileRefs: Array.from(filesById.values())
  };
}
