/**
 * Single source of truth for the DueToday Accessibility Statement.
 *
 * Used by:
 *   1. The in-page Accessibility modal on web/index.html (web/js/accessibility-modal.js)
 *   2. The standalone web/accessibility.html page (pre-rendered static HTML + web/js/accessibility-page.js sync guard)
 *
 * Keep wording honest, plain-English, and accurate to DueToday as an independent Hong Kong
 * school student planner. Do not claim formal WCAG/ADA legal certification or guarantee zero barriers.
 */

export const ACCESSIBILITY_STATEMENT_CONTENT = {
  revision: '2026-12-19-v2',
  kicker: 'ACCESSIBILITY STATEMENT',
  title: 'Accessibility at DueToday',
  subtitle:
    'DueToday is an independent student planner built for Hong Kong Adventist Academy students. Here is what we currently support for keyboard, screen-reader, low-vision, and reduced-motion users, what limitations still exist, and how to report any barrier.',
  meta: [
    'Last updated: December 19, 2026',
    'Applies to: duetodays.com (Web / PWA) & DueToday Android App',
    'Goal: Aiming toward WCAG 2.2 Level AA where practical (not formally audited)'
  ],
  highlights: [
    {
      icon: 'check',
      title: 'Keyboard & Focus Support',
      body: 'Core flows, tabs, dialogs, and note reordering can be used by keyboard with visible focus indicators and Escape dismissal.'
    },
    {
      icon: 'shield',
      title: 'Reduced Motion & Contrast',
      body: 'Respects system Reduced Motion preferences, supports Light and Dark themes, and pairs error colors with clear text and icons.'
    },
    {
      icon: 'account',
      title: 'Honest Limitations',
      body: 'Student-built project: we aim toward WCAG 2.2 AA practices but cannot guarantee full compliance across every assistive device.'
    },
    {
      icon: 'mail',
      title: 'Report a Barrier',
      body: 'Hit something hard to read, tap, or navigate? Email duetodaysupport@gmail.com or send feedback directly to DueToday.'
    }
  ],
  sections: [
    {
      id: 'commitment',
      heading: '1. Our Accessibility Goal (Plain-Language Scope)',
      paragraphs: [
        'DueToday (duetodays.com) is an independent student project created by Jeffrey (Grade 10 at Hong Kong Adventist Academy) to help students track Canvas LMS deadlines, timetables, grades, focus sessions, and study notes.',
        'We aim to follow practical Web Content Accessibility Guidelines (WCAG) 2.2 Level AA patterns on the web and Android Accessibility / TalkBack best practices in the Android app. Because DueToday is built and maintained by a student rather than a dedicated accessibility consultancy, it has not undergone a formal third-party accessibility audit and we do not make legal compliance guarantees (such as ADA or full WCAG certification).'
      ]
    },
    {
      id: 'supported-web',
      heading: '2. Accessibility Features Supported on Web & PWA',
      bullets: [
        {
          lead: 'Landmarks & Skip Navigation:',
          text: 'Pages include a "Skip to main content" link, semantic header/navigation/main/footer landmarks, and logical heading hierarchy.'
        },
        {
          lead: 'Keyboard Navigation & Dialog Focus:',
          text: 'Interactive buttons, links, tabs, and forms are reachable by keyboard with visible focus outlines (:focus-visible). Modal dialogs trap Tab focus inside the dialog, close on Escape, and return focus to the control that opened them.'
        },
        {
          lead: 'Keyboard Alternatives to Drag & Swipe:',
          text: 'Every assignment and note action (complete, pin, edit, delete) is reachable through standard buttons without requiring swipe gestures. On the Notes tab, focused reorder handles support Arrow Up and Arrow Down keys to move notes without dragging.'
        },
        {
          lead: 'Screen Reader Labels & Live Updates:',
          text: 'Icon-only buttons include descriptive aria-label text, decorative icons are hidden from screen readers, forms associate labels and helper text with inputs, and status/error alerts use polite or assertive live regions.'
        },
        {
          lead: 'Contrast, Text Scaling & Non-Color Cues:',
          text: 'Both Light and Dark themes are designed for readable body and muted text contrast, support browser zoom and text scaling, and pair error/warning states with clear text and icons instead of color alone.'
        },
        {
          lead: 'Reduced Motion:',
          text: 'When your operating system enables Reduce Motion (prefers-reduced-motion: reduce), DueToday disables slide/wipe/stagger animations, shows the finished logo statically with at most a short fade, and keeps transitions instant or simple.'
        }
      ]
    },
    {
      id: 'supported-android',
      heading: '3. Accessibility Features Supported on Android',
      bullets: [
        {
          lead: 'TalkBack Semantics & Headings:',
          text: 'Built with Jetpack Compose and Material 3, using semantic headings, descriptive content descriptions on interactive icons, and clear labels on sign-in, Canvas setup, and account controls.'
        },
        {
          lead: 'Touch Targets & Font Scaling:',
          text: 'Interactive buttons and controls target at least 48dp touch areas, and typography uses scalable sp units so system font size settings are respected.'
        },
        {
          lead: 'Reduced Motion & Themes:',
          text: 'Follows Android system Light/Dark themes and honors Android animator duration scale settings to minimize motion when requested.'
        }
      ]
    },
    {
      id: 'limitations',
      heading: '4. Known Limitations',
      paragraphs: [
        'We prefer to be transparent about areas that may still have rough edges or rely on external tools:'
      ],
      bullets: [
        {
          lead: 'Timetable Screenshot Scanning:',
          text: 'Browser-side OCR works best on crisp, high-contrast timetable screenshots and may misread stylized or low-resolution images. Every user can paste plain schedule text or add classes manually instead.'
        },
        {
          lead: 'Third-Party Pages & Sign-In Flows:',
          text: 'Google Sign-In popups, Instructure Canvas pages (hkaa.instructure.com), and Android system APK install prompts are controlled by their respective providers and operating systems.'
        },
        {
          lead: 'Decorative Glass Surfaces & Dense Views:',
          text: 'Some visual polish effects (such as liquid-glass reflections or compact timetable grids) may behave differently across browsers, older mobile WebViews, or very high zoom levels (above 200%).'
        },
        {
          lead: 'Ongoing Assistive-Technology Testing:',
          text: 'Changes are checked with keyboard navigation, semantic DOM inspection, and automated builds, but have not been exhaustively tested across every combination of NVDA, JAWS, VoiceOver, and TalkBack.'
        }
      ]
    },
    {
      id: 'feedback',
      heading: '5. How to Report an Accessibility Problem',
      paragraphs: [
        'If you run into any screen, form, color contrast issue, keyboard trap, or screen-reader label that makes DueToday difficult to use, please let us know so we can fix it:'
      ],
      bullets: [
        {
          lead: 'Email:',
          text: 'Send a message to duetodaysupport@gmail.com with the subject "DueToday Accessibility Feedback".'
        },
        {
          lead: 'In-App Feedback:',
          text: 'Open Send feedback directly to DueToday from the landing page footer or Account tab and choose "Accessibility Issue".'
        },
        {
          lead: 'Helpful details to include:',
          text: 'The page or tab name, your device/browser (or Android version), any assistive technology you use, and what blocked you. Because DueToday is maintained by a high-school student, replies may take a few school days, and we prioritize fixing real usability barriers.'
        }
      ]
    }
  ],
  contactEmail: 'duetodaysupport@gmail.com',
  contactNote:
    'Related pages: read our Privacy & Security Policy or Terms of Use, or email duetodaysupport@gmail.com anytime.'
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Renders the Accessibility Statement as live DOM nodes using DueToday's `el` and `icon` helpers.
 * Works identically for both the in-page modal and the standalone accessibility.html page.
 */
export function buildAccessibilityContentNodes({
  el,
  icon,
  mode = 'page',
  headingId = 'accessibility-title',
  subtitleId = 'accessibility-subtitle',
  onOpenPrivacy = null,
  onOpenTerms = null,
  onOpenFeedback = null
}) {
  const c = ACCESSIBILITY_STATEMENT_CONTENT;
  const nodes = [];

  if (mode === 'page') {
    nodes.push(
      el(
        'header',
        { className: 'privacy-doc-hero' },
        el('span', { className: 'eyebrow' }, c.kicker),
        el('h1', { id: headingId, className: 'privacy-doc-title' }, c.title),
        el('p', { id: subtitleId, className: 'privacy-doc-subtitle' }, c.subtitle),
        el(
          'div',
          { className: 'privacy-doc-meta' },
          ...c.meta.map((item) => el('span', { className: 'badge badge-neutral' }, item))
        )
      )
    );
  } else {
    nodes.push(
      el(
        'div',
        { className: 'privacy-modal-intro' },
        el('p', { id: subtitleId, className: 'privacy-doc-subtitle' }, c.subtitle),
        el(
          'div',
          { className: 'privacy-doc-meta' },
          ...c.meta.map((item) => el('span', { className: 'badge badge-neutral' }, item))
        )
      )
    );
  }

  nodes.push(
    el(
      'section',
      { className: 'privacy-highlight-grid', 'aria-label': 'Key accessibility highlights' },
      ...c.highlights.map((h) =>
        el(
          'div',
          { className: 'privacy-highlight-card' },
          el('span', { className: 'hero-trust-icon', 'aria-hidden': 'true' }, icon(h.icon, 16)),
          el(
            'div',
            { className: 'stack-sm', style: { gap: '3px' } },
            el('strong', { className: 'privacy-highlight-title' }, h.title),
            el('p', { className: 'privacy-highlight-body' }, h.body)
          )
        )
      )
    )
  );

  for (const sec of c.sections) {
    const children = [el('h2', { className: 'privacy-section-heading' }, sec.heading)];
    if (Array.isArray(sec.paragraphs)) {
      for (const p of sec.paragraphs) {
        children.push(el('p', { className: 'privacy-paragraph' }, p));
      }
    }
    if (Array.isArray(sec.bullets)) {
      children.push(
        el(
          'ul',
          { className: 'privacy-bullet-list' },
          ...sec.bullets.map((b) =>
            el('li', {}, el('strong', {}, `${b.lead} `), b.text)
          )
        )
      );
    }
    nodes.push(el('section', { id: `a11y-${sec.id}`, className: 'privacy-section' }, ...children));
  }

  const actions = [
    el(
      'a',
      {
        href: `mailto:${c.contactEmail}?subject=DueToday%20Accessibility%20Feedback`,
        className: 'btn btn-tonal btn-sm'
      },
      icon('mail', 15),
      c.contactEmail
    )
  ];
  if (typeof onOpenFeedback === 'function') {
    actions.push(
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-outline btn-sm',
          onClick: () => onOpenFeedback({ category: 'accessibility' })
        },
        icon('chat', 15),
        'Open Accessibility Feedback Form'
      )
    );
  }
  if (typeof onOpenPrivacy === 'function') {
    actions.push(
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-outline btn-sm',
          onClick: onOpenPrivacy
        },
        'Read Privacy Policy'
      )
    );
  } else {
    actions.push(el('a', { href: './privacy.html', className: 'btn btn-outline btn-sm' }, 'Read Privacy Policy'));
  }
  if (typeof onOpenTerms === 'function') {
    actions.push(
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-outline btn-sm',
          onClick: onOpenTerms
        },
        'Read Terms of Use'
      )
    );
  } else {
    actions.push(el('a', { href: './terms.html', className: 'btn btn-outline btn-sm' }, 'Read Terms of Use'));
  }

  nodes.push(
    el(
      'section',
      { className: 'privacy-contact-card', 'aria-label': 'Accessibility contact and related links' },
      el('strong', { style: { fontSize: '14.5px' } }, 'Need help or found a barrier?'),
      el('p', { className: 'privacy-paragraph', style: { margin: '0' } }, c.contactNote),
      el('div', { className: 'row-wrap', style: { gap: '8px', marginTop: '4px' } }, ...actions)
    )
  );

  return nodes;
}

