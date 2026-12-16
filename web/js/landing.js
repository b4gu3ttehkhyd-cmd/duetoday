import { el, icon } from './dom.js?v=86';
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
  onGetStarted,
  onSignInEmail,
  onOpenWorkspace,
  onOpenIosGuide,
  animateEnter = false
}) {
  const handleGetStarted = onGetStarted || onSignInEmail;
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
  const heroSecondarySignIn = [];
  const heroSecondaryInstall = [];

  if (user) {
    heroCtas.push(
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-light', onClick: onOpenWorkspace },
        icon('today', 18),
        'Open My Workspace',
        icon('arrowRight', 16)
      )
    );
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
        platform.isStandalone ? 'Installed on iPhone' : 'iPhone & iPad'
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
        { type: 'button', className: 'btn hero-btn-light', disabled: authBusy || !firebaseReady, onClick: handleGetStarted },
        'Get started',
        icon('arrowRight', 17)
      )
    );
    heroSecondarySignIn.push(
      el(
        'button',
        { type: 'button', className: 'hero-text-link', disabled: authBusy || !firebaseReady, onClick: onSignIn },
        icon('globe', 15),
        authBusy ? 'Signing in…' : 'Google'
      ),
      el(
        'button',
        { type: 'button', className: 'hero-text-link', disabled: authBusy || !firebaseReady, onClick: onSignInEmail },
        icon('mail', 15),
        'Email'
      )
    );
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
        platform.isStandalone ? 'Installed on iPhone' : 'iPhone & iPad'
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
        'div',
        { className: 'hero-stage', style: { '--stagger-i': '0' } },
        el(
          'section',
          { className: 'hero-card', 'aria-label': 'Product overview' },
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
                'HONG KONG ADVENTIST ACADEMY • CANVAS LMS • WEB • MOBILE'
              ),
              el('h1', { className: 'hero-headline' }, 'Built for Hong Kong Adventist Academy students.'),
              el(
                'p',
                { className: 'hero-subtitle' },
                'Sync your Canvas assignments, live grades, and weekly timetable in one calm place — across web, Android, and iPhone.'
              ),
              el('div', { className: 'hero-cta-row' }, ...heroCtas),
              el(
                'div',
                { className: 'hero-secondary-groups' },
                heroSecondarySignIn.length
                  ? el(
                      'div',
                      { className: 'hero-secondary-links' },
                      el('span', { className: 'hero-secondary-label' }, 'Sign in:'),
                      ...heroSecondarySignIn
                    )
                  : null,
                heroSecondaryInstall.length
                  ? el(
                      'div',
                      { className: 'hero-secondary-links' },
                      el('span', { className: 'hero-secondary-label' }, 'Install:'),
                      ...heroSecondaryInstall
                    )
                  : null
              )
            ),
            renderHeroPreviewWindow()
          )
        ),
        renderHeroTrustStrip()
      ),
      renderFeaturesSection(),
      renderWorkflowSection(),
      renderCanvasWalkthroughSection(),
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
      renderAboutSection(),
      renderTrustBanner(),
      renderClosingCtaSection({
        user,
        firebaseReady,
        authBusy,
        onGetStarted: handleGetStarted,
        onSignIn,
        onSignInEmail,
        onOpenWorkspace
      }),
      renderSiteFooter({ buildInfo, apkUrl, apkFilename })
    )
  );
}

