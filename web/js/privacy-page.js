import { el, icon } from './dom.js?v=86';
import { PRIVACY_POLICY_CONTENT, buildPrivacyContentNodes } from './privacy-content.js?v=2';

/**
 * Standalone web/privacy.html sync guard.
 *
 * web/privacy.html ships with full pre-rendered static HTML for search engines and
 * non-JS visitors. When the static HTML revision already matches PRIVACY_POLICY_CONTENT.revision,
 * this script does zero DOM writes (no layout shift). If privacy-content.js is ever updated
 * without regenerating static HTML, this keeps privacy.html in sync automatically.
 */
const article = document.getElementById('privacy-policy-article');
if (article && article.dataset.privacyRev !== PRIVACY_POLICY_CONTENT.revision) {
  article.replaceChildren(
    ...buildPrivacyContentNodes({
      el,
      icon,
      mode: 'page',
      headingId: 'privacy-policy-title',
      subtitleId: 'privacy-policy-subtitle'
    })
  );
  article.dataset.privacyRev = PRIVACY_POLICY_CONTENT.revision;
}
