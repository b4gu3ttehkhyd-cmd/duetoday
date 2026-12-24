import { el } from './dom.js?v=87';
import { TERMS_OF_USE_CONTENT, buildTermsContentNodes } from './terms-content.js?v=2';

/**
 * Standalone web/terms.html sync guard.
 *
 * web/terms.html ships with full pre-rendered static HTML for search engines and
 * non-JS visitors. When the static HTML revision already matches TERMS_OF_USE_CONTENT.revision,
 * this script does zero DOM writes (no layout shift).
 */
const article = document.getElementById('terms-article');
if (article && article.dataset.termsRev !== TERMS_OF_USE_CONTENT.revision) {
  article.replaceChildren(
    ...buildTermsContentNodes({
      el,
      mode: 'page',
      headingId: 'terms-title',
      subtitleId: 'terms-subtitle'
    })
  );
  article.dataset.termsRev = TERMS_OF_USE_CONTENT.revision;
}