function renderHeroTrustStrip() {
  const items = [
    { iconName: 'shield', label: 'Read-only Canvas access' },
    { iconName: 'lock', label: 'Token stays on your device' },
    { iconName: 'screen', label: 'Session-only mode for shared computers' },
    { iconName: 'today', label: 'No-token calendar-feed option' }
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
          el('div', { className: 'hero-mini-stat' }, el('strong', {}, '6'), el('span', {}, 'Classes Today')),
          el('div', { className: 'hero-mini-stat' }, el('strong', {}, '2'), el('span', {}, 'Due Today')),
          el('div', { className: 'hero-mini-stat' }, el('strong', {}, '94%'), el('span', {}, 'Avg Grade'))
        ),
        el('div', { className: 'hero-mini-bar', 'aria-hidden': 'true' }, el('div', { className: 'hero-mini-bar-fill' }))
      ),
      el(
        'div',
        { className: 'hero-mini-list' },
        heroPreviewItem('#7AD1B8', 'AP Chemistry · Period 3', '10:15 AM – 11:00 AM · Science Lab 2', 'In 20m', 'live'),
        heroPreviewItem('#F08A62', 'Chapter 6 Worksheet: Quadratics', 'Algebra II · Canvas Assignment · 25 pts', 'Due 11:59 PM', 'urgent'),
        heroPreviewItem('#9EC2F7', 'Biology Quiz Revision', 'Pinned reminder · Focus timer linked', 'Synced', 'info')
      ),
      el(
        'div',
        { className: 'hero-mini-ai' },
        el(
          'span',
          { className: 'row-gap', style: { gap: '7px' } },
          icon('scan', 15),
          'Timetable screenshot scanner & live Canvas grades'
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
      desc: 'Organize classes and lab periods by day with live "Starting soon" status badges — or upload a schedule screenshot to import your timetable automatically.'
    },
    {
      iconName: 'check',
      tone: '',
      title: 'Live Grades & Teacher Feedback',
      desc: 'Track current course scores, recent graded work, and teacher submission comments from Canvas in one clean view — with per-course controls.'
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
      desc: 'Capture quick class reminders, pin priority checklists, and check off completed work with instant undo across all your devices.'
    }
  ];

  return el(
    'section',
    { id: 'features', className: 'landing-section', style: { '--stagger-i': '1' }, 'aria-label': 'Core features' },
    el(
      'div',
      { className: 'section-intro' },
      el('span', { className: 'eyebrow' }, 'BUILT FOR EVERY SCHOOL WEEK'),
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
      desc: 'Check off assignments, run Pomodoro study blocks, and track live grades — every change syncs immediately to Android, iOS, and Web.'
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

function renderCanvasWalkthroughSection() {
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
      desc: 'Copy the generated token and paste it into DueToday. Your classes, assignments, and grades sync right away.'
    },
    {
      num: '04',
      iconName: 'trash',
      title: 'Revoke anytime in Canvas',
      path: 'Profile → Settings → Approved Integrations',
      desc: 'Want to disconnect later? Delete the "DueToday" token in Canvas Settings at any time to immediately cut off access.'
    }
  ];

  const safetyPoints = [
    {
      iconName: 'shield',
      title: 'Strictly read-only',
      desc: 'DueToday only reads your Canvas courses, assignments, grades, and announcements. It cannot submit work, edit files, or change grades.'
    },
    {
      iconName: 'lock',
      title: 'Token stays on your device',
      desc: 'Your Canvas access token is kept only on your device and is never stored in our cloud database.'
    },
    {
      iconName: 'screen',
      title: 'Session-only mode for shared computers',
      desc: 'On a school Chromebook or shared computer, turn on Session-Only Mode so the token clears automatically when you close the tab.'
    },
    {
      iconName: 'refresh',
      title: 'Full control to disconnect',
      desc: 'Revoke access anytime by deleting the "DueToday" token under Canvas Profile → Settings → Approved Integrations.'
    }
  ];

  return el(
    'section',
    { id: 'canvas-setup', className: 'landing-section', style: { '--stagger-i': '2.5' }, 'aria-label': 'How connecting Canvas works' },
    el(
      'div',
      { className: 'section-intro' },
      el('span', { className: 'eyebrow' }, 'CANVAS WALKTHROUGH'),
      el('h2', { className: 'heading-lg' }, 'How connecting Canvas works'),
      el(
        'p',
        { className: 'section-intro-desc' },
        'See the exact steps before you create an account — and pick either full read-only sync with a Canvas access token or a no-token calendar feed.'
      )
    ),
    el(
      'div',
      { className: 'canvas-steps-grid' },
      ...tokenSteps.map((step) =>
        el(
          'article',
          { className: 'workflow-step canvas-step-card' },
          el(
            'div',
            { className: 'row-between' },
            el('span', { className: 'workflow-num' }, step.num),
            el('span', { className: 'canvas-step-icon', 'aria-hidden': 'true' }, icon(step.iconName, 17))
          ),
          el('h3', { className: 'heading-md' }, step.title),
          el('div', { className: 'canvas-path-chip mono' }, step.path),
          el('p', {}, step.desc)
        )
      )
    ),
    el(
      'div',
      { className: 'canvas-safety-grid' },
      ...safetyPoints.map((pt) =>
        el(
          'div',
          { className: 'canvas-safety-item' },
          el('span', { className: 'hero-trust-icon', 'aria-hidden': 'true' }, icon(pt.iconName, 16)),
          el(
            'div',
            { className: 'stack-sm', style: { gap: '3px' } },
            el('strong', { className: 'canvas-safety-title' }, pt.title),
            el('p', { className: 'canvas-safety-desc' }, pt.desc)
          )
        )
      )
    ),
    el(
      'div',
      { className: 'canvas-compare-grid', 'aria-label': 'Comparison of Canvas connection options' },
      el(
        'article',
        { className: 'canvas-compare-card recommended' },
        el(
          'div',
          { className: 'row-between' },
          el(
            'div',
            { className: 'row-gap', style: { gap: '10px' } },
            el('div', { className: 'platform-icon-box sage' }, icon('lock', 20)),
            el(
              'div',
              { className: 'stack-sm', style: { gap: '2px' } },
              el('h3', { className: 'heading-md' }, 'Canvas Access Token'),
              el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'Full sync · Read-only · Device-only')
            )
          ),
          el('span', { className: 'badge badge-tertiary' }, 'Full Sync')
        ),
        el(
          'ul',
          { className: 'canvas-compare-list' },
          el('li', {}, icon('check', 15), el('span', {}, 'Syncs Canvas assignments, live grades, teacher feedback, and weekly timetable together')),
          el('li', {}, icon('check', 15), el('span', {}, 'Read-only access — cannot submit work or change grades')),
          el('li', {}, icon('check', 15), el('span', {}, 'Token stays on your device, with Session-Only Mode for shared/school computers')),
          el('li', {}, icon('check', 15), el('span', {}, 'Revoke anytime in Canvas (Profile → Settings → Approved Integrations)'))
        )
      ),
      el(
        'article',
        { className: 'canvas-compare-card' },
        el(
          'div',
          { className: 'row-between' },
          el(
            'div',
            { className: 'row-gap', style: { gap: '10px' } },
            el('div', { className: 'platform-icon-box' }, icon('today', 20)),
            el(
              'div',
              { className: 'stack-sm', style: { gap: '2px' } },
              el('h3', { className: 'heading-md' }, 'Calendar Feed (.ics)'),
              el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'No token needed · Deadlines only')
            )
          ),
          el('span', { className: 'badge badge-neutral' }, 'No Token')
        ),
        el(
          'ul',
          { className: 'canvas-compare-list' },
          el('li', {}, icon('check', 15), el('span', {}, 'Connect using your Canvas Calendar Feed URL — no access token required')),
          el('li', {}, icon('check', 15), el('span', {}, 'Syncs upcoming assignment deadlines into your planner')),
          el('li', { className: 'is-muted' }, icon('close', 15), el('span', {}, 'Does not include live course grades or teacher feedback')),
          el('li', {}, icon('check', 15), el('span', {}, 'You can still add or scan your weekly timetable separately'))
        )
      )
    )
  );
}

