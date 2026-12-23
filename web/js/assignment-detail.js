import { el, icon, isSafeExternalUrl } from './dom.js?v=87';
import {
  courseColor,
  formatAssignmentGrade,
  formatCountdownBadge,
  formatDueDateWithRelative,
  formatFileSize,
  formatFullDueDateTime,
  formatPoints,
  formatShortDateTime,
  isItemDone,
  isItemGradedMissing,
  isItemLate,
  isItemMissingOnly,
  isItemOverdue,
  parseTeacherComments
} from './formatters.js?v=34';
import {
  isPreviewableMimeOrName,
  parseSafeAssignmentContent
} from './assignment-content.js?v=2';

function formatItemTypeLabel(raw) {
  const map = {
    ASSIGNMENT: 'Assignment',
    QUIZ: 'Quiz',
    DISCUSSION: 'Discussion',
    CALENDAR_EVENT: 'Event',
    EVENT: 'Event',
    PLANNER_NOTE: 'Planner Note',
    ANNOUNCEMENT: 'Announcement',
    TODO: 'To-Do'
  };
  const key = String(raw || '').toUpperCase();
  return map[key] || (key ? key.replace(/_/g, ' ') : 'Assignment');
}

function formatRelativeSyncTime(syncMs, nowMs = Date.now()) {
  const n = Number(syncMs);
  if (!Number.isFinite(n) || n <= 0) return '';
  const diffMins = Math.max(0, Math.floor((nowMs - n) / 60000));
  let rel = '';
  if (diffMins < 1) rel = 'just now';
  else if (diffMins < 60) rel = `${diffMins} min ago`;
  else if (diffMins < 1440) rel = `${Math.floor(diffMins / 60)}h ago`;
  else rel = new Date(n).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const shortDt = formatShortDateTime(n);
  return shortDt ? `${rel} • ${shortDt}` : rel;
}

function fileIconNameFor(file) {
  const kind = isPreviewableMimeOrName(file?.contentType, file?.displayName || file?.filename);
  if (kind === 'image') return 'image';
  return 'file';
}

function linkIconNameFor(kind) {
  if (kind === 'slides' || kind === 'docs' || kind === 'sheets' || kind === 'forms') return 'file';
  if (kind === 'drive') return 'cloud';
  if (kind === 'video') return 'play';
  return 'link';
}

