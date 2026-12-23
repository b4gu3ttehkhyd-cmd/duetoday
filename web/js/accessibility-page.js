import { el, icon } from './dom.js?v=87';
import {
  ACCESSIBILITY_STATEMENT_CONTENT,
  buildAccessibilityContentNodes
} from './accessibility-content.js?v=2';

/**
 * Standalone web/accessibility.html sync guard.
 *
 * web/accessibility.html ships with full pre-rendered static HTML for search engines and
 * non-JS visitors. When the static HTML revision already matches
 * ACCESSIBILITY_STATEMENT_CONTENT.revision, this script does zero DOM writes (no layout shift).
 */
const article = document.getElementById('accessibility-article');
if (article && article.dataset.a11yRev !== ACCESSIBILITY_STATEMENT_CONTENT.revision) {
  article.replaceChildren(
    ...buildAccessibilityContentNodes({
      el,
      icon,
      mode: 'page',
      headingId: 'accessibility-title',
      subtitleId: 'accessibility-subtitle'
    })
  );
  article.dataset.a11yRev = ACCESSIBILITY_STATEMENT_CONTENT.revision;
}

const themeToggleBtn = document.getElementById('privacy-theme-toggle');
const themeToggleIcon = document.getElementById('privacy-theme-icon');

function getActiveTheme() {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === 'dark' || explicit === 'light') {
    return explicit;
  }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function syncThemeToggleUi(theme) {
  if (!themeToggleBtn) return;
  const isDark = theme === 'dark';
  if (themeToggleIcon) {
    themeToggleIcon.textContent = isDark ? '☀' : '☾';
  }
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
  themeToggleBtn.setAttribute('aria-label', label);
  themeToggleBtn.setAttribute('title', label);
  themeToggleBtn.setAttribute('aria-pressed', String(isDark));
}

if (themeToggleBtn) {
  syncThemeToggleUi(getActiveTheme());
  themeToggleBtn.addEventListener('click', () => {
    const next = getActiveTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('duetoday_theme', next);
    } catch {
      // Ignore storage errors (e.g. private browsing restrictions)
    }
    syncThemeToggleUi(next);
  });
}
