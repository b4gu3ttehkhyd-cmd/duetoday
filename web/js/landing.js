import { el, icon } from './dom.js?v=30';
import { formatFileSize } from './formatters.js?v=27';

function resolveApkDownload(buildInfo) {
  const shortSha = buildInfo?.commitSha ? String(buildInfo.commitSha).slice(0, 7) : '';
  const baseUrl = buildInfo?.apkUrl || './downloads/DueToday.apk';
  const apkUrl = shortSha ? `${baseUrl}?v=${encodeURIComponent(shortSha)}` : baseUrl;
  const apkFilename = shortSha ? `DueToday-${shortSha}.apk` : 'DueToday.apk';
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
  onCopySha,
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
  if (user) {
    heroCtas.push(
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-light', onClick: onOpenWorkspace },
        icon('today', 18),
        'Open My Workspace'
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
        'Sign In with Gmail / Email'
      ),
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-ghost', disabled: authBusy || !firebaseReady, onClick: onSignIn },
        icon('globe', 18),
        authBusy ? 'Signing in…' : 'Sign In with Google'
      )
    );
  } else if (platform.isIOS) {
    heroCtas.push(
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-light', disabled: authBusy || !firebaseReady, onClick: onSignInEmail },
        icon('mail', 18),
        'Sign In with Gmail / Email'
      ),
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-ghost', disabled: authBusy || !firebaseReady, onClick: onSignIn },
        icon('globe', 18),
        authBusy ? 'Signing in…' : 'Sign In with Google'
      ),
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-accent', onClick: onOpenIosGuide },
        icon('apple', 18),
        platform.isStandalone ? 'Installed on iOS' : 'Install on iPhone / iPad'
      )
    );
  } else {
    heroCtas.push(
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-light', disabled: authBusy || !firebaseReady, onClick: onSignInEmail },
        icon('mail', 18),
        'Sign In with Gmail / Email'
      ),
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-ghost', disabled: authBusy || !firebaseReady, onClick: onSignIn },
        icon('globe', 18),
        authBusy ? 'Signing in…' : 'Sign In with Google'
      ),
      el(
        'a',
        { href: apkUrl, download: apkFilename, className: 'btn hero-btn-ghost' },
        icon('android', 18),
        'Download Android APK'
      ),
      el(
        'button',
        { type: 'button', className: 'btn hero-btn-ghost', onClick: onOpenIosGuide },
        icon('apple', 18),
        'Install on iOS'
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
        onClick: onToggleTheme
      },
      icon(theme === 'dark' ? 'sun' : 'moon', 20)
    )
  ];
  if (user) {
    navActions.push(
      el(
        'button',
        { type: 'button', className: 'btn btn-primary btn-sm', onClick: onOpenWorkspace },
        'Open App'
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
        authBusy ? 'Signing in…' : 'Google'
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
          `To enable Google Sign-In on this website, open Firebase Console → Authentication → Settings → Authorized domains and add: `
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
        el('span', { className: 'muted' }, 'When published through the GitHub Pages workflow, DueToday connects automatically to your Firebase cloud database.')
      )
    );
  }

  return el(
    'div',
    { className: 'landing-shell' },
    el(
      'div',
      { className: `landing-inner${animateEnter ? ' anim-landing-enter' : ''}` },
      el(
        'header',
        { className: 'landing-nav', style: { '--stagger-i': '0' } },
        el(
          'div',
          { className: 'brand-lockup' },
          el('img', { src: './icons/icon.svg', alt: 'DueToday icon', className: 'brand-icon', width: '40', height: '40' }),
          el('span', { className: 'brand-name' }, 'DueToday')
        ),
        el('div', { className: 'landing-nav-actions' }, ...navActions)
      ),
      ...callouts,
      el(
        'section',
        { className: 'hero-card', style: { '--stagger-i': '1' } },
        el(
          'div',
          { className: 'hero-grid' },
          el(
            'div',
            { className: 'hero-copy' },
            el('span', { className: 'hero-pill' }, 'ANDROID • IPHONE / IPAD • WEB'),
            el('h1', { className: 'heading-xl' }, 'Every class, grade & Canvas deadline in one calm hub.'),
            el(
              'p',
              { className: 'hero-subtitle' },
              'Use DueToday right in your browser, download the native Android APK, or install it straight to your iPhone & iPad Home Screen — all synced live to the same Google account.'
            ),
            el('div', { className: 'hero-cta-row' }, ...heroCtas)
          ),
          el(
            'div',
            { className: 'hero-preview-card', 'aria-label': 'DueToday capabilities summary' },
            el('span', { className: 'eyebrow', style: { color: '#F7D0C0' } }, 'LIVE ACROSS DEVICES'),
            heroPreviewRow('Today Dashboard', 'Classes, overdue work & pulse'),
            heroPreviewRow('Weekly Schedule', 'Add & edit sessions anywhere'),
            heroPreviewRow('Canvas Deadlines', 'Filter by course & check off'),
            heroPreviewRow('Notes & Grades', 'Instant Firestore cloud sync')
          )
        )
      ),
      el(
        'section',
        { className: 'stack-md', style: { '--stagger-i': '2' }, 'aria-label': 'Download and install options' },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '4px' } },
          el('span', { className: 'eyebrow' }, 'GET DUETODAY'),
          el('h2', { className: 'heading-lg' }, 'Choose your device')
        ),
        el(
          'div',
          { className: 'platform-grid' },
          renderAndroidCard({ platform, apkUrl, apkFilename, versionLabel, sizeLabel, builtDate, buildInfo, onCopySha }),
          renderIosCard({ platform, onOpenIosGuide }),
          renderWebCard({ platform, user, firebaseReady, authBusy, onSignIn, onSignInEmail, onOpenWorkspace })
        )
      ),
      el(
        'footer',
        { className: 'row-between', style: { '--stagger-i': '3', paddingTop: '8px', flexWrap: 'wrap' } },
        el('span', { className: 'muted', style: { fontSize: '13px' } }, 'DueToday Academic Planner • Real-time Firebase Sync'),
        el('span', { className: 'muted mono', style: { fontSize: '12px' } }, buildInfo?.commitSha ? `Build ${buildInfo.commitSha.slice(0, 7)}` : 'PWA Ready')
      )
    )
  );
}