function buildSafeCourseTabUrl(schoolHost, courseId, tabName, fallbackUrl = '') {
  const host = String(schoolHost || '').trim().toLowerCase().replace(/^https?:\/\//i, '').split('/')[0];
  const cid = String(courseId || '').trim();
  if (host && /^\d+$/.test(cid)) {
    const candidate = `https://${host}/courses/${encodeURIComponent(cid)}/${tabName}`;
    if (isSafeExternalUrl(candidate)) return candidate;
  }
  return isSafeExternalUrl(fallbackUrl) ? fallbackUrl.trim() : '';
}

function renderFileRowCard(file, {
  hasLocalCanvasToken,
  fileDownloadStates,
  onDownloadFile,
  onPreviewFile,
  fallbackUrl,
  defaultSourceLabel = 'From Assignment'
}) {
  const fid = String(file.fileId || '');
  const dlState = fileDownloadStates && typeof fileDownloadStates.get === 'function'
    ? fileDownloadStates.get(fid)
    : fileDownloadStates?.[fid] || null;
  const isDownloading = Boolean(dlState?.downloading);
  const isPreviewLoading = Boolean(dlState?.previewing);
  const dlPercent = Number.isFinite(Number(dlState?.percent)) ? Number(dlState.percent) : null;
  const dlError = String(dlState?.error || file.fetchError || '').trim();
  const canFetch = Boolean(hasLocalCanvasToken && file.fetchable !== false && !dlError);
  const previewKind = isPreviewableMimeOrName(file.contentType, file.displayName || file.filename);
  const sizeLabel = Number.isFinite(Number(file.size)) && Number(file.size) > 0
    ? formatFileSize(Number(file.size))
    : '';
  const typeHint = previewKind === 'pdf'
    ? 'PDF'
    : previewKind === 'image'
      ? 'Image'
      : 'File';
  const sourceLabel = String(file.sourceLabel || defaultSourceLabel || '').trim();
  const metaLine = [typeHint, sizeLabel].filter(Boolean).join(' · ');
  const hasValidFallback = isSafeExternalUrl(fallbackUrl);

  const downloadBtnLabel = isDownloading
    ? (dlPercent != null && dlPercent > 0 && dlPercent < 100 ? `Downloading ${dlPercent}%` : 'Downloading…')
    : 'Download';

  const downloadBtn = el(
    'button',
    {
      type: 'button',
      className: `btn btn-primary btn-sm assignment-file-dl-btn${isDownloading ? ' is-downloading' : ''}`,
      disabled: isDownloading,
      style: dlPercent != null && isDownloading ? { '--dl-progress': `${dlPercent}%` } : null,
      onClick: (e) => {
        e.stopPropagation();
        onDownloadFile?.(file);
      }
    },
    icon(isDownloading ? 'refresh' : 'download', 15),
    downloadBtnLabel
  );

  const previewBtn = previewKind && canFetch && typeof onPreviewFile === 'function'
    ? el(
        'button',
        {
          type: 'button',
          className: `btn btn-tonal btn-sm${isPreviewLoading ? ' is-syncing' : ''}`,
          disabled: isPreviewLoading,
          onClick: (e) => {
            e.stopPropagation();
            onPreviewFile(file, previewKind);
          }
        },
        icon('eye', 15),
        isPreviewLoading ? 'Opening…' : 'Preview'
      )
    : null;

  const fallbackNode = !canFetch
    ? el(
        'div',
        { className: 'assignment-file-fallback stack-sm', style: { gap: '8px' } },
        el(
          'span',
          { className: 'muted', style: { fontSize: '12.5px', lineHeight: '1.45' } },
          dlError ||
            (!hasLocalCanvasToken
              ? 'Connect Canvas on this device to download files directly, or open the assignment in Canvas.'
              : 'Could not load this file inside DueToday. Open in Canvas instead.')
        ),
        hasValidFallback
          ? el(
              'a',
              {
                href: fallbackUrl.trim(),
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'btn btn-outline btn-sm',
                style: { alignSelf: 'flex-start' },
                onClick: (e) => e.stopPropagation()
              },
              icon('external', 14),
              'Open in Canvas'
            )
          : null
      )
    : null;

  return el(
    'article',
    {
      className: `assignment-file-row card-subtle${canFetch ? ' is-tappable' : ''}`,
      onClick: canFetch
        ? () => {
            if (!isDownloading) onDownloadFile?.(file);
          }
        : null
    },
    el(
      'div',
      { className: 'assignment-file-main row-gap', style: { gap: '10px', minWidth: '0', flex: '1' } },
      el('span', { className: 'assignment-file-icon', 'aria-hidden': 'true' }, icon(fileIconNameFor(file), 18)),
      el(
        'div',
        { className: 'stack-sm', style: { gap: '3px', minWidth: '0', flex: '1' } },
        el('strong', { className: 'assignment-file-name' }, file.displayName || file.filename || 'Attached file'),
        el(
          'div',
          { className: 'row-wrap', style: { gap: '6px', alignItems: 'center' } },
          metaLine ? el('span', { className: 'muted', style: { fontSize: '12px' } }, metaLine) : null,
          sourceLabel ? el('span', { className: 'assignment-file-source' }, sourceLabel) : null
        )
      )
    ),
    canFetch
      ? el(
          'div',
          { className: 'assignment-file-actions row-wrap', style: { gap: '8px' } },
          previewBtn,
          downloadBtn
        )
      : fallbackNode
  );
}

function renderLinkCardsList(links) {
  return el(
    'div',
    { className: 'assignment-links-list stack-sm', style: { gap: '8px' } },
    ...links.map((lnk) =>
      el(
        'a',
        {
          href: lnk.url,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn-outline assignment-link-card'
        },
        el('span', { className: 'assignment-link-icon', 'aria-hidden': 'true' }, icon(linkIconNameFor(lnk.kind), 17)),
        el(
          'span',
          { className: 'assignment-link-copy' },
          el('strong', { className: 'assignment-link-title' }, lnk.title || lnk.siteName),
          el('span', { className: 'muted assignment-link-site' }, lnk.siteName)
        ),
        el('span', { className: 'assignment-link-ext', 'aria-hidden': 'true' }, icon('external', 15))
      )
    )
  );
}

function renderCourseResourcePanel({
  courseTitle,
  courseId,
  schoolHost,
  hasLocalCanvasToken,
  externalUrl,
  coursePanel,
  fileDownloadStates,
  onSwitchMode,
  onClosePanel,
  onOpenPage,
  onBackToPagesList,
  onDownloadFile,
  onPreviewFile
}) {
  const mode = coursePanel.mode; // 'pages' | 'files'
  const isClosing = Boolean(coursePanel.closing);
  const isEntering = Boolean(coursePanel.entering) && !isClosing;
  const fadeClass = coursePanel.animateContent ? ' search-results-fade' : '';
  const pagesCanvasUrl = buildSafeCourseTabUrl(schoolHost, courseId, 'pages', externalUrl);
  const filesCanvasUrl = buildSafeCourseTabUrl(schoolHost, courseId, 'files', externalUrl);

  const panelHeader = el(
    'header',
    { className: 'course-panel-header row-between' },
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-tonal btn-sm',
        onClick: onClosePanel
      },
      icon('back', 16),
      'Back to Assignment'
    ),
    el(
      'div',
      { className: 'row-gap', style: { gap: '6px' } },
      el(
        'button',
        {
          type: 'button',
          className: `btn btn-sm ${mode === 'pages' ? 'btn-primary' : 'btn-outline'}`,
          'aria-pressed': String(mode === 'pages'),
          onClick: () => onSwitchMode?.('pages')
        },
        icon('notes', 15),
        'Pages'
      ),
      el(
        'button',
        {
          type: 'button',
          className: `btn btn-sm ${mode === 'files' ? 'btn-primary' : 'btn-outline'}`,
          'aria-pressed': String(mode === 'files'),
          onClick: () => onSwitchMode?.('files')
        },
        icon('paperclip', 15),
        'Files'
      )
    )
  );

  const bodyNodes = [];

  if (mode === 'pages') {
    if (coursePanel.activePageSlug) {
      // Single Course Page view inside the panel
      const pageData = coursePanel.activePage;
      const pageFallbackUrl = pageData?.htmlUrl || pagesCanvasUrl;
      const pageTitle = pageData?.title || coursePanel.activePageTitle || 'Course Page';

      bodyNodes.push(
        el(
          'div',
          { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              onClick: onBackToPagesList
            },
            icon('arrowLeft', 15),
            'All Pages'
          ),
          isSafeExternalUrl(pageFallbackUrl)
            ? el(
                'a',
                {
                  href: pageFallbackUrl,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  className: 'btn btn-ghost btn-sm'
                },
                icon('external', 14),
                'Open in Canvas'
              )
            : null
        )
      );

      if (coursePanel.activePageLoading) {
        bodyNodes.push(
          el(
            'section',
            { className: 'card stack-sm', 'aria-busy': 'true' },
            el('div', { className: 'skeleton-line', style: { width: '58%', height: '18px' } }),
            el('div', { className: 'skeleton-line', style: { width: '92%' } }),
            el('div', { className: 'skeleton-line', style: { width: '84%' } }),
            el('div', { className: 'skeleton-line', style: { width: '66%' } })
          )
        );
      } else if (coursePanel.activePageError) {
        bodyNodes.push(
          el(
            'section',
            { className: 'card stack-sm', style: { gap: '10px' } },
            el('h2', { className: 'heading-md' }, pageTitle),
            el('span', { className: 'muted', style: { fontSize: '13.5px', lineHeight: '1.5' } }, coursePanel.activePageError),
            isSafeExternalUrl(pageFallbackUrl)
              ? el(
                  'a',
                  {
                    href: pageFallbackUrl,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    className: 'btn btn-outline btn-sm',
                    style: { alignSelf: 'flex-start' }
                  },
                  icon('external', 15),
                  'Open in Canvas'
                )
              : null
          )
        );
      } else if (pageData) {
        const parsedPage = parseSafeAssignmentContent({
          descriptionHtml: pageData.bodyHtml || '',
          descriptionPlain: pageData.bodyPlain || '',
          attachments: [],
          schoolHost,
          defaultCourseId: String(courseId || '')
        });
        const pageLinks = Array.isArray(pageData.links) && pageData.links.length
          ? pageData.links
          : parsedPage.links;
        const pageFiles = Array.isArray(pageData.files) && pageData.files.length
          ? pageData.files
          : parsedPage.fileRefs;
        const updatedLabel = formatShortDateTime(pageData.updatedAtMillis);

        bodyNodes.push(
          el(
            'section',
            { className: `card stack-sm course-page-detail-card${fadeClass}`, style: { gap: '12px' } },
            el(
              'div',
              { className: 'stack-sm', style: { gap: '4px' } },
              el('span', { className: 'eyebrow' }, `COURSE PAGE · ${courseTitle}`),
              el('h2', { className: 'heading-md', style: { margin: '0' } }, pageData.title || pageTitle),
              updatedLabel ? el('span', { className: 'muted', style: { fontSize: '12px' } }, `Updated ${updatedLabel}`) : null
            ),
            parsedPage.safeFragment
              ? el('div', { className: 'note-detail-body-text assignment-rich-body' }, parsedPage.safeFragment)
              : parsedPage.plainText
                ? el('div', { className: 'note-detail-body-text' }, parsedPage.plainText)
                : el('p', { className: 'muted', style: { margin: '0', fontSize: '13.5px' } }, 'This page has no text content yet.')
          )
        );

        if (pageFiles.length > 0) {
          bodyNodes.push(
            el(
              'section',
              { className: `card stack-sm${fadeClass}`, style: { gap: '10px' } },
              el(
                'div',
                { className: 'row-between' },
                el(
                  'div',
                  { className: 'row-gap', style: { gap: '6px' } },
                  icon('paperclip', 16),
                  el('span', { className: 'field-label', style: { margin: '0' } }, 'Files on this Page'),
                  el('span', { className: 'detail-comments-count' }, String(pageFiles.length))
                ),
                el('span', { className: 'muted', style: { fontSize: '11.5px' } }, 'Tap to download')
              ),
              el(
                'div',
                { className: 'assignment-files-list stack-sm', style: { gap: '10px' } },
                ...pageFiles.map((f) =>
                  renderFileRowCard(f, {
                    hasLocalCanvasToken,
                    fileDownloadStates,
                    onDownloadFile,
                    onPreviewFile,
                    fallbackUrl: pageFallbackUrl,
                    defaultSourceLabel: `From Page: ${pageData.title || pageTitle}`
                  })
                )
              )
            )
          );
        }

        if (pageLinks.length > 0) {
          bodyNodes.push(
            el(
              'section',
              { className: `card stack-sm${fadeClass}`, style: { gap: '10px' } },
              el(
                'div',
                { className: 'row-gap', style: { gap: '6px' } },
                icon('link', 16),
                el('span', { className: 'field-label', style: { margin: '0' } }, 'Links on this Page'),
                el('span', { className: 'detail-comments-count' }, String(pageLinks.length))
              ),
              renderLinkCardsList(pageLinks)
            )
          );
        }
      }
    } else {
      // Course Pages List view
      bodyNodes.push(
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el('span', { className: 'eyebrow' }, courseTitle),
          el('h2', { className: 'heading-md', style: { margin: '0' } }, 'Course Pages')
        )
      );

      if (coursePanel.pagesLoading) {
        bodyNodes.push(
          el(
            'div',
            { className: 'stack-sm', 'aria-busy': 'true' },
            el('div', { className: 'skeleton-row' }),
            el('div', { className: 'skeleton-row' }),
            el('div', { className: 'skeleton-row' })
          )
        );
      } else if (coursePanel.pagesDisabled) {
        bodyNodes.push(
          el(
            'div',
            { className: `empty-state${fadeClass}` },
            el('span', { className: 'empty-state-icon', 'aria-hidden': 'true' }, icon('notes', 22)),
            el('strong', { className: 'heading-sm' }, "This class doesn't use Pages in Canvas"),
            el(
              'span',
              { className: 'muted', style: { fontSize: '13.5px', maxWidth: '360px' } },
              "Your teacher hasn't turned on Pages for this class. Check the Files tab instead."
            ),
            el(
              'div',
              { className: 'row-wrap', style: { justifyContent: 'center', gap: '8px', marginTop: '4px' } },
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-primary btn-sm',
                  onClick: () => onSwitchMode?.('files')
                },
                icon('paperclip', 15),
                'Switch to Files'
              ),
              isSafeExternalUrl(pagesCanvasUrl)
                ? el(
                    'a',
                    {
                      href: pagesCanvasUrl,
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      className: 'btn btn-outline btn-sm'
                    },
                    icon('external', 15),
                    'Open in Canvas'
                  )
                : null
            )
          )
        );
      } else if (coursePanel.pagesError) {
        bodyNodes.push(
          el(
            'section',
            { className: 'card stack-sm', style: { gap: '10px' } },
            el('span', { className: 'muted', style: { fontSize: '13.5px', lineHeight: '1.5' } }, coursePanel.pagesError),
            isSafeExternalUrl(pagesCanvasUrl)
              ? el(
                  'a',
                  {
                    href: pagesCanvasUrl,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    className: 'btn btn-outline btn-sm',
                    style: { alignSelf: 'flex-start' }
                  },
                  icon('external', 15),
                  'Open in Canvas'
                )
              : null
          )
        );
      } else {
        const allPages = Array.isArray(coursePanel.pages) ? coursePanel.pages : [];
        const pagesListHost = el('div', { className: 'stack-sm', style: { gap: '8px' } });

        const renderFilteredPages = (rawQuery) => {
          const q = String(rawQuery || '').trim().toLowerCase();
          const matched = q
            ? allPages.filter((p) => String(p.title || '').toLowerCase().includes(q))
            : allPages;
          if (!matched.length) {
            pagesListHost.replaceChildren(
              el(
                'div',
                { className: `empty-state${fadeClass}` },
                el('strong', { className: 'heading-sm' }, q ? `No pages matching "${rawQuery.trim()}"` : 'No course pages found'),
                el(
                  'span',
                  { className: 'muted', style: { fontSize: '13px' } },
                  q ? 'Try a different keyword or check Course Files.' : 'Your teacher has not published any Canvas Pages in this course yet.'
                ),
                isSafeExternalUrl(pagesCanvasUrl)
                  ? el(
                      'a',
                      {
                        href: pagesCanvasUrl,
                        target: '_blank',
                        rel: 'noopener noreferrer',
                        className: 'btn btn-outline btn-sm',
                        style: { marginTop: '4px' }
                      },
                      icon('external', 14),
                      'Open in Canvas'
                    )
                  : null
              )
            );
            return;
          }
          pagesListHost.replaceChildren(
            ...matched.map((p) => {
              const updated = formatShortDateTime(p.updatedAtMillis);
              return el(
                'button',
                {
                  type: 'button',
                  className: `btn btn-outline course-page-row${fadeClass}`,
                  onClick: () => onOpenPage?.(p)
                },
                el('span', { className: 'assignment-link-icon', 'aria-hidden': 'true' }, icon('notes', 17)),
                el(
                  'span',
                  { className: 'assignment-link-copy' },
                  el('strong', { className: 'assignment-link-title' }, p.title),
                  el(
                    'span',
                    { className: 'muted assignment-link-site' },
                    [p.frontPage ? 'Front Page' : 'Canvas Page', updated ? `Updated ${updated}` : ''].filter(Boolean).join(' · ')
                  )
                ),
                el('span', { className: 'assignment-link-ext', 'aria-hidden': 'true' }, icon('arrowRight', 16))
              );
            })
          );
        };

        if (allPages.length > 0) {
          const searchInput = el('input', {
            id: 'course-pages-search-input',
            type: 'search',
            className: 'input',
            placeholder: 'Search course pages…',
            'aria-label': 'Search course pages',
            value: coursePanel.pagesSearch || '',
            onInput: (e) => {
              coursePanel.pagesSearch = e.target.value;
              renderFilteredPages(e.target.value);
            }
          });
          bodyNodes.push(searchInput);
        }
        renderFilteredPages(coursePanel.pagesSearch || '');
        bodyNodes.push(pagesListHost);
      }
    }
  } else if (mode === 'files') {
    // Course Files tab view with live search by file name
    bodyNodes.push(
      el(
        'div',
        { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el('span', { className: 'eyebrow' }, courseTitle),
          el('h2', { className: 'heading-md', style: { margin: '0' } }, 'Course Files')
        ),
        el('span', { className: 'muted', style: { fontSize: '12px' } }, 'Tap any file to download')
      )
    );

    if (coursePanel.filesLoading) {
      bodyNodes.push(
        el(
          'div',
          { className: 'stack-sm', 'aria-busy': 'true' },
          el('div', { className: 'skeleton-row' }),
          el('div', { className: 'skeleton-row' }),
          el('div', { className: 'skeleton-row' })
        )
      );
    } else if (coursePanel.filesDisabled) {
      bodyNodes.push(
        el(
          'div',
          { className: `empty-state${fadeClass}` },
          el('span', { className: 'empty-state-icon', 'aria-hidden': 'true' }, icon('paperclip', 22)),
          el('strong', { className: 'heading-sm' }, "This class doesn't use Files in Canvas"),
          el(
            'span',
            { className: 'muted', style: { fontSize: '13.5px', maxWidth: '360px' } },
            "Your teacher hasn't turned on Files for this class. Check the Pages tab instead."
          ),
          el(
            'div',
            { className: 'row-wrap', style: { justifyContent: 'center', gap: '8px', marginTop: '4px' } },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => onSwitchMode?.('pages')
              },
              icon('notes', 15),
              'Switch to Pages'
            ),
            isSafeExternalUrl(filesCanvasUrl)
              ? el(
                  'a',
                  {
                    href: filesCanvasUrl,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    className: 'btn btn-outline btn-sm'
                  },
                  icon('external', 15),
                  'Open in Canvas'
                )
              : null
          )
        )
      );
    } else if (coursePanel.filesError) {
      bodyNodes.push(
        el(
          'section',
          { className: 'card stack-sm', style: { gap: '10px' } },
          el('span', { className: 'muted', style: { fontSize: '13.5px', lineHeight: '1.5' } }, coursePanel.filesError),
          isSafeExternalUrl(filesCanvasUrl)
            ? el(
                'a',
                {
                  href: filesCanvasUrl,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  className: 'btn btn-outline btn-sm',
                  style: { alignSelf: 'flex-start' }
                },
                icon('external', 15),
                'Open in Canvas'
              )
            : null
        )
      );
    } else {
      const allFiles = Array.isArray(coursePanel.files) ? coursePanel.files : [];
      const filesListHost = el('div', { className: 'assignment-files-list stack-sm', style: { gap: '10px' } });

      const renderFilteredFiles = (rawQuery) => {
        const q = String(rawQuery || '').trim().toLowerCase();
        const matched = q
          ? allFiles.filter((f) => {
              const name = `${f.displayName || ''} ${f.filename || ''}`.toLowerCase();
              return name.includes(q);
            })
          : allFiles;
        if (!matched.length) {
          filesListHost.replaceChildren(
            el(
              'div',
              { className: `empty-state${fadeClass}` },
              el('strong', { className: 'heading-sm' }, q ? `No files matching "${rawQuery.trim()}"` : 'No files in this course'),
              el(
                'span',
                { className: 'muted', style: { fontSize: '13px' } },
                q ? 'Try a shorter file name or check Course Pages.' : 'No files are listed in this course’s Canvas Files tab yet.'
              ),
              isSafeExternalUrl(filesCanvasUrl)
                ? el(
                    'a',
                    {
                      href: filesCanvasUrl,
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      className: 'btn btn-outline btn-sm',
                      style: { marginTop: '4px' }
                    },
                    icon('external', 14),
                    'Open in Canvas'
                  )
                : null
            )
          );
          return;
        }
        filesListHost.replaceChildren(
          ...matched.map((f) =>
            renderFileRowCard(f, {
              hasLocalCanvasToken,
              fileDownloadStates,
              onDownloadFile,
              onPreviewFile,
              fallbackUrl: filesCanvasUrl,
              defaultSourceLabel: 'Course Files'
            })
          )
        );
      };

      const searchInput = el('input', {
        id: 'course-files-search-input',
        type: 'search',
        className: 'input',
        placeholder: 'Search files by name…',
        'aria-label': 'Search course files by file name',
        value: coursePanel.filesSearch || '',
        onInput: (e) => {
          coursePanel.filesSearch = e.target.value;
          renderFilteredFiles(e.target.value);
        }
      });
      bodyNodes.push(searchInput);
      renderFilteredFiles(coursePanel.filesSearch || '');
      bodyNodes.push(filesListHost);
    }
  }

  return el(
    'section',
    {
      className: `course-resource-panel${isClosing ? ' is-closing' : isEntering ? ' is-entering' : ''}`,
      role: 'region',
      'aria-label': mode === 'pages' ? `${courseTitle} Course Pages` : `${courseTitle} Course Files`
    },
    panelHeader,
    el(
      'div',
      {
        className: 'course-panel-scroll',
        dataset: { coursePanelKey: `${mode}:${coursePanel.activePageSlug || ''}` }
      },
      el('div', { className: 'note-detail-content stack-md' }, ...bodyNodes)
    )
  );
}

