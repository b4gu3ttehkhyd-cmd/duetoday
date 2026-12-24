import { el, icon } from './dom.js?v=87';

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
  let stepDirection = 'next';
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

  function renderStep(animateDir = null) {
    if (animateDir) {
      stepDirection = animateDir;
      contentHost.classList.remove('canvas-guide-step-panel', 'is-step-next', 'is-step-prev');
      void contentHost.offsetWidth;
      contentHost.classList.add('canvas-guide-step-panel', stepDirection === 'prev' ? 'is-step-prev' : 'is-step-next');
    }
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
                const dir = idx >= step ? 'next' : 'prev';
                step = idx;
                renderStep(dir);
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
          el('h3', { className: 'heading-md' }, 'Step 1 of 4 · Connect Canvas'),
          el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
            isCanvasConnected
              ? 'Canvas is already connected! You can adjust your connection or move straight to your timetable.'
              : 'Connect with a read-only Canvas Access Token on your device — DueToday never writes back to Canvas.'
          )
        ),
        el(
          'div',
          { className: 'card-subtle stack-sm onboarding-option-card' },
          el('span', { className: 'badge badge-tertiary' }, icon('lock', 13), 'Read-Only Device Token'),
          el('strong', { style: { fontSize: '14.5px' } }, 'Canvas Access Token'),
          el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '12.5px', lineHeight: '1.48' } },
            'Syncs assignments, announcements, live grades, and teacher feedback. Your token stays on this device only (and supports Session-Only Mode for shared computers).'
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
              : 'Import your HKAA class schedule using our free on-device screenshot scanner or schedule text paste, or add periods manually.'
          )
        ),
        el(
          'div',
          { className: 'card-subtle stack-sm' },
          el('strong', { style: { fontSize: '14px' } }, 'Fastest way: Upload a timetable screenshot or paste schedule text'),
          el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '13px' } },
            'Runs locally in your browser and lets you review every period before saving.'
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
            'You can manage your Canvas connection, scan your timetable, or rerun this setup guide anytime from the Account tab.'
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
                renderStep('prev');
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
                  renderStep('next');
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
                  renderStep('next');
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
      { className: 'modal-sheet modal-sheet-auth modal-sheet-structured' },
      el(
        'div',
        { className: 'row-between modal-header' },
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
      el('div', { className: 'modal-body' }, progressHost, contentHost),
      el('div', { className: 'modal-footer' }, footerHost)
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
      onClick: (e) => {
        const btn = e.currentTarget;
        const nextVal = !checked;
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!btn || reduced) {
          onToggle(nextVal);
          return;
        }
        if (btn.dataset.switching === '1') return;
        btn.dataset.switching = '1';
        btn.classList.toggle('on', nextVal);
        btn.setAttribute('aria-checked', String(nextVal));
        window.setTimeout(() => {
          btn.dataset.switching = '0';
          onToggle(nextVal);
        }, 280);
      }
    })
  );
}