function heroPreviewRow(title, subtitle) {
  return el(
    'div',
    { className: 'hero-preview-row' },
    el(
      'div',
      { className: 'stack-sm', style: { gap: '2px' } },
      el('strong', { style: { fontSize: '14px' } }, title),
      el('span', { style: { fontSize: '12.5px', color: 'rgba(255,255,255,0.75)' } }, subtitle)
    ),
    icon('check', 18)
  );
}

function renderAndroidCard({ platform, apkUrl, apkFilename, versionLabel, sizeLabel, builtDate, buildInfo, onCopySha }) {
  const metaItems = [versionLabel];
  if (sizeLabel) metaItems.push(sizeLabel);
  if (builtDate) metaItems.push(`Built ${builtDate}`);
  if (!buildInfo) metaItems.push('Auto-built via GitHub Pages');

  return el(
    'article',
    { className: `platform-card${platform.isAndroid ? ' recommended' : ''}` },
    el(
      'div',
      { className: 'row-between' },
      el('div', { className: 'platform-icon-box sage' }, icon('android', 24)),
      platform.isAndroid ? el('span', { className: 'badge badge-tertiary' }, 'This Device') : null
    ),
    el(
      'div',
      { className: 'stack-sm', style: { gap: '6px' } },
      el('h3', { className: 'heading-md' }, 'Android App (APK)'),
      el('p', { className: 'muted', style: { margin: '0', fontSize: '14px' } }, 'Full native Android app with Canvas API sync, Google Calendar & Tasks sync, AI Study Coach, and local notifications.')
    ),
    el('div', { className: 'meta-strip' }, ...metaItems.map((m) => el('span', { className: 'badge badge-neutral' }, m))),
    el(
      'a',
      { href: apkUrl, download: apkFilename, className: 'btn btn-primary btn-block' },
      icon('download', 18),
      `Download ${apkFilename}`
    ),
    buildInfo?.sha256
      ? el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            style: { alignSelf: 'flex-start', paddingLeft: '0' },
            onClick: () => onCopySha(buildInfo.sha256)
          },
          `SHA-256: ${buildInfo.sha256.slice(0, 12)}… (Copy)`
        )
      : null,
    el(
      'ol',
      { className: 'step-list' },
      el('li', {}, 'Tap "Download DueToday.apk" on your Android phone.'),
      el('li', {}, 'Open the downloaded file from your browser or Files app.'),
      el('li', {}, 'Allow "Install unknown apps" for your browser if prompted, then tap Install.')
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
      el('div', { className: 'platform-icon-box terracotta' }, icon('apple', 24)),
      platform.isIOS
        ? el('span', { className: 'badge badge-secondary' }, platform.isStandalone ? 'Installed' : 'This Device')
        : null
    ),
    el(
      'div',
      { className: 'stack-sm', style: { gap: '6px' } },
      el('h3', { className: 'heading-md' }, 'iPhone & iPad App'),
      el('p', { className: 'muted', style: { margin: '0', fontSize: '14px' } }, 'Install DueToday straight from Safari to your Home Screen. Launches full-screen with its own icon and syncs your classes, deadlines, grades, and notes.')
    ),
    el(
      'div',
      { className: 'meta-strip' },
      el('span', { className: 'badge badge-neutral' }, 'Safari Home Screen PWA'),
      el('span', { className: 'badge badge-neutral' }, 'Full-Screen')
    ),
    el(
      'button',
      { type: 'button', className: 'btn btn-secondary btn-block', onClick: onOpenIosGuide },
      icon('shareIos', 18),
      platform.isStandalone ? 'View iOS Setup Info' : 'How to Install on iPhone / iPad'
    ),
    el(
      'ol',
      { className: 'step-list' },
      el('li', {}, 'Open this page in Safari on your iPhone or iPad.'),
      el('li', {}, 'Tap the Share button at the bottom of Safari.'),
      el('li', {}, 'Scroll down and tap "Add to Home Screen", then tap Add.')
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
      el('div', { className: 'platform-icon-box' }, icon('globe', 24)),
      platform.isDesktop ? el('span', { className: 'badge badge-primary' }, 'This Device') : null
    ),
    el(
      'div',
      { className: 'stack-sm', style: { gap: '6px' } },
      el('h3', { className: 'heading-md' }, 'Web App (Any Browser)'),
      el('p', { className: 'muted', style: { margin: '0', fontSize: '14px' } }, 'Sign in with your Gmail & password (works even on school Wi-Fi that blocks Google popups) or with Google to sync your schedule, Canvas deadlines, and notes.')
    ),
    el(
      'div',
      { className: 'meta-strip' },
      el('span', { className: 'badge badge-neutral' }, 'Real-Time Sync'),
      el('span', { className: 'badge badge-neutral' }, 'School Wi-Fi Friendly')
    ),
    user
      ? el(
          'button',
          { type: 'button', className: 'btn btn-tonal btn-block', onClick: onOpenWorkspace },
          icon('today', 18),
          'Open My Planner'
        )
      : el(
          'div',
          { className: 'stack-sm' },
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
        ),
    el(
      'p',
      { className: 'muted', style: { margin: '0', fontSize: '13px' } },
      'Already signed in with Google before? Use your same Gmail and tap "Send Password Setup Link" to keep all your synced classes and notes.'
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
      el('p', { className: 'muted', style: { margin: '0', fontSize: '13.5px' } }, `Download the native Android app (${versionText}) or add DueToday to your iPhone/iPad Home Screen.`)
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
