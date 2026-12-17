/**
 * Single source of truth for DueToday's Privacy & Security Policy and
 * student-friendly "How DueToday protects your data" summary.
 *
 * Used directly by:
 * - web/js/privacy-modal.js (instant in-page Privacy dialog inside duetodays.com)
 * - web/privacy.html (pre-rendered static HTML for crawlers/direct visits + sync guard via privacy-page.js)
 *
 * All inline rich text uses structured tokens rendered via textContent / strict escaping (no raw HTML strings).
 */

export const PRIVACY_POLICY_CONTENT = {
  revision: '2026-12-17-v4',
  eyebrow: 'PRIVACY & SECURITY',
  title: 'Privacy & Security Policy',
  subtitle:
    'Plain-language summary first, followed by the full policy verified against DueToday’s code.',
  updatedDate: 'Updated December 17, 2026',
  contactEmail: 'b4gu3ttehkhyd@gmail.com',
  badges: [
    { label: 'Updated December 17, 2026', tone: 'neutral' },
    { label: 'Zero Ads / Device-Only Canvas Tokens', tone: 'tertiary' },
    { label: 'Self-Serve Export & Delete', tone: 'neutral' }
  ],
  summary: {
    heading: 'How DueToday protects your data',
    intro:
      'DueToday is built for HKAA students to organize deadlines, grades, classes, and study notes without giving up control of their accounts. Here is how your data is protected in plain language:',
    items: [
      {
        icon: 'lock',
        title: 'Your workspace is isolated to your account',
        body: [
          'Every student’s planner data is stored under their own authenticated Firebase user ID and guarded by Cloud Firestore Security Rules so other students cannot read or change your workspace.'
        ]
      },
      {
        icon: 'shield',
        title: 'Canvas sync is strictly read-only',
        body: [
          'DueToday only makes read-only (',
          { code: 'GET' },
          ') requests to approved student Canvas endpoints. It cannot submit assignments, edit grades, change settings, or message teachers through Canvas sync.'
        ]
      },
      {
        icon: 'lock',
        title: 'Canvas Access Tokens stay on your device',
        body: [
          'Your Canvas Access Token is ',
          { strong: 'never stored in Cloud Firestore' },
          ' (enforced in both client code and Firestore Security Rules). On Android it is encrypted with Android Keystore (AES-256-GCM). On the web it stays in your browser storage and is wiped when you sign out. During web sync, the token travels in the request header through a stateless read-only sync proxy to reach Canvas — the proxy code does not log or store it. Because the token stays on your device, locking your device and signing out on shared computers still matters.'
        ]
      },
      {
        icon: 'screen',
        title: 'Session-Only Mode for shared or school computers',
        body: [
          'On a shared computer, open ',
          { strong: 'Account → Canvas Auto-Sync → Connect Canvas' },
          ' (or ',
          { strong: 'Manage Canvas' },
          '), choose ',
          { strong: 'Canvas Access Token (Full + Grades)' },
          ', and check ',
          { strong: '“Shared / school computer (forget token when tab closes)”' },
          '. Your token is kept only in ',
          { code: 'sessionStorage' },
          ' and clears automatically when the tab closes.'
        ]
      },
      {
        icon: 'today',
        title: 'No-token Calendar Feed (.ics) option',
        body: [
          'Prefer not to create a Canvas Access Token? Connect with your Canvas ',
          { strong: 'Calendar Feed (.ics) URL' },
          ' or import a local ',
          { code: '.ics' },
          ' file (parsed locally in your browser). Limits: ',
          { code: '.ics' },
          ' feeds only include calendar deadlines and course names — not live grades, submission statuses, teacher comments, or course announcements. Treat a Canvas ',
          { code: '.ics' },
          ' URL like a private link and do not share it publicly.'
        ]
      },
      {
        icon: 'file',
        title: 'What DueToday stores — and zero ads',
        body: [
          'DueToday stores only what is needed to run your planner across devices: sign-in identity (display name, email, Firebase user ID), preferences, synced Canvas courses/assignments/grades/announcements, weekly timetable sessions, personal notes, non-secret Canvas sync metadata (plus your ',
          { code: '.ics' },
          ' feed URL if you connect a live feed), and basic online/offline presence status. DueToday has ',
          { strong: 'zero ads' },
          ' and never sells, rents, or shares student data for advertising or marketing.'
        ]
      },
      {
        icon: 'trash',
        title: 'Your controls: disconnect, revoke, export, or delete',
        body: [
          'Disconnect Canvas anytime in ',
          { strong: 'Account → Canvas Auto-Sync → Manage Canvas → Disconnect' },
          ' (stops syncing and removes your saved token/connection metadata, while keeping already-synced coursework until you delete it). Revoke the “DueToday” token anytime in Canvas under ',
          { strong: 'Account/Profile → Settings → Approved Integrations' },
          '. Use ',
          { strong: 'Account → Your Data & Privacy' },
          ' to ',
          { strong: 'Export My Data (JSON)' },
          ' or ',
          { strong: 'Delete My Data & Account' },
          '.'
        ]
      }
    ],
    honestNote: {
      title: 'Honest security note',
      body: [
        'No online app or cloud service can promise that a leak, device compromise, or unauthorized access can never happen. DueToday lowers risk through per-student isolation, read-only Canvas sync, device-only tokens, and self-serve deletion. Please protect your login, lock your personal devices, use Session-Only Mode on shared computers, and revoke your Canvas token if a device is ever lost.'
      ]
    }
  },
  sections: [
    {
      id: 'who-operates',
      heading: '1. Who Operates DueToday',
      paragraphs: [
        [
          'DueToday (',
          { strong: 'duetodays.com' },
          ') is an independent student project created by Jeffrey, a Grade 10 student at Hong Kong Adventist Academy, to help students organize Canvas assignments, live grades, exam countdowns, timetables, and study notes. DueToday is not an official Hong Kong Adventist Academy, Instructure, or Canvas LMS service.'
        ]
      ]
    },
    {
      id: 'data-stored',
      heading: '2. Sign-In, What Data We Store & Per-Student Isolation',
      paragraphs: [
        [
          'Sign-in is handled through ',
          { strong: 'Firebase Authentication' },
          ' supporting Google Sign-In, Email & Password, and One-Time Email Sign-In Links. DueToday never sees or stores your Google password, and Firebase Authentication handles email/password credentials (DueToday never stores your password in Cloud Firestore or browser storage).'
        ],
        [
          'When you use DueToday, your cloud workspace stores only the data needed to run your planner across devices: your account display name, email, and Firebase user ID; reminder and display preferences; synced Canvas courses, assignments, live grades, teacher comments, and course announcements; weekly class timetable sessions; personal study notes and reminders; non-secret Canvas integration metadata (such as your school Canvas host, sync mode, last sync timestamp, and your ',
          { code: '.ics' },
          ' feed URL if you connect a live Calendar Feed); and basic online/offline presence status.'
        ],
        [
          'Every student’s workspace under ',
          { code: 'users/{userId}' },
          ' is isolated under their own authenticated Firebase user ID and enforced by server-side Cloud Firestore Security Rules so other students cannot read or modify your workspace.'
        ]
      ]
    },
    {
      id: 'canvas-tokens',
      heading: '3. Canvas LMS Token Protection, Session-Only Mode & No-Token .ics Option',
      paragraphs: [
        [
          'Canvas Access Tokens are kept strictly on your own device and are ',
          { strong: 'never stored in Cloud Firestore' },
          ' — enforced both in client code and in Cloud Firestore Security Rules. On Android, tokens are encrypted using hardware-backed Android Keystore (AES-256-GCM). On the web, tokens stay in browser storage (',
          { code: 'localStorage' },
          ' by default), and signing out immediately wipes saved tokens and cached coursework from browser storage.'
        ],
        [
          { strong: 'Session-Only Mode (shared or school computers): ' },
          'Open ',
          { strong: 'Account → Canvas Auto-Sync → Connect Canvas' },
          ' (or ',
          { strong: 'Manage Canvas' },
          '), select ',
          { strong: 'Canvas Access Token (Full + Grades)' },
          ', and check ',
          { strong: '“Shared / school computer (forget token when tab closes)”' },
          '. The token is stored only in ',
          { code: 'sessionStorage' },
          ' and clears automatically when the browser tab closes.'
        ],
        [
          { strong: 'No-Token Calendar Feed (.ics) option: ' },
          'Students who prefer not to generate a Canvas Access Token can connect using a read-only Canvas ',
          { code: '.ics' },
          ' Calendar Feed URL or import a local ',
          { code: '.ics' },
          ' file (parsed locally in your browser with no server required). Calendar feeds only include scheduled deadlines/events and course names — they do not include live course grades, submission statuses, teacher comments, or announcements. Because a Canvas ',
          { code: '.ics' },
          ' URL contains a private calendar identifier, treat it like a private link and do not share it publicly. Connecting a live ',
          { code: '.ics' },
          ' URL stores that URL in your private Firestore integration record so syncing works across sessions; importing a local ',
          { code: '.ics' },
          ' file does not store any feed URL.'
        ]
      ]
    },
    {
      id: 'sync-proxy-local',
      heading: '4. Read-Only Sync Proxy, Timetable Scanner, Gemini Helper & Offline Cache',
      paragraphs: [
        [
          'Browser Canvas sync traffic passes through a stateless Cloudflare Worker proxy that accepts ',
          { strong: 'read-only (GET)' },
          ' requests only (rejecting write methods with HTTP 405), restricts paths to an explicit allowlist of student Canvas endpoints and approved school Canvas hosts (',
          { code: 'hkaa.instructure.com' },
          ' by default), cryptographically verifies your Firebase sign-in token, blocks cross-domain redirects so authorization headers cannot leak, disables response caching, and does not log or store Canvas tokens in Worker code. During web sync, your token passes through this proxy in the request ',
          { code: 'Authorization' },
          ' header solely to forward the request to Canvas.'
        ],
        [
          'The free timetable screenshot scanner runs locally on your device so your schedule image never leaves your browser or phone. In the ',
          { strong: 'Gemini' },
          ' study helper, you can draft or copy a study prompt (optionally including a snapshot of your coursework only if you check that box) and open ',
          { code: 'gemini.google.com' },
          ' in your own browser under your own Google account — DueToday is completely free, has no paid AI subscriptions, and does not send those prompts to a DueToday AI backend. Any saved chat history stored in your private ',
          { code: 'gemini_chats' },
          ' collection from earlier versions stays isolated under your user ID and is removed when you delete your account. To keep your timetable and assignments viewable on weak school Wi-Fi, the web app caches the app shell and your latest synced coursework locally in your browser; signing out removes that local cache.'
        ]
      ]
    },
    {
      id: 'your-controls',
      heading: '5. Your Controls: Disconnect Canvas, Export Data & Delete Your Account',
      paragraphs: [['You stay in control of your connection and data at all times:']],
      bullets: [
        [
          { strong: 'Disconnect Canvas in DueToday: ' },
          'Open ',
          { strong: 'Account → Canvas Auto-Sync → Manage Canvas → Disconnect' },
          '. This stops automatic Canvas syncing, removes your saved Canvas token or ',
          { code: '.ics' },
          ' URL and local Canvas cache from your browser, and deletes your ',
          { code: 'integrations/canvas' },
          ' connection record in Cloud Firestore. Disconnecting stops future syncs, ',
          { strong: 'but does not automatically delete' },
          ' courses, assignments, grades, or announcements that were already synced into your cloud workspace — use Delete My Data & Account below if you want already-synced data removed too.'
        ],
        [
          { strong: 'Revoke Canvas access immediately: ' },
          'Delete the “DueToday” token anytime inside Canvas under ',
          { strong: 'Account/Profile → Settings → Approved Integrations' },
          '.'
        ],
        [
          { strong: 'Export your data: ' },
          'Open ',
          { strong: 'Account → Your Data & Privacy → Export My Data (JSON)' },
          ' to download a copy of your account info, preferences, courses, class timetable, synced assignments, announcements, and personal notes. Canvas access tokens are intentionally excluded from exports.'
        ],
        [
          { strong: 'Delete your data & account: ' },
          'Open ',
          { strong: 'Account → Your Data & Privacy → Delete My Data & Account' },
          ' to permanently delete your Firestore workspace collections (courses, class sessions, assignments, announcements, personal notes, saved Gemini chat history, Canvas connection metadata, user profile, online presence record, plus any legacy AI records from retired older versions if present), wipe local browser tokens/caches/IndexedDB, and delete your Firebase Authentication account. If Firebase requires a recent login before deleting the credential, DueToday will prompt you to sign in once and complete removal.'
        ]
      ]
    },
    {
      id: 'sharing-limits',
      heading: '6. Cookies, Browser Storage, Sharing & Honest Security Limits',
      paragraphs: [
        [
          'DueToday displays zero ads, runs no third-party advertising trackers or marketing analytics, and never sells, rents, or shares student data with advertisers or data brokers. Because DueToday does not use advertising or cross-site tracking cookies, you will not see a tracking-cookie banner.'
        ],
        [
          'DueToday uses strictly essential browser storage and a Service Worker solely to run the app: ',
          { code: 'localStorage' },
          ' / ',
          { code: 'sessionStorage' },
          ' for your theme, local preferences, and device-only Canvas token; ',
          { code: 'IndexedDB' },
          ' for Firebase Authentication sessions and offline Firestore cache; and a ',
          { code: 'Service Worker' },
          ' cache so the app shell loads on weak school Wi-Fi. Firebase App Check (reCAPTCHA Enterprise on web) may set strictly security-related anti-abuse tokens when verifying requests. Signing out clears saved Canvas tokens and cached coursework from browser storage.'
        ],
        [
          'Your workspace data is retained while your account remains active or until you delete it using the self-serve deletion control. While DueToday applies per-student Firestore isolation, read-only Canvas sync, and device-only token storage, no cloud-connected app can guarantee zero risk of bugs, device loss, or unauthorized access. Students should use strong Google/email account security, lock personal devices, enable Session-Only Mode on shared computers, and revoke Canvas tokens in Canvas if a device is lost or compromised.'
        ]
      ]
    },
    {
      id: 'contact',
      heading: '7. Contact & School IT Inquiries',
      paragraphs: [
        [
          'For school IT review, privacy questions, or manual assistance with data deletion, contact Jeffrey at ',
          { link: { text: 'b4gu3ttehkhyd@gmail.com', href: 'mailto:b4gu3ttehkhyd@gmail.com' } },
          '.'
        ]
      ]
    }
  ]
};

