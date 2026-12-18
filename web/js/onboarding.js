import { el, icon } from './dom.js?v=86';

/**
 * Guided Onboarding Wizard for first-time (or returning) students.
 * Preserves all existing Canvas token security (delegates directly to the existing Canvas modal/handlers)
 * and offers a Skip-for-now path on every step.
 */
export function renderOnboardingWizardModal({
  profile,
  isCanvasConnected,
  classesCount = 0,
  onClose,
  onSkipAll,
  onOpenCanvasConnect,
  onOpenScheduleScan,
  onOpenAddClass,
  onSaveReminders
}) {
  let step = 0; // 0: Canvas choice, 1: Timetable, 2: Reminders, 3: Ready
  let savingReminders = false;
  let reminderSavedMsg = '';
  let reminderErrorMsg = '';

  const prefs = {
    morningSummaryEnabled: profile?.morningSummaryEnabled !== false,
    morningSummaryHour: Number.isFinite(Number(profile?.morningSummaryHour)) ? Number(profile.morningSummaryHour) : 7,
    morningSummaryMinute: Number.isFinite(Number(profile?.morningSummaryMinute)) ? Number(profile.morningSummaryMinute) : 30,
    assignmentRemindersEnabled: profile?.assignmentRemindersEnabled !== false,
    assignmentReminderLeadHours: Number.isFinite(Number(profile?.assignmentReminderLeadHours))
      ? Number(profile.assignmentReminderLeadHours)
      : 12,
    classRemindersEnabled: Boolean(profile?.classRemindersEnabled)
  };

  const stepLabels = ['Connect Canvas', 'Timetable', 'Reminders', 'Ready'];
  const contentHost = el('div', { className: 'stack-md' });
  const footerHost = el('div', { className: 'row-between', style: { width: '100%', flexWrap: 'wrap', gap: '8px' } });
  const progressHost = el('div', { className: 'onboarding-progress', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': '4' });

  function renderStep() {
    progressHost.setAttribute('aria-valuenow', String(step + 1));
    progressHost.replaceChildren(
      el(
        'div',
        { className: 'onboarding-step-pills' },
        ...stepLabels.map((lbl, idx) =>
          el(
            'button',
            {
              type: 'button',
              className: `onboarding-step-pill${idx === step ? ' active' : idx < step ? ' done' : ''}`,
              onClick: () => {
                step = idx;
                renderStep();
              }
            },
            el('span', { className: 'mono' }, `${idx + 1}`),
            el('span', {}, lbl)
          )
        )
      )
    );

    if (step === 0) {
      contentHost.replaceChildren(
        el(
          'div',
          { className: 'stack-sm', style: { gap: '4px' } },
          el('h3', { className: 'heading-md' }, 'Step 1 of 4 · Choose how to connect Canvas'),
          el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
            isCanvasConnected
              ? 'Canvas is already connected! You can adjust your connection or move straight to your timetable.'
              : 'Pick whichever method feels comfortable — both are strictly read-only and never change anything in Canvas.'
          )
        ),
        el(
          'div',
          { className: 'onboarding-option-grid' },
          el(
            'div',
            { className: 'card-subtle stack-sm onboarding-option-card' },
            el('span', { className: 'badge badge-tertiary' }, icon('lock', 13), 'Full Sync · Recommended'),
            el('strong', { style: { fontSize: '14.5px' } }, 'Canvas Access Token'),
            el(
              'p',
              { className: 'muted', style: { margin: '0', fontSize: '12.5px', lineHeight: '1.48' } },
              'Syncs assignments, live grades, and teacher feedback. Token stays on your device only (supports Session-Only Mode for shared computers).'
            ),
            el(
              'div',
              { className: 'canvas-path-chip mono' },
              'Canvas → Profile → Settings → Approved Integrations → + New Access Token'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => {
                  onClose();
                  onOpenCanvasConnect?.('token');
                }
              },
              icon('cloud', 15),
              'Connect with Access Token'
            )
          ),
          el(
            'div',
            { className: 'card-subtle stack-sm onboarding-option-card' },
            el('span', { className: 'badge badge-neutral' }, icon('today', 13), 'No Token Needed'),
            el('strong', { style: { fontSize: '14.5px' } }, 'Calendar Feed (.ics)'),
            el(
              'p',
              { className: 'muted', style: { margin: '0', fontSize: '12.5px', lineHeight: '1.48' } },
              'Syncs upcoming deadlines without creating an access token (grades are not included in Canvas .ics feeds).'
            ),
            el(
              'div',
              { className: 'canvas-path-chip mono' },
              'Canvas → Calendar → Calendar Feed → Copy .ics link'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                onClick: () => {
                  onClose();
                  onOpenCanvasConnect?.('ics');
                }
              },
              icon('today', 15),
              'Connect with .ics Feed'
            )
          )
        )
      );
    } else if (step === 1) {
      contentHost.replaceChildren(
        el(
          'div',
          { className: 'stack-sm', style: { gap: '4px' } },
          el('h3', { className: 'heading-md' }, 'Step 2 of 4 · Add your weekly timetable'),
          el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
            classesCount > 0
              ? `You already have ${classesCount} class period${classesCount === 1 ? '' : 's'} saved. You can add more or continue to reminders.`
              : 'Import your HKAA class schedule using our free on-device screenshot / .ics scanner, or add periods manually.'
          )
        ),
        el(
          'div',
          { className: 'card-subtle stack-sm' },
          el('strong', { style: { fontSize: '14px' } }, 'Fastest way: Upload a timetable screenshot or .ics file'),
          el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '13px' } },
            'Runs locally in your browser (no paid AI required) and lets you review every period before saving.'
          ),
          el(
            'div',
            { className: 'row-wrap', style: { gap: '8px' } },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => {
                  onClose();
                  onOpenScheduleScan?.();
                }
              },
              icon('scan', 15),
              'Scan Timetable Screenshot'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                onClick: () => {
                  onClose();
                  onOpenAddClass?.();
                }
              },
              icon('plus', 15),
              'Add a Class Manually'
            )
          )
        )
      );
    } else if (step === 2) {
      const leadSelect = el(
        'select',
        {
          className: 'input',
          style: { width: 'auto', minWidth: '130px' },
          onChange: (e) => {
            prefs.assignmentReminderLeadHours = Number(e.target.value) || 12;
          }
        },
        ...[2, 6, 12, 24, 48].map((hrs) => {
          const opt = el('option', { value: String(hrs) }, `${hrs} hours before`);
          if (prefs.assignmentReminderLeadHours === hrs) opt.selected = true;
          return opt;
        })
      );

      contentHost.replaceChildren(
        el(
          'div',
          { className: 'stack-sm', style: { gap: '4px' } },
          el('h3', { className: 'heading-md' }, 'Step 3 of 4 · Reminder preferences'),
          el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
            'These preferences sync to your cloud profile and control local deadline & class alerts in the Android app (and your daily summary in Web).'
          )
        ),
        el(
          'div',
          { className: 'card-subtle stack-md' },
          onboardingToggleRow(
            'Morning summary',
            'Daily overview of classes and deadlines at 7:30 AM',
            prefs.morningSummaryEnabled,
            (val) => {
              prefs.morningSummaryEnabled = val;
              renderStep();
            }
          ),
          onboardingToggleRow(
            'Assignment deadline reminders',
            'Alert before Canvas assignments are due',
            prefs.assignmentRemindersEnabled,
            (val) => {
              prefs.assignmentRemindersEnabled = val;
              renderStep();
            }
          ),
          prefs.assignmentRemindersEnabled
            ? el(
                'div',
                { className: 'switch-row' },
                el('span', { className: 'muted', style: { fontSize: '13px' } }, 'Remind me before due time'),
                leadSelect
              )
            : null,
          onboardingToggleRow(
            'Class starting reminders',
            'Notify before scheduled class periods begin',
            prefs.classRemindersEnabled,
            (val) => {
              prefs.classRemindersEnabled = val;
              renderStep();
            }
          )
        ),
        reminderErrorMsg
          ? el('div', { className: 'info-callout error', role: 'alert' }, el('span', {}, reminderErrorMsg))
          : null,
        reminderSavedMsg
          ? el('div', { className: 'info-callout', role: 'status' }, el('span', {}, reminderSavedMsg))
          : null
      );
    } else {
      contentHost.replaceChildren(
        el(
          'div',
          { className: 'card-subtle stack-sm' },
          el('span', { className: 'badge badge-tertiary' }, icon('check', 14), 'Setup Complete'),
          el('h3', { className: 'heading-md' }, 'Your DueToday workspace is ready'),
          el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.55' } },
            'You can connect or switch Canvas modes, scan your timetable, export your data, or rerun this setup guide anytime from the Account tab.'
          )
        )
      );
    }

    const leftActions = el(
      'div',
      { className: 'row-gap', style: { gap: '8px' } },
      step > 0
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              onClick: () => {
                step -= 1;
                renderStep();
              }
            },
            'Back'
          )
        : null,
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          onClick: () => {
            onSkipAll?.();
            onClose();
          }
        },
        'Skip for now'
      )
    );

    const rightAction =
      step === 2
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              disabled: savingReminders,
              onClick: async () => {
                savingReminders = true;
                reminderErrorMsg = '';
                reminderSavedMsg = '';
                renderStep();
                try {
                  await onSaveReminders?.(prefs);
                  reminderSavedMsg = 'Preferences saved.';
                  step = 3;
                } catch (err) {
                  reminderErrorMsg = err?.message || 'Could not save reminder preferences right now.';
                } finally {
                  savingReminders = false;
                  renderStep();
                }
              }
            },
            savingReminders ? 'Saving…' : 'Save & Continue',
            icon('arrowRight', 15)
          )
        : step < 3
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => {
                  step += 1;
                  renderStep();
                }
              },
              'Next',
              icon('arrowRight', 15)
            )
          : el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => {
                  onSkipAll?.();
                  onClose();
                }
              },
              'Go to Today',
              icon('arrowRight', 15)
            );

    footerHost.replaceChildren(leftActions, rightAction);
  }

  renderStep();

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Guided DueToday Setup',
      onClick: (e) => {
        if (e.target === backdrop) {
          onSkipAll?.();
          onClose();
        }
      }
    },
    el(
      'div',
      { className: 'modal-sheet modal-sheet-auth' },
      el(
        'div',
        { className: 'row-between' },
        el('h2', { className: 'heading-md' }, 'Welcome to DueToday'),
        el(
          'button',
          {
            type: 'button',
            className: 'icon-btn',
            'aria-label': 'Close setup guide',
            onClick: () => {
              onSkipAll?.();
              onClose();
            }
          },
          icon('close', 18)
        )
      ),
      progressHost,
      contentHost,
      footerHost
    )
  );
  return backdrop;
}

function onboardingToggleRow(title, desc, checked, onToggle) {
  return el(
    'div',
    { className: 'switch-row' },
    el(
      'div',
      { className: 'stack-sm', style: { gap: '2px' } },
      el('strong', { style: { fontSize: '13.5px' } }, title),
      el('span', { className: 'muted', style: { fontSize: '12px' } }, desc)
    ),
    el('button', {
      type: 'button',
      role: 'switch',
      'aria-checked': String(Boolean(checked)),
      'aria-label': title,
      className: `switch${checked ? ' on' : ''}`,
      onClick: () => onToggle(!checked)
    })
  );
}
