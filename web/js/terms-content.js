/**
 * Single source of truth for DueToday's Terms of Use.
 * Used identically by:
 *   1. Instant in-page Terms modal (web/js/terms-modal.js)
 *   2. Standalone crawlable web/terms.html (sync-checked via web/js/terms-page.js)
 *
 * All content is rendered from structured tokens (no raw innerHTML injection).
 */

export const TERMS_OF_USE_CONTENT = {
  revision: '2026-12-18-terms-v1',
  eyebrow: 'LEGAL & TERMS',
  title: 'Terms of Use',
  subtitle:
    'Plain-language Terms of Use for DueToday (duetodays.com), a free independent HKAA student academic planner with read-only Canvas sync.',
  updatedLabel: 'Updated December 18, 2026',
  badges: [
    { label: 'Updated December 18, 2026', tone: 'neutral' },
    { label: 'Independent Student Project', tone: 'tertiary' }
  ],
  contactEmail: 'duetodaysupport@gmail.com',
  sections: [
    {
      id: 'independent-free',
      heading: '1. Independent Student Project & Completely Free Planner',
      paragraphs: [
        [
          'DueToday (',
          { strong: 'duetodays.com' },
          ') is a completely free, independent academic planner built by Jeffrey, a Grade 10 student at Hong Kong Adventist Academy. DueToday is not affiliated with, endorsed by, or officially operated by Hong Kong Adventist Academy or Instructure Canvas. All web and Android planner features (Canvas deadline/grade sync, timetables, local screenshot scanner, focus timer, study notes, and the free Gemini prompt handoff) are provided free with zero ads, no paid AI packs, and no paid subscriptions.'
        ]
      ]
    },
    {
      id: 'acceptable-use',
      heading: '2. Acceptable Student Use',
      paragraphs: [
        [
          'You may use DueToday to organize your own classes, Canvas deadlines, grades, focus sessions, and personal study notes. You agree to connect only your own Canvas account and access token, and not to attempt to access another student’s data, abuse the sync proxy, or disrupt service for others.'
        ]
      ]
    },
    {
      id: 'academic-responsibility',
      heading: '3. Official Deadlines & Academic Responsibility',
      paragraphs: [
        [
          'DueToday is a convenience planner provided “as is” without warranties of uninterrupted availability. Always double-check critical exam times, assignment instructions, and official grades directly in Canvas LMS or with your teachers. DueToday only reads Canvas data and never submits coursework on your behalf.'
        ]
      ]
    },
    {
      id: 'canvas-token',
      heading: '4. Your Canvas Token & Shared Devices',
      paragraphs: [
        [
          'You are responsible for safeguarding your own Canvas Access Token. On shared or school computers, use ',
          { strong: 'Session-Only Mode' },
          ' and sign out when finished. You may revoke your token anytime in Canvas under ',
          { strong: 'Profile → Settings → Approved Integrations' },
          '.'
        ]
      ]
    },
    {
      id: 'privacy-and-changes',
      heading: '5. Privacy, Browser Storage, Accessibility & Changes',
      paragraphs: [
        [
          'You own the notes, schedule entries, and planner content you store in DueToday. See our ',
          { link: { text: 'Privacy & Security Policy', href: './privacy.html', action: 'privacy' } },
          ' for details on data storage, essential browser storage/service worker caching (with zero advertising or tracking cookies), and how to export or permanently delete your account anytime inside Account settings. You can also review our ',
          { link: { text: 'Accessibility Statement', href: './accessibility.html' } },
          '. We may update these terms as the app evolves; continued use of DueToday after updates means you accept the revised terms.'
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

export function escapeTermsHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isPlainLeftClick(e) {
  if (!e) return false;
  return (
    !e.defaultPrevented &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.shiftKey &&
    !e.altKey &&
    (typeof e.button !== 'number' || e.button === 0)
  );
}

function renderTokensToDom(el, tokens, { onOpenPrivacy = null } = {}) {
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
        }
        if (token.link.action === 'privacy' && typeof onOpenPrivacy === 'function') {
          attrs.onClick = (e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            onOpenPrivacy({ triggerEl: e.currentTarget instanceof HTMLElement ? e.currentTarget : null });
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
      if (typeof token === 'string') return escapeTermsHtml(token);
      if (token && typeof token === 'object') {
        if (typeof token.strong === 'string') {
          return `<strong>${escapeTermsHtml(token.strong)}</strong>`;
        }
        if (typeof token.code === 'string') {
          return `<code>${escapeTermsHtml(token.code)}</code>`;
        }
        if (token.link && typeof token.link.text === 'string' && isSafeTermsHref(token.link.href)) {
          const extra = token.link.href.startsWith('https:')
            ? ' target="_blank" rel="noopener noreferrer"'
            : '';
          return `<a href="${escapeTermsHtml(token.link.href)}"${extra}>${escapeTermsHtml(token.link.text)}</a>`;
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
  headingId = 'terms-of-use-title',
  subtitleId = 'terms-of-use-subtitle',
  onOpenPrivacy = null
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
          { className: 'row-wrap', style: { gap: '10px', marginTop: '4px' } },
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
        sectionChildren.push(el('p', {}, ...renderTokensToDom(el, para, { onOpenPrivacy })));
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
 * directly from TERMS_OF_USE_CONTENT so standalone SEO HTML and in-page Terms never drift.
 */
export function renderTermsStaticArticleHtml() {
  const data = TERMS_OF_USE_CONTENT;
  const badgesHtml = data.badges
    .map(
      (b) =>
        `            <span class="badge ${b.tone === 'tertiary' ? 'badge-tertiary' : 'badge-neutral'}">${escapeTermsHtml(b.label)}</span>`
    )
    .join('\n');

  const sectionsHtml = data.sections
    .map((sec) => {
      const paragraphs = (sec.paragraphs || [])
        .map((p) => `          <p>${renderTokensToHtml(p)}</p>`)
        .join('\n');
      return `        <section class="legal-section" id="terms-sec-${escapeTermsHtml(sec.id)}">\n          <h2 class="heading-md">${escapeTermsHtml(sec.heading)}</h2>\n${paragraphs}\n        </section>`;
    })
    .join('\n\n');

  return `        <div class="legal-header">
          <span class="eyebrow">${escapeTermsHtml(data.eyebrow)}</span>
          <h1 id="terms-of-use-title" class="heading-xl" style="font-size: clamp(26px, 4vw, 34px);">${escapeTermsHtml(data.title)}</h1>
          <p id="terms-of-use-subtitle" class="muted" style="margin: 0; font-size: 14.5px;">${escapeTermsHtml(data.subtitle)}</p>
          <div class="row-wrap" style="gap: 10px; margin-top: 4px;">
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
          <span class="muted" style="font-size: 13px;">Support: <a href="mailto:${escapeTermsHtml(data.contactEmail)}">${escapeTermsHtml(data.contactEmail)}</a></span>
        </div>`;
}
