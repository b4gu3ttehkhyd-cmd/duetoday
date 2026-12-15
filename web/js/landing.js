import { el, icon } from './dom.js?v=84';
import { formatFileSize } from './formatters.js?v=30';

function resolveApkDownload(buildInfo) {
  const shortSha = buildInfo?.commitSha ? String(buildInfo.commitSha).slice(0, 7) : '';
  const apkFilename = buildInfo?.apkFilename || (shortSha ? `DueToday-${shortSha}.apk` : 'DueToday.apk');
  const baseUrl = buildInfo?.apkUrl || './downloads/DueToday.apk';
  const params = [];
  if (shortSha) params.push(`v=${encodeURIComponent(shortSha)}`);
  if (buildInfo?.builtAtMs) params.push(`t=${encodeURIComponent(String(buildInfo.builtAtMs))}`);
  const sep = baseUrl.includes('?') ? '&' : '?';
  const apkUrl = params.length ? `${baseUrl}${sep}${params.join('&')}` : baseUrl;
  return { apkUrl, apkFilename, shortSha };
}

export function renderLandingHub({
  platform,
  user,
  firebaseReady,
  authBusy,
  authError,
  buildInfo,
  theme,
  onToggleTheme,
  onSignIn,
  onSignInEmail,
  onOpenWorkspace,
  onOpenIosGuide,
  animateEnter = false
}) {
  const { apkUrl, apkFilename, shortSha } = resolveApkDownload(buildInfo);
  const versionLabel = buildInfo?.versionName
    ? `v${buildInfo.versionName}${shortSha ? ` (${shortSha})` : ''}`
    : 'Latest Build';
  const sizeLabel = buildInfo?.sizeBytes ? formatFileSize(buildInfo.sizeBytes) : null;
  const builtDate = buildInfo?.builtAtIso
    ? new Date(buildInfo.builtAtIso).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
      })
    : null;

  const isUnauthorizedDomain = authError?.code === 'auth/unauthorized-domain';

  const heroCtas = [];
  const heroSecondaryLinks = [];

  if (user) {
    heroCtas.push(
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-light', onClick: onOpenWorkspace },
        icon('today', 18),
        'Open My Workspace',
        icon('arrowRight', 16)
      ),
      el(
        'a',
        { href: '#get-app', className: 'btn hero-btn-ghost' },
        icon('download', 17),
        'Get Mobile Apps'
      )
    );
  } else if (platform.isAndroid) {
    heroCtas.push(
      el(
        'a',
        { href: apkUrl, download: apkFilename, className: 'btn hero-btn-accent' },
        icon('download', 18),
        'Download Android APK'
      ),
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-light', disabled: authBusy || !firebaseReady, onClick: onSignInEmail },
        icon('mail', 18),
        'Continue with Email'
      )
    );
    heroSecondaryLinks.push(
      el(
        'button',
        { type: 'button', className: 'hero-text-link', disabled: authBusy || !firebaseReady, onClick: onSignIn },
        icon('globe', 15),
        authBusy ? 'Signing in…' : 'Sign in with Google'
      )
    );
  } else if (platform.isIOS) {
    heroCtas.push(
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-light', disabled: authBusy || !firebaseReady, onClick: onSignInEmail },
        icon('mail', 18),
        'Sign In with Email'
      ),
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-accent', onClick: onOpenIosGuide },
        icon('apple', 18),
        platform.isStandalone ? (platform.isIPad ? 'Installed on iPad' : 'Installed on iOS') : 'Add to Home Screen'
      )
    );
    heroSecondaryLinks.push(
      el(
        'button',
        { type: 'button', className: 'hero-text-link', disabled: authBusy || !firebaseReady, onClick: onSignIn },
        icon('globe', 15),
        authBusy ? 'Signing in…' : 'Sign in with Google'
      )
    );
  } else {
    heroCtas.push(
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-light', disabled: authBusy || !firebaseReady, onClick: onSignInEmail },
        icon('mail', 18),
        'Sign In with Email'
      ),
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-ghost', disabled: authBusy || !firebaseReady, onClick: onSignIn },
        icon('globe', 18),
        authBusy ? 'Signing in…' : 'Continue with Google'
      )
    );
    heroSecondaryLinks.push(
      el(
        'a',
        { href: apkUrl, download: apkFilename, className: 'hero-text-link' },
        icon('android', 15),
        'Download Android APK'
      ),
      el(
        'button',
        { type: 'button', className: 'hero-text-link', onClick: onOpenIosGuide },
        icon('apple', 15),
        'Install on iPhone & iPad'
      )
    );
  }

  const navActions = [
    el(
      'button',
      {
        type: 'button',
        className: 'icon-btn',
        'aria-label': 'Switch color theme',
        title: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
        onClick: onToggleTheme
      },
      icon(theme === 'dark' ? 'sun' : 'moon', 19)
    )
  ];
  if (user) {
    navActions.push(
      el(
        'button',
        { type: 'button', className: 'btn btn-primary btn-sm', onClick: onOpenWorkspace },
        'Open Workspace'
      )
    );
  } else {
    navActions.push(
      el(
        'button',
        { type: 'button', className: 'btn btn-outline btn-sm', disabled: authBusy || !firebaseReady, onClick: onSignInEmail },
        icon('mail', 15),
        'Email'
      ),
      el(
        'button',
        { type: 'button', className: 'btn btn-primary btn-sm', disabled: authBusy || !firebaseReady, onClick: onSignIn },
        authBusy ? 'Signing in…' : 'Sign In'
      )
    );
  }

  const callouts = [];
  if (isUnauthorizedDomain) {
    callouts.push(
      el(
        'div',
        { className: 'info-callout warn' },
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
        { className: 'info-callout error' },
        el('strong', {}, 'Sign-in could not be completed'),
        el('span', {}, authError.message)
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
          'When published through the GitHub Pages workflow, DueToday connects automatically to your Firebase cloud database.'
        )
      )
    );
  }

  return el(
    'div',
    { className: 'landing-shell', id: 'top' },
    el(
      'header',
      { className: 'landing-topbar' },
      el(
        'div',
        { className: 'landing-nav' },
        el(
          'a',
          { href: '#top', className: 'brand-lockup brand-link' },
          el('img', { src: './icons/icon.svg', alt: 'DueToday icon', className: 'brand-icon', width: '38', height: '38' }),
          el(
            'div',
            { className: 'brand-text' },
            el('span', { className: 'brand-name' }, 'DueToday'),
            el('span', { className: 'brand-tagline' }, 'Academic Planner')
          )
        ),
        el(
          'nav',
          { className: 'landing-nav-links', 'aria-label': 'Section navigation' },
          el('a', { href: '#features', className: 'landing-nav-link' }, 'Features'),
          el('a', { href: '#how-it-works', className: 'landing-nav-link' }, 'How It Works'),
          el('a', { href: '#get-app', className: 'landing-nav-link' }, 'Platforms'),
          el('a', { href: './privacy.html', className: 'landing-nav-link' }, 'Privacy')
        ),
        el('div', { className: 'landing-nav-actions' }, ...navActions)
      )
    ),
    el(
      'main',
      { className: `landing-inner${animateEnter ? ' anim-landing-enter' : ''}` },
      ...callouts,
      el(
        'section',
        { className: 'hero-card', style: { '--stagger-i': '0' }, 'aria-label': 'Product overview' },
        el(
          'div',
          { className: 'hero-grid' },
          el(
            'div',
            { className: 'hero-copy' },
            el(
              'span',
              { className: 'hero-pill' },
              el('span', { className: 'hero-pill-dot', 'aria-hidden': 'true' }),
              'CANVAS LMS SYNC • ANDROID • IOS • WEB'
            ),
            el('h1', { className: 'hero-headline' }, 'Every class, grade & deadline in one calm hub.'),
            el(
              'p',
              { className: 'hero-subtitle' },
              'DueToday brings your Canvas coursework, weekly timetable, live grades, focus timer, and AI study assistant together — synced in real time across your phone, tablet, and browser.'
            ),
            el('div', { className: 'hero-cta-row' }, ...heroCtas),
            heroSecondaryLinks.length
              ? el('div', { className: 'hero-secondary-links' }, ...heroSecondaryLinks)
              : null,
            el(
              'div',
              { className: 'hero-highlights' },
              heroHighlight('Automatic Canvas LMS sync'),
              heroHighlight('School Wi-Fi email login'),
              heroHighlight('Private cloud workspace')
            )
          ),
          renderHeroPreviewWindow()
        )
      ),
      renderFeaturesSection(),
      renderWorkflowSection(),
      el(
        'section',
        { id: 'get-app', className: 'landing-section', style: { '--stagger-i': '3' }, 'aria-label': 'Download and install options' },
        el(
          'div',
          { className: 'section-intro' },
          el('span', { className: 'eyebrow' }, 'CROSS-PLATFORM ACCESS'),
          el('h2', { className: 'heading-lg' }, 'Available on every device you study with'),
          el(
            'p',
            { className: 'section-intro-desc' },
            'Start on your laptop in class and pick up right where you left off on Android or iPhone. One account keeps everything effortlessly in sync.'
          )
        ),
        el(
          'div',
          { className: 'platform-grid' },
          renderAndroidCard({ platform, apkUrl, apkFilename, versionLabel, sizeLabel, builtDate, buildInfo }),
          renderIosCard({ platform, onOpenIosGuide }),
          renderWebCard({ platform, user, firebaseReady, authBusy, onSignIn, onSignInEmail, onOpenWorkspace })
        )
      ),
      renderTrustBanner(),
      renderSiteFooter({ buildInfo, apkUrl, apkFilename })
    )
  );
}