/**
 * Generates clean, static HTML for web/accessibility.html so search engines and no-JS
 * visitors receive the exact same Accessibility Statement immediately.
 */
export function renderAccessibilityStaticArticleHtml() {
  const c = ACCESSIBILITY_STATEMENT_CONTENT;
  const metaHtml = c.meta
    .map((item) => `<span class="badge badge-neutral">${escapeHtml(item)}</span>`)
    .join('\n          ');

  const highlightsHtml = c.highlights
    .map(
      (h) => `<div class="privacy-highlight-card">
          <div class="stack-sm" style="gap:3px">
            <strong class="privacy-highlight-title">${escapeHtml(h.title)}</strong>
            <p class="privacy-highlight-body">${escapeHtml(h.body)}</p>
          </div>
        </div>`
    )
    .join('\n        ');

  const sectionsHtml = c.sections
    .map((sec) => {
      const parts = [`<h2 class="privacy-section-heading">${escapeHtml(sec.heading)}</h2>`];
      if (Array.isArray(sec.paragraphs)) {
        for (const p of sec.paragraphs) {
          parts.push(`<p class="privacy-paragraph">${escapeHtml(p)}</p>`);
        }
      }
      if (Array.isArray(sec.bullets)) {
        const items = sec.bullets
          .map((b) => `<li><strong>${escapeHtml(b.lead)}</strong> ${escapeHtml(b.text)}</li>`)
          .join('\n            ');
        parts.push(`<ul class="privacy-bullet-list">\n            ${items}\n          </ul>`);
      }
      return `<section id="a11y-${escapeHtml(sec.id)}" class="privacy-section">\n          ${parts.join('\n          ')}\n        </section>`;
    })
    .join('\n\n        ');

  return `<header class="privacy-doc-hero">
          <span class="eyebrow">${escapeHtml(c.kicker)}</span>
          <h1 id="accessibility-title" class="privacy-doc-title">${escapeHtml(c.title)}</h1>
          <p id="accessibility-subtitle" class="privacy-doc-subtitle">${escapeHtml(c.subtitle)}</p>
          <div class="privacy-doc-meta">
            ${metaHtml}
          </div>
        </header>

        <section class="privacy-highlight-grid" aria-label="Key accessibility highlights">
          ${highlightsHtml}
        </section>

        ${sectionsHtml}

        <section class="privacy-contact-card" aria-label="Accessibility contact and related links">
          <strong style="font-size:14.5px">Need help or found a barrier?</strong>
          <p class="privacy-paragraph" style="margin:0">${escapeHtml(c.contactNote)}</p>
          <div class="row-wrap" style="gap:8px;margin-top:4px">
            <a href="mailto:${escapeHtml(c.contactEmail)}?subject=DueToday%20Accessibility%20Feedback" class="btn btn-tonal btn-sm">${escapeHtml(c.contactEmail)}</a>
            <a href="./privacy.html" class="btn btn-outline btn-sm">Read Privacy Policy</a>
            <a href="./terms.html" class="btn btn-outline btn-sm">Read Terms of Use</a>
          </div>
        </section>`;
}
