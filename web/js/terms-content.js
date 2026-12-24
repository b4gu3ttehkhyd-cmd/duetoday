/**
 * Single source of truth for DueToday's Terms of Use.
 *
 * Used directly by:
 * - web/js/terms-modal.js (instant in-page Terms of Use dialog inside duetodays.com)
 * - web/terms.html (pre-rendered static HTML for crawlers/direct visits + sync guard via terms-page.js)
 *
 * All inline rich text uses structured tokens rendered via textContent / strict escaping (no raw HTML strings).
 */

export const TERMS_OF_USE_CONTENT = {
  revision: '2026-12-24-v2',
  eyebrow: 'LEGAL & TERMS',
  title: 'Terms of Use',
  subtitle:
    'Plain-language terms for DueToday (duetodays.com), a free, independent HKAA student academic planner with read-only Canvas sync and zero ads.',
  updatedDate: 'Updated December 24, 2026',
  contactEmail: 'duetodaysupport@gmail.com',
  badges: [
    { label: 'Updated December 24, 2026', tone: 'neutral' }
  ],
  sections: [
    {
      id: 'independent-free',
      heading: '1. Independent Student Project & Free Planner',
      paragraphs: [
        [
          'DueToday (',
          { strong: 'duetodays.com' },
          ') is a free, independent academic planner built for Hong Kong Adventist Academy (HKAA) students. DueToday is not affiliated with, endorsed by, or officially operated by Hong Kong Adventist Academy, Canvas LMS, or Instructure. All planner features — read-only Canvas assignment, announcement, and grade sync, weekly class timetable, focus timer, and study notes — are provided free with zero ads and no paid subscriptions or paid features.'
        ]
      ]
    },
    {
      id: 'acceptable-use',
      heading: '2. Acceptable Student Use',
      paragraphs: [
        [
          'You may use DueToday to organize your own classes, Canvas assignments, announcements, grades, focus sessions, and personal study notes. You agree to connect only your own Canvas account using your own Canvas Access Token, and not to attempt to access another student’s data, abuse the read-only sync proxy or assistant connector API, or disrupt service for others.'
        ]
      ]
    },
    {
      id: 'academic-responsibility',
      heading: '3. Official Deadlines & Academic Responsibility',
      paragraphs: [
        [
          'DueToday is a convenience planner provided “as is” without warranties of uninterrupted availability. Always double-check critical exam times, assignment instructions, and official grades directly in Canvas LMS or with your teachers. DueToday only makes read-only requests to Canvas and never submits coursework, edits grades, or modifies your Canvas account.'
        ]
      ]
    },
    {
      id: 'canvas-token',
      heading: '4. Your Device-Only Canvas Token, Optional Assistant Connector Key & Shared Computers',
      paragraphs: [
        [
          'Your Canvas Access Token stays strictly on your own device and is never stored in Cloud Firestore. You are responsible for safeguarding your login and Canvas Access Token. On shared or school computers, use ',
          { strong: 'Session-Only Mode' },
          ' and sign out when finished. You can disconnect Canvas inside DueToday or revoke your token anytime inside Canvas under ',
          { strong: 'Account/Profile → Settings → Approved Integrations' },
          '.'
        ],
        [
          'If you optionally create a personal read-only ',
          { strong: 'Assistant connector' },
          ' API key in ',
          { strong: 'Account → Assistant connector' },
          ', keep that key private and use it only with your own personal assistant. The key grants read-only access to your own synced classes, assignments, and today/focus summary only (never writes, never includes your Canvas token, and never accesses other students), is rate-limited, and can be rotated or revoked anytime in Account settings.'
        ]
      ]
    },
    {
      id: 'privacy-accessibility-changes',
      heading: '5. Privacy, Browser Storage, Accessibility & Changes',
      paragraphs: [
        [
          'You own the notes, timetable entries, and planner content you store in DueToday. See our ',
          { link: { text: 'Privacy & Security Policy', href: './privacy.html', modal: 'privacy' } },
          ' for details on per-student data isolation, strictly essential browser storage and service worker caching (with zero advertising or tracking cookies), and how to permanently delete your data and account anytime inside Account settings. You can also review our ',
          { link: { text: 'Accessibility Statement', href: './accessibility.html', modal: 'accessibility' } },
          '. We may update these terms as the app evolves; continued use of DueToday after updates means you accept the revised terms.'
        ]
      ]
    },
    {
      id: 'support-contact',
      heading: '6. Support & School IT Contact',
      paragraphs: [
        [
          'For support, feedback, or school IT inquiries, email ',
          { link: { text: 'duetodaysupport@gmail.com', href: 'mailto:duetodaysupport@gmail.com' } },
          '.'
        ]
      ]
    }
  ]
};