export function renderAssignmentDetailScreen({
  item,
  course,
  schoolHost = '',
  hasLocalCanvasToken = false,
  isRefreshingSubmission = false,
  canRefreshSubmission = false,
  proxyNeedsCommentsUpdate = false,
  detailContent = null,
  fileDownloadStates = null,
  coursePanel = null,
  onOpenCoursePanel,
  onCloseCoursePanel,
  onOpenCoursePage,
  onBackToCoursePagesList,
  onRefreshSubmission,
  onDownloadFile,
  onPreviewFile,
  onBack,
  onToggleComplete,
  onStartFocus,
  onCopy
}) {
  const done = isItemDone(item);
  const color = courseColor(course?.colorIndex ?? item.courseColorIndex ?? 0);
  const courseTitle = (course?.name && String(course.name).trim()) || item.courseName || 'Course';
  const rawCourseCode = course?.courseCode ? String(course.courseCode).trim() : '';
  const courseCode = rawCourseCode && rawCourseCode.toLowerCase() !== courseTitle.toLowerCase()
    ? rawCourseCode
    : '';
  const points = formatPoints(item.pointsPossible);
  const isAllDay = Boolean(item.allDay ?? item.isAllDay);
  const hasDue = item.dueAtMillis != null && !Number.isNaN(Number(item.dueAtMillis));
  const countdown = hasDue ? formatCountdownBadge(item.dueAtMillis, isAllDay, false) : '';
  const dueFormatted = hasDue
    ? formatDueDateWithRelative(item.dueAtMillis, isAllDay, done)
    : formatFullDueDateTime(item.dueAtMillis, isAllDay);
  const overdue = isItemOverdue(item);
  const externalUrl = item.htmlUrl || item.canvasUrl || '';
  const hasValidUrl = isSafeExternalUrl(externalUrl);
  const numericCourseId = /^\d+$/.test(String(item.courseId || '')) ? String(item.courseId) : '';

  const missingOnly = isItemMissingOnly(item);
  const gradedMissing = isItemGradedMissing(item);
  const late = isItemLate(item);
  const gradeDisplay = formatAssignmentGrade(item);
  const teacherComments = parseTeacherComments(item.teacherCommentsJson);
  const itemTypeLabel = formatItemTypeLabel(item.itemType);

  const effectiveHtml = String(detailContent?.descriptionHtml || item.descriptionHtml || '').trim();
  const parsedContent = parseSafeAssignmentContent({
    descriptionHtml: effectiveHtml,
    descriptionPlain: detailContent?.descriptionPlain || item.descriptionPlain || '',
    attachments: [],
    schoolHost,
    defaultCourseId: String(item.courseId || '')
  });
  const descText = String(parsedContent.plainText || item.descriptionPlain || '').trim();
  const links = Array.isArray(detailContent?.links) && detailContent.links.length
    ? detailContent.links
    : parsedContent.links;
  const files = Array.isArray(detailContent?.files) && detailContent.files.length
    ? detailContent.files
    : parsedContent.fileRefs;
  const isContentLoading = Boolean(detailContent?.loading);
  const contentFetchError = String(detailContent?.fetchError || '').trim();
  const proxyNeedsFilesUpdate = Boolean(detailContent?.proxyNeedsFilesUpdate);

  let statusLabel = 'To Do';
  let statusBadgeClass = 'badge-primary';
  if (gradedMissing) {
    statusLabel = 'Graded · Missing';
    statusBadgeClass = 'badge-error';
  } else if (missingOnly) {
    statusLabel = 'Missing';
    statusBadgeClass = 'badge-error';
  } else if (done && item.canvasLate && item.canvasGraded) {
    statusLabel = 'Graded · Late';
    statusBadgeClass = 'badge-secondary';
  } else if (done && item.canvasLate) {
    statusLabel = 'Submitted · Late';
    statusBadgeClass = 'badge-secondary';
  } else if (item.canvasGraded) {
    statusLabel = 'Graded';
    statusBadgeClass = 'badge-tertiary';
  } else if (item.canvasSubmitted) {
    statusLabel = 'Submitted in Canvas';
    statusBadgeClass = 'badge-tertiary';
  } else if (item.localCompleted) {
    statusLabel = 'Marked Done';
    statusBadgeClass = 'badge-tertiary';
  } else if (late || overdue) {
    statusLabel = 'Late';
    statusBadgeClass = 'badge-secondary';
  }

  const statusChips = [
    el('span', { className: `badge ${statusBadgeClass}` }, statusLabel)
  ];
  if (hasDue && !done && countdown) {
    statusChips.push(
      el(
        'span',
        { className: `badge ${missingOnly || late || overdue ? 'badge-error' : 'badge-neutral'}` },
        countdown
      )
    );
  }
  statusChips.push(el('span', { className: 'badge badge-neutral' }, itemTypeLabel));
  if (points) {
    statusChips.push(el('span', { className: 'badge badge-neutral' }, points));
  }

  const eyebrowText = courseCode
    ? `${itemTypeLabel.toUpperCase()} · ${courseCode}`
    : `CANVAS ${itemTypeLabel.toUpperCase()}`;

  const headerBar = el(
    'header',
    { className: 'note-detail-header row-between detail-anim-stagger', style: { '--stagger-i': '0' } },
    el(
      'div',
      { className: 'row-gap', style: { minWidth: '0', flex: '1' } },
      el(
        'button',
        {
          type: 'button',
          className: 'icon-btn',
          'aria-label': 'Back from assignment details',
          title: 'Back',
          onClick: onBack
        },
        icon('back', 20)
      ),
      el(
        'div',
        { className: 'stack-sm', style: { gap: '1px', minWidth: '0' } },
        el('span', { className: 'eyebrow' }, eyebrowText),
        el('h1', { className: 'heading-md', style: { margin: '0' } }, 'Assignment Details')
      )
    ),
    el(
      'div',
      { className: 'row-gap', style: { gap: '8px', flexShrink: '0' } },
      canRefreshSubmission && onRefreshSubmission
        ? el(
            'button',
            {
              type: 'button',
              className: `icon-btn${isRefreshingSubmission ? ' is-spinning' : ''}`,
              'aria-label': 'Refresh grade, files, and teacher comments',
              title: 'Refresh from Canvas',
              disabled: isRefreshingSubmission,
              onClick: () => onRefreshSubmission(item)
            },
            icon('refresh', 18)
          )
        : null,
      hasValidUrl
        ? el(
            'a',
            {
              href: externalUrl.trim(),
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'btn btn-tonal btn-sm'
            },
            icon('external', 15),
            'Canvas'
          )
        : null
    )
  );

  const heroCard = el(
    'section',
    { className: 'card note-detail-hero-card detail-anim-stagger', style: { '--stagger-i': '1' } },
    el('div', {
      className: 'note-detail-accent-bar',
      style: {
        backgroundColor: missingOnly || gradedMissing ? 'var(--error)' : color,
        opacity: done ? '0.55' : '1'
      }
    }),
    el(
      'div',
      { className: 'note-detail-hero-body stack-sm', style: { gap: '12px' } },
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px', minWidth: '0' } },
        el('span', { className: 'course-dot', style: { backgroundColor: color } }),
        el(
          'span',
          {
            style: {
              fontWeight: '600',
              fontSize: '13.5px',
              color: 'var(--primary)',
              overflowWrap: 'anywhere'
            }
          },
          courseCode ? `${courseTitle} · ${courseCode}` : courseTitle
        )
      ),
      el('div', { className: 'row-wrap', style: { gap: '8px' } }, ...statusChips),
      el('h2', { className: 'note-detail-title' }, item.title || 'Untitled item')
    )
  );

  let cardStagger = 2;
  let gradeCard = null;
  if (gradeDisplay || item.canvasGraded) {
    const gradeTone = gradedMissing
      ? 'is-error'
      : late
        ? 'is-late'
        : 'is-graded';
    const gradedOnStr = formatShortDateTime(item.gradedAtMillis);
    gradeCard = el(
      'section',
      { className: `detail-grade-card ${gradeTone} detail-anim-stagger`, style: { '--stagger-i': String(cardStagger++) } },
      el('span', { className: 'detail-grade-label' }, 'Your Grade'),
      gradeDisplay
        ? el(
            'div',
            { className: 'detail-grade-main' },
            el('span', { className: 'detail-grade-score' }, gradeDisplay.primaryText),
            gradeDisplay.secondaryText
              ? el('span', { className: 'detail-grade-secondary' }, gradeDisplay.secondaryText)
              : null
          )
        : el(
            'strong',
            { style: { fontSize: '15px' } },
            isRefreshingSubmission ? 'Checking Canvas for score…' : 'Graded — score not posted yet'
          ),
      gradedOnStr
        ? el('span', { className: 'detail-grade-sub' }, `Graded ${gradedOnStr}`)
        : null
    );
  }

  const copyBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-outline btn-sm',
      onClick: async () => {
        const parts = [String(item.title || '').trim(), `${courseTitle}${hasDue ? ` • Due ${dueFormatted}` : ''}`];
        if (descText) parts.push('', descText);
        await onCopy?.(parts.filter((line, idx) => idx < 2 || line !== undefined).join('\n').trim());
      }
    },
    icon('copy', 15),
    'Copy'
  );

  const descriptionBodyNode = parsedContent.safeFragment
    ? el('div', { className: 'note-detail-body-text assignment-rich-body' }, parsedContent.safeFragment)
    : descText
      ? el('div', { className: 'note-detail-body-text' }, descText)
      : isContentLoading
        ? el(
            'div',
            { className: 'stack-sm', style: { gap: '8px' }, 'aria-busy': 'true' },
            el('div', { className: 'skeleton-line', style: { width: '92%' } }),
            el('div', { className: 'skeleton-line', style: { width: '78%' } }),
            el('div', { className: 'skeleton-line', style: { width: '56%' } })
          )
        : el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.55' } },
            'No instructions or description provided on Canvas yet.'
          );

  const detailsCard = el(
    'section',
    { className: 'card stack-sm detail-anim-stagger', style: { gap: '10px', '--stagger-i': String(cardStagger++) } },
    el(
      'div',
      { className: 'row-between' },
      el('span', { className: 'field-label', style: { margin: '0' } }, 'Instructions & Details'),
      copyBtn
    ),
    descriptionBodyNode
  );

  // Course Pages & Files Quick-Browse Bar (inside the assignment, right next to files & links)
  let courseResourcesCard = null;
  if (numericCourseId && typeof onOpenCoursePanel === 'function') {
    courseResourcesCard = el(
      'section',
      { className: 'card course-resource-bar detail-anim-stagger', style: { '--stagger-i': String(cardStagger++) } },
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px', minWidth: '0', flex: '1' } },
        el('span', { className: 'field-label', style: { margin: '0' } }, 'Course Resources'),
        el(
          'span',
          { className: 'muted', style: { fontSize: '12.5px', lineHeight: '1.4' } },
          'Browse this course’s Canvas Pages or Files tab without leaving this assignment.'
        )
      ),
      el(
        'div',
        { className: 'row-wrap', style: { gap: '8px', flexShrink: '0' } },
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-tonal btn-sm',
            onClick: () => onOpenCoursePanel('pages')
          },
          icon('notes', 15),
          'Pages'
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-tonal btn-sm',
            onClick: () => onOpenCoursePanel('files')
          },
          icon('paperclip', 15),
          'Files'
        )
      )
    );
  }

  // Attached Files Card (instant one-tap download + separate Preview + source badge + Canvas fallback)
  let filesCard = null;
  if (files.length > 0 || (isContentLoading && hasLocalCanvasToken) || contentFetchError) {
    const fileBodyNodes = [];

    if (files.length > 0) {
      fileBodyNodes.push(
        el(
          'div',
          { className: 'assignment-files-list stack-sm', style: { gap: '10px' } },
          ...files.map((file) =>
            renderFileRowCard(file, {
              hasLocalCanvasToken,
              fileDownloadStates,
              onDownloadFile,
              onPreviewFile,
              fallbackUrl: externalUrl,
              defaultSourceLabel: 'From Assignment'
            })
          )
        )
      );
    } else if (isContentLoading) {
      fileBodyNodes.push(
        el(
          'div',
          { className: 'stack-sm', style: { gap: '8px' }, 'aria-busy': 'true' },
          el('div', { className: 'skeleton-row' })
        )
      );
    } else if (contentFetchError) {
      fileBodyNodes.push(
        el(
          'div',
          { className: 'card-subtle stack-sm', style: { gap: '8px' } },
          el('span', { className: 'muted', style: { fontSize: '13px', lineHeight: '1.45' } }, contentFetchError),
          hasValidUrl
            ? el(
                'a',
                {
                  href: externalUrl.trim(),
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  className: 'btn btn-outline btn-sm',
                  style: { alignSelf: 'flex-start' }
                },
                icon('external', 15),
                'Open in Canvas'
              )
            : null
        )
      );
    }

    if (fileBodyNodes.length) {
      filesCard = el(
        'section',
        { className: 'card stack-sm detail-anim-stagger', style: { gap: '10px', '--stagger-i': String(cardStagger++) } },
        el(
          'div',
          { className: 'row-between' },
          el(
            'div',
            { className: 'row-gap', style: { gap: '6px' } },
            icon('paperclip', 16),
            el('span', { className: 'field-label', style: { margin: '0' } }, 'Attached Files'),
            files.length > 0 ? el('span', { className: 'detail-comments-count' }, String(files.length)) : null
          ),
          files.length > 0 && hasLocalCanvasToken && !proxyNeedsFilesUpdate
            ? el('span', { className: 'muted', style: { fontSize: '11.5px' } }, 'Tap to download')
            : null
        ),
        ...fileBodyNodes
      );
    }
  }

  // External Links Card (Google Slides / Docs / Drive & websites)
  let linksCard = null;
  if (links.length > 0) {
    linksCard = el(
      'section',
      { className: 'card stack-sm detail-anim-stagger', style: { gap: '10px', '--stagger-i': String(cardStagger++) } },
      el(
        'div',
        { className: 'row-gap', style: { gap: '6px' } },
        icon('link', 16),
        el('span', { className: 'field-label', style: { margin: '0' } }, 'Links'),
        el('span', { className: 'detail-comments-count' }, String(links.length))
      ),
      renderLinkCardsList(links)
    );
  }

  let commentsCard = null;
  const showCommentsSection = Boolean(
    teacherComments.length > 0 ||
    item.canvasGraded ||
    item.canvasSubmitted ||
    isRefreshingSubmission ||
    canRefreshSubmission
  );
  if (showCommentsSection) {
    const commentNodes = [];
    if (teacherComments.length > 0) {
      commentNodes.push(
        el(
          'div',
          { className: 'detail-comments-list' },
          ...teacherComments.map((c) => {
            const initial = (c.authorName || 'I').trim().charAt(0).toUpperCase() || 'I';
            const timeLabel = formatShortDateTime(c.createdAtMillis);
            return el(
              'article',
              { className: 'detail-comment-card' },
              el(
                'div',
                { className: 'detail-comment-head' },
                el('span', { className: 'detail-comment-avatar', 'aria-hidden': 'true' }, initial),
                el(
                  'div',
                  { className: 'detail-comment-meta' },
                  el('span', { className: 'detail-comment-author' }, c.authorName),
                  timeLabel ? el('span', { className: 'detail-comment-time' }, timeLabel) : null
                )
              ),
              el('p', { className: 'detail-comment-body' }, c.comment)
            );
          })
        )
      );
    } else if (isRefreshingSubmission) {
      commentNodes.push(
        el('div', { className: 'detail-comments-empty' }, 'Checking Canvas for grade and teacher comments…')
      );
    } else {
      commentNodes.push(
        el(
          'div',
          { className: 'detail-comments-empty' },
          el('span', {}, 'No teacher comments on this assignment yet.'),
          proxyNeedsCommentsUpdate
            ? el(
                'span',
                { className: 'detail-comments-hint' },
                'Tip: Update your Cloudflare Worker with the latest worker.js (or sync on Android) to load teacher comments directly on Web.'
              )
            : null
        )
      );
    }

    commentsCard = el(
      'section',
      { className: 'card stack-sm detail-anim-stagger', style: { gap: '12px', '--stagger-i': String(cardStagger++) } },
      el(
        'div',
        { className: 'detail-comments-header' },
        el(
          'div',
          { className: 'detail-comments-title-wrap' },
          icon('chat', 16),
          el('span', { className: 'field-label', style: { margin: '0' } }, 'Teacher Comments'),
          teacherComments.length > 0
            ? el('span', { className: 'detail-comments-count' }, String(teacherComments.length))
            : null
        ),
        canRefreshSubmission && onRefreshSubmission
          ? el(
              'button',
              {
                type: 'button',
                className: `icon-btn${isRefreshingSubmission ? ' is-spinning' : ''}`,
                'aria-label': 'Refresh grade and teacher comments',
                title: 'Refresh grade & comments',
                disabled: isRefreshingSubmission,
                onClick: () => onRefreshSubmission(item)
              },
              icon('refresh', 18)
            )
          : null
      ),
      ...commentNodes
    );
  }

  const syncedText = formatRelativeSyncTime(item.syncedAtMillis);
  const gradedFullText = item.gradedAtMillis
    ? formatFullDueDateTime(item.gradedAtMillis, false)
    : '';
  const scoreSummaryText = gradeDisplay
    ? (gradeDisplay.secondaryText
        ? `${gradeDisplay.primaryText} (${gradeDisplay.secondaryText})`
        : gradeDisplay.primaryText)
    : '';

  const infoRows = [
    el(
      'div',
      { className: 'note-detail-meta-row' },
      el('span', { className: 'note-detail-meta-label' }, 'Course'),
      el(
        'span',
        { className: 'note-detail-meta-value row-gap', style: { gap: '8px', justifyContent: 'flex-end' } },
        el('span', { className: 'course-dot', style: { backgroundColor: color } }),
        el('span', {}, courseCode ? `${courseTitle} (${courseCode})` : courseTitle)
      )
    ),
    metadataRow('Type', itemTypeLabel),
    metadataRow('Due Date', dueFormatted, { tone: hasDue ? 'strong' : 'muted' }),
    ...(hasDue
      ? [
          metadataRow('Time Left', done ? 'Completed' : countdown, {
            tone: done ? 'strong' : missingOnly || late || overdue ? 'error' : 'strong'
          })
        ]
      : []),
    metadataRow('Status', statusLabel, {
      tone: missingOnly || gradedMissing ? 'error' : 'strong'
    }),
    ...(points ? [metadataRow('Points', points)] : []),
    ...(scoreSummaryText ? [metadataRow('Score', scoreSummaryText)] : []),
    ...(gradedFullText ? [metadataRow('Graded At', gradedFullText)] : []),
    ...(syncedText ? [metadataRow('Last Synced', syncedText, { tone: 'muted' })] : [])
  ];

  const infoCard = el(
    'section',
    { className: 'card-subtle stack-sm detail-anim-stagger', style: { gap: '10px', '--stagger-i': String(cardStagger++) } },
    el('span', { className: 'field-label', style: { margin: '0' } }, 'Assignment Info'),
    el('div', { className: 'note-detail-meta-list' }, ...infoRows)
  );

  const primaryRowChildren = [
    el(
      'button',
      {
        type: 'button',
        className: done ? 'btn btn-tonal' : 'btn btn-primary',
        onClick: () => onToggleComplete?.(item)
      },
      done ? icon('refresh', 17) : icon('check', 17),
      done ? 'Mark as Due' : 'Mark Done'
    )
  ];
  if (hasValidUrl) {
    primaryRowChildren.push(
      el(
        'a',
        {
          href: externalUrl.trim(),
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn-outline'
        },
        icon('external', 17),
        'Open in Canvas'
      )
    );
  }

  const actionsSection = el(
    'section',
    { className: 'note-detail-actions stack-sm', style: { gap: '10px' } },
    el(
      'div',
      { className: `${hasValidUrl ? 'grid-2' : 'stack-sm'} detail-anim-stagger`, style: { '--stagger-i': String(cardStagger++) } },
      ...primaryRowChildren
    ),
    el(
      'div',
      { className: 'stack-sm detail-anim-stagger', style: { '--stagger-i': String(cardStagger++) } },
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-tonal',
          onClick: () => onStartFocus?.(item, course)
        },
        icon('timer', 17),
        'Focus (25m)'
      )
    )
  );

  const activeCoursePanelNode = coursePanel?.mode
    ? renderCourseResourcePanel({
        courseTitle,
        courseId: numericCourseId,
        schoolHost,
        hasLocalCanvasToken,
        externalUrl,
        coursePanel,
        fileDownloadStates,
        onSwitchMode: onOpenCoursePanel,
        onClosePanel: onCloseCoursePanel,
        onOpenPage: onOpenCoursePage,
        onBackToPagesList: onBackToCoursePagesList,
        onDownloadFile,
        onPreviewFile
      })
    : null;

  return el(
    'div',
    { className: 'note-detail-inner' },
    headerBar,
    el(
      'div',
      { className: 'note-detail-scroll' },
      el(
        'div',
        { className: 'note-detail-content stack-md' },
        heroCard,
        gradeCard,
        detailsCard,
        courseResourcesCard,
        filesCard,
        linksCard,
        commentsCard,
        infoCard,
        actionsSection
      )
    ),
    activeCoursePanelNode
  );
}