function heroHighlight(text) {
  return el('span', { className: 'hero-highlight-item' }, icon('check', 15), text);
}

function renderHeroPreviewWindow() {
  return el(
    'div',
    { className: 'hero-preview-window', 'aria-label': 'DueToday workspace preview' },
    el(
      'div',
      { className: 'hero-window-bar' },
      el('div', { className: 'hero-window-dots', 'aria-hidden': 'true' }, el('span'), el('span'), el('span')),
      el('span', { className: 'hero-window-status' }, el('span', { className: 'hero-pill-dot', 'aria-hidden': 'true' }), 'Synced • Canvas LMS')
    ),
    el(
      'div',
      { className: 'hero-window-body' },
      el(
        'div',
        { className: 'hero-mini-pulse' },
        el(
          'div',
          { className: 'hero-mini-stats' },
          el('div', { className: 'hero-mini-stat' }, el('strong', {}, '4'), el('span', {}, 'Classes Today')),
          el('div', { className: 'hero-mini-stat' }, el('strong', {}, '2'), el('span', {}, 'Due Today')),
          el('div', { className: 'hero-mini-stat' }, el('strong', {}, '94%'), el('span', {}, 'Avg Grade'))
        ),
        el('div', { className: 'hero-mini-bar', 'aria-hidden': 'true' }, el('div', { className: 'hero-mini-bar-fill' }))
      ),
      el(
        'div',
        { className: 'hero-mini-list' },
        heroPreviewItem('#7AD1B8', 'CHEM 201 · Organic Lab', '10:30 AM – 12:00 PM · Science 204', 'In 20m', 'live'),
        heroPreviewItem('#F08A62', 'Problem Set 6: Linear Maps', 'MATH 240 · Canvas Assignment · 25 pts', 'Due 11:59 PM', 'urgent'),
        heroPreviewItem('#9EC2F7', 'Midterm Review Notes', 'Pinned reminder · Focus timer linked', 'Synced', 'info')
      ),
      el(
        'div',
        { className: 'hero-mini-ai' },
        el(
          'span',
          { className: 'row-gap', style: { gap: '7px' } },
          icon('sparkle', 15),
          'Gemini Study Helper grounded in your schedule'
        ),
        el('span', { className: 'mono', style: { fontSize: '10.5px', opacity: '0.85' } }, 'Ready')
      )
    )
  );
}