const SAFE_LINK_PROTOCOLS = ['https:', 'mailto:'];

function isSafeTermsHref(href) {
  if (typeof href !== 'string' || !href.trim()) return false;
  if (href.startsWith('./') || href.startsWith('#')) return true;
  try {
    const parsed = new URL(href);
    return SAFE_LINK_PROTOCOLS.includes(parsed.protocol);
  } catch {
    return false;
  }
}

export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderTokensToDom(el, tokens, { onOpenPrivacy = null, onOpenAccessibility = null } = {}) {
  return tokens.map((token) => {
    if (typeof token === 'string') return token;
    if (token && typeof token === 'object') {
      if (typeof token.strong === 'string') {
        return el('strong', {}, token.strong);
      }
      if (typeof token.code === 'string') {
        return el('code', {}, token.code);
      }
      if (token.link && typeof token.link.text === 'string' && isSafeTermsHref(token.link.href)) {
        const attrs = { href: token.link.href };
        if (token.link.href.startsWith('https:')) {
          attrs.target = '_blank';
          attrs.rel = 'noopener noreferrer';
        } else if (token.link.modal === 'privacy' && typeof onOpenPrivacy === 'function') {
          attrs.onClick = (e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (typeof e.button === 'number' && e.button !== 0)) {
              return;
            }
            e.preventDefault();
            onOpenPrivacy();
          };
        } else if (token.link.modal === 'accessibility' && typeof onOpenAccessibility === 'function') {
          attrs.onClick = (e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (typeof e.button === 'number' && e.button !== 0)) {
              return;
            }
            e.preventDefault();
            onOpenAccessibility();
          };
        }
        return el('a', attrs, token.link.text);
      }
    }
    return '';
  });
}

function renderTokensToHtml(tokens) {
  return tokens
    .map((token) => {
      if (typeof token === 'string') return escapeHtml(token);
      if (token && typeof token === 'object') {
        if (typeof token.strong === 'string') {
          return `<strong>${escapeHtml(token.strong)}</strong>`;
        }
        if (typeof token.code === 'string') {
          return `<code>${escapeHtml(token.code)}</code>`;
        }
        if (token.link && typeof token.link.text === 'string' && isSafeTermsHref(token.link.href)) {
          const extra = token.link.href.startsWith('https:')
            ? ' target="_blank" rel="noopener noreferrer"'
            : '';
          return `<a href="${escapeHtml(token.link.href)}"${extra}>${escapeHtml(token.link.text)}</a>`;
        }
      }
      return '';
    })
    .join('');
}

/**
 * Builds the shared Terms of Use DOM nodes safely via `el`.
 * Used by both the instant in-page Terms modal and the standalone terms.html sync guard.
 */