const SAFE_LINK_PROTOCOLS = ['https:', 'mailto:'];

function isSafePolicyHref(href) {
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
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderTokensToDom(el, tokens) {
  return tokens.map((token) => {
    if (typeof token === 'string') return token;
    if (token && typeof token === 'object') {
      if (typeof token.strong === 'string') {
        return el('strong', {}, token.strong);
      }
      if (typeof token.code === 'string') {
        return el('code', {}, token.code);
      }
      if (token.link && typeof token.link.text === 'string' && isSafePolicyHref(token.link.href)) {
        const attrs = { href: token.link.href };
        if (token.link.href.startsWith('https:')) {
          attrs.target = '_blank';
          attrs.rel = 'noopener noreferrer';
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
        if (token.link && typeof token.link.text === 'string' && isSafePolicyHref(token.link.href)) {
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
 * Builds the shared Privacy summary + full policy DOM nodes safely via `el` and `icon`.
 * Used by both the instant in-page Privacy modal and the standalone privacy.html sync guard.
 */
export function buildPrivacyContentNodes({
  el,
  icon = null,
  mode = 'modal',
  headingId = 'privacy-policy-title',
  subtitleId = 'privacy-policy-subtitle'
}) {
  const data = PRIVACY_POLICY_CONTENT;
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

  // Plain-language "How DueToday protects your data" summary
  const summaryList = el(
    'div',
    { className: 'privacy-summary-list' },
    ...data.summary.items.map((item) =>
      el(
        'div',
        { className: 'privacy-summary-item' },
        icon
          ? el('div', { className: 'privacy-summary-icon', 'aria-hidden': 'true' }, icon(item.icon || 'shield', 17))
          : null,
        el(
          'div',
          { className: 'privacy-summary-copy' },
          el('h3', { className: 'privacy-summary-item-title' }, item.title),
          el('p', { className: 'privacy-summary-item-body' }, ...renderTokensToDom(el, item.body))
        )
      )
    )
  );

  const honestNoteBox = el(
    'div',
    { className: 'privacy-honest-note' },
    el('strong', { className: 'privacy-honest-note-title' }, data.summary.honestNote.title),
    el('p', { className: 'privacy-honest-note-body' }, ...renderTokensToDom(el, data.summary.honestNote.body))
  );

  nodes.push(
    el(
      'section',
      { className: 'privacy-summary-card', 'aria-labelledby': 'privacy-summary-heading' },
      el('h2', { id: 'privacy-summary-heading', className: 'heading-md privacy-summary-heading' }, data.summary.heading),
      el('p', { className: 'privacy-summary-intro' }, data.summary.intro),
      summaryList,
      honestNoteBox
    ),
    el('hr', { className: 'legal-divider' })
  );

  // Full policy sections
  for (const section of data.sections) {
    const sectionChildren = [el('h2', { className: 'heading-md' }, section.heading)];
    if (Array.isArray(section.paragraphs)) {
      for (const para of section.paragraphs) {
        sectionChildren.push(el('p', {}, ...renderTokensToDom(el, para)));
      }
    }
    if (Array.isArray(section.bullets) && section.bullets.length) {
      sectionChildren.push(
        el(
          'ul',
          { className: 'legal-list' },
          ...section.bullets.map((bullet) => el('li', {}, ...renderTokensToDom(el, bullet)))
        )
      );
    }
    nodes.push(el('section', { className: 'legal-section', id: `privacy-sec-${section.id}` }, ...sectionChildren));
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
          el('a', { href: './terms.html', className: 'btn btn-outline btn-sm' }, 'Read Terms of Use'),
          el('a', { href: './accessibility.html', className: 'btn btn-outline btn-sm' }, 'Accessibility')
        ),
        el(
          'span',
          { className: 'muted', style: { fontSize: '13px' } },
          'Questions? ',
          el('a', { href: `mailto:${data.contactEmail}` }, data.contactEmail)
        )
      )
    );
  }

  return nodes;
}

/**
 * Generates the exact static crawlable HTML inner content for web/privacy.html
 * directly from PRIVACY_POLICY_CONTENT so standalone SEO HTML and in-page Privacy never drift.
 */
export function renderPrivacyStaticArticleHtml() {
  const data = PRIVACY_POLICY_CONTENT;
  const badgesHtml = data.badges
    .map(
      (b) =>
        `            <span class="badge ${b.tone === 'tertiary' ? 'badge-tertiary' : 'badge-neutral'}">${escapeHtml(b.label)}</span>`
    )
    .join('\n');

  const summaryItemsHtml = data.summary.items
    .map(
      (item) => `          <div class="privacy-summary-item">
            <div class="privacy-summary-copy">
              <h3 class="privacy-summary-item-title">${escapeHtml(item.title)}</h3>
              <p class="privacy-summary-item-body">${renderTokensToHtml(item.body)}</p>
            </div>
          </div>`
    )
    .join('\n');

  const sectionsHtml = data.sections
    .map((section) => {
      const paras = (section.paragraphs || [])
        .map((para) => `          <p>${renderTokensToHtml(para)}</p>`)
        .join('\n');
      const bullets =
        Array.isArray(section.bullets) && section.bullets.length
          ? `\n          <ul class="legal-list">\n${section.bullets
              .map((b) => `            <li>${renderTokensToHtml(b)}</li>`)
              .join('\n')}\n          </ul>`
          : '';
      return `        <section class="legal-section" id="privacy-sec-${escapeHtml(section.id)}">
          <h2 class="heading-md">${escapeHtml(section.heading)}</h2>
${paras}${bullets}
        </section>`;
    })
    .join('\n\n');

  return `        <div class="legal-header">
          <span class="eyebrow">${escapeHtml(data.eyebrow)}</span>
          <h1 id="privacy-policy-title" class="heading-xl" style="font-size: clamp(26px, 4vw, 34px);">${escapeHtml(data.title)}</h1>
          <p id="privacy-policy-subtitle" class="muted" style="margin: 0; font-size: 14.5px;">${escapeHtml(data.subtitle)}</p>
          <div class="row-wrap" style="gap: 8px; margin-top: 4px;">
${badgesHtml}
          </div>
        </div>

        <hr class="legal-divider" />

        <section class="privacy-summary-card" aria-labelledby="privacy-summary-heading">
          <h2 id="privacy-summary-heading" class="heading-md privacy-summary-heading">${escapeHtml(data.summary.heading)}</h2>
          <p class="privacy-summary-intro">${escapeHtml(data.summary.intro)}</p>
          <div class="privacy-summary-list">
${summaryItemsHtml}
          </div>
          <div class="privacy-honest-note">
            <strong class="privacy-honest-note-title">${escapeHtml(data.summary.honestNote.title)}</strong>
            <p class="privacy-honest-note-body">${renderTokensToHtml(data.summary.honestNote.body)}</p>
          </div>
        </section>

        <hr class="legal-divider" />

${sectionsHtml}

        <hr class="legal-divider" />

        <div class="row-between" style="flex-wrap: wrap; gap: 12px;">
          <div class="row-wrap" style="gap: 8px;">
            <a href="./" class="btn btn-primary btn-sm">Return to DueToday</a>
            <a href="./terms.html" class="btn btn-outline btn-sm">Read Terms of Use</a>
            <a href="./accessibility.html" class="btn btn-outline btn-sm">Accessibility</a>
          </div>
          <span class="muted" style="font-size: 13px;">Questions? <a href="mailto:${escapeHtml(data.contactEmail)}">${escapeHtml(data.contactEmail)}</a></span>
        </div>`;
}
