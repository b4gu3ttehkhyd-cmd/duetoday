import { el, icon } from './dom.js?v=86';
import { formatFileSize } from './formatters.js?v=32';
import { markScrollReveal } from './scroll-reveal.js?v=1';
import { handlePrivacyLinkClick } from './privacy-modal.js?v=2';
import { handleAccessibilityLinkClick } from './accessibility-modal.js?v=2';
import { createDueTodayLogoSvg } from './motion-effects.js?v=1';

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
  onOpenAccessibility,
  animateEnter = false
}) {
  const handleSignInChooser = onOpenSignIn || onSignInEmail;
  const handleGetStarted = onGetStarted || handleSignInChooser;
  const { apkUrl, apkFilename, shortSha } = resolveApkDownload(buildInfo);
  const versionLabel = buildInfo?.versionName
    ? `v${buildInfo.versionName}${shortSha ? ` (${shortSha})` : ''}`
    : null;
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
        { type: 'button', className: 'btn btn-primary btn-sm', onClick: onOpenWorkspace },
        'Open Workspace'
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

  return el(
    'div',
    { className: 'landing-shell', id: 'top' },
    el('a', { href: '#main-content', className: 'skip-link' }, 'Skip to main content'),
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
          el('a', { href: '#canvas-setup', className: 'landing-nav-link' }, 'Canvas Setup'),
          el('a', { href: '#get-app', className: 'landing-nav-link' }, 'Platforms'),
          el('a', { href: '#faq', className: 'landing-nav-link' }, 'FAQ'),
          el(
            'a',
            {
              href: './privacy.html',
              className: 'landing-nav-link',
              onClick: (e) => handlePrivacyLinkClick(e, onOpenPrivacy)
            },
            'Privacy'
          )
        ),
        el('div', { className: 'landing-nav-actions' }, ...navActions)
      )
    ),
    el(
      'main',
      { id: 'main-content', tabIndex: '-1', className: 'landing-inner' },
      ...callouts,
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
              el(
                'div',
                { className: 'hero-eyebrow-row' },
                el(
                  'span',
                  { className: 'hero-pill hero-pill-with-mark' },
                  createDueTodayLogoSvg({ mode: 'hero', size: 18 }),
                  'Free for HKAA students'
                )
              ),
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
                'Free to use with no ads. Live Canvas API sync is currently configured for Hong Kong Adventist Academy (hkaa.instructure.com); students at other Canvas schools can still use local .ics calendar import, timetable scanning, focus sessions, and notes.'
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
      renderFeaturesSection(),
      renderInteractiveMotionShowcase({ onOpenDemo }),
      renderWorkflowSection(),
      renderCanvasWalkthroughSection(),
      el(
        'section',
        { id: 'get-app', className: 'landing-section', 'aria-label': 'Download and install options' },
        markScrollReveal(
          el(
            'div',
            { className: 'section-intro' },
            el('span', { className: 'eyebrow' }, 'CROSS-PLATFORM ACCESS'),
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
      ),
      renderCommunityAndChangelogSection({ buildInfo, appVersion, onOpenFeedback }),
      renderFaqSection(),
      renderAboutSection(),
      renderTrustBanner({ onOpenPrivacy, onOpenAccessibility }),
      renderClosingCtaSection({
        user,
        firebaseReady,
        onGetStarted: handleGetStarted,
        onOpenDemo,
        onOpenWorkspace
      }),
      renderSiteFooter({ buildInfo, apkUrl, apkFilename, appVersion, onOpenFeedback, onOpenPrivacy, onOpenAccessibility })
    ),
    !user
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
      : null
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
    desc: 'Connect via read-only Canvas API token or no-token .ics calendar feed to keep assignments, course grades, announcements, and teacher comments in one clean place.'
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
      desc: 'Upload a screenshot of your weekly timetable (or paste text / .ics) and extract classes privately in your browser — no paid OCR or external upload required.'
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
        el('span', { className: 'eyebrow' }, 'DAY-TO-DAY USEFULNESS'),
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
            el('span', { className: 'feature-lead-kicker' }, 'Read-only Canvas integration'),
            el('h3', { className: 'heading-md' }, leadFeature.title),
            el('p', {}, leadFeature.desc),
            el(
              'div',
              { className: 'feature-lead-meta' },
              el('span', { className: 'badge badge-neutral' }, 'Access Token or .ics Feed'),
              el('span', { className: 'badge badge-neutral' }, 'Courses, Grades, Announcements')
            )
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
                { className: 'feature-lead-row', style: { borderLeftColor: row.color } },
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
  const tabSyncBtn = el('button', { type: 'button', role: 'tab', 'aria-selected': 'true', className: 'seg-btn active' }, icon('refresh', 14), 'Canvas Read-Only Sync');
  const tabScanBtn = el('button', { type: 'button', role: 'tab', 'aria-selected': 'false', className: 'seg-btn' }, icon('scan', 14), 'Timetable Screenshot Scan');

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
              el('span', { className: 'showcase-node-badge' }, icon('lock', 13), 'Your Device'),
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
              el('span', { className: 'showcase-node-badge' }, icon('shield', 13), 'hkaa.instructure.com'),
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
              el('span', { className: 'showcase-node-badge' }, icon('check', 13), 'DueToday'),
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
              'Your device sends read-only GET requests through the allowlisted proxy to fetch courses, assignments, grades, and teacher feedback. Your Canvas token stays on your device, and you can also switch to a no-token .ics calendar feed.'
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
              el('span', { className: 'badge badge-tertiary' }, icon('check', 12), 'Extracted Locally in Browser'),
              el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'Review every class, room, and time before saving.')
            )
          ),
          el(
            'div',
            { className: 'showcase-copy stack-sm' },
            el('h3', { className: 'heading-md' }, 'Turn a timetable screenshot into a weekly schedule'),
            el(
              'p',
              { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.6' } },
              'Upload a screenshot of your weekly timetable (or paste schedule text / upload a .ics file). DueToday parses period times, class names, and rooms locally in your browser so you never have to type every period by hand.'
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
        { className: 'card showcase-card stack-md' },
        el(
          'div',
          { className: 'row-between', style: { flexWrap: 'wrap', gap: '12px' } },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('h2', { className: 'heading-md' }, 'See Canvas sync & timetable scanning in action')
          ),
          el('div', { className: 'segmented', role: 'tablist', 'aria-label': 'Interactive preview mode' }, tabSyncBtn, tabScanBtn)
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
      desc: 'Choose Canvas Access Token (full sync) or Calendar Feed (.ics, no token), scan your timetable screenshot, and set reminder preferences — or skip for now.'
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
        el('span', { className: 'eyebrow' }, 'HOW IT WORKS'),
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

  const icsSteps = [
    {
      num: '01',
      iconName: 'today',
      title: 'Open Canvas Calendar',
      path: 'Canvas Sidebar → Calendar',
      desc: 'Sign into Canvas and click Calendar in the left navigation bar to see all your class deadlines.'
    },
    {
      num: '02',
      iconName: 'external',
      title: 'Open Calendar Feed',
      path: 'Right Sidebar → Calendar Feed',
      desc: 'Scroll down the right sidebar (or bottom on smaller screens) and click "Calendar Feed" to reveal your private .ics link.'
    },
    {
      num: '03',
      iconName: 'copy',
      title: 'Copy the .ics link (or download file)',
      path: 'Copy URL or click "Download .ics"',
      desc: 'Copy the link ending in .ics — or download the .ics file directly if you want a completely local, offline import.'
    },
    {
      num: '04',
      iconName: 'cloud',
      title: 'Paste or upload in DueToday',
      path: 'DueToday → Connect Canvas → Calendar Feed (.ics)',
      desc: 'Switch to the Calendar Feed (.ics) tab in DueToday, paste your URL (or upload the .ics file), and sync deadlines with zero token.'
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

  let walkthroughTab = 'token';
  const stepsHost = el('div', { className: 'canvas-steps-grid' });
  const tokenTabBtn = el('button', { type: 'button', role: 'tab', 'aria-selected': 'true', className: 'seg-btn active' }, icon('lock', 14), 'Option 1: Access Token (Full Sync)');
  const icsTabBtn = el('button', { type: 'button', role: 'tab', 'aria-selected': 'false', className: 'seg-btn' }, icon('today', 14), 'Option 2: Calendar Feed (.ics, No Token)');

  function renderStepsList() {
    tokenTabBtn.className = `seg-btn${walkthroughTab === 'token' ? ' active' : ''}`;
    tokenTabBtn.setAttribute('aria-selected', walkthroughTab === 'token' ? 'true' : 'false');
    icsTabBtn.className = `seg-btn${walkthroughTab === 'ics' ? ' active' : ''}`;
    icsTabBtn.setAttribute('aria-selected', walkthroughTab === 'ics' ? 'true' : 'false');
    const list = walkthroughTab === 'token' ? tokenSteps : icsSteps;
    stepsHost.replaceChildren(
      ...list.map((step) =>
        el(
          'article',
          { className: 'workflow-step canvas-step-card' },
          el('span', { className: 'canvas-step-icon', 'aria-hidden': 'true' }, icon(step.iconName, 17)),
          el('h3', { className: 'heading-md' }, step.title),
          el('div', { className: 'canvas-path-chip mono' }, step.path),
          el('p', {}, step.desc)
        )
      )
    );
  }

  tokenTabBtn.addEventListener('click', () => {
    walkthroughTab = 'token';
    renderStepsList();
  });
  icsTabBtn.addEventListener('click', () => {
    walkthroughTab = 'ics';
    renderStepsList();
  });
  renderStepsList();

  return el(
    'section',
    { id: 'canvas-setup', className: 'landing-section', 'aria-label': 'How connecting Canvas works' },
    markScrollReveal(
      el(
        'div',
        { className: 'section-intro' },
        el('span', { className: 'eyebrow' }, 'CANVAS WALKTHROUGH'),
        el('h2', { className: 'heading-lg' }, 'How connecting Canvas works'),
        el(
          'p',
          { className: 'section-intro-desc' },
          'See the exact steps before you create an account — both the full-sync Access Token option and the no-token Calendar Feed (.ics) option.'
        )
      ),
      'landing:canvas-intro'
    ),
    markScrollReveal(
      el('div', { className: 'canvas-walkthrough-tabs' }, el('div', { className: 'segmented', role: 'tablist', 'aria-label': 'Canvas setup walkthrough options' }, tokenTabBtn, icsTabBtn)),
      'landing:canvas-tabs'
    ),
    markScrollReveal(stepsHost, 'landing:canvas-steps'),
    el(
      'div',
      { className: 'canvas-safety-grid' },
      ...safetyPoints.map((pt, idx) =>
        markScrollReveal(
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
          ),
          `landing:canvas-safety:${idx}`
        )
      )
    ),
    el(
      'div',
      { className: 'canvas-compare-grid', 'aria-label': 'Comparison of Canvas connection options' },
      markScrollReveal(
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
                el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'Full sync, read-only, device-only')
              )
            ),
            el('span', { className: 'badge badge-tertiary' }, icon('check', 12), 'Full Sync')
          ),
          el(
            'ul',
            { className: 'canvas-compare-list' },
            el('li', {}, icon('check', 15), el('span', {}, 'Syncs Canvas assignments, live grades, teacher feedback, and announcements')),
            el('li', {}, icon('check', 15), el('span', {}, 'Read-only access — cannot submit work or change grades')),
            el('li', {}, icon('check', 15), el('span', {}, 'Token stays on your device, with Session-Only Mode for shared/school computers')),
            el('li', {}, icon('check', 15), el('span', {}, 'Revoke anytime in Canvas (Profile → Settings → Approved Integrations)'))
          )
        ),
        'landing:canvas-compare:token'
      ),
      markScrollReveal(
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
                el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'No token needed, deadlines only')
              )
            ),
            el('span', { className: 'badge badge-neutral' }, icon('today', 12), 'No Token')
          ),
          el(
            'ul',
            { className: 'canvas-compare-list' },
            el('li', {}, icon('check', 15), el('span', {}, 'Connect via Canvas Calendar Feed URL or local .ics file — no access token required')),
            el('li', {}, icon('check', 15), el('span', {}, 'Syncs upcoming assignment deadlines into your planner (works for other Canvas schools via local .ics file too)')),
            el('li', { className: 'is-muted' }, icon('close', 15), el('span', {}, 'Does not include live course grades or teacher feedback')),
            el('li', {}, icon('check', 15), el('span', {}, 'You can still scan or add your weekly timetable separately'))
          )
        ),
        'landing:canvas-compare:ics'
      )
    )
  );
}