export function buildTermsContentNodes({
  el,
  mode = 'modal',
  headingId = 'terms-title',
  subtitleId = 'terms-subtitle',
  onOpenPrivacy = null,
  onOpenAccessibility = null
}) {
  const data = TERMS_OF_USE_CONTENT;
  const nodes = [];

  if (mode === 'page') {
    nodes.push(
      el(
        'div',
        { className: 'legal-header' },
        el('span', { className: 'eyebrow' }, data.eyebrow),
        el('h1', { id: headingId, className: 'heading-xl', style: { fontSize: 'clamp(26px, 4vw, 34px)' } }, data.title),
        el('p', { id: subtitleId, className: 'muted', style: { margin: '0', fontSize: '14.5px' } }, data.subtitle),
        el(
          'div',
          { className: 'row-wrap', style: { gap: '8px', marginTop: '4px' } },
          ...data.badges.map((b) =>
            el('span', { className: `badge ${b.tone === 'tertiary' ? 'badge-tertiary' : 'badge-neutral'}` }, b.label)
          )
        )
      ),
      el('hr', { className: 'legal-divider' })
    );
  } else {
    nodes.push(
      el(
        'div',
        { className: 'privacy-modal-badges row-wrap' },
        ...data.badges.map((b) =>
          el('span', { className: `badge ${b.tone === 'tertiary' ? 'badge-tertiary' : 'badge-neutral'}` }, b.label)
        )
      )
    );
  }

  for (const section of data.sections) {
    const sectionChildren = [el('h2', { className: 'heading-md' }, section.heading)];
    if (Array.isArray(section.paragraphs)) {
      for (const para of section.paragraphs) {
        sectionChildren.push(
          el('p', {}, ...renderTokensToDom(el, para, { onOpenPrivacy, onOpenAccessibility }))
        );
      }
    }
    nodes.push(el('section', { className: 'legal-section', id: `terms-sec-${section.id}` }, ...sectionChildren));
  }

  if (mode === 'page') {
    nodes.push(
      el('hr', { className: 'legal-divider' }),
      el(
        'div',
        { className: 'row-between', style: { flexWrap: 'wrap', gap: '12px' } },
        el(
          'div',
          { className: 'row-wrap', style: { gap: '8px' } },
          el('a', { href: './', className: 'btn btn-primary btn-sm' }, 'Return to DueToday'),
          el('a', { href: './privacy.html', className: 'btn btn-outline btn-sm' }, 'Privacy Policy'),
          el('a', { href: './accessibility.html', className: 'btn btn-outline btn-sm' }, 'Accessibility')
        ),
        el(
          'span',
          { className: 'muted', style: { fontSize: '13px' } },
          'Support: ',
          el('a', { href: `mailto:${data.contactEmail}` }, data.contactEmail)
        )
      )
    );
  }

  return nodes;
}

/**
 * Generates the exact static crawlable HTML inner content for web/terms.html
 * directly from TERMS_OF_USE_CONTENT so standalone HTML and in-page Terms never drift.
 */
export function renderTermsStaticArticleHtml() {
  const data = TERMS_OF_USE_CONTENT;
  const badgesHtml = data.badges
    .map(
      (b) =>
        `            <span class="badge ${b.tone === 'tertiary' ? 'badge-tertiary' : 'badge-neutral'}">${escapeHtml(b.label)}</span>`
    )
    .join('\n');

  const sectionsHtml = data.sections
    .map((section) => {
      const paras = (section.paragraphs || [])
        .map((para) => `          <p>${renderTokensToHtml(para)}</p>`)
        .join('\n');
      return `        <section class="legal-section" id="terms-sec-${escapeHtml(section.id)}">
          <h2 class="heading-md">${escapeHtml(section.heading)}</h2>
${paras}
        </section>`;
    })
    .join('\n\n');

  return `        <div class="legal-header">
          <span class="eyebrow">${escapeHtml(data.eyebrow)}</span>
          <h1 id="terms-title" class="heading-xl" style="font-size: clamp(26px, 4vw, 34px);">${escapeHtml(data.title)}</h1>
          <p id="terms-subtitle" class="muted" style="margin: 0; font-size: 14.5px;">${escapeHtml(data.subtitle)}</p>
          <div class="row-wrap" style="gap: 8px; margin-top: 4px;">
${badgesHtml}
          </div>
        </div>

        <hr class="legal-divider" />

${sectionsHtml}

        <hr class="legal-divider" />

        <div class="row-between" style="flex-wrap: wrap; gap: 12px;">
          <div class="row-wrap" style="gap: 8px;">
            <a href="./" class="btn btn-primary btn-sm">Return to DueToday</a>
            <a href="./privacy.html" class="btn btn-outline btn-sm">Privacy Policy</a>
            <a href="./accessibility.html" class="btn btn-outline btn-sm">Accessibility</a>
          </div>
          <span class="muted" style="font-size: 13px;">Support: <a href="mailto:${escapeHtml(data.contactEmail)}">${escapeHtml(data.contactEmail)}</a></span>
        </div>`;
}