function heroPreviewItem(accentColor, title, subtitle, pillText, pillType) {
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
    el('span', { className: `hero-mini-pill ${pillType}` }, pillText)
  );
}

function renderFeaturesSection() {
  const features = [
    {
      iconName: 'cloud',
      tone: '',
      title: 'Canvas LMS Auto-Sync',
      desc: 'Connect via Canvas API token or calendar feed to keep assignments, live course grades, and announcements automatically up to date.'
    },
    {
      iconName: 'today',
      tone: 'sage',
      title: 'Calm Today Dashboard',
      desc: 'See today’s classes, overdue items needing attention, upcoming 3-day deadlines, and your daily progress bar in a single structured feed.'
    },
    {
      iconName: 'scan',
      tone: 'terracotta',
      title: 'Timetable & Schedule Scan',
      desc: 'Organize lectures and labs by day with live "Starting soon" status badges — or upload a schedule screenshot to import sessions automatically.'
    },
    {
      iconName: 'sparkle',
      tone: '',
      title: 'Context-Aware Gemini Helper',
      desc: 'Ask study questions with your courses and deadlines already in context, attach photos or PDFs, and save helpful replies straight to Notes.'
    },
    {
      iconName: 'timer',
      tone: 'sage',
      title: 'Built-In Focus Timer',
      desc: 'Run Pomodoro focus and break cycles linked directly to a Canvas assignment or personal note to keep study sessions intentional.'
    },
    {
      iconName: 'notes',
      tone: 'terracotta',
      title: 'Notes, Pins & Reminders',
      desc: 'Capture quick lecture reminders, pin priority checklists, and check off completed work with instant undo across all your devices.'
    }
  ];

  return el(
    'section',
    { id: 'features', className: 'landing-section', style: { '--stagger-i': '1' }, 'aria-label': 'Core features' },
    el(
      'div',
      { className: 'section-intro' },
      el('span', { className: 'eyebrow' }, 'BUILT FOR REAL SEMESTERS'),
      el('h2', { className: 'heading-lg' }, 'Everything you need to stay ahead, without the clutter'),
      el(
        'p',
        { className: 'section-intro-desc' },
        'Designed around how students actually manage a week of classes, Canvas submissions, and exam preparation.'
      )
    ),
    el(
      'div',
      { className: 'feature-grid' },
      ...features.map((f) =>
        el(
          'article',
          { className: 'feature-card' },
          el('div', { className: `platform-icon-box${f.tone ? ` ${f.tone}` : ''}` }, icon(f.iconName, 22)),
          el('h3', { className: 'heading-md' }, f.title),
          el('p', {}, f.desc)
        )
      )
    )
  );
}