/**
 * In-app preview sheet for Canvas PDF and image attachments.
 */
export function renderCanvasFilePreviewModal({ file, previewKind, blobUrl, onDownload, onClose }) {
  const filename = file?.displayName || file?.filename || 'Attachment Preview';
  const sizeLabel = Number.isFinite(Number(file?.size)) && Number(file.size) > 0
    ? formatFileSize(Number(file.size))
    : '';
  const sourceLabel = String(file?.sourceLabel || '').trim();
  const subLine = [sizeLabel, sourceLabel].filter(Boolean).join(' · ');

  const previewNode = previewKind === 'image'
    ? el('img', {
        src: blobUrl,
        alt: filename,
        className: 'canvas-preview-image'
      })
    : el('iframe', {
        src: blobUrl,
        title: filename,
        className: 'canvas-preview-pdf'
      });

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop canvas-preview-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': `Preview ${filename}`,
      onClick: (e) => {
        if (e.target === backdrop) onClose?.();
      }
    },
    el(
      'div',
      { className: 'modal-sheet modal-sheet-structured canvas-preview-sheet' },
      el(
        'div',
        { className: 'row-between modal-header', style: { gap: '10px' } },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px', minWidth: '0', flex: '1' } },
          el('h2', { className: 'heading-md', style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, filename),
          subLine ? el('span', { className: 'muted', style: { fontSize: '12px' } }, subLine) : null
        ),
        el(
          'div',
          { className: 'row-gap', style: { gap: '8px', flexShrink: '0' } },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              onClick: () => onDownload?.(file)
            },
            icon('download', 15),
            'Download'
          ),
          el(
            'button',
            { type: 'button', className: 'icon-btn', 'aria-label': 'Close preview', onClick: onClose },
            icon('close', 20)
          )
        )
      ),
      el('div', { className: 'canvas-preview-stage' }, previewNode)
    )
  );

  return backdrop;
}

function metadataRow(label, value, { tone = 'strong' } = {}) {
  return el(
    'div',
    { className: 'note-detail-meta-row' },
    el('span', { className: 'note-detail-meta-label' }, label),
    el(
      'span',
      {
        className: `note-detail-meta-value${
          tone === 'error' ? ' is-error' : tone === 'muted' ? ' is-muted' : ''
        }`
      },
      value
    )
  );
}
