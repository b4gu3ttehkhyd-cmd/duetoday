import { el, icon } from './dom.js?v=87';
import { formatFileSize } from './formatters.js?v=34';
import { markScrollReveal } from './scroll-reveal.js?v=2';
import { handlePrivacyLinkClick } from './privacy-modal.js?v=5';
import { handleTermsLinkClick } from './terms-modal.js?v=3';
import { handleAccessibilityLinkClick } from './accessibility-modal.js?v=5';
import { buildPrivacyContentNodes } from './privacy-content.js?v=4';
import { buildTermsContentNodes } from './terms-content.js?v=2';
import { buildAccessibilityContentNodes } from './accessibility-content.js?v=2';
import { playPageSwarmTransition } from './swarm-intro.js?v=9';
import { attachMobileLandingDeck } from './mobile-landing-deck.js?v=1';

const SUPPORT_EMAIL = 'duetodaysupport@gmail.com';
let activeLandingPage = null;
let detachTopbarScrollAutoHide = null;
let detachMobileLandingDeck = null;

const LANDING_NAV_ITEMS = [
  {
    id: 'features',
    label: 'Features',
    href: '#features',
    defaultPageId: 'features-overview',
    options: [
      {
        pageId: 'features-overview',
        label: 'Core Features',
        desc: 'Courses, deadlines, grades & timetable',
        iconName: 'sparkle'
      },
      {
        pageId: 'features-showcase',
        label: 'Sync & Scan Showcase',
        desc: 'Read-only Canvas sync & timetable scan',
        iconName: 'scan'
      },
      {
        pageId: 'features-workflow',
        label: 'Daily Workflow',
        desc: 'Three-step setup from Canvas to calm',
        iconName: 'today'
      }
    ]
  },
  {
    id: 'canvas-setup',
    label: 'Canvas Setup',
    href: '#canvas-setup',
    defaultPageId: 'canvas-walkthrough',
    options: [
      {
        pageId: 'canvas-walkthrough',
        label: '4-Step Walkthrough',
        desc: 'Connect hkaa.instructure.com step by step',
        iconName: 'refresh'
      },
      {
        pageId: 'canvas-token-guide',
        label: 'Access Token Guide',
        desc: 'Create, name & revoke your Canvas token',
        iconName: 'lock'
      },
      {
        pageId: 'canvas-shared-devices',
        label: 'Shared Computers',
        desc: 'Session-Only Mode for school labs & libraries',
        iconName: 'screen'
      }
    ]
  },
  {
    id: 'platforms',
    label: 'Platforms',
    href: '#get-app',
    defaultPageId: 'platforms-all',
    options: [
      {
        pageId: 'platforms-android',
        label: 'Android App (APK)',
        desc: 'Direct APK with home screen widgets',
        iconName: 'android'
      },
      {
        pageId: 'platforms-iphone',
        label: 'iPhone & iPad (PWA)',
        desc: 'Add to Home Screen directly from Safari',
        iconName: 'apple'
      },
      {
        pageId: 'platforms-web',
        label: 'Web Workspace',
        desc: 'Full planner in any laptop or school browser',
        iconName: 'globe'
      }
    ]
  },
  {
    id: 'faq',
    label: 'FAQ',
    href: '#faq',
    defaultPageId: 'faq-questions',
    options: [
      {
        pageId: 'faq-questions',
        label: 'Common Questions',
        desc: 'Tokens, grades, Chromebooks & installs',
        iconName: 'chat'
      },
      {
        pageId: 'faq-updates',
        label: 'Recent Updates',
        desc: 'Latest improvements & HKAA student notes',
        iconName: 'history'
      },
      {
        pageId: 'faq-support',
        label: 'Help & Feedback',
        desc: 'Troubleshooting checks & direct support',
        iconName: 'mail'
      }
    ]
  },
  {
    id: 'privacy',
    label: 'Privacy',
    href: '#privacy',
    defaultPageId: 'privacy-policy',
    options: [
      {
        pageId: 'privacy-policy',
        label: 'Privacy Policy',
        desc: 'Full policy on data handling & security',
        iconName: 'shield'
      },
      {
        pageId: 'privacy-data-control',
        label: 'Data & Device Storage',
        desc: 'What stays on-device vs. synced privately',
        iconName: 'lock'
      },
      {
        pageId: 'privacy-account-deletion',
        label: 'Delete Anytime',
        desc: 'Erase your workspace & revoke Canvas access',
        iconName: 'trash'
      }
    ]
  },
  {
    id: 'terms',
    label: 'Terms',
    href: '#terms',
    defaultPageId: 'terms-of-use',
    options: [
      {
        pageId: 'terms-of-use',
        label: 'Terms of Use',
        desc: 'Service terms & account responsibilities',
        iconName: 'file'
      },
      {
        pageId: 'terms-accessibility',
        label: 'Accessibility',
        desc: 'Keyboard, reduced motion & visual support',
        iconName: 'check'
      },
      {
        pageId: 'terms-acceptable-use',
        label: 'Read-Only & School Use',
        desc: 'HKAA eligibility & read-only Canvas scope',
        iconName: 'bookmark'
      }
    ]
  }
];

const LANDING_PAGE_ALIASES = {
  features: 'features-overview',
  showcase: 'features-showcase',
  workflow: 'features-workflow',
  'canvas-setup': 'canvas-walkthrough',
  platforms: 'platforms-all',
  faq: 'faq-questions',
  updates: 'faq-updates',
  privacy: 'privacy-policy',
  terms: 'terms-of-use',
  accessibility: 'terms-accessibility'
};

const VALID_LANDING_PAGES = new Set([
  'features-overview',
  'features-showcase',
  'features-workflow',
  'canvas-walkthrough',
  'canvas-token-guide',
  'canvas-shared-devices',
  'platforms-all',
  'platforms-android',
  'platforms-iphone',
  'platforms-web',
  'faq-questions',
  'faq-updates',
  'faq-support',
  'privacy-policy',
  'privacy-data-control',
  'privacy-account-deletion',
  'terms-of-use',
  'terms-accessibility',
  'terms-acceptable-use'
]);

const NAV_PAGE_PARENT = {
  'features-overview': 'features',
  'features-showcase': 'features',
  'features-workflow': 'features',
  'canvas-walkthrough': 'canvas-setup',
  'canvas-token-guide': 'canvas-setup',
  'canvas-shared-devices': 'canvas-setup',
  'platforms-all': 'platforms',
  'platforms-android': 'platforms',
  'platforms-iphone': 'platforms',
  'platforms-web': 'platforms',
  'faq-questions': 'faq',
  'faq-updates': 'faq',
  'faq-support': 'faq',
  'privacy-policy': 'privacy',
  'privacy-data-control': 'privacy',
  'privacy-account-deletion': 'privacy',
  'terms-of-use': 'terms',
  'terms-accessibility': 'terms',
  'terms-acceptable-use': 'terms'
};

function clearScrollRevealPending(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  if (root.classList?.contains('sr-pending')) {
    root.classList.remove('sr-pending');
  }
  const nodes = root.querySelectorAll('.sr-pending');
  for (let i = 0; i < nodes.length; i++) {
    nodes[i].classList.remove('sr-pending');
  }
}

function resolveApkDownload(buildInfo) {
  const apkFilename = 'DueToday.apk';
  const baseUrl = buildInfo?.apkUrl || './downloads/DueToday.apk';
  const params = [];
  if (buildInfo?.versionName) params.push(`v=${encodeURIComponent(String(buildInfo.versionName))}`);
  if (buildInfo?.builtAtMs) params.push(`t=${encodeURIComponent(String(buildInfo.builtAtMs))}`);
  const sep = baseUrl.includes('?') ? '&' : '?';
  const apkUrl = params.length ? `${baseUrl}${sep}${params.join('&')}` : baseUrl;
  return { apkUrl, apkFilename };
}