function renderWorkflowSection() {
  const steps = [
    {
      num: '01',
      title: 'Sign in with Google or Email',
      desc: 'Create your private workspace in seconds. Use standard Google sign-in or Gmail & password on school networks that restrict OAuth popups.'
    },
    {
      num: '02',
      title: 'Link Canvas & Your Schedule',
      desc: 'Connect your school Canvas LMS for live grades and deadlines, then add classes manually or scan your timetable screenshot.'
    },
    {
      num: '03',
      title: 'Plan, Focus & Sync Anywhere',
      desc: 'Check off assignments, run Pomodoro study blocks, and ask Gemini for help — every change syncs immediately to Android, iOS, and Web.'
    }
  ];

  return el(
    'section',
    { id: 'how-it-works', className: 'landing-section', style: { '--stagger-i': '2' }, 'aria-label': 'How DueToday works' },
    el(
      'div',
      { className: 'section-intro' },
      el('span', { className: 'eyebrow' }, 'HOW IT WORKS'),
      el('h2', { className: 'heading-lg' }, 'From scattered tabs to clarity in three minutes')
    ),
    el(
      'div',
      { className: 'workflow-grid' },
      ...steps.map((s) =>
        el(
          'div',
          { className: 'workflow-step' },
          el('span', { className: 'workflow-num' }, s.num),
          el('h3', { className: 'heading-md' }, s.title),
          el('p', {}, s.desc)
        )
      )
    )
  );
}

function renderTrustBanner() {
  return el(
    'section',
    { className: 'trust-banner', style: { '--stagger-i': '4' }, 'aria-label': 'Privacy and data security' },
    el(
      'div',
      { className: 'stack-sm', style: { gap: '8px', maxWidth: '640px' } },
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px' } },
        icon('shield', 18),
        el('span', { className: 'eyebrow', style: { color: 'var(--tertiary)' } }, 'PRIVACY-FIRST ARCHITECTURE')
      ),
      el('h2', { className: 'heading-md' }, 'Your academic data stays strictly yours'),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.55' } },
        'Your courses, deadlines, and notes are isolated under your authenticated Firebase account. DueToday has zero third-party ads and never sells or shares student information.'
      )
    ),
    el(
      'div',
      { className: 'stack-sm', style: { gap: '10px', flexShrink: '0' } },
      el(
        'div',
        { className: 'trust-pills' },
        el('span', { className: 'badge badge-tertiary' }, 'Isolated Firestore Workspace'),
        el('span', { className: 'badge badge-neutral' }, 'No Ads or Tracking')
      ),
      el('a', { href: './privacy.html', className: 'btn btn-outline btn-sm' }, 'Read Privacy Policy', icon('arrowRight', 15))
    )
  );
}