function renderAboutSection() {
  return el(
    'section',
    { id: 'about', className: 'about-card', style: { '--stagger-i': '3.5' }, 'aria-label': 'About DueToday' },
    el(
      'div',
      { className: 'about-card-main' },
      el('span', { className: 'eyebrow' }, 'MADE BY A STUDENT AT HKAA'),
      el('h2', { className: 'heading-md' }, 'Built by Jeffrey, Grade 10 at Hong Kong Adventist Academy'),
      el(
        'p',
        { className: 'about-card-body' },
        'DueToday started as an independent student project to make school weeks calmer — bringing Canvas deadlines, live grades, and class timetables into one clean place built around how HKAA students actually study.'
      )
    ),
    el(
      'div',
      { className: 'about-disclaimer' },
      el('span', { className: 'about-disclaimer-badge' }, icon('shield', 15), 'Independent student project'),
      el(
        'p',
        { className: 'about-disclaimer-text' },
        'DueToday is not an official Hong Kong Adventist Academy app and is not affiliated with, endorsed by, or approved by HKAA or Instructure Canvas.'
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
      el('a', { href: './privacy.html', className: 'btn btn-sm trust-privacy-btn' }, 'Read Privacy Policy', icon('arrowRight', 15))
    )
  );
}

function renderClosingCtaSection({
  user,
  firebaseReady,
  authBusy,
  onGetStarted,
  onSignIn,
  onSignInEmail,
  onOpenWorkspace
}) {
  return el(
    'section',
    { className: 'closing-cta-card', style: { '--stagger-i': '4.5' }, 'aria-label': 'Get started with DueToday' },
    el(
      'div',
      { className: 'closing-cta-copy' },
      el('span', { className: 'hero-pill' }, el('span', { className: 'hero-pill-dot', 'aria-hidden': 'true' }), 'READY IN MINUTES'),
      el('h2', { className: 'closing-cta-heading' }, 'Bring your Canvas assignments, grades, and timetable together.'),
      el(
        'p',
        { className: 'closing-cta-desc' },
        'Create your workspace and connect Canvas with a read-only access token or a no-token calendar feed whenever you’re ready.'
      ),
      el(
        'div',
        { className: 'closing-cta-trust' },
        el('span', { className: 'hero-highlight-item' }, icon('shield', 15), 'Read-only Canvas access'),
        el('span', { className: 'hero-highlight-item' }, icon('lock', 15), 'Token stays on your device'),
        el('span', { className: 'hero-highlight-item' }, icon('screen', 15), 'Session-only mode for shared computers'),
        el('span', { className: 'hero-highlight-item' }, icon('today', 15), 'No-token calendar-feed option')
      )
    ),
    el(
      'div',
      { className: 'closing-cta-actions' },
      user
        ? el(
            'button',
            { type: 'button', className: 'btn hero-btn-light', onClick: onOpenWorkspace },
            icon('today', 18),
            'Open My Workspace',
            icon('arrowRight', 16)
          )
        : [
            el(
              'button',
              {
                type: 'button',
                className: 'btn hero-btn-light',
                disabled: authBusy || !firebaseReady,
                onClick: onGetStarted
              },
              'Get started',
              icon('arrowRight', 17)
            ),
            el(
              'div',
              { className: 'closing-cta-secondary' },
              el(
                'button',
                {
                  type: 'button',
                  className: 'hero-text-link',
                  disabled: authBusy || !firebaseReady,
                  onClick: onSignIn
                },
                icon('globe', 15),
                authBusy ? 'Signing in…' : 'Sign in with Google'
              ),
              el(
                'button',
                {
                  type: 'button',
                  className: 'hero-text-link',
                  disabled: authBusy || !firebaseReady,
                  onClick: onSignInEmail
                },
                icon('mail', 15),
                'Sign in with Email'
              )
            )
          ]
    )
  );
}

function renderSiteFooter({ buildInfo, apkUrl, apkFilename }) {
  const buildLabel = buildInfo?.commitSha ? `Build ${buildInfo.commitSha.slice(0, 7)}` : 'PWA Ready';
  const currentYear = new Date().getFullYear();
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
          'An independent student academic planner uniting Canvas LMS deadlines, schedules, live grades, focus sessions, and study notes.'
        )
      ),
      el(
        'div',
        { className: 'site-footer-col' },
        el('span', { className: 'site-footer-heading' }, 'Product'),
        el('a', { href: '#features', className: 'site-footer-link' }, 'Features'),
        el('a', { href: '#canvas-setup', className: 'site-footer-link' }, 'Connecting Canvas'),
        el('a', { href: '#get-app', className: 'site-footer-link' }, 'Platforms & Downloads'),
        el('a', { href: '#about', className: 'site-footer-link' }, 'About'),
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
      el('span', {}, `© ${currentYear} DueToday · Made by Jeffrey · Independent student project`),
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
        'Full native Android app with Canvas API sync, home screen widgets, timetable screenshot scanning, and local deadline notifications.'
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
      el('li', {}, 'Tap the Share icon at the bottom of Safari.'),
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