export function renderLandingHub({
  platform,
  user,
  firebaseReady,
  bootError = null,
  authBusy,
  authError,
  buildInfo,
  appVersion = '',
  theme,
  onToggleTheme,
  onRetryBoot,
  onOpenSignIn,
  onGetStarted,
  onOpenDemo,
  onCancelSignIn,
  onRetrySignIn,
  onSignInEmail,
  onOpenWorkspace,
  onOpenIosGuide,
  onOpenFeedback,
  onOpenPrivacy,
  onOpenTerms,
  onOpenAccessibility,
  animateEnter = false
}) {
  const handleSignInChooser = onOpenSignIn || onSignInEmail;
  const handleGetStarted = onGetStarted || handleSignInChooser;
  const { apkUrl, apkFilename } = resolveApkDownload(buildInfo);
  const versionLabel = buildInfo?.versionName ? `v${buildInfo.versionName}` : null;
  const sizeLabel = buildInfo?.sizeBytes ? formatFileSize(buildInfo.sizeBytes) : null;
  const builtDate = buildInfo?.builtAtIso
    ? new Date(buildInfo.builtAtIso).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      })
    : null;

  const isUnauthorizedDomain = authError?.code === 'auth/unauthorized-domain';

  const heroCtas = [];
  const heroSecondaryInstall = [];

  if (user) {
    heroCtas.push(
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-primary', onClick: onOpenWorkspace },
        icon('today', 18),
        'Open My Workspace'
      )
    );
    if (onOpenDemo) {
      heroCtas.push(
        el(
          'button',
          { type: 'button', className: 'btn hero-btn-secondary', onClick: onOpenDemo },
          icon('play', 16),
          'Explore Interactive Demo'
        )
      );
    }
    heroSecondaryInstall.push(
      el(
        'a',
        { href: apkUrl, download: apkFilename, className: 'hero-text-link' },
        icon('android', 15),
        'Android APK'
      ),
      el(
        'button',
        { type: 'button', className: 'hero-text-link', onClick: onOpenIosGuide },
        icon('apple', 15),
        platform.isStandalone ? 'Installed on iPhone' : 'iPhone Home Screen App (PWA)'
      ),
      el(
        'a',
        { href: '#get-app', className: 'hero-text-link' },
        icon('download', 15),
        'All platforms'
      )
    );
  } else {
    heroCtas.push(
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-primary', disabled: !firebaseReady, onClick: handleGetStarted },
        'Get started',
        icon('arrowRight', 17)
      )
    );
    if (onOpenDemo) {
      heroCtas.push(
        el(
          'button',
          { type: 'button', className: 'btn hero-btn-secondary', onClick: onOpenDemo },
          icon('play', 16),
          'Try Interactive Demo'
        )
      );
    }
    heroSecondaryInstall.push(
      el(
        'a',
        { href: apkUrl, download: apkFilename, className: 'hero-text-link' },
        icon('android', 15),
        'Android APK'
      ),
      el(
        'button',
        { type: 'button', className: 'hero-text-link', onClick: onOpenIosGuide },
        icon('apple', 15),
        platform.isStandalone ? 'Installed on iPhone' : 'iPhone Home Screen App (PWA)'
      )
    );
  }

  const navActions = [
    el(
      'button',
      {
        type: 'button',
        className: 'icon-btn',
        'aria-label': theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
        title: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
        onClick: (e) => onToggleTheme?.(e)
      },
      icon(theme === 'dark' ? 'sun' : 'moon', 19)
    )
  ];
  if (user) {
    navActions.push(
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-primary btn-sm landing-open-ws-btn',
          'aria-label': 'Open Workspace',
          onClick: onOpenWorkspace
        },
        el('span', { className: 'cta-label-full' }, 'Open Workspace'),
        el('span', { className: 'cta-label-compact' }, 'Workspace')
      )
    );
  } else {
    navActions.push(
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          disabled: !firebaseReady,
          onClick: handleSignInChooser
        },
        authBusy ? 'Signing in…' : 'Sign In'
      )
    );
  }

  const callouts = [];
  if (authBusy && !user) {
    callouts.push(
      el(
        'div',
        { className: 'info-callout', role: 'status' },
        el('strong', {}, 'Waiting for Google sign-in window…'),
        el('span', {}, 'Finish signing in in the popup window, or cancel to use Email / One-Time Link instead.'),
        el(
          'div',
          { className: 'row-wrap', style: { gap: '8px', marginTop: '4px' } },
          onCancelSignIn
            ? el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onCancelSignIn }, 'Cancel')
            : null,
          onSignInEmail
            ? el('button', { type: 'button', className: 'btn btn-tonal btn-sm', onClick: onSignInEmail }, 'Use Email Instead')
            : null
        )
      )
    );
  } else if (isUnauthorizedDomain) {
    callouts.push(
      el(
        'div',
        { className: 'info-callout warn', role: 'alert' },
        el('strong', {}, 'One-time Firebase domain authorization needed'),
        el(
          'span',
          {},
          'To enable Google Sign-In on this website, open Firebase Console → Authentication → Settings → Authorized domains and add: '
        ),
        el('code', { className: 'mono', style: { fontWeight: '600' } }, window.location.hostname)
      )
    );
  } else if (authError?.message) {
    callouts.push(
      el(
        'div',
        { className: 'info-callout error', role: 'alert' },
        el('strong', {}, 'Sign-in could not be completed'),
        el('span', {}, authError.message),
        el(
          'div',
          { className: 'row-wrap', style: { gap: '8px', marginTop: '4px' } },
          onRetrySignIn
            ? el('button', { type: 'button', className: 'btn btn-primary btn-sm', onClick: onRetrySignIn }, 'Try Again')
            : null,
          onSignInEmail
            ? el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onSignInEmail }, 'Sign in with Email')
            : null
        )
      )
    );
  } else if (bootError?.message) {
    callouts.push(
      el(
        'div',
        { className: 'info-callout warn', role: 'alert' },
        el('strong', {}, 'Connection took longer than expected'),
        el('span', {}, bootError.message),
        el(
          'div',
          { className: 'row-wrap', style: { gap: '8px', marginTop: '4px' } },
          onRetryBoot
            ? el('button', { type: 'button', className: 'btn btn-primary btn-sm', onClick: onRetryBoot }, 'Retry Connection')
            : null,
          firebaseReady && handleSignInChooser
            ? el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: handleSignInChooser }, 'Sign In')
            : null
        )
      )
    );
  } else if (!firebaseReady) {
    callouts.push(
      el(
        'div',
        { className: 'info-callout' },
        el('strong', {}, 'Cloud sync activates automatically once deployed'),
        el(
          'span',
          { className: 'muted' },
          'You can still explore the full interactive demo right now without signing in.'
        )
      )
    );
  }

  const navLinkEls = new Map();
  const navItemEls = new Map();
  const navOptionEls = [];
  let mobileMenuOpen = false;
  let openDropdownId = null;
  let closeDropdownTimer = null;
  let lastPointerType = 'mouse';
  let navTransitionToken = 0;
  let pageExitTimer = null;
  let pageEnterCleanupTimer = null;
  let shellEl = null;
  let mainEl = null;
  let navLinksEl = null;
  let menuBtnEl = null;

  const isDesktopNav = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 860px)').matches
      : true;

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;

  const cancelCloseDropdown = () => {
    if (closeDropdownTimer !== null) {
      clearTimeout(closeDropdownTimer);
      closeDropdownTimer = null;
    }
  };

  const setOpenDropdown = (id) => {
    const nextId = id || null;
    cancelCloseDropdown();
    if (openDropdownId === nextId) return;
    openDropdownId = nextId;
    navItemEls.forEach((itemEl, itemId) => {
      const isOpen = openDropdownId === itemId;
      itemEl.classList.toggle('is-dropdown-open', isOpen);
      const triggerEl = navLinkEls.get(itemId);
      if (triggerEl) {
        triggerEl.setAttribute('aria-expanded', String(isOpen));
      }
    });
  };

  const scheduleCloseDropdown = (delayMs = 220) => {
    cancelCloseDropdown();
    closeDropdownTimer = setTimeout(() => {
      closeDropdownTimer = null;
      if (
        isDesktopNav() &&
        navLinksEl &&
        typeof navLinksEl.matches === 'function' &&
        navLinksEl.matches(':hover')
      ) {
        return;
      }
      setOpenDropdown(null);
    }, delayMs);
  };

  const setMobileMenuOpen = (open) => {
    mobileMenuOpen = Boolean(open);
    if (!mobileMenuOpen) {
      setOpenDropdown(null);
    }
    if (navLinksEl) navLinksEl.classList.toggle('is-open', mobileMenuOpen);
    if (menuBtnEl) {
      menuBtnEl.setAttribute('aria-expanded', String(mobileMenuOpen));
      menuBtnEl.setAttribute('aria-label', mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu');
      menuBtnEl.replaceChildren(icon(mobileMenuOpen ? 'close' : 'menu', 18));
    }
  };

  const syncNavActiveState = () => {
    const activeParentId = activeLandingPage ? NAV_PAGE_PARENT[activeLandingPage] || activeLandingPage : null;
    navLinkEls.forEach((linkEl, id) => {
      const isActive = activeParentId === id;
      linkEl.classList.toggle('is-active', isActive);
      if (isActive) {
        linkEl.setAttribute('aria-current', 'page');
      } else {
        linkEl.removeAttribute('aria-current');
      }
    });
    for (const entry of navOptionEls) {
      const isActive = activeLandingPage === entry.pageId;
      entry.el.classList.toggle('is-active', isActive);
      if (isActive) {
        entry.el.setAttribute('aria-current', 'page');
      } else {
        entry.el.removeAttribute('aria-current');
      }
    }
  };

  const renderPlatformsSection = () =>
    el(
      'section',
      { id: 'get-app', className: 'landing-section', 'aria-label': 'Download and install options' },
      markScrollReveal(
        el(
          'div',
          { className: 'section-intro' },
          el('h2', { className: 'heading-lg' }, 'Available on every device you study with'),
          el(
            'p',
            { className: 'section-intro-desc' },
            'Start on your laptop in class and pick up right where you left off on Android or your iPhone Home Screen. One account keeps everything in sync.'
          )
        ),
        'landing:platforms-intro'
      ),
      el(
        'div',
        { className: 'platform-grid' },
        markScrollReveal(
          renderAndroidCard({ platform, apkUrl, apkFilename, versionLabel, sizeLabel, builtDate, buildInfo }),
          'landing:platform:android'
        ),
        markScrollReveal(renderIosCard({ platform, onOpenIosGuide }), 'landing:platform:ios'),
        markScrollReveal(
          renderWebCard({ platform, user, firebaseReady, onOpenSignIn: handleSignInChooser, onOpenWorkspace, onOpenDemo }),
          'landing:platform:web'
        )
      )
    );

  const tagMobileChapter = (node, chapterId) => {
    if (node && node.dataset) {
      node.dataset.mobileChapter = chapterId;
    }
    return node;
  };

  let mobileDeck = null;

  const buildHomeMainNodes = () => [
    ...callouts,
    tagMobileChapter(
      markScrollReveal(
        el(
          'div',
          { className: 'hero-stage' },
          el(
            'section',
            { className: 'hero-card', 'aria-label': 'Product overview' },
            el(
              'div',
              { className: 'hero-grid' },
              el(
                'div',
                { className: 'hero-copy' },
                el('h1', { className: 'hero-headline' }, 'Built for Hong Kong Adventist Academy students.'),
                el(
                  'p',
                  { className: 'hero-subtitle' },
                  'For Hong Kong Adventist Academy and Canvas LMS — sync assignments, live grades, exam countdowns, and your weekly timetable in one calm place across web, Android, and iPhone.'
                ),
                el('div', { className: 'hero-cta-row' }, ...heroCtas),
                el(
                  'p',
                  { className: 'hero-eligibility-note' },
                  'Free to use with zero ads. Read-only Canvas API sync is built for Hong Kong Adventist Academy (hkaa.instructure.com) using your own device-only Canvas Access Token.'
                ),
                heroSecondaryInstall.length
                  ? el(
                      'div',
                      { className: 'hero-secondary-groups' },
                      el(
                        'div',
                        { className: 'hero-secondary-links' },
                        el('span', { className: 'hero-secondary-label' }, 'Install:'),
                        ...heroSecondaryInstall
                      )
                    )
                  : null
              ),
              renderHeroPreviewWindow({ onOpenDemo })
            )
          ),
          renderHeroTrustStrip()
        ),
        'landing:hero'
      ),
      'overview'
    ),
    tagMobileChapter(renderFeaturesSection(), 'features'),
    tagMobileChapter(renderInteractiveMotionShowcase({ onOpenDemo }), 'features'),
    tagMobileChapter(renderWorkflowSection(), 'setup'),
    tagMobileChapter(renderCanvasWalkthroughSection({ onOpenPrivacy, onOpenTerms, onOpenAccessibility }), 'setup'),
    tagMobileChapter(renderPlatformsSection(), 'get-app'),
    tagMobileChapter(renderCommunityAndChangelogSection({ onOpenFeedback }), 'get-app'),
    tagMobileChapter(renderFaqSection(), 'faq'),
    tagMobileChapter(
      renderClosingCtaSection({
        user,
        firebaseReady,
        onGetStarted: handleGetStarted,
        onOpenDemo,
        onOpenWorkspace
      }),
      'faq'
    ),
    tagMobileChapter(
      renderSiteFooter({ buildInfo, apkUrl, apkFilename, appVersion, onOpenFeedback, onOpenPrivacy, onOpenTerms, onOpenAccessibility }),
      'faq'
    )
  ];

  const buildSubpageMainNodes = (pageId) => {
    const backBar = el(
      'div',
      { className: 'landing-subpage-bar' },
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-sm landing-subpage-back-btn',
          onClick: (e) => navigateLandingPage(null, e)
        },
        icon('back', 16),
        'Back to home'
      )
    );

    let bodyNodes = [];
    if (pageId === 'features-overview') {
      bodyNodes = [renderFeaturesSection()];
    } else if (pageId === 'features-showcase') {
      bodyNodes = [renderInteractiveMotionShowcase({ onOpenDemo })];
    } else if (pageId === 'features-workflow') {
      bodyNodes = [renderWorkflowSection()];
    } else if (pageId === 'canvas-walkthrough') {
      bodyNodes = [
        renderCanvasWalkthroughSection({
          onOpenPrivacy: (e) => navigateLandingPage('privacy-policy', e),
          onOpenTerms: (e) => navigateLandingPage('terms-of-use', e),
          onOpenAccessibility: (e) => navigateLandingPage('terms-accessibility', e)
        })
      ];
    } else if (pageId === 'canvas-token-guide') {
      bodyNodes = [
        renderDedicatedGuideSection({
          id: 'canvas-token-guide-page',
          heading: 'Canvas Access Token Guide',
          desc: 'DueToday connects to Hong Kong Adventist Academy Canvas (hkaa.instructure.com) using a personal read-only Access Token that you control—never your Canvas password.',
          pillars: [
            {
              iconName: 'lock',
              title: 'Device-only storage',
              body: 'Your Access Token is saved locally on your browser or Android device and sent only to read your courses, assignments, grades, and announcements from hkaa.instructure.com.'
            },
            {
              iconName: 'refresh',
              title: 'Easy to name and set expiry',
              body: 'In Canvas under Profile → Settings → Approved Integrations → + New Access Token, name the token "DueToday" and optionally set an expiration date for the end of the term.'
            },
            {
              iconName: 'trash',
              title: 'Instant revocation anytime',
              body: 'Deleting the "DueToday" token inside Canvas Approved Integrations cuts off sync access immediately—even if you are away from your phone or laptop.'
            }
          ],
          detailsTitle: 'Quick token checklist',
          details: [
            'Use hkaa.instructure.com (without https://) as your Canvas school domain.',
            'Copy the entire token string once Canvas displays it—Canvas hides it after you close the dialog.',
            'If sync ever stops after a semester ends, generate a fresh token and paste it in Account → Manage Canvas.'
          ],
          actions: [
            el(
              'button',
              { type: 'button', className: 'btn btn-primary btn-sm', onClick: (e) => navigateLandingPage('canvas-walkthrough', e) },
              'Open 4-Step Walkthrough'
            ),
            el(
              'button',
              { type: 'button', className: 'btn btn-outline btn-sm', onClick: (e) => navigateLandingPage('canvas-shared-devices', e) },
              'Using a Shared Computer?'
            )
          ]
        })
      ];
    } else if (pageId === 'canvas-shared-devices') {
      bodyNodes = [
        renderDedicatedGuideSection({
          id: 'canvas-shared-devices-page',
          heading: 'Using DueToday on Shared Computers',
          desc: 'Checking assignments from a school library desktop, lab PC, or borrowed Chromebook? Session-Only Mode keeps your Canvas Access Token out of persistent browser storage.',
          pillars: [
            {
              iconName: 'screen',
              title: 'Session-Only Mode',
              body: 'Toggle Session-Only Mode when linking Canvas so your token lives strictly in temporary tab session memory and disappears automatically the moment you close the browser tab.'
            },
            {
              iconName: 'logout',
              title: 'Clean sign-out wipe',
              body: 'Clicking Sign Out in Account settings clears locally cached coursework, announcements, and stored tokens on that device immediately.'
            },
            {
              iconName: 'mail',
              title: 'School-friendly sign-in',
              body: 'If a school Chromebook blocks the Google sign-in popup, sign in to the exact same workspace using Email & Password or a One-Time Email Link.'
            }
          ],
          detailsTitle: 'Best practices on lab or library devices',
          details: [
            'Enable Session-Only Mode before pasting your Canvas Access Token on any shared computer.',
            'Avoid saving your Canvas token in browser autofill or password managers on public machines.',
            'Sign out of DueToday and close the browser window when you finish studying.'
          ],
          actions: [
            el(
              'button',
              { type: 'button', className: 'btn btn-primary btn-sm', disabled: !firebaseReady, onClick: handleGetStarted },
              user ? 'Open My Workspace' : 'Get started'
            ),
            el(
              'button',
              { type: 'button', className: 'btn btn-outline btn-sm', onClick: (e) => navigateLandingPage('privacy-data-control', e) },
              'Review Data & Device Storage'
            )
          ]
        })
      ];
    } else if (pageId === 'platforms-all') {
      bodyNodes = [renderPlatformsSection()];
    } else if (pageId === 'platforms-android') {
      bodyNodes = [
        el(
          'section',
          { id: 'get-app-android', className: 'landing-section', 'aria-label': 'Android APK download' },
          el(
            'div',
            { className: 'section-intro' },
            el('h2', { className: 'heading-lg' }, 'Android App (Direct APK)'),
            el(
              'p',
              { className: 'section-intro-desc' },
              'Install DueToday directly on Android for native home screen widgets, local deadline reminders, timetable scanning, and real-time sync with your web workspace.'
            )
          ),
          el(
            'div',
            { className: 'platform-grid platform-grid-single' },
            renderAndroidCard({ platform, apkUrl, apkFilename, versionLabel, sizeLabel, builtDate, buildInfo })
          )
        )
      ];
    } else if (pageId === 'platforms-iphone') {
      bodyNodes = [
        el(
          'section',
          { id: 'get-app-iphone', className: 'landing-section', 'aria-label': 'iPhone and iPad Home Screen App' },
          el(
            'div',
            { className: 'section-intro' },
            el('h2', { className: 'heading-lg' }, 'iPhone & iPad Home Screen App (PWA)'),
            el(
              'p',
              { className: 'section-intro-desc' },
              'Add DueToday from Safari straight to your Home Screen—no App Store required. Launches full-screen with smooth gestures and stays synced with your laptop.'
            )
          ),
          el(
            'div',
            { className: 'platform-grid platform-grid-single' },
            renderIosCard({ platform, onOpenIosGuide })
          )
        )
      ];
    } else if (pageId === 'platforms-web') {
      bodyNodes = [
        el(
          'section',
          { id: 'get-app-web', className: 'landing-section', 'aria-label': 'Web Workspace' },
          el(
            'div',
            { className: 'section-intro' },
            el('h2', { className: 'heading-lg' }, 'Web Workspace'),
            el(
              'p',
              { className: 'section-intro-desc' },
              'Plan your week from any laptop, desktop, or school Chromebook browser with live Canvas sync, smooth interactive sliders, and Session-Only Mode for shared devices.'
            )
          ),
          el(
            'div',
            { className: 'platform-grid platform-grid-single' },
            renderWebCard({ platform, user, firebaseReady, onOpenSignIn: handleSignInChooser, onOpenWorkspace, onOpenDemo })
          )
        )
      ];
    } else if (pageId === 'faq-questions') {
      bodyNodes = [renderFaqSection()];
    } else if (pageId === 'faq-updates') {
      bodyNodes = [renderCommunityAndChangelogSection({ onOpenFeedback })];
    } else if (pageId === 'faq-support') {
      bodyNodes = [
        renderDedicatedGuideSection({
          id: 'faq-support-page',
          heading: 'Help & Direct Support',
          desc: 'Stuck on Canvas sync, school login, or a timetable quirk? Check the quick fixes below or reach out directly—DueToday is actively maintained with HKAA students.',
          pillars: [
            {
              iconName: 'refresh',
              title: 'Canvas token expired or rejected',
              body: 'Confirm the domain is hkaa.instructure.com without https://, then generate a fresh token in Canvas Approved Integrations and paste it into Account → Manage Canvas.'
            },
            {
              iconName: 'today',
              title: 'Missing class grade or assignment',
              body: 'Open Account → Synced Courses to verify the course is toggled on for assignments and grades. Some teachers hide total grade percentages inside Canvas.'
            },
            {
              iconName: 'mail',
              title: 'Direct student & school IT contact',
              body: `Email ${SUPPORT_EMAIL} or use the in-app feedback form to report bugs, suggest exam-week features, or ask school IT security questions.`
            }
          ],
          detailsTitle: 'Before sending a bug report',
          details: [
            'Include whether you are using Web, iPhone Home Screen App, or Android APK.',
            'Describe what you tapped and what you expected to see—no need to include your Canvas token.',
            'For login issues on managed school Chromebooks, try Email & Password or One-Time Email Link.'
          ],
          actions: [
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => {
                  if (typeof onOpenFeedback === 'function') {
                    onOpenFeedback({ category: 'bug' });
                  } else {
                    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=DueToday%20Support`;
                  }
                }
              },
              icon('mail', 15),
              'Send feedback directly to DueToday'
            ),
            el(
              'a',
              { href: `mailto:${SUPPORT_EMAIL}`, className: 'btn btn-outline btn-sm' },
              SUPPORT_EMAIL
            )
          ]
        })
      ];
    } else if (pageId === 'privacy-policy') {
      bodyNodes = [
        el(
          'article',
          { className: 'card landing-legal-page' },
          ...buildPrivacyContentNodes({
            el,
            icon,
            mode: 'page',
            headingId: 'landing-privacy-title',
            subtitleId: 'landing-privacy-subtitle'
          })
        )
      ];
    } else if (pageId === 'privacy-data-control') {
      bodyNodes = [
        renderDedicatedGuideSection({
          id: 'privacy-data-control-page',
          heading: 'Data & Device Storage',
          desc: 'See the exact boundary between what stays strictly on your own device and what syncs privately to your DueToday account across web, Android, and iPhone.',
          pillars: [
            {
              iconName: 'lock',
              title: 'Strictly on your device',
              body: 'Your Canvas Access Token and temporary sync cache stay in your device storage (or temporary session memory in Session-Only Mode) and are never stored in shared tables.'
            },
            {
              iconName: 'cloud',
              title: 'Private account sync',
              body: 'Your weekly timetable, custom classes, manual tasks, study notes, and reminder settings are isolated under your authenticated Firebase user ID so only you can access them.'
            },
            {
              iconName: 'shield',
              title: 'Zero ads & zero tracking resale',
              body: 'DueToday has no advertising SDKs, no third-party data brokers, and no analytics selling student coursework or grades.'
            }
          ],
          detailsTitle: 'Read-only Canvas proxy boundary',
          details: [
            'The live Canvas proxy only allows read-only GET requests to hkaa.instructure.com.',
            'DueToday cannot submit assignments, modify grades, delete files, or post messages in Canvas.',
            'You can inspect the full legal details in the Privacy Policy or erase your account anytime.'
          ],
          actions: [
            el(
              'button',
              { type: 'button', className: 'btn btn-primary btn-sm', onClick: (e) => navigateLandingPage('privacy-policy', e) },
              'Read Privacy Policy'
            ),
            el(
              'button',
              { type: 'button', className: 'btn btn-outline btn-sm', onClick: (e) => navigateLandingPage('privacy-account-deletion', e) },
              'How Delete Anytime Works'
            )
          ]
        })
      ];
    } else if (pageId === 'privacy-account-deletion') {
      bodyNodes = [
        renderDedicatedGuideSection({
          id: 'privacy-account-deletion-page',
          heading: 'Delete Anytime',
          desc: 'Your academic workspace belongs strictly to you. Disconnect Canvas, wipe local device data, or permanently delete your DueToday account whenever you choose.',
          pillars: [
            {
              iconName: 'trash',
              title: 'Permanent account deletion',
              body: 'Inside the app, open Account → Your Data & Privacy to permanently delete your synced classes, tasks, notes, preferences, and authentication account.'
            },
            {
              iconName: 'lock',
              title: 'Revoke Canvas token separately',
              body: 'In Canvas (Profile → Settings → Approved Integrations), delete the "DueToday" token to immediately invalidate API access from Canvas’s side as well.'
            },
            {
              iconName: 'logout',
              title: 'Instant local device cleanup',
              body: 'Signing out or disconnecting Canvas wipes locally cached assignments, announcements, and stored tokens from your browser or phone right away.'
            }
          ],
          detailsTitle: 'What happens when you delete your account',
          details: [
            'Your cloud workspace document and user profile under Firebase are permanently removed.',
            'Your local browser storage and cached Canvas data on the current device are cleared immediately.',
            'Because deletion is permanent, you will start fresh if you decide to create a new account later.'
          ],
          actions: [
            el(
              'button',
              { type: 'button', className: 'btn btn-primary btn-sm', onClick: (e) => navigateLandingPage('privacy-policy', e) },
              'Read Full Privacy Policy'
            ),
            el(
              'button',
              { type: 'button', className: 'btn btn-outline btn-sm', onClick: (e) => navigateLandingPage('faq-support', e) },
              'Contact Support'
            )
          ]
        })
      ];
    } else if (pageId === 'terms-of-use') {
      bodyNodes = [
        el(
          'article',
          { className: 'card landing-legal-page' },
          ...buildTermsContentNodes({
            el,
            mode: 'page',
            headingId: 'landing-terms-title',
            subtitleId: 'landing-terms-subtitle',
            onOpenPrivacy: (e) => navigateLandingPage('privacy-policy', e),
            onOpenAccessibility: (e) => navigateLandingPage('terms-accessibility', e)
          })
        )
      ];
    } else if (pageId === 'terms-accessibility') {
      bodyNodes = [
        el(
          'article',
          { className: 'card landing-legal-page' },
          ...buildAccessibilityContentNodes({
            el,
            icon,
            mode: 'page',
            headingId: 'landing-accessibility-title',
            subtitleId: 'landing-accessibility-subtitle',
            onOpenPrivacy: (e) => navigateLandingPage('privacy-policy', e),
            onOpenTerms: (e) => navigateLandingPage('terms-of-use', e),
            onOpenFeedback
          })
        )
      ];
    } else if (pageId === 'terms-acceptable-use') {
      bodyNodes = [
        renderDedicatedGuideSection({
          id: 'terms-acceptable-use-page',
          heading: 'Read-Only & School Use',
          desc: 'DueToday is an independent student-built planner tailored for Hong Kong Adventist Academy students—designed to keep you organized without altering official school records.',
          pillars: [
            {
              iconName: 'shield',
              title: 'Read-only Canvas LMS scope',
              body: 'DueToday only reads course lists, due dates, grades, and announcements from hkaa.instructure.com. Official assignment submissions and teacher messages always stay in Canvas.'
            },
            {
              iconName: 'bookmark',
              title: 'Independent student project',
              body: 'DueToday (duetodays.com) is built independently for HKAA students and is not officially endorsed by or affiliated with Instructure or Hong Kong Adventist Academy.'
            },
            {
              iconName: 'check',
              title: 'Verify official deadlines',
              body: 'Use DueToday to stay calm and ahead each week, and always double-check high-stakes exam times or submission confirmations directly in Canvas.'
            }
          ],
          detailsTitle: 'Acceptable use guidelines',
          details: [
            'Only connect your own personal Canvas Access Token—never share or enter another student’s token.',
            'Do not attempt to bypass read-only limits or use the proxy for non-HKAA domains.',
            'Reach out to duetodaysupport@gmail.com for any school IT or student policy questions.'
          ],
          actions: [
            el(
              'button',
              { type: 'button', className: 'btn btn-primary btn-sm', onClick: (e) => navigateLandingPage('terms-of-use', e) },
              'Read Full Terms of Use'
            ),
            el(
              'button',
              { type: 'button', className: 'btn btn-outline btn-sm', onClick: (e) => navigateLandingPage('terms-accessibility', e) },
              'Accessibility Statement'
            )
          ]
        })
      ];
    }

    return [
      el('div', { className: 'landing-subpage-view' }, backBar, ...bodyNodes),
      renderSiteFooter({
        buildInfo,
        apkUrl,
        apkFilename,
        appVersion,
        onOpenFeedback,
        onOpenPrivacy: (e) => navigateLandingPage('privacy-policy', e),
        onOpenTerms: (e) => navigateLandingPage('terms-of-use', e),
        onOpenAccessibility: (e) => navigateLandingPage('terms-accessibility', e)
      })
    ];
  };

  function clearPageTransitionClasses() {
    if (!mainEl) return;
    mainEl.classList.remove(
      'is-page-exiting-forward',
      'is-page-exiting-back',
      'is-page-entering-forward',
      'is-page-entering-back'
    );
  }

  function resolveLandingPageId(pageId) {
    if (!pageId) return null;
    const resolved = LANDING_PAGE_ALIASES[pageId] || pageId;
    return VALID_LANDING_PAGES.has(resolved) ? resolved : null;
  }

  function scrollLandingToTop() {
    if (typeof document !== 'undefined' && document.documentElement) {
      const root = document.documentElement;
      const prevBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      if (typeof window !== 'undefined') {
        try {
          window.scrollTo({ left: 0, top: 0, behavior: 'instant' });
        } catch {
          window.scrollTo(0, 0);
        }
      }
      root.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
      void root.offsetHeight;
      root.style.scrollBehavior = prevBehavior;
    } else if (typeof window !== 'undefined') {
      try {
        window.scrollTo({ left: 0, top: 0, behavior: 'instant' });
      } catch {
        window.scrollTo(0, 0);
      }
    }
    if (topbarEl) topbarEl.classList.remove('is-scroll-hidden');
  }

  function navigateLandingPage(pageId, triggerElOrEvent = null, { preferBrandIcon = false } = {}) {
    const validPage = resolveLandingPageId(pageId);
    const prevPage = activeLandingPage;

    if (validPage === prevPage) {
      setOpenDropdown(null);
      setMobileMenuOpen(false);
      scrollLandingToTop();
      return;
    }

    navTransitionToken += 1;
    const token = navTransitionToken;
    if (pageExitTimer !== null) {
      clearTimeout(pageExitTimer);
      pageExitTimer = null;
    }
    if (pageEnterCleanupTimer !== null) {
      clearTimeout(pageEnterCleanupTimer);
      pageEnterCleanupTimer = null;
    }

    const applyPageSwap = () => {
      if (token !== navTransitionToken) return;
      setOpenDropdown(null);
      setMobileMenuOpen(false);
      activeLandingPage = validPage;
      syncNavActiveState();
      if (!mainEl) return;
      clearPageTransitionClasses();
      mainEl.replaceChildren(...(validPage ? buildSubpageMainNodes(validPage) : buildHomeMainNodes()));
      clearScrollRevealPending(mainEl);
      if (mobileDeck) {
        mobileDeck.sync({ isSubpage: Boolean(validPage) });
      }
      scrollLandingToTop();
      mainEl.focus({ preventScroll: true });
    };

    playPageSwarmTransition(shellEl?.parentElement || shellEl, applyPageSwap, {
      mode: 'short',
      durationMs: 1400
    });
  }

  navLinksEl = el(
    'nav',
    {
      id: 'landing-nav-dropdown',
      className: 'landing-nav-links',
      'aria-label': 'Section navigation'
    },
    ...LANDING_NAV_ITEMS.map((item) => {
      const panelId = `landing-nav-panel-${item.id}`;
      const triggerEl = el(
        'button',
        {
          type: 'button',
          className: 'landing-nav-link',
          'aria-haspopup': 'true',
          'aria-expanded': 'false',
          'aria-controls': panelId,
          onPointerenter: (e) => {
            if (e.pointerType === 'touch' || !isDesktopNav()) return;
            cancelCloseDropdown();
            setOpenDropdown(item.id);
          },
          onPointerdown: (e) => {
            lastPointerType = e.pointerType || 'mouse';
          },
          onClick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            const isTouchOrMobile = !isDesktopNav() || lastPointerType === 'touch';
            if (isTouchOrMobile) {
              if (openDropdownId === item.id) {
                navigateLandingPage(item.defaultPageId || item.id, e);
              } else {
                setOpenDropdown(item.id);
              }
            } else {
              navigateLandingPage(item.defaultPageId || item.id, e);
            }
          }
        },
        el('span', { className: 'landing-nav-link-label' }, item.label),
        el('span', { className: 'landing-nav-caret', 'aria-hidden': 'true' }, icon('chevronDown', 14))
      );

      const optionNodes = item.options.map((opt) => {
        const optBtn = el(
          'button',
          {
            type: 'button',
            className: 'landing-nav-option',
            onClick: (e) => {
              e.preventDefault();
              e.stopPropagation();
              navigateLandingPage(opt.pageId, e);
            }
          },
          el('span', { className: 'landing-nav-option-icon', 'aria-hidden': 'true' }, icon(opt.iconName, 17)),
          el(
            'span',
            { className: 'landing-nav-option-copy' },
            el('span', { className: 'landing-nav-option-title' }, opt.label),
            el('span', { className: 'landing-nav-option-desc' }, opt.desc)
          )
        );
        navOptionEls.push({ pageId: opt.pageId, el: optBtn });
        return optBtn;
      });

      const panelEl = el(
        'div',
        {
          id: panelId,
          className: 'landing-nav-panel',
          role: 'region',
          'aria-label': `${item.label} pages`,
          onPointerenter: (e) => {
            if (e.pointerType === 'touch' || !isDesktopNav()) return;
            if (openDropdownId === item.id) {
              cancelCloseDropdown();
            }
          }
        },
        el('div', { className: 'landing-nav-panel-inner' }, ...optionNodes)
      );

      const itemEl = el(
        'div',
        {
          className: 'landing-nav-item',
          dataset: { navId: item.id },
          onFocusin: () => {
            if (isDesktopNav()) {
              setOpenDropdown(item.id);
            }
          }
        },
        triggerEl,
        panelEl
      );

      navLinkEls.set(item.id, triggerEl);
      navItemEls.set(item.id, itemEl);
      return itemEl;
    })
  );

  navLinksEl.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'touch' || !isDesktopNav()) return;
    cancelCloseDropdown();
  });

  navLinksEl.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch' || !isDesktopNav()) return;
    if (e.relatedTarget && navLinksEl.contains(e.relatedTarget)) return;
    scheduleCloseDropdown(220);
  });

  navLinksEl.addEventListener('focusout', () => {
    setTimeout(() => {
      if (!openDropdownId) return;
      if (isDesktopNav() && navLinksEl && !navLinksEl.contains(document.activeElement)) {
        setOpenDropdown(null);
      }
    }, 0);
  });

  menuBtnEl = el(
    'button',
    {
      type: 'button',
      className: 'icon-btn landing-nav-menu-btn',
      'aria-expanded': 'false',
      'aria-controls': 'landing-nav-dropdown',
      'aria-label': 'Open navigation menu',
      onClick: (e) => {
        e.stopPropagation();
        setMobileMenuOpen(!mobileMenuOpen);
      }
    },
    icon('menu', 18)
  );

  syncNavActiveState();

  mainEl = el(
    'main',
    { id: 'main-content', tabIndex: '-1', className: 'landing-inner' },
    ...(activeLandingPage ? buildSubpageMainNodes(activeLandingPage) : buildHomeMainNodes())
  );

  if (activeLandingPage) {
    clearScrollRevealPending(mainEl);
  }

  let topbarEl = null;

  topbarEl = el(
    'header',
    { className: 'landing-topbar' },
    el(
      'div',
      { className: 'landing-nav' },
      el(
        'a',
        {
          href: '#top',
          className: 'brand-lockup brand-link',
          onClick: (e) => {
            e.preventDefault();
            if (activeLandingPage) {
              navigateLandingPage(null, e, { preferBrandIcon: true });
            } else if (mobileDeck && mobileDeck.isActive() && mobileDeck.getActiveIndex() > 0) {
              setOpenDropdown(null);
              setMobileMenuOpen(false);
              mobileDeck.goToChapter(0);
            } else {
              playPageSwarmTransition(
                shellEl?.parentElement || shellEl,
                () => {
                  setOpenDropdown(null);
                  setMobileMenuOpen(false);
                  scrollLandingToTop();
                },
                { mode: 'short', durationMs: 1350 }
              );
            }
          }
        },
        el('img', { src: './icons/icon.svg', alt: 'DueToday icon', className: 'brand-icon', width: '38', height: '38' }),
        el(
          'div',
          { className: 'brand-text' },
          el('span', { className: 'brand-name' }, 'DueToday'),
          el('span', { className: 'brand-tagline' }, 'Academic Planner')
        )
      ),
      navLinksEl,
      el('div', { className: 'landing-nav-actions' }, menuBtnEl, ...navActions)
    )
  );

  const stickyCtaEl = !user
    ? el(
        'div',
        { className: 'mobile-sticky-cta', role: 'region', 'aria-label': 'Quick start bar' },
        el(
          'div',
          { className: 'mobile-sticky-cta-copy' },
          el('strong', {}, 'DueToday'),
          el('span', {}, 'Free for HKAA students, read-only sync')
        ),
        el(
          'div',
          { className: 'row-gap', style: { gap: '8px' } },
          onOpenDemo
            ? el(
                'button',
                { type: 'button', className: 'btn btn-outline btn-sm', onClick: onOpenDemo },
                'Demo'
              )
            : null,
          el(
            'button',
            { type: 'button', className: 'btn btn-primary btn-sm', disabled: !firebaseReady, onClick: handleGetStarted },
            'Get started'
          )
        )
      )
    : null;

  const mobileBottomDockEl = el('div', { className: 'mobile-landing-bottom-dock' });

  shellEl = el(
    'div',
    { className: 'landing-shell', id: 'top' },
    el('a', { href: '#main-content', className: 'skip-link' }, 'Skip to main content'),
    topbarEl,
    mainEl,
    mobileBottomDockEl
  );

  if (detachMobileLandingDeck) {
    detachMobileLandingDeck();
    detachMobileLandingDeck = null;
  }

  mobileDeck = attachMobileLandingDeck({
    shellEl,
    mainEl,
    topbarEl,
    elFn: el,
    iconFn: icon,
    initialChapter: 0,
    isSubpage: Boolean(activeLandingPage),
    onScrollTop: scrollLandingToTop
  });
  detachMobileLandingDeck = () => {
    mobileDeck?.destroy();
  };

  mobileBottomDockEl.appendChild(mobileDeck.barEl);
  if (stickyCtaEl) {
    mobileBottomDockEl.appendChild(stickyCtaEl);
  }

  shellEl.addEventListener('click', (e) => {
    if (!mobileDeck || !mobileDeck.isActive()) return;
    const anchor = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[href^="#"]') : null;
    if (!anchor) return;
    const href = anchor.getAttribute('href') || '';
    if (href === '#main-content' || (topbarEl && topbarEl.contains(anchor))) return;
    if (mobileDeck.goToChapterByTarget(href)) {
      e.preventDefault();
      setOpenDropdown(null);
      setMobileMenuOpen(false);
    }
  });

  if (detachTopbarScrollAutoHide) {
    detachTopbarScrollAutoHide();
    detachTopbarScrollAutoHide = null;
  }

  if (typeof window !== 'undefined' && topbarEl) {
    let lastScrollY = Math.max(0, window.scrollY || 0);
    let downAccum = 0;
    let upAccum = 0;
    let scrollRafId = 0;

    const showTopbar = () => {
      topbarEl.classList.remove('is-scroll-hidden');
    };

    const syncTopbarVisibility = () => {
      scrollRafId = 0;
      if (!topbarEl.isConnected) {
        if (detachTopbarScrollAutoHide) {
          detachTopbarScrollAutoHide();
          detachTopbarScrollAutoHide = null;
        }
        return;
      }

      const currentY = Math.max(0, window.scrollY || 0);
      const delta = currentY - lastScrollY;
      lastScrollY = currentY;

      const keepVisible =
        currentY <= 48 ||
        Boolean(openDropdownId) ||
        mobileMenuOpen ||
        topbarEl.contains(document.activeElement) ||
        Boolean(document.querySelector('.swarm-intro-overlay'));

      if (keepVisible) {
        downAccum = 0;
        upAccum = 0;
        showTopbar();
        return;
      }

      if (delta > 0) {
        downAccum += delta;
        upAccum = 0;
        if (currentY > 72 && downAccum >= 18) {
          topbarEl.classList.add('is-scroll-hidden');
        }
      } else if (delta < 0) {
        upAccum += -delta;
        downAccum = 0;
        if (upAccum >= 8) {
          showTopbar();
        }
      }
    };

    const onWindowScroll = () => {
      if (scrollRafId) return;
      scrollRafId = window.requestAnimationFrame(syncTopbarVisibility);
    };

    topbarEl.addEventListener('focusin', showTopbar);
    window.addEventListener('scroll', onWindowScroll, { passive: true });

    detachTopbarScrollAutoHide = () => {
      if (scrollRafId) {
        window.cancelAnimationFrame(scrollRafId);
        scrollRafId = 0;
      }
      window.removeEventListener('scroll', onWindowScroll);
      topbarEl.removeEventListener('focusin', showTopbar);
    };
  }

  shellEl.addEventListener('click', (e) => {
    if (!mobileMenuOpen && !openDropdownId) return;
    if (navLinksEl.contains(e.target) || menuBtnEl.contains(e.target)) return;
    if (openDropdownId) setOpenDropdown(null);
    if (mobileMenuOpen) setMobileMenuOpen(false);
  });

  shellEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (openDropdownId) {
      const triggerToFocus = navLinkEls.get(openDropdownId);
      setOpenDropdown(null);
      if (triggerToFocus && isDesktopNav()) {
        triggerToFocus.focus();
      }
      return;
    }
    if (mobileMenuOpen) {
      setMobileMenuOpen(false);
      menuBtnEl.focus();
    }
  });

  return shellEl;
}

function renderHeroTrustStrip() {
  const items = [
    { iconName: 'shield', label: 'Read-only Canvas access' },
    { iconName: 'lock', label: 'Token stays on your device' },
    { iconName: 'screen', label: 'Session-only mode for shared computers' },
    { iconName: 'check', label: 'Free · Zero ads' }
  ];

  return el(
    'section',
    { className: 'hero-trust-strip', 'aria-label': 'Canvas privacy and security summary' },
    ...items.map((item) =>
      el(
        'div',
        { className: 'hero-trust-item' },
        el('span', { className: 'hero-trust-icon', 'aria-hidden': 'true' }, icon(item.iconName, 16)),
        el('span', { className: 'hero-trust-label' }, item.label)
      )
    )
  );
}

function renderHeroPreviewWindow({ onOpenDemo }) {
  return el(
    'div',
    { className: 'hero-preview-window', 'aria-label': 'Example DueToday workspace preview using sample data' },
    el(
      'div',
      { className: 'hero-window-bar' },
      el('div', { className: 'hero-window-dots', 'aria-hidden': 'true' }, el('span'), el('span'), el('span')),
      el(
        'span',
        { className: 'hero-window-status' },
        icon('check', 12),
        'Synced / Canvas LMS'
      )
    ),
    el(
      'div',
      { className: 'hero-window-body' },
      el(
        'div',
        { className: 'hero-mini-pulse' },
        el(
          'div',
          { className: 'hero-mini-pulse-head' },
          el('span', { className: 'hero-example-tag' }, 'EXAMPLE DATA'),
          el('span', { className: 'hero-mini-pulse-caption' }, 'Sample student day')
        ),
        el(
          'div',
          { className: 'hero-mini-stats' },
          el('div', { className: 'hero-mini-stat' }, el('strong', {}, '6'), el('span', {}, 'Classes Today')),
          el('div', { className: 'hero-mini-stat' }, el('strong', {}, '2'), el('span', {}, 'Due Today')),
          el('div', { className: 'hero-mini-stat hero-mini-stat-avg' }, el('strong', {}, '94%'), el('span', {}, 'Sample Avg'))
        ),
        el('div', { className: 'hero-mini-bar', 'aria-hidden': 'true' }, el('div', { className: 'hero-mini-bar-fill' }))
      ),
      el(
        'div',
        { className: 'hero-mini-list' },
        heroPreviewItem('#2E8B73', 'AP Chemistry, Period 3', '10:15 AM – 11:00 AM, Science Lab 2', 'In 20m', 'live', 'timer'),
        heroPreviewItem('#D96B43', 'Chapter 6 Worksheet: Quadratics', 'Algebra II, Canvas Assignment, 25 pts', 'Due 11:59 PM', 'urgent', 'due'),
        heroPreviewItem('#4A7BD0', 'Biology Quiz Revision', 'Pinned reminder, focus timer linked', 'Synced', 'info', 'check')
      ),
      el(
        'div',
        { className: 'hero-mini-ai' },
        el(
          'span',
          { className: 'row-gap', style: { gap: '7px' } },
          icon('scan', 15),
          'Sample student preview — zero real data'
        ),
        onOpenDemo
          ? el(
              'button',
              { type: 'button', className: 'hero-preview-launch-btn', onClick: onOpenDemo },
              'Open Demo'
            )
          : el('span', { className: 'mono', style: { fontSize: '10.5px', opacity: '0.85' } }, 'Sample')
      )
    )
  );
}

function heroPreviewItem(accentColor, title, subtitle, pillText, pillType, statusIcon) {
  return el(
    'div',
    { className: 'hero-mini-item' },
    el('span', { className: 'hero-mini-accent', style: { backgroundColor: accentColor } }),
    el(
      'div',
      { className: 'hero-mini-item-copy' },
      el('strong', {}, title),
      el('span', {}, subtitle)
    ),
    el('span', { className: `hero-mini-pill ${pillType}` }, icon(statusIcon, 11), pillText)
  );
}

function renderFeaturesSection() {
  const leadFeature = {
    title: 'Canvas LMS Sync & Live Grades',
    desc: 'Connect via a read-only Canvas Access Token on your device to keep assignments, live course grades, announcements, and teacher comments in one clean place.'
  };

  const features = [
    {
      iconName: 'error',
      tone: 'terracotta',
      title: 'Overdue Triage & Exam Countdowns',
      desc: 'Spot missing or overdue work in a dedicated "Needs Attention" triage strip, plus automatic countdown chips for upcoming quizzes, tests, and exams.'
    },
    {
      iconName: 'today',
      tone: 'sage',
      title: 'Weekly Summary & Today Pulse',
      desc: 'Start every morning with today’s classes, a completion progress bar, 3-day Up Next feed, and a 7-day workload summary so busy weeks never sneak up on you.'
    },
    {
      iconName: 'scan',
      tone: '',
      title: 'Free Local Timetable Scan',
      desc: 'Upload a screenshot of your weekly timetable (or paste schedule text) and extract classes privately in your browser — no external upload required.'
    },
    {
      iconName: 'bell',
      tone: 'sage',
      title: 'Customizable Reminders & Focus Timer',
      desc: 'Set morning summary times, assignment lead-time reminders, and class reminders in Account settings, then work through tasks with the built-in Pomodoro timer.'
    },
    {
      iconName: 'shield',
      tone: 'terracotta',
      title: 'Offline-Ready Cached View',
      desc: 'The app shell and your latest synced Canvas courses and deadlines stay cached locally on your device so you can still check your timetable and due dates on spotty school Wi-Fi.'
    }
  ];

  const leadPreviewRows = [
    { color: '#2E8B73', course: 'AP Chemistry', meta: 'Lab Report 4, due Thu', grade: '93%' },
    { color: '#D96B43', course: 'Algebra II', meta: 'Chapter 6 Worksheet, 25 pts', grade: '91%' },
    { color: '#4A7BD0', course: 'English Literature', meta: 'Essay Draft, comment posted', grade: '95%' }
  ];

  return el(
    'section',
    { id: 'features', className: 'landing-section', 'aria-label': 'Core features' },
    markScrollReveal(
      el(
        'div',
        { className: 'section-intro' },
        el('h2', { className: 'heading-lg' }, 'Everything you need to stay ahead, without the clutter'),
        el(
          'p',
          { className: 'section-intro-desc' },
          'Built around typical school weeks: overdue triage, exam countdowns, weekly summaries, deadline reminders, and offline access when hallway Wi-Fi drops.'
        )
      ),
      'landing:features-intro'
    ),
    el(
      'div',
      { className: 'feature-grid' },
      markScrollReveal(
        el(
          'article',
          { className: 'feature-card feature-card-lead' },
          el(
            'div',
            { className: 'feature-lead-copy' },
            el('h3', { className: 'heading-md' }, leadFeature.title),
            el('p', {}, leadFeature.desc)
          ),
          el(
            'div',
            { className: 'feature-lead-preview', 'aria-label': 'Sample synced Canvas courses preview' },
            el(
              'div',
              { className: 'feature-lead-preview-head' },
              el('span', { className: 'mono' }, 'Example course snapshot'),
              el('span', { className: 'mono muted' }, 'Read-only')
            ),
            ...leadPreviewRows.map((row) =>
              el(
                'div',
                { className: 'feature-lead-row' },
                el('span', { className: 'feature-lead-dot', style: { backgroundColor: row.color }, 'aria-hidden': 'true' }),
                el(
                  'div',
                  { className: 'feature-lead-row-copy' },
                  el('strong', {}, row.course),
                  el('span', { className: 'muted' }, row.meta)
                ),
                el('span', { className: 'mono feature-lead-grade' }, row.grade)
              )
            )
          )
        ),
        'landing:feature:0'
      ),
      ...features.map((f, idx) =>
        markScrollReveal(
          el(
            'article',
            { className: `feature-card${idx >= 3 ? ' feature-card-half' : ''}` },
            el('div', { className: `platform-icon-box${f.tone ? ` ${f.tone}` : ''}` }, icon(f.iconName, 22)),
            el('h3', { className: 'heading-md' }, f.title),
            el('p', {}, f.desc)
          ),
          `landing:feature:${idx + 1}`
        )
      )
    )
  );
}

function renderInteractiveMotionShowcase({ onOpenDemo }) {
  let activeScene = 'sync';
  const stageHost = el('div', { className: 'showcase-stage' });
  const tabSyncBtn = el(
    'button',
    { type: 'button', role: 'tab', 'aria-selected': 'true', className: 'seg-btn active' },
    icon('refresh', 14),
    el('span', { className: 'cta-label-full' }, 'Canvas Read-Only Sync'),
    el('span', { className: 'cta-label-compact' }, 'Canvas Sync')
  );
  const tabScanBtn = el(
    'button',
    { type: 'button', role: 'tab', 'aria-selected': 'false', className: 'seg-btn' },
    icon('scan', 14),
    el('span', { className: 'cta-label-full' }, 'Timetable Screenshot Scan'),
    el('span', { className: 'cta-label-compact' }, 'Timetable Scan')
  );

  function renderScene() {
    tabSyncBtn.className = `seg-btn${activeScene === 'sync' ? ' active' : ''}`;
    tabSyncBtn.setAttribute('aria-selected', activeScene === 'sync' ? 'true' : 'false');
    tabScanBtn.className = `seg-btn${activeScene === 'scan' ? ' active' : ''}`;
    tabScanBtn.setAttribute('aria-selected', activeScene === 'scan' ? 'true' : 'false');

    if (activeScene === 'sync') {
      stageHost.replaceChildren(
        el(
          'div',
          { className: 'showcase-grid' },
          el(
            'div',
            { className: 'showcase-visual sync-flow' },
            el(
              'div',
              { className: 'showcase-node' },
              el('strong', {}, 'Canvas Token (Local Only)'),
              el('span', { className: 'muted' }, 'Never saved in cloud Firestore')
            ),
            el(
              'div',
              { className: 'showcase-connector', 'aria-hidden': 'true' },
              el('span', { className: 'showcase-pulse-dot' }),
              el('span', { className: 'mono showcase-connector-label' }, 'GET / Read-Only')
            ),
            el(
              'div',
              { className: 'showcase-node' },
              el('strong', {}, 'Canvas Courses & Grades'),
              el('span', { className: 'muted' }, 'Courses, due dates, scores, comments')
            ),
            el(
              'div',
              { className: 'showcase-connector', 'aria-hidden': 'true' },
              el('span', { className: 'showcase-pulse-dot delay' }),
              el('span', { className: 'mono showcase-connector-label' }, 'Synced')
            ),
            el(
              'div',
              { className: 'showcase-node highlight' },
              el('strong', {}, 'Today + Overdue + Countdowns'),
              el('span', { className: 'muted' }, 'Updated across Web, Android & iPhone')
            )
          ),
          el(
            'div',
            { className: 'showcase-copy stack-sm' },
            el('h3', { className: 'heading-md' }, 'See how read-only Canvas sync works'),
            el(
              'p',
              { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.6' } },
              'Your device sends read-only GET requests through the allowlisted proxy to fetch courses, assignments, announcements, grades, and teacher feedback. Your Canvas Access Token stays strictly on your device.'
            ),
            onOpenDemo
              ? el(
                  'div',
                  { style: { marginTop: '6px' } },
                  el(
                    'button',
                    { type: 'button', className: 'btn btn-primary btn-sm', onClick: onOpenDemo },
                    icon('play', 15),
                    'Try Interactive Demo Workspace'
                  )
                )
              : null
          )
        )
      );
    } else {
      stageHost.replaceChildren(
        el(
          'div',
          { className: 'showcase-grid' },
          el(
            'div',
            { className: 'showcase-visual scan-flow' },
            el(
              'div',
              { className: 'showcase-scan-frame' },
              el('div', { className: 'showcase-scan-beam', 'aria-hidden': 'true' }),
              el('div', { className: 'showcase-scan-row' }, el('span', { className: 'mono' }, '08:25'), el('strong', {}, 'English Literature'), el('span', { className: 'muted' }, 'B201')),
              el('div', { className: 'showcase-scan-row' }, el('span', { className: 'mono' }, '10:15'), el('strong', {}, 'AP Chemistry'), el('span', { className: 'muted' }, 'Lab 2')),
              el('div', { className: 'showcase-scan-row' }, el('span', { className: 'mono' }, '11:15'), el('strong', {}, 'Algebra II'), el('span', { className: 'muted' }, 'M104'))
            ),
            el(
              'div',
              { className: 'showcase-scan-result' },
              el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'Extracted locally in your browser — review every class, room, and time before saving.')
            )
          ),
          el(
            'div',
            { className: 'showcase-copy stack-sm' },
            el('h3', { className: 'heading-md' }, 'Turn a timetable screenshot into a weekly schedule'),
            el(
              'p',
              { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.6' } },
              'Upload a screenshot of your weekly timetable or paste plain schedule text. DueToday parses period times, class names, and rooms locally in your browser so you never have to type every period by hand.'
            ),
            onOpenDemo
              ? el(
                  'div',
                  { style: { marginTop: '6px' } },
                  el(
                    'button',
                    { type: 'button', className: 'btn btn-primary btn-sm', onClick: onOpenDemo },
                    icon('play', 15),
                    'Try Timetable Scan in Demo'
                  )
                )
              : null
          )
        )
      );
    }
  }

  tabSyncBtn.addEventListener('click', () => {
    activeScene = 'sync';
    renderScene();
  });
  tabScanBtn.addEventListener('click', () => {
    activeScene = 'scan';
    renderScene();
  });
  renderScene();

  return el(
    'section',
    { className: 'landing-section', 'aria-label': 'Interactive product preview' },
    markScrollReveal(
      el(
        'div',
        { className: 'showcase-band showcase-card stack-md' },
        el(
          'div',
          { className: 'row-between', style: { flexWrap: 'wrap', gap: '12px' } },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('h2', { className: 'heading-md' }, 'See Canvas sync & timetable scanning in action')
          ),
          el(
            'div',
            {
              className: 'segmented',
              role: 'tablist',
              'aria-label': 'Interactive preview mode',
              dataset: { lgSliderId: 'landing-showcase-tabs' }
            },
            tabSyncBtn,
            tabScanBtn
          )
        ),
        stageHost
      ),
      'landing:showcase'
    )
  );
}

function renderWorkflowSection() {
  const steps = [
    {
      num: '01',
      title: 'Sign in with Google or Email',
      desc: 'Create your private workspace in seconds. Use standard Google sign-in, or use Email & password / One-Time Email Link if school Wi-Fi blocks Google popups.'
    },
    {
      num: '02',
      title: 'Follow the Guided Setup',
      desc: 'Connect your read-only Canvas Access Token on your device, scan your timetable screenshot, and set reminder preferences — or skip for now.'
    },
    {
      num: '03',
      title: 'Plan, Focus & Sync Anywhere',
      desc: 'Triage overdue work, watch exam countdowns, run Pomodoro focus blocks, and view live grades across Web, Android, and your iPhone Home Screen.'
    }
  ];

  return el(
    'section',
    { id: 'how-it-works', className: 'landing-section', 'aria-label': 'How DueToday works' },
    markScrollReveal(
      el(
        'div',
        { className: 'section-intro' },
        el('h2', { className: 'heading-lg' }, 'From scattered tabs to clarity in three minutes')
      ),
      'landing:workflow-intro'
    ),
    el(
      'div',
      { className: 'workflow-grid' },
      ...steps.map((s) =>
        markScrollReveal(
          el(
            'div',
            { className: 'workflow-step' },
            el('span', { className: 'workflow-num' }, s.num),
            el('h3', { className: 'heading-md' }, s.title),
            el('p', {}, s.desc)
          ),
          `landing:step:${s.num}`
        )
      )
    )
  );
}

function renderCanvasWalkthroughSection({ onOpenPrivacy, onOpenTerms, onOpenAccessibility } = {}) {
  const tokenSteps = [
    {
      num: '01',
      iconName: 'account',
      title: 'Open Canvas Settings',
      path: 'Profile → Settings → Approved Integrations',
      desc: 'Sign into your school Canvas page, open Profile, go to Settings, and scroll down to Approved Integrations.'
    },
    {
      num: '02',
      iconName: 'plus',
      title: 'Generate a token',
      path: '+ New Access Token → "DueToday"',
      desc: 'Click "+ New Access Token", type "DueToday" as the purpose so you can recognize it later, and generate the token.'
    },
    {
      num: '03',
      iconName: 'copy',
      title: 'Copy & paste into DueToday',
      path: 'DueToday → Account → Connect Canvas',
      desc: 'Copy the generated token and paste it into DueToday. Your classes, assignments, and live grades sync right away.'
    },
    {
      num: '04',
      iconName: 'trash',
      title: 'Revoke anytime in Canvas',
      path: 'Profile → Settings → Approved Integrations',
      desc: 'Want to disconnect later? Delete the "DueToday" token in Canvas Settings at any time to immediately cut off access.'
    }
  ];

  const stepsHost = el(
    'div',
    { className: 'canvas-steps-grid' },
    ...tokenSteps.map((step) =>
      el(
        'article',
        { className: 'canvas-step-row' },
        el(
          'div',
          { className: 'canvas-step-marker' },
          el('span', { className: 'mono canvas-step-num' }, step.num),
          el('span', { className: 'canvas-step-icon', 'aria-hidden': 'true' }, icon(step.iconName, 16))
        ),
        el(
          'div',
          { className: 'canvas-step-body' },
          el('h3', { className: 'heading-md' }, step.title),
          el('div', { className: 'canvas-path-chip mono' }, step.path),
          el('p', {}, step.desc)
        )
      )
    )
  );

  return el(
    'section',
    { id: 'canvas-setup', className: 'landing-section', 'aria-label': 'How connecting Canvas works' },
    el(
      'div',
      { className: 'canvas-setup-split' },
      markScrollReveal(
        el(
          'div',
          { className: 'section-intro canvas-setup-intro' },
          el('h2', { className: 'heading-lg' }, 'How connecting Canvas works'),
          el(
            'p',
            { className: 'section-intro-desc' },
            'See the exact four steps to connect Canvas with a read-only, device-only Access Token before you create an account.'
          )
        ),
        'landing:canvas-intro'
      ),
      markScrollReveal(stepsHost, 'landing:canvas-steps')
    ),
    renderTrustBanner({ onOpenPrivacy, onOpenTerms, onOpenAccessibility })
  );
}

function renderCommunityAndChangelogSection({ onOpenFeedback }) {
  const updates = [
    {
      date: 'Dec 2026',
      title: 'Optional Read-Only Assistant Connector Key',
      desc: 'Added an optional Assistant connector card in Account settings on Web and Android so signed-in students can generate a personal read-only API key (shown once, stored only as a SHA-256 hash, never containing Canvas tokens, and revocable anytime) to let a personal assistant read their classes, assignments, and today/focus summary.'
    },
    {
      date: 'Dec 2026',
      title: 'Android-to-Web Port & Smooth Interactive Sliders',
      desc: 'Brought the full Android planner experience to the web with live Canvas sync, smooth pointer drag and horizontal scrolling across segmented and Mon–Sun day sliders, and matching edge fades on scrolling pill rows.'
    },
    {
      date: 'Dec 2026',
      title: 'Streamlined Planner & Feature Cleanup',
      desc: 'Removed .ics calendar export, JSON export and backup restore, the in-app Install on other devices card, and web Widgets (Android widgets stay available). Account deletion remains available in Account settings.'
    },
    {
      date: 'Dec 2026',
      title: 'Read-Only Canvas Sync & On-Device Timetable Scan',
      desc: 'Kept read-only Canvas API sync with device-only tokens, Session-Only Mode for shared computers, collapsible course announcements, and local browser timetable scanning.'
    }
  ];

  return el(
    'section',
    { id: 'updates', className: 'landing-section', 'aria-label': 'Recent updates and student feedback' },
    el(
      'div',
      { className: 'proof-grid' },
      markScrollReveal(
        el(
          'article',
          { className: 'proof-col stack-md' },
          el('h2', { className: 'heading-md' }, 'Recent updates'),
          el(
            'div',
            { className: 'changelog-list' },
            ...updates.map((u) =>
              el(
                'div',
                { className: 'changelog-item' },
                el('span', { className: 'mono changelog-date' }, u.date),
                el(
                  'div',
                  { className: 'stack-sm', style: { gap: '3px' } },
                  el('strong', { style: { fontSize: '14.5px' } }, u.title),
                  el('span', { className: 'muted', style: { fontSize: '13.5px', lineHeight: '1.55' } }, u.desc)
                )
              )
            )
          ),
          el(
            'div',
            { className: 'status-footnote' },
            icon('shield', 14),
            el(
              'span',
              {},
              'Live Canvas proxy target: ',
              el('code', { className: 'mono' }, 'hkaa.instructure.com'),
              ' (read-only GET allowlist).'
            )
          )
        ),
        'landing:proof:changelog'
      ),
      markScrollReveal(
        el(
          'article',
          { className: 'proof-col proof-col-secondary stack-md' },
          el('h2', { className: 'heading-md' }, 'Built with HKAA students'),
          el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.6' } },
            'DueToday is actively tested and improved with direct student feedback rather than fake reviews or inflated numbers. Verified student quotes and adoption milestones will only be published here with permission.'
          ),
          el(
            'div',
            { className: 'feedback-placeholder-box' },
            el('strong', { style: { fontSize: '13.5px' } }, 'Using DueToday at HKAA?'),
            el(
              'p',
              { className: 'muted', style: { margin: '0', fontSize: '13px', lineHeight: '1.5' } },
              'Found a bug, want a feature for exam week, or have a question? Send feedback directly to DueToday.'
            ),
            el(
              'div',
              { className: 'row-wrap', style: { gap: '8px', alignItems: 'center' } },
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-outline btn-sm',
                  onClick: () => {
                    if (typeof onOpenFeedback === 'function') {
                      onOpenFeedback({ category: 'feature' });
                    } else {
                      window.location.href = `mailto:${SUPPORT_EMAIL}?subject=DueToday%20Student%20Feedback`;
                    }
                  }
                },
                icon('mail', 15),
                'Send feedback directly to DueToday'
              ),
              el(
                'a',
                { href: `mailto:${SUPPORT_EMAIL}`, className: 'site-footer-link', style: { fontSize: '13px' } },
                SUPPORT_EMAIL
              )
            )
          )
        ),
        'landing:proof:feedback'
      )
    )
  );
}

function renderFaqSection() {
  const faqs = [
    {
      q: 'My Canvas access token isn’t working — what should I check?',
      a: 'Make sure the Canvas school domain is set to hkaa.instructure.com (without https://) and paste the entire token generated in Canvas → Profile → Settings → Approved Integrations → + New Access Token. If a token was deleted or expired in Canvas, generate a fresh one and paste it into Account → Manage Canvas.'
    },
    {
      q: 'Why aren’t my grades syncing?',
      a: 'Check that your Canvas Access Token is active in Account → Manage Canvas and tap Sync Now. If a specific class has no grade shown, check Account → Synced Courses → Grades & Avg to make sure the course isn’t toggled off, or note that some teachers hide overall totals in Canvas.'
    },
    {
      q: 'My school Google account or Chromebook blocks the Google sign-in popup. Can I still sign in?',
      a: 'Yes. In the Sign In dialog, choose Email & Password or One-Time Email Link instead of the Google popup. If you signed in with Google earlier on a personal device, you can set a school login password in Account → Set School Login Password (or send a one-time link to the same email) to access the exact same workspace.'
    },
    {
      q: 'How do I disconnect Canvas, revoke my token, or delete my data?',
      a: 'To stop Canvas sync, click Account → Manage Canvas → Disconnect, and delete the "DueToday" token in Canvas (Profile → Settings → Approved Integrations). Signing out wipes locally stored tokens and cached coursework immediately. Under Account → Your Data & Privacy, you can permanently delete your workspace data and account.'
    },
    {
      q: 'Why does Android show a warning when installing the APK?',
      a: 'Because DueToday is distributed directly from duetodays.com instead of the Google Play Store, Android automatically shows an "Unknown apps" or Play Protect prompt for every direct APK download. Only download the APK directly from https://duetodays.com and cancel if the source does not match.'
    },
    {
      q: 'Is DueToday free, and how can students or school IT reach support?',
      a: 'Yes, DueToday is completely free for HKAA students with zero ads and no paid features. Read-only Canvas API sync is allowlisted for hkaa.instructure.com. For support or school IT questions, email duetodaysupport@gmail.com.'
    }
  ];

  return el(
    'section',
    { id: 'faq', className: 'landing-section', 'aria-label': 'Frequently asked questions' },
    el(
      'div',
      { className: 'faq-split' },
      markScrollReveal(
        el(
          'div',
          { className: 'section-intro faq-intro' },
          el('h2', { className: 'heading-lg' }, 'Common questions'),
          el(
            'p',
            { className: 'section-intro-desc' },
            'Troubleshooting Canvas tokens, grades, school Chromebooks, Android installs, and how to delete your data anytime.'
          )
        ),
        'landing:faq-intro'
      ),
      el(
        'div',
        { className: 'faq-list' },
        ...faqs.map((item, idx) =>
          markScrollReveal(
            el(
              'details',
              { className: 'faq-item', open: idx === 0 },
              el(
                'summary',
                { className: 'faq-summary' },
                el('span', {}, item.q),
                el('span', { className: 'faq-chevron', 'aria-hidden': 'true' }, icon('plus', 16))
              ),
              el('p', { className: 'faq-answer' }, item.a)
            ),
            `landing:faq:${idx}`
          )
        )
      )
    )
  );
}

function renderTrustBanner({ onOpenPrivacy, onOpenTerms, onOpenAccessibility } = {}) {
  return markScrollReveal(
    el(
      'section',
      { className: 'trust-banner', 'aria-label': 'Privacy and data security' },
      el(
        'div',
        { className: 'stack-sm', style: { gap: '8px', maxWidth: '640px' } },
        el('h2', { className: 'heading-md' }, 'Your academic data stays strictly yours'),
        el(
          'p',
          { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.55' } },
          'Your courses, deadlines, and notes are isolated under your authenticated Firebase account. Delete Anytime — remove your workspace and account in Account settings. Zero ads, never sold.'
        )
      ),
      el(
        'div',
        { className: 'stack-sm', style: { gap: '10px', flexShrink: '0' } },
        el(
          'div',
          { className: 'row-wrap', style: { gap: '8px' } },
          el(
            'a',
            {
              href: './privacy.html',
              className: 'btn btn-sm trust-privacy-btn',
              onClick: (e) => handlePrivacyLinkClick(e, onOpenPrivacy)
            },
            'Read Privacy Policy'
          ),
          el(
            'a',
            {
              href: './terms.html',
              className: 'btn btn-sm trust-privacy-btn',
              onClick: (e) => handleTermsLinkClick(e, onOpenTerms)
            },
            'Terms of Use'
          ),
          el(
            'a',
            {
              href: './accessibility.html',
              className: 'btn btn-sm trust-privacy-btn',
              onClick: (e) => handleAccessibilityLinkClick(e, onOpenAccessibility)
            },
            'Accessibility'
          )
        )
      )
    ),
    'landing:trust'
  );
}

function renderClosingCtaSection({
  user,
  firebaseReady,
  onGetStarted,
  onOpenDemo,
  onOpenWorkspace
}) {
  return markScrollReveal(
    el(
      'section',
      { className: 'closing-cta-card', 'aria-label': 'Get started with DueToday' },
    el(
      'div',
      { className: 'closing-cta-copy' },
      el('h2', { className: 'closing-cta-heading' }, 'Bring your Canvas assignments, grades, and timetable together.'),
      el(
        'p',
        { className: 'closing-cta-desc' },
        'Explore the sample workspace first, or sign in with Google or Email and connect Canvas whenever you’re ready.'
      ),
      el(
        'div',
        { className: 'closing-cta-trust' },
        el('span', { className: 'hero-highlight-item' }, icon('shield', 15), 'Read-only Canvas access'),
        el('span', { className: 'hero-highlight-item' }, icon('lock', 15), 'Token stays on your device'),
        el('span', { className: 'hero-highlight-item' }, icon('screen', 15), 'Session-only mode for shared computers'),
        el('span', { className: 'hero-highlight-item' }, icon('check', 15), 'Zero ads · Free for students')
      )
    ),
    el(
      'div',
      { className: 'closing-cta-actions' },
      user
        ? el(
            'button',
            { type: 'button', className: 'btn hero-btn-primary', onClick: onOpenWorkspace },
            icon('today', 18),
            'Open My Workspace'
          )
        : [
            el(
              'button',
              {
                type: 'button',
                className: 'btn hero-btn-primary',
                disabled: !firebaseReady,
                onClick: onGetStarted
              },
              'Get started',
              icon('arrowRight', 17)
            ),
            onOpenDemo
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn hero-btn-secondary',
                    onClick: onOpenDemo
                  },
                  icon('play', 16),
                  'Try Interactive Demo'
                )
              : null
          ]
    )
    ),
    'landing:closing-cta'
  );
}

function renderSiteFooter({ buildInfo, apkUrl, apkFilename, appVersion = '', onOpenFeedback, onOpenPrivacy, onOpenTerms, onOpenAccessibility }) {
  const versionParts = [];
  if (appVersion) versionParts.push(`Web ${appVersion}`);
  if (buildInfo?.versionName) {
    versionParts.push(`Android v${buildInfo.versionName}`);
  }
  const buildLabel = versionParts.length ? versionParts.join(' / ') : 'Web App Ready';
  const currentYear = new Date().getFullYear();
  return el(
    'footer',
    { className: 'site-footer', style: { '--stagger-i': '5' } },
    el(
      'div',
      { className: 'site-footer-grid' },
      el(
        'div',
        { className: 'site-footer-col site-footer-brand-col' },
        el(
          'div',
          { className: 'site-footer-brand-row' },
          el(
            'a',
            { href: '#top', className: 'brand-lockup brand-link' },
            el('img', { src: './icons/icon.svg', alt: 'DueToday', className: 'brand-icon', width: '32', height: '32' }),
            el('span', { className: 'brand-name', style: { fontSize: '16px' } }, 'DueToday')
          ),
          el('span', { className: 'mono site-footer-mobile-build' }, buildLabel)
        ),
        el(
          'p',
          { className: 'muted site-footer-blurb', style: { margin: '0', fontSize: '13.5px', maxWidth: '340px' } },
          'DueToday (duetodays.com) — an independent student academic planner uniting Canvas LMS deadlines, schedules, live grades, focus sessions, and study notes.'
        )
      ),
      el(
        'div',
        { className: 'site-footer-col site-footer-links-col' },
        el('span', { className: 'site-footer-heading' }, 'Product'),
        el('a', { href: '#features', className: 'site-footer-link' }, 'Features'),
        el('a', { href: '#canvas-setup', className: 'site-footer-link' }, 'Connecting Canvas'),
        el('a', { href: '#get-app', className: 'site-footer-link' }, 'Platforms & Downloads'),
        el('a', { href: '#faq', className: 'site-footer-link' }, 'FAQ & Help'),
        el('a', { href: apkUrl, download: apkFilename, className: 'site-footer-link' }, 'Android APK')
      ),
      el(
        'div',
        { className: 'site-footer-col site-footer-links-col' },
        el('span', { className: 'site-footer-heading' }, 'Legal & Support'),
        el(
          'a',
          {
            href: './privacy.html',
            className: 'site-footer-link',
            onClick: (e) => handlePrivacyLinkClick(e, onOpenPrivacy)
          },
          'Privacy Policy'
        ),
        el(
          'a',
          {
            href: './terms.html',
            className: 'site-footer-link',
            onClick: (e) => handleTermsLinkClick(e, onOpenTerms)
          },
          'Terms of Use'
        ),
        el(
          'a',
          {
            href: './accessibility.html',
            className: 'site-footer-link',
            onClick: (e) => handleAccessibilityLinkClick(e, onOpenAccessibility)
          },
          'Accessibility'
        ),
        el(
          'a',
          {
            href: `mailto:${SUPPORT_EMAIL}`,
            className: 'site-footer-link site-footer-email-link'
          },
          SUPPORT_EMAIL
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'site-footer-link site-footer-feedback-btn',
            style: { background: 'transparent', border: '0', padding: '0', textAlign: 'left', font: 'inherit', cursor: 'pointer' },
            onClick: () => {
              if (typeof onOpenFeedback === 'function') {
                onOpenFeedback({ category: 'bug' });
              } else {
                window.location.href = `mailto:${SUPPORT_EMAIL}?subject=DueToday%20Support`;
              }
            }
          },
          el('span', { className: 'cta-label-full' }, 'Send feedback directly to DueToday'),
          el('span', { className: 'cta-label-compact' }, 'Feedback')
        )
      )
    ),
    el(
      'div',
      { className: 'site-footer-bottom' },
      el('span', { className: 'site-footer-copyright' }, `© ${currentYear} DueToday (duetodays.com), made by Jeffrey, independent student project`),
      el('span', { className: 'mono site-footer-build', style: { fontSize: '12px' } }, buildLabel)
    )
  );
}

function renderAndroidCard({ platform, apkUrl, apkFilename, versionLabel, sizeLabel, builtDate }) {
  const hasReleaseMeta = Boolean(versionLabel || sizeLabel || builtDate);

  const metaItems = [];
  if (versionLabel) metaItems.push(versionLabel);
  if (builtDate) metaItems.push(`Released ${builtDate}`);
  if (sizeLabel) metaItems.push(sizeLabel);

  return el(
    'article',
    { className: `platform-card${platform.isAndroid ? ' recommended' : ''}` },
    el('div', { className: 'platform-icon-box sage' }, icon('android', 23)),
    el(
      'div',
      { className: 'stack-sm', style: { gap: '6px' } },
      el('h3', { className: 'heading-md' }, 'Android App (Direct APK)'),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '14px' } },
        'Native Android app with Canvas API sync, home screen widgets, timetable scanning, and local deadline notifications.'
      )
    ),
    hasReleaseMeta
      ? el('p', { className: 'muted mono', style: { margin: '0', fontSize: '12px' } }, metaItems.join(' · '))
      : null,
    el(
      'ol',
      { className: 'step-list' },
      el('li', {}, `Download ${apkFilename} directly from duetodays.com on your Android phone.`),
      el('li', {}, 'Open the APK from Chrome downloads or your Files app.'),
      el('li', {}, 'Allow "Install unknown apps" for your browser when prompted, then tap Install.')
    ),
    el(
      'details',
      { className: 'apk-trust-box' },
      el(
        'summary',
        { className: 'apk-trust-summary' },
        icon('shield', 14),
        'Why Android shows a warning'
      ),
      el(
        'p',
        { className: 'apk-trust-text' },
        'Android warns on every APK downloaded outside Google Play. Only download DueToday directly from ',
        el('code', { className: 'mono' }, 'https://duetodays.com'),
        '.'
      )
    ),
    el(
      'div',
      { className: 'platform-card-cta stack-sm', style: { gap: '8px' } },
      el(
        'a',
        { href: apkUrl, download: apkFilename, className: 'btn btn-primary btn-block' },
        icon('download', 18),
        `Download ${apkFilename}`
      )
    )
  );
}

function renderIosCard({ platform, onOpenIosGuide }) {
  return el(
    'article',
    { className: `platform-card${platform.isIOS ? ' recommended' : ''}` },
    el('div', { className: 'platform-icon-box terracotta' }, icon('apple', 23)),
    el(
      'div',
      { className: 'stack-sm', style: { gap: '6px' } },
      el('h3', { className: 'heading-md' }, 'iPhone & iPad Home Screen App (PWA)'),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '14px' } },
        'Not on the App Store — add DueToday directly from Safari to your Home Screen as a full-screen web app with live cloud sync.'
      )
    ),
    el(
      'ol',
      { className: 'step-list' },
      el('li', {}, 'Open duetodays.com in Safari on your iPhone or iPad.'),
      el('li', {}, 'Tap the Share icon at the bottom of Safari.'),
      el('li', {}, 'Select "Add to Home Screen", then tap Add.')
    ),
    el(
      'div',
      { className: 'platform-card-cta' },
      el(
        'button',
        { type: 'button', className: 'btn btn-primary btn-block', onClick: onOpenIosGuide },
        icon('shareIos', 18),
        platform.isStandalone ? 'View Home Screen Setup Info' : 'iPhone Home Screen Guide'
      )
    )
  );
}

function renderWebCard({ platform, user, firebaseReady, onOpenSignIn, onOpenWorkspace, onOpenDemo }) {
  return el(
    'article',
    { className: `platform-card${platform.isDesktop ? ' recommended' : ''}` },
    el('div', { className: 'platform-icon-box' }, icon('globe', 23)),
    el(
      'div',
      { className: 'stack-sm', style: { gap: '6px' } },
      el('h3', { className: 'heading-md' }, 'Web Workspace'),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '14px' } },
        'Use your full planner in any laptop or Chromebook browser. Sign in with Google, Email & password, or a One-Time Email Link on restricted school Wi-Fi.'
      )
    ),
    el(
      'p',
      { className: 'muted', style: { margin: '0', fontSize: '13px', lineHeight: '1.5' } },
      'Works on shared school computers too — enable Session-Only Mode when linking Canvas so your token clears automatically when you close the tab.'
    ),
    el(
      'div',
      { className: 'platform-card-cta' },
      user
        ? el(
            'button',
            { type: 'button', className: 'btn btn-primary btn-block', onClick: onOpenWorkspace },
            icon('today', 18),
            'Open My Workspace'
          )
        : el(
            'div',
            { className: 'stack-sm', style: { gap: '8px' } },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-block',
                disabled: !firebaseReady,
                onClick: onOpenSignIn
              },
              icon('globe', 18),
              'Sign In / Create Account'
            ),
            onOpenDemo
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-tonal btn-block',
                    onClick: onOpenDemo
                  },
                  icon('play', 16),
                  'Explore Interactive Demo'
                )
              : null
          )
    )
  );
}

function renderDedicatedGuideSection({ id, heading, desc, pillars = [], detailsTitle = '', details = [], actions = [] }) {
  return el(
    'section',
    { id, className: 'landing-section subpage-guide-section', 'aria-label': heading },
    el(
      'div',
      { className: 'section-intro' },
      el('h2', { className: 'heading-lg subpage-guide-heading' }, heading),
      el('p', { className: 'section-intro-desc' }, desc)
    ),
    pillars.length
      ? el(
          'div',
          { className: 'subpage-guide-grid' },
          ...pillars.map((pillar) =>
            el(
              'article',
              { className: 'subpage-guide-card' },
              el(
                'div',
                { className: 'subpage-guide-card-head' },
                el('span', { className: 'subpage-guide-icon', 'aria-hidden': 'true' }, icon(pillar.iconName, 18)),
                el('h3', { className: 'heading-md' }, pillar.title)
              ),
              el('p', {}, pillar.body)
            )
          )
        )
      : null,
    details.length
      ? el(
          'div',
          { className: 'subpage-guide-detail-block' },
          detailsTitle ? el('h3', { className: 'heading-md' }, detailsTitle) : null,
          el(
            'ul',
            { className: 'subpage-guide-list' },
            ...details.map((line) => el('li', {}, line))
          )
        )
      : null,
    actions.length
      ? el('div', { className: 'subpage-guide-actions' }, ...actions)
      : null
  );
}


