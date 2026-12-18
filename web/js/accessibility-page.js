import { el, icon } from './dom.js?v=86';
import {
  ACCESSIBILITY_STATEMENT_CONTENT,
  buildAccessibilityContentNodes
} from './accessibility-content.js?v=3';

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
