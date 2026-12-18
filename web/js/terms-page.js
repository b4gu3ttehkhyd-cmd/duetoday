import { el } from './dom.js?v=86';
import { TERMS_OF_USE_CONTENT, buildTermsContentNodes } from './terms-content.js?v=1';

/**
 * Standalone web/terms.html sync guard.
 *
 * web/terms.html ships with full pre-rendered static HTML for search engines and
 * non-JS visitors. When the static HTML revision already matches TERMS_OF_USE_CONTENT.revision,
 * this script does zero DOM writes (no layout shift). If terms-content.js is ever updated
 * without regenerating static HTML, this keeps terms.html in sync automatically.
 */
const article = document.getElementById('terms-of-use-article');
if (article && article.dataset.termsRev !== TERMS_OF_USE_CONTENT.revision) {
  article.replaceChildren(
    ...buildTermsContentNodes({
      el,
      mode: 'page',
      headingId: 'terms-of-use-title',
      subtitleId: 'terms-of-use-subtitle'
    })
  );
  article.dataset.termsRev = TERMS_OF_USE_CONTENT.revision;
}