function renderCommunityAndChangelogSection({ buildInfo, appVersion = '', onOpenFeedback }) {
  const statusBadgeText = appVersion
    ? `Live / Web ${appVersion}`
    : buildInfo?.versionName
      ? `Live / Android v${buildInfo.versionName}`
      : 'Live / Active';

  const updates = [
    {
      date: 'Dec 2026',
      title: 'Interactive Demo, Guided Setup & Self-Serve Data Controls',
      desc: 'Added an interactive sample workspace before sign-in, a 4-step guided onboarding wizard, exam countdowns, reminder controls, Terms of Use, and one-click JSON export & account deletion.'
    },
    {
      date: 'Dec 2026',
      title: 'Free On-Device Timetable Scanner & Recurring Note Reminders',
      desc: 'Scan timetable screenshots or .ics files locally in your browser without paid OCR, and pin daily recurring study notes.'
    },
    {
      date: 'Dec 2026',
      title: 'Session-Only Mode & No-Token Calendar Feed (.ics)',
      desc: 'Added shared-computer Session-Only Mode for Canvas tokens plus a no-token .ics calendar feed option.'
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
          { className: 'card stack-md proof-card' },
          el(
            'div',
            { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
            el('h2', { className: 'heading-md' }, 'Recent updates'),
            el('span', { className: 'badge badge-tertiary' }, icon('check', 12), statusBadgeText)
          ),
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
                  { className: 'stack-sm', style: { gap: '2px' } },
                  el('strong', { style: { fontSize: '14px' } }, u.title),
                  el('span', { className: 'muted', style: { fontSize: '13px', lineHeight: '1.5' } }, u.desc)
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
          { className: 'card stack-md proof-card' },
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
              'Found a bug, want a feature for exam week, or willing to share a short quote for this section? Send feedback directly to Jeffrey.'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                onClick: () => {
                  if (typeof onOpenFeedback === 'function') {
                    onOpenFeedback({ category: 'feature' });
                  } else {
                    window.location.href = 'mailto:b4gu3ttehkhyd@gmail.com?subject=DueToday%20Student%20Feedback';
                  }
                }
              },
              icon('mail', 15),
              'Share Feedback'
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
      a: 'Live course grades require a Canvas Access Token — the Calendar Feed (.ics) option only carries assignment due dates, not grades. If you already use a token and a specific class has no grade shown, check Account → Synced Courses → Grades & Avg to make sure the course isn’t toggled off, or note that some teachers hide overall totals in Canvas.'
    },
    {
      q: 'My school Google account or Chromebook blocks the Google sign-in popup. Can I still sign in?',
      a: 'Yes. In the Sign In dialog, choose Email & Password or One-Time Email Link instead of the Google popup. If you signed in with Google earlier on a personal device, you can set a school login password in Account → Set School Login Password (or send a one-time link to the same email) to access the exact same workspace.'
    },
    {
      q: 'How do I disconnect Canvas, revoke my token, or export and delete my data?',
      a: 'To stop Canvas sync, click Account → Manage Canvas → Disconnect, and delete the "DueToday" token in Canvas (Profile → Settings → Approved Integrations). Signing out wipes locally stored tokens and cached coursework immediately. Under Account → Your Data & Privacy, you can export your courses, classes, deadlines, and notes as JSON (tokens are never included) or permanently delete your workspace data and account.'
    },
    {
      q: 'Why does Android show a warning when installing the APK?',
      a: 'Because DueToday is distributed directly from duetodays.com instead of the Google Play Store, Android automatically shows an "Unknown apps" or Play Protect prompt for every direct APK download. Only download the APK from duetodays.com, verify the filename and build metadata shown on the download card, and cancel if the source does not match.'
    },
    {
      q: 'Is DueToday free, and does it work outside Hong Kong Adventist Academy?',
      a: 'Yes, DueToday is free for HKAA students with no ads. The hosted read-only Canvas API proxy is currently allowlisted for hkaa.instructure.com. Students at other Canvas schools can still create a free account and import deadlines using a local Canvas .ics file, scan timetables, use the focus timer, and save notes.'
    }
  ];

  return el(
    'section',
    { id: 'faq', className: 'landing-section', 'aria-label': 'Frequently asked questions' },
    markScrollReveal(
      el(
        'div',
        { className: 'section-intro' },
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
  );
}

function renderAboutSection() {
  return markScrollReveal(
    el(
      'section',
      { id: 'about', className: 'about-card', 'aria-label': 'About DueToday' },
      el(
        'div',
        { className: 'about-card-main' },
        el('span', { className: 'section-kicker' }, 'Made by a student at HKAA'),
        el('h2', { className: 'heading-md' }, 'Built by Jeffrey, Grade 10 at Hong Kong Adventist Academy'),
        el(
          'p',
          { className: 'about-card-body' },
          'DueToday started as an independent student project to make school weeks calmer — bringing Canvas deadlines, live grades, exam countdowns, and class timetables into one clean place built around how HKAA students actually study.'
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
    ),
    'landing:about'
  );
}

function renderTrustBanner({ onOpenPrivacy, onOpenAccessibility } = {}) {
  return markScrollReveal(
    el(
      'section',
      { className: 'trust-banner', 'aria-label': 'Privacy and data security' },
      el(
        'div',
        { className: 'stack-sm', style: { gap: '8px', maxWidth: '640px' } },
        el(
          'div',
          { className: 'row-gap', style: { gap: '8px' } },
          icon('shield', 18),
          el('span', { className: 'trust-kicker' }, 'Privacy and security')
        ),
        el('h2', { className: 'heading-md' }, 'Your academic data stays strictly yours'),
        el(
          'p',
          { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.55' } },
          'Your courses, deadlines, and notes are isolated under your authenticated Firebase account. Export your data or delete your workspace anytime in Account settings — zero ads, never sold.'
        )
      ),
      el(
        'div',
        { className: 'stack-sm', style: { gap: '10px', flexShrink: '0' } },
        el(
          'div',
          { className: 'trust-pills' },
          el('span', { className: 'badge badge-tertiary' }, icon('lock', 12), 'Isolated Firestore Workspace'),
          el('span', { className: 'badge badge-neutral' }, icon('shield', 12), 'Export & Delete Anytime')
        ),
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
          el('a', { href: './terms.html', className: 'btn btn-outline btn-sm' }, 'Terms of Use'),
          el(
            'a',
            {
              href: './accessibility.html',
              className: 'btn btn-outline btn-sm',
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
      el('span', { className: 'hero-pill' }, 'Free for HKAA students'),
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
        el('span', { className: 'hero-highlight-item' }, icon('today', 15), 'No-token calendar-feed option')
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

function renderSiteFooter({ buildInfo, apkUrl, apkFilename, appVersion = '', onOpenFeedback, onOpenPrivacy, onOpenAccessibility }) {
  const versionParts = [];
  if (appVersion) versionParts.push(`Web ${appVersion}`);
  if (buildInfo?.versionName) {
    const shortSha = buildInfo?.commitSha ? ` (${String(buildInfo.commitSha).slice(0, 7)})` : '';
    versionParts.push(`Android v${buildInfo.versionName}${shortSha}`);
  } else if (buildInfo?.commitSha) {
    versionParts.push(`Build ${String(buildInfo.commitSha).slice(0, 7)}`);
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
          'DueToday (duetodays.com) — an independent student academic planner uniting Canvas LMS deadlines, schedules, live grades, focus sessions, and study notes.'
        )
      ),
      el(
        'div',
        { className: 'site-footer-col' },
        el('span', { className: 'site-footer-heading' }, 'Product'),
        el('a', { href: '#features', className: 'site-footer-link' }, 'Features'),
        el('a', { href: '#canvas-setup', className: 'site-footer-link' }, 'Connecting Canvas'),
        el('a', { href: '#get-app', className: 'site-footer-link' }, 'Platforms & Downloads'),
        el('a', { href: '#faq', className: 'site-footer-link' }, 'FAQ & Help'),
        el('a', { href: '#about', className: 'site-footer-link' }, 'About'),
        el('a', { href: apkUrl, download: apkFilename, className: 'site-footer-link' }, 'Android APK')
      ),
      el(
        'div',
        { className: 'site-footer-col' },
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
        el('a', { href: './terms.html', className: 'site-footer-link' }, 'Terms of Use'),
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
          'button',
          {
            type: 'button',
            className: 'site-footer-link',
            style: { background: 'transparent', border: '0', padding: '0', textAlign: 'left', font: 'inherit', cursor: 'pointer' },
            onClick: () => {
              if (typeof onOpenFeedback === 'function') {
                onOpenFeedback({ category: 'bug' });
              } else {
                window.location.href = 'mailto:b4gu3ttehkhyd@gmail.com?subject=DueToday%20Support';
              }
            }
          },
          'Contact Support'
        )
      )
    ),
    el(
      'div',
      { className: 'site-footer-bottom' },
      el('span', {}, `© ${currentYear} DueToday (duetodays.com), made by Jeffrey, independent student project`),
      el('span', { className: 'mono', style: { fontSize: '12px' } }, buildLabel)
    )
  );
}

const GITHUB_RELEASES_URL = 'https://github.com/b4gu3ttehkhyd-cmd/duetoday/releases';

function renderAndroidCard({ platform, apkUrl, apkFilename, versionLabel, sizeLabel, builtDate, buildInfo }) {
  const releasesUrl = buildInfo?.releasesUrl || GITHUB_RELEASES_URL;
  const sha256 = typeof buildInfo?.sha256 === 'string' && buildInfo.sha256.trim() ? buildInfo.sha256.trim() : '';
  const hasReleaseMeta = Boolean(versionLabel || sizeLabel || builtDate || sha256);

  const metaItems = [];
  if (versionLabel) metaItems.push(versionLabel);
  if (builtDate) metaItems.push(`Released ${builtDate}`);
  if (sizeLabel) metaItems.push(sizeLabel);
  if (sha256) metaItems.push(`SHA-256 ${sha256.slice(0, 10)}…`);

  return el(
    'article',
    { className: `platform-card${platform.isAndroid ? ' recommended' : ''}` },
    el(
      'div',
      { className: 'row-between' },
      el('div', { className: 'platform-icon-box sage' }, icon('android', 23)),
      platform.isAndroid ? el('span', { className: 'badge badge-tertiary' }, icon('check', 12), 'Recommended for You') : null
    ),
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
      ? el('div', { className: 'meta-strip' }, ...metaItems.map((m) => el('span', { className: 'badge badge-neutral mono' }, m)))
      : el(
          'div',
          { className: 'apk-fallback-note' },
          el('span', { className: 'muted' }, 'Latest APK version, size, and SHA-256 publish automatically whenever Android updates. You can also check builds directly on '),
          el(
            'a',
            { href: releasesUrl, target: '_blank', rel: 'noopener noreferrer', className: 'site-footer-link', style: { fontWeight: '600', textDecoration: 'underline' } },
            'GitHub Releases'
          ),
          '.'
        ),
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
        'Why Android shows a warning & how to verify'
      ),
      el(
        'p',
        { className: 'apk-trust-text' },
        'Android warns on every APK downloaded outside Google Play. Verify you are on ',
        el('code', { className: 'mono' }, 'https://duetodays.com'),
        ' before downloading. ',
        buildInfo?.commitSha
          ? `Published build tag: ${String(buildInfo.commitSha).slice(0, 7)}.`
          : 'Version, release date, file size, and SHA-256 appear automatically above once deployed.'
      ),
      sha256
        ? el(
            'p',
            { className: 'apk-trust-text mono', style: { fontSize: '11px', wordBreak: 'break-all' } },
            `SHA-256: ${sha256}`
          )
        : null
    ),
    el(
      'div',
      { className: 'platform-card-cta stack-sm', style: { gap: '8px' } },
      el(
        'a',
        { href: apkUrl, download: apkFilename, className: 'btn btn-primary btn-block' },
        icon('download', 18),
        `Download ${apkFilename}`
      ),
      el(
        'a',
        { href: releasesUrl, target: '_blank', rel: 'noopener noreferrer', className: 'btn btn-outline btn-sm btn-block' },
        icon('external', 15),
        'View GitHub Releases'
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
        ? el('span', { className: 'badge badge-secondary' }, icon('check', 12), platform.isStandalone ? 'Installed' : 'Recommended for You')
        : null
    ),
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
      'div',
      { className: 'meta-strip' },
      el('span', { className: 'badge badge-neutral' }, 'Safari Home Screen App (PWA)'),
      el('span', { className: 'badge badge-neutral' }, 'No App Store Needed')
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
        { type: 'button', className: 'btn btn-secondary btn-block', onClick: onOpenIosGuide },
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
    el(
      'div',
      { className: 'row-between' },
      el('div', { className: 'platform-icon-box' }, icon('globe', 23)),
      platform.isDesktop ? el('span', { className: 'badge badge-primary' }, icon('check', 12), 'Recommended for You') : null
    ),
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
      'div',
      { className: 'meta-strip' },
      el('span', { className: 'badge badge-neutral' }, 'Live Cloud Sync'),
      el('span', { className: 'badge badge-neutral' }, 'School Wi-Fi Friendly'),
      el('span', { className: 'badge badge-neutral' }, 'Offline Cache')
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

export function renderEmbeddedGetAppCard({ buildInfo, onOpenIosGuide }) {
  const { apkUrl, apkFilename, shortSha } = resolveApkDownload(buildInfo);
  const versionText = buildInfo?.versionName
    ? `v${buildInfo.versionName}${shortSha ? ` (${shortSha})` : ''}${buildInfo.sizeBytes ? ` • ${formatFileSize(buildInfo.sizeBytes)}` : ''}`
    : 'Direct Android APK';

  return el(
    'div',
    { className: 'card stack-md' },
    el(
      'div',
      { className: 'stack-sm', style: { gap: '4px' } },
      el('span', { className: 'eyebrow' }, 'INSTALL ON OTHER DEVICES'),
      el('h3', { className: 'heading-md' }, 'Android APK & iPhone Home Screen App (PWA)'),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '13.5px' } },
        `Download the native Android app (${versionText}) or add DueToday to your iPhone/iPad Home Screen from Safari.`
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
        'iPhone Home Screen Guide'
      )
    )
  );
}