function renderSiteFooter({ buildInfo, apkUrl, apkFilename }) {
  const buildLabel = buildInfo?.commitSha ? `Build ${buildInfo.commitSha.slice(0, 7)}` : 'PWA Ready';
  return el(
    'footer',
    { className: 'site-footer', style: { '--stagger-i': '5' } },
    el(
      'div',
      { className: 'site-footer-grid' },
      el(
        'div',
        { className: 'site-footer-col' },
        el(
          'div',
          { className: 'brand-lockup' },
          el('img', { src: './icons/icon.svg', alt: 'DueToday', className: 'brand-icon', width: '32', height: '32' }),
          el('span', { className: 'brand-name', style: { fontSize: '16px' } }, 'DueToday')
        ),
        el(
          'p',
          { className: 'muted', style: { margin: '0', fontSize: '13.5px', maxWidth: '340px' } },
          'A calm academic planner uniting Canvas LMS deadlines, schedules, live grades, focus sessions, and AI study assistance.'
        )
      ),
      el(
        'div',
        { className: 'site-footer-col' },
        el('span', { className: 'site-footer-heading' }, 'Product'),
        el('a', { href: '#features', className: 'site-footer-link' }, 'Features'),
        el('a', { href: '#how-it-works', className: 'site-footer-link' }, 'How It Works'),
        el('a', { href: '#get-app', className: 'site-footer-link' }, 'Platforms & Downloads'),
        el('a', { href: apkUrl, download: apkFilename, className: 'site-footer-link' }, 'Android APK')
      ),
      el(
        'div',
        { className: 'site-footer-col' },
        el('span', { className: 'site-footer-heading' }, 'Legal & Support'),
        el('a', { href: './privacy.html', className: 'site-footer-link' }, 'Privacy Policy'),
        el('a', { href: 'mailto:b4gu3ttehkhyd@gmail.com', className: 'site-footer-link' }, 'Contact Support')
      )
    ),
    el(
      'div',
      { className: 'site-footer-bottom' },
      el('span', {}, '© DueToday Academic Planner · Real-time Firebase Sync'),
      el('span', { className: 'mono', style: { fontSize: '12px' } }, buildLabel)
    )
  );
}

function renderAndroidCard({ platform, apkUrl, apkFilename, versionLabel, sizeLabel, builtDate, buildInfo }) {
  const metaItems = [versionLabel];
  if (sizeLabel) metaItems.push(sizeLabel);
  if (builtDate) metaItems.push(`Built ${builtDate}`);
  if (!buildInfo) metaItems.push('Auto-built Release');

  return el(
    'article',
    { className: `platform-card${platform.isAndroid ? ' recommended' : ''}` },
    el(
      'div',
      { className: 'row-between' },
      el('div', { className: 'platform-icon-box sage' }, icon('android', 23)),
      platform.isAndroid ? el('span', { className: 'badge badge-tertiary' }, 'Recommended for You') : null
    ),
    el(
      'div',
      { className: 'stack-sm', style: { gap: '6px' } },
      el('h3', { className: 'heading-md' }, 'Android App (APK)'),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '14px' } },
        'Full native Android app with Canvas API sync, Google Calendar & Tasks integration, AI Study Coach, and local deadline notifications.'
      )
    ),
    el('div', { className: 'meta-strip' }, ...metaItems.map((m) => el('span', { className: 'badge badge-neutral' }, m))),
    el(
      'ol',
      { className: 'step-list' },
      el('li', {}, `Download ${apkFilename} directly on your Android device.`),
      el('li', {}, 'Open the APK from your browser downloads or Files app.'),
      el('li', {}, 'Allow "Install unknown apps" if prompted, then tap Install.')
    ),
    el(
      'div',
      { className: 'platform-card-cta' },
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
    el(
      'div',
      { className: 'row-between' },
      el('div', { className: 'platform-icon-box terracotta' }, icon('apple', 23)),
      platform.isIOS
        ? el('span', { className: 'badge badge-secondary' }, platform.isStandalone ? 'Installed' : 'Recommended for You')
        : null
    ),
    el(
      'div',
      { className: 'stack-sm', style: { gap: '6px' } },
      el('h3', { className: 'heading-md' }, 'iPhone & iPad App'),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '14px' } },
        'Install DueToday directly from Safari to your Home Screen. Launches full-screen like a native app with real-time cloud sync.'
      )
    ),
    el(
      'div',
      { className: 'meta-strip' },
      el('span', { className: 'badge badge-neutral' }, 'Safari Home Screen PWA'),
      el('span', { className: 'badge badge-neutral' }, 'Full-Screen')
    ),
    el(
      'ol',
      { className: 'step-list' },
      el('li', {}, 'Open this page in Safari on your iPhone or iPad.'),
      el('li', {}, 'Tap the Share icon in Safari (bottom bar on iPhone, top-right on iPad).'),
      el('li', {}, 'Select "Add to Home Screen", then tap Add.')
    ),
    el(
      'div',
      { className: 'platform-card-cta' },
      el(
        'button',
        { type: 'button', className: 'btn btn-secondary btn-block', onClick: onOpenIosGuide },
        icon('shareIos', 18),
        platform.isStandalone ? 'View iOS Setup Info' : 'iPhone / iPad Install Guide'
      )
    )
  );
}

function renderWebCard({ platform, user, firebaseReady, authBusy, onSignIn, onSignInEmail, onOpenWorkspace }) {
  return el(
    'article',
    { className: `platform-card${platform.isDesktop ? ' recommended' : ''}` },
    el(
      'div',
      { className: 'row-between' },
      el('div', { className: 'platform-icon-box' }, icon('globe', 23)),
      platform.isDesktop ? el('span', { className: 'badge badge-primary' }, 'Recommended for You') : null
    ),
    el(
      'div',
      { className: 'stack-sm', style: { gap: '6px' } },
      el('h3', { className: 'heading-md' }, 'Web Workspace'),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '14px' } },
        'Access your full planner from any laptop or desktop browser. Sign in with Gmail & password on restricted school Wi-Fi or with Google.'
      )
    ),
    el(
      'div',
      { className: 'meta-strip' },
      el('span', { className: 'badge badge-neutral' }, 'Real-Time Sync'),
      el('span', { className: 'badge badge-neutral' }, 'School Wi-Fi Friendly')
    ),
    el(
      'p',
      { className: 'muted', style: { margin: '0', fontSize: '13px', lineHeight: '1.5' } },
      'Already signed in with Google before? Use your same Gmail and choose "Send Password Setup Link" to keep all synced classes and notes.'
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
                disabled: authBusy || !firebaseReady,
                onClick: onSignInEmail
              },
              icon('mail', 18),
              'Sign In with Gmail / Email'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-tonal btn-block',
                disabled: authBusy || !firebaseReady,
                onClick: onSignIn
              },
              icon('cloud', 18),
              authBusy ? 'Signing in…' : 'Sign In with Google'
            )
          )
    )
  );
}

export function renderEmbeddedGetAppCard({ buildInfo, onOpenIosGuide }) {
  const { apkUrl, apkFilename, shortSha } = resolveApkDownload(buildInfo);
  const versionText = buildInfo?.versionName
    ? `v${buildInfo.versionName}${shortSha ? ` (${shortSha})` : ''}${buildInfo.sizeBytes ? ` • ${formatFileSize(buildInfo.sizeBytes)}` : ''}`
    : 'Latest Android APK';

  return el(
    'div',
    { className: 'card stack-md' },
    el(
      'div',
      { className: 'stack-sm', style: { gap: '4px' } },
      el('span', { className: 'eyebrow' }, 'INSTALL ON OTHER DEVICES'),
      el('h3', { className: 'heading-md' }, 'Android APK & iPhone Home Screen'),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '13.5px' } },
        `Download the native Android app (${versionText}) or add DueToday to your iPhone/iPad Home Screen.`
      )
    ),
    el(
      'div',
      { className: 'row-wrap' },
      el(
        'a',
        { href: apkUrl, download: apkFilename, className: 'btn btn-primary btn-sm' },
        icon('download', 16),
        `Download ${apkFilename}`
      ),
      el(
        'button',
        { type: 'button', className: 'btn btn-outline btn-sm', onClick: onOpenIosGuide },
        icon('apple', 16),
        'Install on iPhone / iPad'
      )
    )
  );
}
