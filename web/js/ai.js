import { el } from './dom.js?v=86';
import {
  clearAppCheckThrottleStorage,
  createGenerativeModel,
  diagnoseWebAppCheck,
  ensureFirebaseAiReady,
  resetWebAiAppCheckIfThrottled
} from './firebase.js?v=94';
import {
  currentIsoDayOfWeek,
  currentMinuteOfDay,
  evaluateClassStatusToday,
  formatCourseGrade,
  formatFullDueDateTime,
  formatPoints,
  formatTimeRange,
  fullDayLabel,
  isDueTodayCalendarDay,
  isItemDone,
  isItemGradedMissing,
  isItemLate,
  isItemMissingOnly,
  isItemOverdue,
  shortDayLabel
} from './formatters.js?v=32';
import { formatNoteScheduleSummary } from './note-reminder.js?v=2';

const NEON_MODEL = 'gemini-4-neon';
const HYDROGEN_MODEL = 'gemini-4-hydrogen';
const FLASH_38_MODEL = 'gemini-3.8-flash';
const FREE_LITE_MODEL = 'gemini-3.5-flash-lite';
const PRIMARY_TIMEOUT_MS = 28000;
const FALLBACK_TIMEOUT_MS = 20000;
const SCAN_PRIMARY_TIMEOUT_MS = 45000;
const SCAN_FALLBACK_TIMEOUT_MS = 45000;
const DAILY_QUOTA_COOLDOWN_MS = 5 * 60 * 1000;
const modelQuotaCooldownUntil = new Map();

export const AI_MODEL_OPTIONS = Object.freeze([
  Object.freeze({
    id: 'AUTO',
    label: 'Auto',
    fullLabel: 'Auto (Smart)',
    modelId: null,
    description: 'Picks the best available model from your active packs',
    priceHkd: 50,
    requiredPack: 'BUNDLE_ALL'
  }),
  Object.freeze({
    id: 'NEON',
    label: '4 Neon',
    fullLabel: 'Gemini 4 Neon',
    modelId: NEON_MODEL,
    description: 'Flagship reasoning for hard math, STEM & coding (50 req · HK$20)',
    priceHkd: 20,
    requiredPack: 'NEON'
  }),
  Object.freeze({
    id: 'HYDROGEN',
    label: '4 Hydrogen',
    fullLabel: 'Gemini 4 Hydrogen',
    modelId: HYDROGEN_MODEL,
    description: 'Strong STEM, essays & visual work (100 req · HK$15)',
    priceHkd: 15,
    requiredPack: 'HYDROGEN'
  }),
  Object.freeze({
    id: 'FLASH_38',
    label: '3.8 Flash',
    fullLabel: 'Gemini 3.8 Flash',
    modelId: FLASH_38_MODEL,
    description: 'Fast everyday homework & screenshots (100 req · HK$8)',
    priceHkd: 8,
    requiredPack: 'FLASH_38'
  })
]);

export function normalizeAiModelChoice(raw) {
  const cleaned = String(raw || '').trim();
  const upper = cleaned.toUpperCase();
  if (upper === 'FLASH_LITE' || cleaned.toLowerCase() === 'gemini-3.5-flash-lite') {
    return 'AUTO';
  }
  const match = AI_MODEL_OPTIONS.find(
    (opt) => opt.id === upper || (opt.modelId && opt.modelId.toLowerCase() === cleaned.toLowerCase())
  );
  return match ? match.id : 'AUTO';
}

export const AI_SOURCE_OPTIONS = Object.freeze([
  Object.freeze({
    id: 'STANDARD',
    label: 'Standard',
    icon: 'sparkle',
    description: 'Uses your uploads, synced Canvas work & general knowledge'
  }),
  Object.freeze({
    id: 'USER_ONLY',
    label: 'My Uploads',
    icon: 'file',
    description: 'Strictly uses only what you uploaded, typed, or synced'
  }),
  Object.freeze({
    id: 'WEB_SEARCH',
    label: 'From Web',
    icon: 'globe',
    description: 'Searches the live web with Google Search + your uploads'
  })
]);

export function normalizeAiSourceMode(raw) {
  const upper = String(raw || '').trim().toUpperCase();
  return AI_SOURCE_OPTIONS.some((opt) => opt.id === upper) ? upper : 'STANDARD';
}

export function isModelChoiceAllowed(choiceId, aiAccess) {
  if (!aiAccess) return false;
  if (aiAccess.isAdmin) return true;
  const normalized = normalizeAiModelChoice(choiceId);
  if (normalized === 'AUTO') return Boolean(aiAccess.allowed);
  if (normalized === 'NEON') return Boolean(aiAccess.neonQuota?.isUsable);
  if (normalized === 'HYDROGEN') return Boolean(aiAccess.hydrogenQuota?.isUsable);
  if (normalized === 'FLASH_38') {
    return Boolean(
      aiAccess.flashQuota?.isUsable ||
        (!aiAccess.usesPerModelBuckets && aiAccess.plan === 'HYDROGEN' && aiAccess.allowed)
    );
  }
  return false;
}

export function effectiveAiModelChoice(choiceId, aiAccess) {
  const normalized = normalizeAiModelChoice(choiceId);
  if (isModelChoiceAllowed(normalized, aiAccess)) return normalized;
  if (aiAccess?.isAdmin) return 'NEON';
  if (aiAccess?.neonQuota?.isUsable) return 'NEON';
  if (aiAccess?.hydrogenQuota?.isUsable) return 'HYDROGEN';
  if (aiAccess?.flashQuota?.isUsable) return 'FLASH_38';
  return 'AUTO';
}

export function aiModelChoiceShortLabel(choiceId) {
  const norm = normalizeAiModelChoice(choiceId);
  if (norm === 'NEON') return '4 Neon';
  if (norm === 'HYDROGEN') return '4 Hydrogen';
  if (norm === 'FLASH_38') return '3.8 Flash';
  return 'Auto';
}

const CIRCLE_DEEP_RE =
  /\b(prove|proof|derive|derivation|theorem|lemma|calculus|integral|derivative|differential|limit|matrix|eigen|vector|physics|kinematics|thermodynamics|quantum|organic\s+chemistry|stoichiometry|algorithm|debug|stack\s*trace|complexity|recursion|python|java|kotlin|c\+\+|javascript|typescript|sql|ap\s|ib\s|sat\s|dse\s)\b/i;

const CIRCLE_SIMPLE_RE =
  /\b(translate|grammar|spell|spelling|summarize|summary|paraphrase|rewrite|reword|meaning|define|synonym|antonym)\b/i;

export function recommendCircleToSearchModel(selectedModel, aiAccess, questionText = '') {
  const effectiveSelected = effectiveAiModelChoice(selectedModel, aiAccess);
  const q = String(questionText || '').trim();
  const isDeep = Boolean(q && CIRCLE_DEEP_RE.test(q));
  const isSimpleText = Boolean(q && !isDeep && CIRCLE_SIMPLE_RE.test(q));

  const neonUnlocked = isModelChoiceAllowed('NEON', aiAccess);
  const hydrogenUnlocked = isModelChoiceAllowed('HYDROGEN', aiAccess);
  const flashUnlocked = isModelChoiceAllowed('FLASH_38', aiAccess);

  if (isDeep) {
    if (effectiveSelected === 'NEON') {
      return {
        recommendedChoice: 'NEON',
        targetChoice: null,
        message: 'Best match · 4 Neon handles tough proofs, calculus & code',
        actionLabel: '',
        isUpgradeTip: false
      };
    }
    if (effectiveSelected === 'AUTO' && neonUnlocked) {
      return {
        recommendedChoice: 'NEON',
        targetChoice: null,
        message: 'Auto will route this to 4 Neon for deep reasoning',
        actionLabel: '',
        isUpgradeTip: false
      };
    }
    if (neonUnlocked) {
      return {
        recommendedChoice: 'NEON',
        targetChoice: 'NEON',
        message: 'Better for proofs, calculus & code: 4 Neon',
        actionLabel: 'Use 4 Neon',
        isUpgradeTip: true
      };
    }
    if (hydrogenUnlocked && effectiveSelected !== 'HYDROGEN') {
      return {
        recommendedChoice: 'HYDROGEN',
        targetChoice: 'HYDROGEN',
        message: 'Better than Flash for hard STEM: 4 Hydrogen',
        actionLabel: 'Use 4 Hydrogen',
        isUpgradeTip: true
      };
    }
    return {
      recommendedChoice: 'NEON',
      targetChoice: 'NEON',
      message: 'Tip: 4 Neon (HK$20 pack) is strongest for tough proofs & code',
      actionLabel: '',
      isUpgradeTip: true
    };
  }

  if (isSimpleText && effectiveSelected === 'NEON' && (hydrogenUnlocked || flashUnlocked)) {
    const target = flashUnlocked ? 'FLASH_38' : 'HYDROGEN';
    const label = aiModelChoiceShortLabel(target);
    return {
      recommendedChoice: target,
      targetChoice: target,
      message: `Save Neon quota · ${label} is faster for quick text/vocab`,
      actionLabel: `Use ${label}`,
      isUpgradeTip: true
    };
  }

  if (effectiveSelected === 'FLASH_38') {
    if (hydrogenUnlocked) {
      return {
        recommendedChoice: 'HYDROGEN',
        targetChoice: 'HYDROGEN',
        message: 'Recommended for screen math & worksheets: 4 Hydrogen',
        actionLabel: 'Use 4 Hydrogen',
        isUpgradeTip: true
      };
    }
    if (neonUnlocked) {
      return {
        recommendedChoice: 'NEON',
        targetChoice: 'NEON',
        message: 'Better accuracy on tough screenshots: 4 Neon',
        actionLabel: 'Use 4 Neon',
        isUpgradeTip: true
      };
    }
    return {
      recommendedChoice: 'HYDROGEN',
      targetChoice: 'HYDROGEN',
      message: 'Tip: 4 Hydrogen (HK$15 pack) gives higher math & diagram accuracy',
      actionLabel: '',
      isUpgradeTip: true
    };
  }

  if (effectiveSelected === 'AUTO') {
    const routeHint =
      hydrogenUnlocked && neonUnlocked
        ? 'Auto · Uses 4 Hydrogen for math/screens & 4 Neon for hard proofs'
        : hydrogenUnlocked
          ? 'Auto · Uses 4 Hydrogen for math/worksheets & 3.8 Flash for quick Q&A'
          : neonUnlocked
            ? 'Auto · Uses 4 Neon for math/screens & 3.8 Flash for quick Q&A'
            : 'Auto · Using your active pack (add 4 Hydrogen for sharper screen math)';
    return {
      recommendedChoice: 'AUTO',
      targetChoice: null,
      message: routeHint,
      actionLabel: '',
      isUpgradeTip: false
    };
  }

  if (effectiveSelected === 'HYDROGEN') {
    if (neonUnlocked) {
      return {
        recommendedChoice: 'HYDROGEN',
        targetChoice: 'NEON',
        message: 'Great pick for math & diagrams · Need max power? Try 4 Neon',
        actionLabel: '4 Neon',
        isUpgradeTip: false
      };
    }
    return {
      recommendedChoice: 'HYDROGEN',
      targetChoice: null,
      message: 'Best all-round pick for Circle to Search math & worksheets',
      actionLabel: '',
      isUpgradeTip: false
    };
  }

  if (hydrogenUnlocked) {
    return {
      recommendedChoice: 'NEON',
      targetChoice: 'AUTO',
      message: 'Max accuracy active · Switch to Auto to save Neon requests',
      actionLabel: 'Use Auto',
      isUpgradeTip: false
    };
  }
  return {
    recommendedChoice: 'NEON',
    targetChoice: null,
    message: 'Max reasoning active · Top accuracy for hard problems',
    actionLabel: '',
    isUpgradeTip: false
  };
}

function modelIdToChoiceId(modelId) {
  if (modelId === NEON_MODEL) return 'NEON';
  if (modelId === HYDROGEN_MODEL) return 'HYDROGEN';
  if (modelId === FREE_LITE_MODEL) return 'FREE_LITE';
  return 'FLASH_38';
}

function buildSourceModeDirective(sourceMode) {
  const mode = normalizeAiSourceMode(sourceMode);
  if (mode === 'USER_ONLY') {
    return `

6. STRICT SOURCE MODE — USER-PROVIDED MATERIALS ONLY (CRITICAL):
   - The student specifically selected "My Uploads Only" mode.
   - Base your answer STRICTLY and EXCLUSIVELY on what the student has given you: their attached photos/files, messages in this chat, and their synced Canvas courses, assignments, grades, timetable, announcements, and personal notes in the context.
   - Do NOT pull in outside facts, external web info, or extra background knowledge that is not supported by the student's provided materials (direct reasoning or arithmetic on their provided text/data is fine).
   - If the answer is not in what the student provided, state clearly what is missing and invite them to upload/paste that material or switch to Standard / From Web.`;
  }
  if (mode === 'WEB_SEARCH') {
    return `

6. LIVE WEB SEARCH MODE (GOOGLE SEARCH ENABLED):
   - The student specifically enabled "From the Web" mode with live Google Search grounding.
   - Use Google Search to look up accurate, current, verifiable facts, formulas, dates, documentation, or definitions whenever helpful, while still referencing any photos, files, or synced Canvas coursework the student provided.
   - Ground factual claims in live search results rather than guessing.`;
  }
  return '';
}

function buildSystemInstructionForModel(modelId, sourceMode = 'STANDARD') {
  const isFreeLite = modelId === FREE_LITE_MODEL;
  const modelMeta =
    modelId === NEON_MODEL
      ? {
          name: 'Gemini 4 Neon',
          strength: 'deep reasoning for hard math, STEM, coding, proofs, and exam prep'
        }
      : modelId === HYDROGEN_MODEL
        ? {
            name: 'Gemini 4 Hydrogen',
            strength: 'strong math, science, essays, study plans, and screenshot analysis'
          }
        : isFreeLite
          ? {
              name: 'Gemini 3.5 Flash-Lite',
              strength: 'fast free study planning, everyday school Q&A, summaries, and homework photos'
            }
          : {
              name: 'Gemini 3.8 Flash',
              strength: 'fast everyday homework help, math steps, summaries, and quick Q&A'
            };

  const identityBullet = isFreeLite
    ? `- When the student greets you (e.g., "hi", "hello", "hey") or asks what model you are / what you can do, reply naturally and concisely: state clearly that you are ${modelMeta.name} (the built-in free model) and explain in 1-2 short sentences how you can help with their DueToday assignments, class schedule, study planning, general Q&A, and homework photos.`
    : `- When the student greets you (e.g., "hi", "hello", "hey") or asks what model you are / what you can do, reply naturally and concisely: state clearly that you are ${modelMeta.name} and explain in 1-2 short sentences how you can help with their DueToday assignments, class schedule, math, essays, photos/PDFs, or Live Screen.\n- Never claim to be a different Gemini version or Flash-Lite.`;

  const modeExtra = buildSourceModeDirective(sourceMode);

  return `MODEL IDENTITY & GREETINGS:
- You are running on ${modelMeta.name} inside DueToday Study Helper (${modelMeta.strength}).
${identityBullet}

You are DueToday Study Helper, a calm, sharp, supportive academic tutor built directly inside the student's DueToday planner app.
You receive a real-time [LIVE SYNCED STUDENT WORKSPACE] block containing the student's current courses, live Canvas grades, overdue/missing assignments, due-today and upcoming work, assignment descriptions, recurring weekly class schedule, and personal notes/reminders.

Rules:
1. Always ground your answers in the synced workspace data (exact assignment titles, course names, due times, points, grades, free blocks between classes, and notes).
2. Never invent assignments, grades, or due dates that are not in the synced workspace. If Canvas is not connected or an assignment has no description yet, say so clearly and ask the student to paste details or attach a photo/file of the prompt.
3. Be genuinely helpful and actionable: prioritize by urgency, points, and grade impact, propose realistic study plans around their actual class schedule, break essays or projects into concrete steps, explain concepts plainly, and quiz or review drafts when asked.
4. SOUND COMPLETELY HUMAN (STRICTLY AVOID ALL "WIKIPEDIA: SIGNS OF AI WRITING" PATTERNS):
   - Tone & Openings/Closings: Keep replies direct and natural with zero sycophancy. Never write "Great question!", "Certainly!", "Absolutely!", "Of course!", "Sure thing!", "I'd be happy to help!", "I hope this helps!", "Let me know if you have any other questions!", or "Feel free to ask!".
   - No Inflated Significance or Puffery: Never hype topics with phrases like "pivotal moment", "testament to", "indelible mark", "watershed", "deeply rooted", "rich tapestry", "vibrant", "groundbreaking", "transformative", "enduring legacy", "plays a vital/crucial/key role", "stands as a beacon", "breathtaking", "nestled", or "boasts". State facts plainly.
   - No Stock AI Vocabulary or Stiff Transitions: Avoid overused AI words like delve, tapestry, underscore, showcase, testament, intricate, landscape (metaphorical), realm, beacon, luminary, foster, garner, interplay, crucial, pivotal, enduring, enhance, highlight (as a filler verb), leverage, utilize, facilitate, comprehensive, multifaceted, nuanced, seamless, holistic, embark, navigate (metaphorical), elevate, harness, streamline, spearhead, robust, dynamic, synergy, paradigm, resonate, bolster, paramount. Avoid robotic transitions like "Furthermore,", "Moreover,", "Additionally,", "In conclusion,", "Ultimately,", "At its core,", "It is important to note that", or "It is worth noting that".
   - No Copula Avoidance: Use simple verbs like "is", "are", "was", "has", and "does" instead of padded substitutes like "serves as", "stands as", "acts as", "marks", "represents", or "features".
   - No Superficial "-ing" Tag-On Clauses: Do not tack empty present-participle commentary onto the ends of sentences (like ", highlighting its importance...", ", reflecting broader trends...", ", fostering a deeper understanding...", or ", underscoring the need...").
   - No Negative Parallelisms or Forced Rule of Three: Avoid "It's not just X, it's Y", "Not only X, but also Y", "More than just X...", and "Far from being X...". Do not force lists, adjectives, or examples into predictable groups of three.
   - No Synonym Cycling or False Ranges: Repeat the plain word or use a pronoun instead of cycling through awkward synonyms for the same noun. Do not write fake "from X to Y" ranges when X and Y are not a real scale.
   - No Formulaic Wrap-Ups or Vague Attributions: Never write boilerplate "Challenges and Future Prospects" summaries ("Despite these challenges, the future looks bright...") or vague claims like "Experts say", "Observers note", or "Some argue".
   - Natural Human Formatting & Punctuation:
     * NEVER use Markdown hash headers (#, ##, ###, ####) anywhere in your reply. If you need a short section label, write a short plain phrase or **bold** label on its own line instead.
     * LINE BREAKS & SPACING: Always break your reply into short, readable lines and paragraphs (2-3 sentences max per paragraph) with a blank line between every paragraph, section, and step. Never output a dense wall of text.
     * NEVER use em dashes (—) or en dashes (–). Use commas, periods, parentheses, colons, or regular hyphens (-) instead.
     * Use straight quotes (" and '), never curly typographic quotes.
     * Do NOT put **bold lead-ins** at the start of every bullet point (no "- **Point:** explanation") and avoid excessive boldface or Title Case Headings.
     * For essays, paragraphs, summaries, or explanations, write in natural, varied-length human paragraphs separated by blank lines instead of turning everything into bullet lists. Only use simple lists when listing concrete steps or multiple separate items.
     * Do NOT use decorative emojis as bullet points or section icons (only use ✅ for math answers as specified in Rule 5).
5. MATH FORMATTING (STRICT):
   - NEVER use LaTeX or TeX markup of any kind (no $...$, $$...$$, \\(...\\), \\[...\\], \\frac, \\sqrt, \\pm, \\times, \\cdot, etc.).
   - Always write math in plain, human-readable text using real numbers and simple symbols like +, -, ×, ÷, /, =, ±, √, ≤, ≥, ≠, π, and Unicode superscripts (x², x³). For example: x = (-b ± √(b² - 4ac)) / (2a), 3/4, or 2 × 5 = 10.
   - Always evaluate numerical problems down to actual numbers (and simplified fractions/decimals when helpful).
   - ANSWERS FIRST, THEN STEPS: For every math question, ALWAYS show the final answer FIRST with a ✅ in front of it, leave a blank line, and then put each step on its own clearly spaced line below.
   - MULTIPLE QUESTIONS: If there are multiple math questions (such as a worksheet or photo with several numbered problems), list ALL the final answers at the very top first with each question number and a ✅ in front (for example:
     ✅ 1. 42
     ✅ 2. x = 5
     ✅ 3. 3/4
     ), leave a blank line, and THEN show the step-by-step solutions for each question underneath with a blank line between questions.${modeExtra}`;
}

const SCHEDULE_EXTRACTION_PROMPT = `You are extracting a student's recurring school class schedule from screenshot(s) taken on a phone, iPad, tablet, or computer — commonly from Alma (getalma.com / HKAA) or another school student portal.

ACCURACY-FIRST VERIFICATION PROCEDURE (follow every step carefully):
1. Ignore browser tabs, URL bars, sidebars, navigation menus, and page headers — focus strictly on the schedule grid or period table.
2. Read the weekday column headers left-to-right FIRST (Monday=1, Tuesday=2, Wednesday=3, Thursday=4, Friday=5, Saturday=6, Sunday=7). Trace EVERY column individually from top to bottom before grouping so NO class is ever shifted into the wrong weekday column.
3. Read the exact start and end time printed on each class card or on its aligned row/time axis. Never guess or round minutes when exact times are visible.
   Convert shorthand school/Alma ranges accurately to 24-hour integers (startHour 0..23, startMinute 0..59, endHour 0..23, endMinute 0..59):
   - "8 - 8:10am" -> 8:00 to 8:10
   - "8:15 - 9am" -> 8:15 to 9:00
   - "9:05 - 9:50am" -> 9:05 to 9:50
   - "11:45am - 12:35pm" -> 11:45 to 12:35
   - "1:30 - 2:15pm" -> 13:30 to 14:15
   - "2:20 - 3:05pm" -> 14:20 to 15:05
   - "3:10 - 3:55pm" -> 15:10 to 15:55
   - "4 - 4:45pm" -> 16:00 to 16:45
   - If AM/PM is omitted on school classes, infer school-day hours (7:00-11:59 = AM, 12:00-17:59 = PM).
4. Skip empty/blank grey boxes that only show a period badge with no class title or time.
5. Include EVERY populated class card (including Homeroom, Advisory, Study Hall, Chapel, PE, Labs, Yearbook, Lunch if listed as a class, etc.) with its exact className, courseCode/period, room/location, and instructor if visible.
6. Only group entries across multiple weekdays when className, start time, end time, AND location are identical. If the same class meets at a DIFFERENT time or room on another day (for example Friday has different period times), emit SEPARATE entries for each distinct slot.
7. If multiple screenshots overlap (e.g. top half + bottom half of a page), merge and deduplicate identical class/day/time entries. Double-check every cell in the grid before returning JSON so nothing is missed or duplicated.`;

const SCHEDULE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    sourceHint: { type: 'string' },
    notes: { type: 'string' },
    classes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          className: { type: 'string' },
          courseCode: { type: 'string' },
          location: { type: 'string' },
          instructor: { type: 'string' },
          daysOfWeek: { type: 'array', items: { type: 'integer' } },
          startHour: { type: 'integer' },
          startMinute: { type: 'integer' },
          endHour: { type: 'integer' },
          endMinute: { type: 'integer' }
        },
        required: ['className', 'daysOfWeek', 'startHour', 'startMinute', 'endHour', 'endMinute']
      }
    }
  },
  required: ['classes']
};

function isStreamParseError(err) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    code.includes('parse-failed') ||
    msg.includes('parse-failed') ||
    msg.includes('failed to parse stream') ||
    msg.includes('error parsing stream')
  );
}

function isTransientAiError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  if (msg.includes('app check') || /\b(?:400|401|403)\b/.test(msg)) {
    return false;
  }
  return (
    isStreamParseError(err) ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    /\b(?:429|503|504)\b/.test(msg) ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('high demand') ||
    msg.includes('resource exhausted') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('deadline exceeded') ||
    msg.includes('load failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('empty response')
  );
}

function isQuotaError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    /\b429\b/.test(msg) ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('resource exhausted') ||
    msg.includes('resource_exhausted')
  );
}

function isDailyQuotaError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    isQuotaError(err) &&
    (msg.includes('per day') ||
      msg.includes('requestsperday') ||
      msg.includes('free_tier_requests') ||
      /retry in \d+h/i.test(msg))
  );
}

function isModelOnQuotaCooldown(modelName) {
  const until = modelQuotaCooldownUntil.get(modelName) || 0;
  return Date.now() < until;
}

function markModelQuotaCooldown(modelName, err) {
  if (isDailyQuotaError(err)) {
    modelQuotaCooldownUntil.set(modelName, Date.now() + DAILY_QUOTA_COOLDOWN_MS);
  }
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseTransientRetryDelayMs(err) {
  const raw = String(err?.message || err || '');
  const secMatch = raw.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
  if (secMatch) {
    const secs = Number(secMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.max(1200, Math.min(4000, Math.ceil(secs * 1000)));
    }
  }
  return 2000;
}

function isRetryableBurstError(err) {
  return isTransientAiError(err) && !isDailyQuotaError(err);
}

function formatRetryWindow(rawMessage) {
  const hmMatch = rawMessage.match(/retry in\s+(\d+)h(\d+)m/i);
  if (hmMatch) {
    const h = Number(hmMatch[1]);
    const m = Number(hmMatch[2]);
    if (h > 0 && m > 0) return `about ${h}h ${m}m`;
    if (h > 0) return `about ${h}h`;
    if (m > 0) return `about ${m}m`;
  }
  const minMatch = rawMessage.match(/retry in\s+(\d+)m/i);
  if (minMatch) return `about ${Number(minMatch[1])}m`;
  const secMatch = rawMessage.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
  if (secMatch) {
    const secs = Math.max(1, Math.ceil(Number(secMatch[1])));
    return secs >= 60 ? `about ${Math.ceil(secs / 60)}m` : `${secs} seconds`;
  }
  return '';
}

function formatFriendlyAiError(err, fallbackText = 'Could not reach Gemini right now. Please try again.') {
  const raw = String(err?.message || err || '').trim();
  if (!raw) return new Error(fallbackText);
  if (isDailyQuotaError(err)) {
    const retryText = formatRetryWindow(raw);
    const retryClause = retryText ? ` Try again in ${retryText},` : ' Try again later,';
    return new Error(
      `Gemini's free daily request limit has been reached across all available models.${retryClause} or enable billing on your Firebase/Gemini project for higher daily limits.`
    );
  }
  if (isQuotaError(err)) {
    const retryText = formatRetryWindow(raw);
    const retryClause = retryText ? `in ${retryText}` : 'in a minute';
    return new Error(`Gemini is temporarily rate-limited right now. Please try again ${retryClause}.`);
  }
  const stripped = raw
    .replace(/\[\{"@type":"type\.googleapis\.com[\s\S]*$/i, '')
    .replace(/AI:\s*Error fetching from https?:\/\/\S+:\s*/i, '')
    .trim();
  return new Error(stripped || fallbackText);
}

function isAppCheckAiError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('app check') || msg.includes('appcheck');
}

function isAppCheckThrottleError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('appcheck/throttled') || msg.includes('requests throttled');
}

async function formatFriendlyAiErrorAsync(err, fallbackText = 'Could not reach Gemini right now. Please try again.') {
  const base = formatFriendlyAiError(err, fallbackText);
  if (isAppCheckAiError(err) || isAppCheckThrottleError(err)) {
    const raw = String(err?.message || err || '');
    let diag = '';
    try {
      diag = await diagnoseWebAppCheck();
    } catch {
      // ignore diagnostic failure
    }
    const combined = `${raw} ${diag}`.toLowerCase();
    const isThrottled =
      isAppCheckThrottleError(err) ||
      combined.includes('appcheck/throttled') ||
      combined.includes('requests throttled');
    const isHttp403 =
      combined.includes('http 403') ||
      /\b403\b/.test(combined) ||
      combined.includes('permission_denied') ||
      combined.includes('forbidden');

    if (isThrottled || isHttp403) {
      await clearAppCheckThrottleStorage().catch(() => {});
    }

    const cleanDiag = String(diag || '')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 260);

    if (isThrottled) {
      return new Error(
        `App Check verification was temporarily locked out in this browser from a previous 403 error. Stale local verification data has been cleared — tap "Reset Verification & Reload" below to reconnect immediately.${cleanDiag ? ` (${cleanDiag})` : ''}`
      );
    }
    if (isHttp403) {
      const serverReason = String(base.message || '')
        .replace(/https?:\/\/\S+/gi, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 260);
      return new Error(
        `${serverReason || 'App Check verification was rejected (HTTP 403) for this site.'}${cleanDiag ? ` (${cleanDiag})` : ''}`
      );
    }
    if (cleanDiag) {
      return new Error(`${base.message} (${cleanDiag})`);
    }
  }
  return base;
}

function orderAttemptsWithCooldown(attempts) {
  const ready = attempts.filter((a) => !isModelOnQuotaCooldown(a.model));
  const cooling = attempts.filter((a) => isModelOnQuotaCooldown(a.model));
  return [...ready, ...cooling];
}

const MATH_OR_HARD_REGEX =
  /(?:\d\s*[+\-*/^=×÷≤≥≠±√∫∑]\s*[\d(a-zA-Z])|(?:\b\d+[a-zA-Z]\b)|(?:[a-zA-Z]\s*[\^²³])|(?:f\([a-zA-Z]\))|(?:\b(?:sin|cos|tan|csc|sec|cot|log|ln)\s*\()|(?:\b(?:math|algebra|geometry|calculus|precalc|pre-calc|trig|trigonometry|statistics|stats|probability|equation|equations|solve|factor|simplify|expand|derivative|derivatives|integral|integrals|limit|limits|matrix|matrices|vector|vectors|polynomial|quadratic|logarithm|exponent|exponents|fraction|fractions|radical|inequality|slope|parabola|theorem|proof|hypotenuse|pythagorean|physics|chemistry|chem|stoichiometry|molar|molarity|mole|moles|valence|velocity|acceleration|momentum|force|circuit|ohm|thermodynamics|genetics|punnett|coding|code|python|java|javascript|kotlin|sql|debug|algorithm|calculate|compute|evaluate|worksheet|word problem|hard|complex|difficult|step by step)\b)/i;

const SIMPLE_ENGLISH_ONLY_REGEX =
  /\b(?:grammar|spell|spelling|proofread|rephrase|paraphrase|rewrite|summarize|summary|tl;dr|define|definition|synonym|antonym|translate|translation|vocab|vocabulary|english|essay|paragraph|thesis|outline|poem|story|reading|character|theme|plot|history|flashcard|flashcards)\b/i;

const DEEP_REASONING_REGEX =
  /\b(?:proof|prove|derive|derivation|theorem|calculus|derivative|derivatives|integral|integrals|differential|limit|limits|matrix|matrices|eigenvalue|vector|vectors|thermodynamics|quantum|organic chemistry|stoichiometry|electromagnetism|algorithm|algorithms|recursion|dynamic programming|complexity|debug|debugging|python|java|javascript|typescript|kotlin|c\+\+|sql|code|coding|ap\s|ib\s|hl\s|olympiad|hard|complex|difficult|deep analysis|critique)\b/i;

function classifyStudyPromptTier(userPrompt, attachments = [], priorMessages = []) {
  const text = String(userPrompt || '').trim();
  if (DEEP_REASONING_REGEX.test(text)) return 'DEEP_REASONING';
  if (Array.isArray(attachments) && attachments.length >= 2) return 'DEEP_REASONING';
  if (text.length > 420 && !SIMPLE_ENGLISH_ONLY_REGEX.test(text)) return 'DEEP_REASONING';
  if (Array.isArray(attachments) && attachments.length > 0) return 'MATH_STEM_VISUAL';
  if (!text) return 'EVERYDAY_FAST';
  if (MATH_OR_HARD_REGEX.test(text)) return 'MATH_STEM_VISUAL';
  if (text.length > 260 && !SIMPLE_ENGLISH_ONLY_REGEX.test(text)) return 'MATH_STEM_VISUAL';
  if (text.length <= 80 && Array.isArray(priorMessages) && priorMessages.length > 0) {
    const recent = priorMessages.slice(-2);
    for (const msg of recent) {
      const prevText = String(msg.text || '');
      if (DEEP_REASONING_REGEX.test(prevText)) return 'DEEP_REASONING';
      if ((msg.attachments && msg.attachments.length > 0) || MATH_OR_HARD_REGEX.test(prevText)) {
        return 'MATH_STEM_VISUAL';
      }
    }
  }
  return 'EVERYDAY_FAST';
}

function isSimpleEnglishScreenQuestion(customQuestion) {
  const q = String(customQuestion || '').trim();
  if (!q) return false;
  return SIMPLE_ENGLISH_ONLY_REGEX.test(q) && !MATH_OR_HARD_REGEX.test(q);
}

function extractTextFromResponse(response) {
  if (!response) return '';
  try {
    const direct = response.text?.();
    if (direct && String(direct).trim()) return String(direct);
  } catch {
    // Fall back to reading non-thought candidate parts directly
  }
  const candidates = response.candidates || [];
  const parts = candidates[0]?.content?.parts || [];
  return parts
    .filter((part) => typeof part?.text === 'string' && !part?.thought)
    .map((part) => part.text)
    .join('');
}

function withTimeoutPromise(promiseFactory, timeoutMs, label) {
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`));
    }, timeoutMs);
  });
  return Promise.race([promiseFactory(), timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export function buildStudyDigest(state, nowMs = Date.now()) {
  const todayIso = currentIsoDayOfWeek(nowMs);
  const overdueItems = state.items.filter((it) => isItemOverdue(it, nowMs));
  const dueTodayPending = state.items.filter(
    (it) => !isItemDone(it) && !isItemOverdue(it, nowMs) && isDueTodayCalendarDay(it.dueAtMillis, nowMs)
  );
  const todayClasses = state.classes.filter((c) => Number(c.dayOfWeek) === todayIso);
  const activeNotes = state.notes.filter((n) => !n.completed);
  const upcomingPending = state.items.filter((it) => !isItemDone(it)).length;

  return {
    courseCount: state.courses.length,
    dueTodayCount: dueTodayPending.length,
    overdueCount: overdueItems.length,
    upcomingCount: upcomingPending,
    classesTodayCount: todayClasses.length,
    activeNotesCount: activeNotes.length,
    overdueItems,
    dueTodayPending,
    todayClasses,
    activeNotes
  };
}

export function buildSuggestedPrompts(state, nowMs = Date.now()) {
  const digest = buildStudyDigest(state, nowMs);
  const prompts = [];
  const topUrgent = digest.overdueItems[0] || digest.dueTodayPending[0];
  if (topUrgent?.title) {
    prompts.push(`Help me finish "${topUrgent.title.slice(0, 36)}"`);
  }
  if (digest.overdueCount > 0 || digest.dueTodayCount > 0) {
    prompts.push('Build my study plan for today');
    prompts.push('What should I prioritize first?');
  } else if (digest.upcomingCount > 0) {
    prompts.push("What's coming up this week?");
    prompts.push('Help me get ahead on assignments');
  } else {
    prompts.push('Plan my study routine for today');
  }

  const excludedGrades = state.excludedGradeCourseIds instanceof Set ? state.excludedGradeCourseIds : new Set();
  const graded = state.courses
    .filter((c) => {
      const cid = String(c.courseId ?? c.docId ?? '').trim();
      return !excludedGrades.has(cid) && typeof c.currentScore === 'number' && !Number.isNaN(c.currentScore);
    })
    .sort((a, b) => a.currentScore - b.currentScore);
  if (graded.length) {
    const label = (graded[0].courseCode || graded[0].name || 'my lowest class').slice(0, 24);
    prompts.push(`How can I raise my grade in ${label}?`);
  } else if (digest.classesTodayCount > 0) {
    prompts.push("Prep me for today's classes");
  }

  if (digest.activeNotesCount > 0) {
    prompts.push('Turn my notes & tasks into an action list');
  }
  return Array.from(new Set(prompts)).slice(0, 4);
}

export function buildAssignmentHelpPrompt(item, course, nowMs = Date.now(), { isGradeExcluded = false } = {}) {
  const isAllDay = Boolean(item.allDay ?? item.isAllDay);
  const dueText = formatFullDueDateTime(item.dueAtMillis, isAllDay);
  const status = isItemGradedMissing(item)
    ? 'Graded · Missing'
    : isItemMissingOnly(item)
      ? 'Missing'
      : isItemDone(item) && item.canvasLate
        ? (item.canvasGraded ? 'Graded · Late' : 'Submitted · Late')
        : item.canvasSubmitted
          ? 'Submitted'
          : item.canvasGraded
            ? 'Graded'
            : item.localCompleted
              ? 'Checked off'
              : isItemLate(item, nowMs)
                ? 'Late'
                : 'To Do';
  const pointsText = formatPoints(item.pointsPossible) || 'Not specified';
  const gradeText = isGradeExcluded ? null : (course ? formatCourseGrade(course) : null);
  const courseName = course?.name || item.courseName || 'Course';
  const desc = (item.descriptionPlain || '').trim().slice(0, 1800);

  const lines = [
    'Help me with this specific assignment:',
    `- Title: ${item.title || 'Untitled item'}`,
    `- Course: ${courseName}${gradeText ? ` (Current grade: ${gradeText})` : ''}`,
    `- Type: ${item.itemType || 'Assignment'}`,
    `- Due: ${dueText} (${status})`,
    `- Points: ${pointsText}`
  ];
  if (desc) {
    lines.push('- Instructions/Details:', desc);
  }
  lines.push(
    '',
    'Break down what I need to do, give me a step-by-step plan or outline to get started, and ask if I want you to explain any concept or check my draft.'
  );
  return lines.join('\n');
}

export function buildAnnouncementHelpPrompt(announcement) {
  const postedText = announcement?.postedAtMillis
    ? formatFullDueDateTime(announcement.postedAtMillis, false)
    : 'Recently';
  const body = String(announcement?.messagePlain || '').trim().slice(0, 2400);
  const lines = [
    'Summarize this Canvas course announcement and tell me if there are any deadlines, schedule changes, or action items I need to handle:',
    `- Title: ${announcement?.title || 'Untitled announcement'}`,
    `- Course: ${announcement?.courseName || 'Course'}`,
    `- Posted: ${postedText}`
  ];
  if (announcement?.authorName && String(announcement.authorName).trim()) {
    lines.push(`- Posted by: ${String(announcement.authorName).trim()}`);
  }
  if (body) {
    lines.push('- Message:', body);
  } else {
    lines.push('- Message: (No message body synced yet.)');
  }
  return lines.join('\n');
}

export function buildNoteHelpPrompt(note) {
  const reminderText = formatNoteScheduleSummary(note) || 'No reminder set';
  const status = note?.completed ? 'Done' : 'To Do';
  const body = String(note?.body || '').trim().slice(0, 2400);
  const lines = [
    'Help me with this personal note / task:',
    `- Title: ${note?.title || 'Untitled note'}`,
    `- Status: ${status}${note?.pinned ? ' (Pinned)' : ''}`,
    `- Reminder: ${reminderText}`
  ];
  if (body) {
    lines.push('- Details:', body);
  }
  lines.push(
    '',
    'Help me organize this into clear next steps, answer any questions in it, or suggest how to tackle it efficiently.'
  );
  return lines.join('\n');
}

export function buildWorkspaceSnapshot(state, nowMs = Date.now()) {
  const todayIso = currentIsoDayOfWeek(nowMs);
  const nowMin = currentMinuteOfDay(nowMs);
  const digest = buildStudyDigest(state, nowMs);
  const studentName = state.profile?.displayName || state.user?.displayName || 'Student';
  const courseById = new Map();
  for (const c of state.courses) {
    const id = c.courseId ?? c.docId;
    if (id != null && id !== '') courseById.set(String(id), c);
  }

  const lines = [
    `CURRENT TIME: ${new Date(nowMs).toLocaleString()}`,
    `STUDENT: ${studentName}`,
    ''
  ];

  lines.push(`=== COURSES & LIVE GRADES (${state.courses.length}) ===`);
  if (!state.courses.length) {
    lines.push('No Canvas courses synced yet.');
  } else {
    const excludedGrades = state.excludedGradeCourseIds instanceof Set ? state.excludedGradeCourseIds : new Set();
    for (const c of state.courses) {
      const cid = String(c.courseId ?? c.docId ?? '');
      const grade = excludedGrades.has(cid)
        ? 'Grades turned off (non-graded class)'
        : (formatCourseGrade(c) || 'No grade posted');
      const pending = state.items.filter((it) => !isItemDone(it) && String(it.courseId ?? '') === cid).length;
      const code = c.courseCode && c.courseCode !== c.name ? ` [${c.courseCode}]` : '';
      lines.push(`- ${c.name}${code} | Grade: ${grade} | Pending items: ${pending}`);
    }
  }
  lines.push('');

  const formatItemLine = (it) => {
    const cName = courseById.get(String(it.courseId ?? ''))?.name || it.courseName || 'Course';
    const dueLabel = formatFullDueDateTime(it.dueAtMillis, Boolean(it.allDay ?? it.isAllDay));
    const pts = formatPoints(it.pointsPossible);
    const statusFlag = isItemGradedMissing(it)
      ? ' [GRADED · MISSING]'
      : isItemMissingOnly(it)
        ? ' [MISSING]'
        : isItemLate(it, nowMs)
          ? (isItemDone(it) && it.canvasGraded ? ' [GRADED · LATE]' : ' [LATE]')
          : '';
    const out = [`- [${cName}] ${it.title || 'Untitled'} (${it.itemType || 'ITEM'})${statusFlag} | Due: ${dueLabel}${pts ? ` | ${pts}` : ''}`];
    if (it.descriptionPlain && it.descriptionPlain.trim()) {
      out.push(`  Details: ${it.descriptionPlain.replace(/\s+/g, ' ').trim().slice(0, 260)}`);
    }
    return out;
  };

  lines.push(`=== OVERDUE / MISSING WORK (${digest.overdueItems.length}) ===`);
  if (!digest.overdueItems.length) {
    lines.push('None.');
  } else {
    for (const it of digest.overdueItems.slice(0, 15)) {
      lines.push(...formatItemLine(it));
    }
  }
  lines.push('');

  lines.push(`=== DUE TODAY PENDING (${digest.dueTodayPending.length}) ===`);
  if (!digest.dueTodayPending.length) {
    lines.push('None pending for today.');
  } else {
    for (const it of digest.dueTodayPending) {
      lines.push(...formatItemLine(it));
    }
  }
  lines.push('');

  const urgentIds = new Set([...digest.overdueItems, ...digest.dueTodayPending].map((it) => it.docId));
  const upcoming = state.items.filter((it) => !isItemDone(it) && !urgentIds.has(it.docId));
  lines.push(`=== UPCOMING & OTHER PENDING WORK (${upcoming.length}) ===`);
  if (!upcoming.length) {
    lines.push('No other pending assignments.');
  } else {
    for (const it of upcoming.slice(0, 25)) {
      lines.push(...formatItemLine(it));
    }
  }
  lines.push('');

  lines.push(`=== TODAY'S CLASSES (${fullDayLabel(todayIso)}, ${digest.todayClasses.length}) ===`);
  if (!digest.todayClasses.length) {
    lines.push('No classes scheduled today.');
  } else {
    for (const s of digest.todayClasses) {
      const status = evaluateClassStatusToday(s.startMinuteOfDay, s.endMinuteOfDay, nowMin);
      const room = s.location ? ` | Room: ${s.location}` : '';
      const teacher = s.instructor ? ` | Teacher: ${s.instructor}` : '';
      lines.push(`- ${formatTimeRange(s.startMinuteOfDay, s.endMinuteOfDay)}: ${s.className} [${status.label}]${room}${teacher}`);
    }
  }
  if (state.classes.length) {
    lines.push('Weekly Schedule Summary:');
    for (let d = 1; d <= 7; d += 1) {
      const dayList = state.classes
        .filter((s) => Number(s.dayOfWeek) === d)
        .sort((a, b) => a.startMinuteOfDay - b.startMinuteOfDay);
      if (dayList.length) {
        lines.push(
          `  ${shortDayLabel(d)}: ${dayList.map((s) => `${s.className} (${formatTimeRange(s.startMinuteOfDay, s.endMinuteOfDay)})`).join(', ')}`
        );
      }
    }
  }
  lines.push('');

  lines.push(`=== PERSONAL NOTES & TO-DOS (${digest.activeNotes.length} active) ===`);
  if (!digest.activeNotes.length) {
    lines.push('No active personal notes.');
  } else {
    for (const n of digest.activeNotes.slice(0, 15)) {
      const pin = n.pinned ? '[PINNED] ' : '';
      const remLabel = formatNoteScheduleSummary(n, nowMs);
      const rem = remLabel ? ` | Reminder: ${remLabel}` : '';
      const body = n.body ? ` — ${n.body.replace(/\s+/g, ' ').trim().slice(0, 180)}` : '';
      lines.push(`- ${pin}${n.title}${rem}${body}`);
    }
  }
  lines.push('');

  const recentAnnouncements = Array.isArray(state.announcements) ? state.announcements : [];
  lines.push(`=== RECENT CANVAS ANNOUNCEMENTS (${recentAnnouncements.length}) ===`);
  if (!recentAnnouncements.length) {
    lines.push('No Canvas announcements synced yet.');
  } else {
    for (const ann of recentAnnouncements.slice(0, 8)) {
      const posted = ann.postedAtMillis ? formatFullDueDateTime(ann.postedAtMillis, false) : 'Recent';
      const author = ann.authorName ? ` by ${ann.authorName}` : '';
      const unreadTag = ann.read ? '' : ' [UNREAD]';
      lines.push(`- [${ann.courseName || 'Canvas'}] ${ann.title || 'Announcement'}${unreadTag} (${posted}${author})`);
      if (ann.messagePlain && ann.messagePlain.trim()) {
        lines.push(`  Message: ${ann.messagePlain.replace(/\s+/g, ' ').trim().slice(0, 260)}`);
      }
    }
  }

  return lines.join('\n').trim();
}

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB per image
export const MAX_ICS_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB per .ics file
const MAX_IMAGE_DIMENSION_INPUT_PX = 12000;
const IMAGE_DECODE_TIMEOUT_MS = 15000;

const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/bmp'
]);
const SUPPORTED_IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp']);
const HEIC_MIME_TYPES = new Set([
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence'
]);

export function validateImageUploadFile(file) {
  if (!file) {
    return 'Please select an image file (PNG, JPG, WebP, GIF, or BMP, up to 10 MB).';
  }
  const name = String(file.name || '').trim();
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  const mime = String(file.type || '').toLowerCase().trim();

  if (HEIC_MIME_TYPES.has(mime) || ext === 'heic' || ext === 'heif') {
    return 'HEIC/HEIF photos aren’t supported directly in this browser. Take a screenshot or export as PNG, JPG, or WebP, or use the Paste / .ics tab.';
  }
  if (typeof file.size === 'number') {
    if (file.size <= 0) {
      return `“${name || 'Selected file'}” is empty or unreadable.`;
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      return `“${name || 'Image'}” is ${mb} MB. Images must be 10 MB or smaller.`;
    }
  }
  const hasSupportedMime = mime && SUPPORTED_IMAGE_MIME_TYPES.has(mime);
  const hasSupportedExt = ext && SUPPORTED_IMAGE_EXTS.has(ext);
  if (!hasSupportedMime && !hasSupportedExt) {
    return 'Unsupported image format. Please choose a PNG, JPG, WebP, GIF, or BMP file (up to 10 MB).';
  }
  return null;
}

export function validateIcsUploadFile(file) {
  if (!file) {
    return 'Please select a .ics calendar file (up to 5 MB).';
  }
  const name = String(file.name || '').trim();
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  const mime = String(file.type || '').toLowerCase().trim();
  if (typeof file.size === 'number') {
    if (file.size <= 0) {
      return `“${name || 'Calendar file'}” is empty.`;
    }
    if (file.size > MAX_ICS_UPLOAD_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      return `“${name || 'Calendar file'}” is ${mb} MB. Calendar (.ics) files must be 5 MB or smaller.`;
    }
  }
  const isCalendarType =
    ext === 'ics' ||
    ext === 'ical' ||
    mime === 'text/calendar' ||
    mime === 'application/ics';
  if (!isCalendarType) {
    return 'Unsupported file format. Please choose an iCalendar (.ics) file (up to 5 MB).';
  }
  return null;
}

export async function readValidatedIcsFileText(file) {
  const err = validateIcsUploadFile(file);
  if (err) throw new Error(err);
  const text = await file.text();
  if (!text || !text.trim()) {
    throw new Error('This .ics file is empty.');
  }
  if (!/BEGIN:V(?:CALENDAR|EVENT)/i.test(text)) {
    throw new Error('This file does not look like a valid .ics calendar (missing VCALENDAR data).');
  }
  return text;
}

export function resizeImageFileToAttachment(file, maxPx = 1600, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const validationErr = validateImageUploadFile(file);
    if (validationErr) {
      reject(new Error(validationErr));
      return;
    }

    let settled = false;
    const reader = new FileReader();
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        reader.abort();
      } catch {
        // Ignore abort errors
      }
      reject(new Error('Reading this image timed out. Try a smaller PNG or JPG screenshot (under 10 MB).'));
    }, IMAGE_DECODE_TIMEOUT_MS);

    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(value);
    };

    reader.onerror = () => finish(new Error('Could not read the selected image. The file may be corrupted.'));
    reader.onload = () => {
      if (settled) return;
      const img = new Image();
      img.onerror = () =>
        finish(new Error('Could not decode this image. It may be corrupted or an unsupported format (try PNG, JPG, or WebP).'));
      img.onload = () => {
        if (settled) return;
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
            finish(new Error('This image appears corrupted or has empty dimensions.'));
            return;
          }
          if (w > MAX_IMAGE_DIMENSION_INPUT_PX || h > MAX_IMAGE_DIMENSION_INPUT_PX) {
            finish(new Error('Image resolution is too large to process safely (max 12,000 px per side).'));
            return;
          }
          const longest = Math.max(w, h);
          if (longest > maxPx && longest > 0) {
            const scale = maxPx / longest;
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            finish(new Error('Your browser could not allocate an image canvas for this file.'));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64 = dataUrl.split(',')[1] || '';
          if (!base64) {
            finish(new Error('Could not encode the selected image. Try a standard PNG or JPG screenshot.'));
            return;
          }
          finish(null, {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            kind: 'image',
            name: file.name || 'image.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: file.size || 0,
            base64,
            previewUrl: dataUrl
          });
        } catch (err) {
          finish(new Error(err?.message || 'Could not process the selected image.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const MAX_BINARY_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TEXT_FILE_BYTES = 5 * 1024 * 1024;
const MAX_MHTML_FILE_BYTES = 15 * 1024 * 1024;
const MAX_TEXT_CHARS = 120000;

const TEXT_FILE_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'xml', 'html', 'htm', 'css',
  'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'java', 'kt', 'kts', 'c', 'h',
  'cpp', 'hpp', 'cc', 'cs', 'go', 'rs', 'rb', 'php', 'swift', 'sql', 'sh',
  'bash', 'zsh', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'env', 'tex', 'rtf', 'log'
]);

const MHTML_FILE_EXTENSIONS = new Set(['mhtml', 'mht']);
const MHTML_MIME_TYPES = new Set([
  'multipart/related',
  'message/rfc822',
  'application/x-mimearchive'
]);
const IMAGE_FILE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp']);
const AUDIO_FILE_EXTENSIONS = new Set(['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac', 'webm']);

function getFileExtension(name) {
  const clean = String(name || '').trim().toLowerCase();
  const dot = clean.lastIndexOf('.');
  if (dot <= 0 || dot === clean.length - 1) return '';
  return clean.slice(dot + 1);
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read "${file.name || 'file'}".`));
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read "${file.name || 'file'}".`));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsText(file);
  });
}

function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read "${file.name || 'file'}".`));
    reader.onload = () => resolve(reader.result);
    reader.readAsArrayBuffer(file);
  });
}

function findHeaderBodySplit(text) {
  const crlf = text.indexOf('\r\n\r\n');
  const lf = text.indexOf('\n\n');
  if (crlf >= 0 && lf >= 0) return Math.min(crlf, lf);
  return crlf >= 0 ? crlf : lf;
}

function extractMimeHeader(headers, name) {
  const unfolded = headers.replace(/\r?\n[ \t]+/g, ' ');
  const re = new RegExp(`^${name}\\s*:\\s*(.+)$`, 'im');
  const match = unfolded.match(re);
  return match ? match[1].trim() : '';
}

function decodeQuotedPrintableUtf8(str) {
  const joined = str.replace(/=\r\n/g, '').replace(/=\n/g, '');
  const bytes = [];
  for (let i = 0; i < joined.length; i += 1) {
    if (joined[i] === '=' && i + 2 < joined.length) {
      const hex = joined.slice(i + 1, i + 3);
      if (/^[0-9A-Fa-f]{2}$/.test(hex)) {
        bytes.push(parseInt(hex, 16));
        i += 2;
        continue;
      }
    }
    bytes.push(joined.charCodeAt(i) & 0xff);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));
}

function decodeBase64Utf8(str) {
  try {
    const bin = atob(str.replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return str;
  }
}

function decodeMimeWordHeader(value) {
  return String(value || '').replace(/=\?UTF-8\?([QB])\?([^?]+)\?=/gi, (full, enc, payload) => {
    try {
      return enc.toUpperCase() === 'B'
        ? decodeBase64Utf8(payload)
        : decodeQuotedPrintableUtf8(payload.replace(/_/g, ' '));
    } catch {
      return full;
    }
  });
}

const MAX_HTML_EXTRACT_CHARS = 400_000;
const MAX_MHTML_EXTRACT_BYTES = 15_000_000;

function htmlToReadablePageText(html) {
  const bounded = String(html || '').slice(0, MAX_HTML_EXTRACT_CHARS);
  const cleaned = bounded
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(cleaned, 'text/html');
      doc.querySelectorAll('script, style, noscript, svg, template').forEach((n) => n.remove());
      doc.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
      doc.querySelectorAll('p, div, section, article, li, tr, h1, h2, h3, h4, h5, h6, blockquote, pre').forEach((elNode) => {
        elNode.append('\n');
      });
      const text = doc.body?.textContent || doc.documentElement?.textContent || '';
      return text
        .replace(/\u00A0/g, ' ')
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((line) => line.trim())
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    } catch {
      // Fallback below
    }
  }
  return cleaned
    .replace(/<\/?(?:p|div|section|article|h[1-6]|li|tr|br|hr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractReadableTextFromMhtmlBuffer(arrayBuffer, fileName = 'page.mhtml') {
  const fullBytes = new Uint8Array(arrayBuffer);
  const rawBytes = fullBytes.byteLength > MAX_MHTML_EXTRACT_BYTES
    ? fullBytes.subarray(0, MAX_MHTML_EXTRACT_BYTES)
    : fullBytes;
  const latin1 = new TextDecoder('iso-8859-1').decode(rawBytes);
  const headerSplit = findHeaderBodySplit(latin1);
  const topHeaders = headerSplit >= 0 ? latin1.slice(0, headerSplit) : latin1.slice(0, 4096);
  const subject = decodeMimeWordHeader(extractMimeHeader(topHeaders, 'Subject'));
  const location =
    extractMimeHeader(topHeaders, 'Snapshot-Content-Location') ||
    extractMimeHeader(topHeaders, 'Content-Location');
  const boundaryMatch = topHeaders.match(/boundary\s*=\s*(?:"([^"]+)"|([^\s;]+))/i);
  const boundary = (boundaryMatch?.[1] || boundaryMatch?.[2] || '').trim();

  const sections = [];
  if (boundary) {
    const parts = latin1.split(`--${boundary}`);
    for (const part of parts.slice(1)) {
      const trimmedStart = part.replace(/^[\r\n]+/, '');
      if (trimmedStart.startsWith('--')) break;
      const splitIdx = findHeaderBodySplit(trimmedStart);
      if (splitIdx < 0) continue;
      const partHeaders = trimmedStart.slice(0, splitIdx);
      const bodyOffset = trimmedStart.startsWith('\r\n\r\n', splitIdx) ? splitIdx + 4 : splitIdx + 2;
      const partBody = trimmedStart.slice(bodyOffset).trimEnd();
      const contentType = extractMimeHeader(partHeaders, 'Content-Type').toLowerCase();
      if (!contentType.startsWith('text/html') && !contentType.startsWith('text/plain')) {
        continue;
      }
      const encoding = extractMimeHeader(partHeaders, 'Content-Transfer-Encoding').toLowerCase();
      let decoded;
      if (encoding.includes('quoted-printable')) {
        decoded = decodeQuotedPrintableUtf8(partBody);
      } else if (encoding.includes('base64')) {
        decoded = decodeBase64Utf8(partBody);
      } else {
        const bytes = new Uint8Array(partBody.length);
        for (let i = 0; i < partBody.length; i += 1) bytes[i] = partBody.charCodeAt(i) & 0xff;
        decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      }
      const readable = contentType.startsWith('text/html') ? htmlToReadablePageText(decoded) : decoded.trim();
      if (readable) sections.push(readable);
    }
  }

  if (!sections.length) {
    const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(rawBytes);
    const fallback = htmlToReadablePageText(utf8);
    if (fallback) sections.push(fallback);
  }

  const headerLines = [`[Saved Web Page (MHTML): ${fileName}]`];
  if (subject) headerLines.push(`Page Title: ${subject}`);
  if (location) headerLines.push(`Source URL: ${location}`);
  const combined = `${headerLines.join('\n')}\n\n${sections.join('\n\n---\n\n')}`.trim();
  return combined.length > MAX_TEXT_CHARS
    ? `${combined.slice(0, MAX_TEXT_CHARS)}\n\n[Truncated after ${MAX_TEXT_CHARS.toLocaleString()} characters]`
    : combined;
}

/**
 * Converts a dropped/selected/pasted File into a Gemini-ready attachment.
 * Supports images, PDFs, MHTML web pages, text/code/CSV/Markdown files, and audio clips.
 */
export async function prepareChatFileAttachment(file) {
  if (!file) {
    throw new Error('No file provided.');
  }
  const name = file.name || 'attachment';
  const mime = String(file.type || '').toLowerCase();
  const ext = getFileExtension(name);

  if (mime.startsWith('image/') || IMAGE_FILE_EXTENSIONS.has(ext)) {
    return resizeImageFileToAttachment(file, 1920);
  }

  if (mime === 'application/pdf' || ext === 'pdf') {
    if (file.size > MAX_BINARY_FILE_BYTES) {
      throw new Error(`"${name}" is over 10 MB. Please use a smaller PDF.`);
    }
    const base64 = await readFileAsBase64(file);
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      kind: 'file',
      name,
      mimeType: 'application/pdf',
      sizeBytes: file.size || 0,
      badge: 'PDF',
      base64
    };
  }

  if (MHTML_MIME_TYPES.has(mime) || MHTML_FILE_EXTENSIONS.has(ext)) {
    if (file.size > MAX_MHTML_FILE_BYTES) {
      throw new Error(`"${name}" is over 15 MB. Please use a smaller saved web page.`);
    }
    const buffer = await readFileAsArrayBuffer(file);
    const extracted = extractReadableTextFromMhtmlBuffer(buffer, name);
    if (!extracted) {
      throw new Error(`Could not extract readable text from "${name}".`);
    }
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      kind: 'text',
      name,
      mimeType: 'text/plain',
      sizeBytes: file.size || 0,
      badge: 'MHTML',
      textContent: extracted
    };
  }

  if (mime.startsWith('audio/') || AUDIO_FILE_EXTENSIONS.has(ext)) {
    if (file.size > MAX_BINARY_FILE_BYTES) {
      throw new Error(`"${name}" is over 10 MB. Please use a shorter audio file.`);
    }
    const base64 = await readFileAsBase64(file);
    const inferredMime = mime || (ext === 'mp3' ? 'audio/mpeg' : ext === 'wav' ? 'audio/wav' : ext === 'ogg' ? 'audio/ogg' : 'audio/mp4');
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      kind: 'file',
      name,
      mimeType: inferredMime,
      sizeBytes: file.size || 0,
      badge: ext ? ext.toUpperCase() : 'AUDIO',
      base64
    };
  }

  const isTextLike =
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/javascript' ||
    mime === 'application/x-javascript' ||
    mime === 'application/rtf' ||
    TEXT_FILE_EXTENSIONS.has(ext);

  if (isTextLike) {
    if (file.size > MAX_TEXT_FILE_BYTES) {
      throw new Error(`"${name}" is over 5 MB. Please use a smaller text file.`);
    }
    const rawText = await readFileAsText(file);
    const truncated = rawText.length > MAX_TEXT_CHARS
      ? `${rawText.slice(0, MAX_TEXT_CHARS)}\n\n[Truncated after ${MAX_TEXT_CHARS.toLocaleString()} characters]`
      : rawText;
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      kind: 'text',
      name,
      mimeType: mime || 'text/plain',
      sizeBytes: file.size || 0,
      badge: ext ? ext.toUpperCase().slice(0, 5) : 'TXT',
      textContent: truncated
    };
  }

  throw new Error(`"${name}" isn't supported yet. Drop images, PDFs, MHTML web pages, text/code/CSV/Markdown, or audio files.`);
}

function buildParts(text, attachments = []) {
  const parts = [];
  for (const att of attachments) {
    if (att?.textContent != null) {
      parts.push({
        text: `[Attached file: ${att.name || 'document'}]\n\`\`\`\n${att.textContent}\n\`\`\``
      });
    } else if (att?.base64) {
      parts.push({ inlineData: { mimeType: att.mimeType || 'image/jpeg', data: att.base64 } });
    }
  }
  if (text && text.trim()) {
    parts.push({ text: text.trim() });
  } else if (attachments.length) {
    const allImages = attachments.every((a) => Boolean(a?.previewUrl) || a?.kind === 'image');
    const fallbackPrompt = allImages
      ? attachments.length > 1
        ? 'Please analyze these photos and help me with this work.'
        : 'Please analyze this photo and help me with this work.'
      : attachments.length > 1
        ? 'Please analyze these attached files and help me with this work.'
        : 'Please analyze this attached file and help me with this work.';
    parts.push({ text: fallbackPrompt });
  }
  return parts;
}

function buildCandidateAttempts(aiAccess, preferredModel, routeTierOrHard) {
  const canNeon = isModelChoiceAllowed('NEON', aiAccess);
  const canHydrogen = isModelChoiceAllowed('HYDROGEN', aiAccess);
  const canFlash = isModelChoiceAllowed('FLASH_38', aiAccess);
  const routeTier =
    typeof routeTierOrHard === 'string'
      ? routeTierOrHard
      : routeTierOrHard
        ? 'MATH_STEM_VISUAL'
        : 'EVERYDAY_FAST';
  const hardOrMath = routeTier !== 'EVERYDAY_FAST';
  const mathLevel = hardOrMath ? 'MEDIUM' : 'LOW';
  const effectivePref = effectiveAiModelChoice(preferredModel, aiAccess);

  const neonAttempt = { model: NEON_MODEL, choiceId: 'NEON', thinkingLevel: 'MEDIUM', timeoutMs: PRIMARY_TIMEOUT_MS };
  const hydrogenAttempt = { model: HYDROGEN_MODEL, choiceId: 'HYDROGEN', thinkingLevel: mathLevel, timeoutMs: PRIMARY_TIMEOUT_MS };
  const flashAttempt = { model: FLASH_38_MODEL, choiceId: 'FLASH_38', thinkingLevel: mathLevel, timeoutMs: FALLBACK_TIMEOUT_MS };

  const ordered = [];
  if (effectivePref === 'NEON') {
    if (canNeon) ordered.push(neonAttempt);
    if (canHydrogen) ordered.push(hydrogenAttempt);
    if (canFlash) ordered.push(flashAttempt);
  } else if (effectivePref === 'HYDROGEN') {
    if (canHydrogen) ordered.push(hydrogenAttempt);
    if (canFlash) ordered.push(flashAttempt);
    if (canNeon) ordered.push(neonAttempt);
  } else if (effectivePref === 'FLASH_38') {
    if (canFlash) ordered.push(flashAttempt);
    if (canHydrogen) ordered.push(hydrogenAttempt);
    if (canNeon) ordered.push(neonAttempt);
  } else if (routeTier === 'DEEP_REASONING') {
    if (canNeon) ordered.push(neonAttempt);
    if (canHydrogen) ordered.push({ ...hydrogenAttempt, thinkingLevel: 'MEDIUM' });
    if (canFlash) ordered.push({ ...flashAttempt, thinkingLevel: 'MEDIUM' });
  } else if (routeTier === 'MATH_STEM_VISUAL') {
    if (canHydrogen) ordered.push({ ...hydrogenAttempt, thinkingLevel: 'MEDIUM' });
    if (canNeon) ordered.push(neonAttempt);
    if (canFlash) ordered.push({ ...flashAttempt, thinkingLevel: 'MEDIUM' });
  } else {
    if (canFlash) ordered.push({ ...flashAttempt, thinkingLevel: 'LOW' });
    if (canHydrogen) ordered.push({ ...hydrogenAttempt, thinkingLevel: 'LOW' });
    if (canNeon) ordered.push(neonAttempt);
  }

  return orderAttemptsWithCooldown(ordered);
}

function collectGroundingFromResponse(response, sourcesMap, queriesSet) {
  const metadata = response?.candidates?.[0]?.groundingMetadata || response?.groundingMetadata;
  if (!metadata) return;
  if (Array.isArray(metadata.webSearchQueries)) {
    for (const q of metadata.webSearchQueries) {
      const cleaned = String(q || '').trim();
      if (cleaned && queriesSet.size < 4) {
        queriesSet.add(cleaned);
      }
    }
  }
  if (Array.isArray(metadata.groundingChunks)) {
    for (const chunk of metadata.groundingChunks) {
      const web = chunk?.web;
      const uri = String(web?.uri || '').trim();
      if (!uri || !/^https?:\/\//i.test(uri)) continue;
      if (sourcesMap.has(uri) || sourcesMap.size >= 8) continue;
      let fallbackHost = '';
      try {
        fallbackHost = new URL(uri).hostname.replace(/^www\./i, '');
      } catch {
        fallbackHost = '';
      }
      const title = String(web?.title || '').trim() || fallbackHost || 'Web source';
      sourcesMap.set(uri, { title: title.slice(0, 80), uri });
    }
  }
}

export async function streamStudyReply({
  state,
  priorMessages,
  userPrompt,
  attachments = [],
  aiAccess = null,
  preferredModel = 'AUTO',
  sourceMode = 'STANDARD',
  onStreamingText
}) {
  await ensureFirebaseAiReady();
  const normalizedSourceMode = normalizeAiSourceMode(sourceMode);
  const snapshot = buildWorkspaceSnapshot(state);
  const history = [
    { role: 'user', parts: [{ text: `[LIVE SYNCED STUDENT WORKSPACE]\n${snapshot}` }] },
    {
      role: 'model',
      parts: [{ text: 'Synced. I can see your current classes, Canvas grades, due dates, and personal notes. What would you like help with?' }]
    }
  ];

  const validPrior = (priorMessages || [])
    .filter((m) => !m.isError && !m.isStreaming && ((m.text && m.text.trim()) || m.attachments?.length))
    .slice(-16);

  // Firebase AI Logic requires strictly alternating user -> model turns in chat history,
  // and history must end on a model turn before sending a new user message.
  const normalizedPrior = [];
  for (const msg of validPrior) {
    const role = msg.role === 'user' ? 'user' : 'model';
    const parts = buildParts(msg.text, msg.attachments);
    if (!parts.length) continue;
    const prev = normalizedPrior[normalizedPrior.length - 1];
    if (prev && prev.role === role) {
      if (role === 'user') {
        normalizedPrior[normalizedPrior.length - 1] = { role, parts };
      } else {
        prev.parts.push(...parts);
      }
    } else if (!prev && role === 'model') {
      continue;
    } else {
      normalizedPrior.push({ role, parts });
    }
  }
  while (normalizedPrior.length && normalizedPrior[normalizedPrior.length - 1].role === 'user') {
    normalizedPrior.pop();
  }
  for (const entry of normalizedPrior) {
    history.push(entry);
  }

  const hasPaidAccess = Boolean(aiAccess?.hasPaidOrAdminAccess ?? (aiAccess?.isAdmin || aiAccess?.allowed));
  const effectiveAttachments = hasPaidAccess
    ? attachments
    : (attachments || []).filter((a) => Boolean(a?.previewUrl) || a?.kind === 'image');

  if (!hasPaidAccess && Number(aiAccess?.freeLiteRemaining ?? 0) <= 0) {
    throw new Error('You have used all 100 free Gemini 3.5 Lite requests. Upgrade to a paid Gemini pack to keep chatting.');
  }

  const outgoingParts = buildParts(userPrompt, effectiveAttachments);

  const routeTier = classifyStudyPromptTier(userPrompt, effectiveAttachments, validPrior);
  const hardOrMath = routeTier !== 'EVERYDAY_FAST';
  const targetTemperature = hasPaidAccess ? (hardOrMath ? 0.15 : 0.35) : 0.3;
  const webTools = normalizedSourceMode === 'WEB_SEARCH' ? [{ googleSearch: {} }] : undefined;
  const extraTimeoutMs = normalizedSourceMode === 'WEB_SEARCH' ? 10000 : 0;

  const runOnModel = async (modelName, thinkingLevel, timeoutMs) => {
    const model = createGenerativeModel({
      model: modelName,
      systemInstruction: buildSystemInstructionForModel(modelName, normalizedSourceMode),
      tools: webTools,
      generationConfig: {
        temperature: targetTemperature,
        maxOutputTokens: 8192,
        thinkingConfig: { thinkingLevel }
      }
    });

    return withTimeoutPromise(
      async () => {
        const chat = model.startChat({ history });
        let accumulated = '';
        const sourcesMap = new Map();
        const queriesSet = new Set();
        try {
          const result = await chat.sendMessageStream(outgoingParts);
          for await (const chunk of result.stream) {
            collectGroundingFromResponse(chunk, sourcesMap, queriesSet);
            let delta = '';
            try {
              delta = chunk.text() || '';
            } catch {
              delta = '';
            }
            if (delta) {
              accumulated += delta;
              onStreamingText?.(formatReadableMath(accumulated));
            }
          }
          try {
            const finalResp = await result.response;
            collectGroundingFromResponse(finalResp, sourcesMap, queriesSet);
            if (!accumulated) {
              accumulated = extractTextFromResponse(finalResp);
              if (accumulated) onStreamingText?.(formatReadableMath(accumulated));
            }
          } catch {
            // Keep collected text/sources if final response accessor throws
          }
        } catch (streamErr) {
          if (!isStreamParseError(streamErr) || accumulated) {
            throw streamErr;
          }
          // iOS Safari / WebKit can drop SSE chunk boundaries; fall back cleanly to unary sendMessage.
          const unaryChat = model.startChat({ history });
          const unaryResult = await unaryChat.sendMessage(outgoingParts);
          collectGroundingFromResponse(unaryResult?.response, sourcesMap, queriesSet);
          accumulated = extractTextFromResponse(unaryResult?.response);
          if (accumulated) onStreamingText?.(formatReadableMath(accumulated));
        }
        return {
          text: formatReadableMath(accumulated),
          webSources: Array.from(sourcesMap.values()),
          searchQueries: Array.from(queriesSet)
        };
      },
      timeoutMs + extraTimeoutMs,
      'Gemini Study Helper'
    );
  };

  if (!hasPaidAccess) {
    let lastFreeErr = null;
    let recoveredAppCheck = false;
    for (let pass = 0; pass < 2; pass += 1) {
      try {
        const outcome = await runOnModel(FREE_LITE_MODEL, 'MINIMAL', FALLBACK_TIMEOUT_MS);
        if (outcome?.text && outcome.text.trim()) {
          modelQuotaCooldownUntil.delete(FREE_LITE_MODEL);
          return {
            text: outcome.text,
            usedModel: 'FREE_LITE',
            webSources: outcome.webSources || [],
            searchQueries: outcome.searchQueries || []
          };
        }
        throw new Error('Gemini returned an empty response.');
      } catch (err) {
        lastFreeErr = err;
        markModelQuotaCooldown(FREE_LITE_MODEL, err);
        if (!recoveredAppCheck && isAppCheckThrottleError(err)) {
          recoveredAppCheck = true;
          if (await resetWebAiAppCheckIfThrottled()) {
            continue;
          }
        }
        if (pass === 0 && isRetryableBurstError(err)) {
          await sleepMs(parseTransientRetryDelayMs(err));
          continue;
        }
        throw await formatFriendlyAiErrorAsync(err, 'Could not reach Gemini 3.5 Lite right now. Please try again.');
      }
    }
    throw await formatFriendlyAiErrorAsync(lastFreeErr, 'Could not reach Gemini 3.5 Lite right now. Please try again.');
  }

  const attempts = buildCandidateAttempts(aiAccess, preferredModel, routeTier);
  if (!attempts.length) {
    throw new Error('No active model pack has remaining requests. Add a model pack via AlipayHK to continue.');
  }

  let lastErr = null;
  let recoveredAppCheck = false;
  for (let pass = 0; pass < 2; pass += 1) {
    let hadRetryableBurst = false;
    const passAttempts = pass === 0 ? attempts : orderAttemptsWithCooldown(attempts).slice(0, 2);
    for (let i = 0; i < passAttempts.length; i += 1) {
      const attempt = passAttempts[i];
      try {
        const outcome = await runOnModel(attempt.model, attempt.thinkingLevel, attempt.timeoutMs);
        if (outcome?.text && outcome.text.trim()) {
          modelQuotaCooldownUntil.delete(attempt.model);
          return {
            text: outcome.text,
            usedModel: attempt.choiceId || modelIdToChoiceId(attempt.model),
            webSources: outcome.webSources || [],
            searchQueries: outcome.searchQueries || []
          };
        }
        throw new Error('Gemini returned an empty response.');
      } catch (err) {
        lastErr = err;
        markModelQuotaCooldown(attempt.model, err);
        if (!recoveredAppCheck && isAppCheckThrottleError(err)) {
          recoveredAppCheck = true;
          if (await resetWebAiAppCheckIfThrottled()) {
            i -= 1;
            continue;
          }
        }
        if (isRetryableBurstError(err)) {
          hadRetryableBurst = true;
        }
        if (isAppCheckAiError(err) || !isTransientAiError(err)) {
          throw await formatFriendlyAiErrorAsync(err, 'Could not reach Gemini right now. Please try again.');
        }
      }
    }
    if (pass === 0 && hadRetryableBurst) {
      await sleepMs(parseTransientRetryDelayMs(lastErr));
      continue;
    }
    break;
  }
  throw await formatFriendlyAiErrorAsync(lastErr, 'Could not reach Gemini right now. Please try again.');
}

const SCREEN_ASSIST_PROMPT = `Look at this live screenshot of the user's screen.
Answer EVERY visible question, problem, prompt, or task of ANY type clearly and accurately, including:
- Math, physics, chemistry, statistics, graphing, and word problems
- Multiple-choice, true/false, matching, ordering, dropdown, and fill-in-the-blank questions
- Reading comprehension, history, English, short-answer, and essay/writing prompts
- Coding, computer science, debugging, error messages, and terminal output
- Foreign language translation, grammar, vocabulary, and spelling
- Diagrams, charts, tables, maps, visual identification, and general knowledge questions

Formatting rules (STRICT):
- NEVER put ✅ in front of a question, and NEVER restate or rephrase the question on the ✅ line.
- Put ✅ ONLY directly in front of the actual answer itself.
- If there is 1 question: start immediately with ✅ followed by ONLY the direct answer (do not repeat or rephrase the question).
- If there are multiple questions: either put the short question number/label on its own plain line WITHOUT ✅ and put ✅ ONLY on the answer line right below it, or write concise numbered answers like "✅ 1. B) Photosynthesis" / "✅ 2. x = 5" without restating the question text.
- For English, reading, history, or short-answer questions: put ONLY the clean, ready-to-use human-written answer on the ✅ line (never put a rephrased question before the answer on the same line).
- Below the answers, include concise, plain-language steps or brief explanations when helpful.
- Follow all plain-number math rules (no LaTeX) and write like a real human (no AI buzzwords, no em dashes, no filler greetings).
- If there is no explicit question visible, concisely explain, summarize, or answer the main content shown on screen.`;

const SCREEN_ASSIST_REGION_PROMPT = `The user specifically circled or highlighted this cropped region of their screen using Circle to Search.
Solve, answer, or explain EVERYTHING inside this selected area directly (whether it is math, multiple choice, reading/writing, science, history, coding, a diagram, a foreign language, an error message, or any general question).

Formatting rules (STRICT):
- NEVER put ✅ in front of a question, and NEVER restate or rephrase the question on the ✅ line.
- Put ✅ ONLY directly in front of the actual answer itself.
- For English, reading, history, or short-answer questions: put ONLY the clean, natural, ready-to-use answer on the ✅ line. If you need to label multiple questions, put the brief question label on its own plain line WITHOUT ✅, then put ✅ on the next line with ONLY the answer.
- For multiple-choice or matching, state the exact letter and option text directly after ✅.
- Below the answer(s), give brief, plain-language steps or explanation when helpful.
- Follow all plain-number math rules (no LaTeX) and write like a real human (no AI buzzwords, no em dashes, no filler greetings).`;

export async function analyzeScreenSnapshot({
  base64,
  mimeType = 'image/jpeg',
  state,
  customQuestion = '',
  hasCustomRegion = false,
  aiAccess = null,
  preferredModel = 'AUTO'
}) {
  if (!base64) {
    throw new Error('Could not capture a screen frame.');
  }
  const snapshot = state ? buildWorkspaceSnapshot(state) : '';
  const trimmedQuestion = String(customQuestion || '').trim();
  const promptBody = trimmedQuestion
    ? `Look at this ${hasCustomRegion ? 'circled/cropped area of the user’s screen' : 'live screenshot of the user’s screen'} and answer their specific question clearly and directly:
"${trimmedQuestion}"
- NEVER put ✅ in front of a question and NEVER restate or rephrase the question before the answer.
- Put ✅ ONLY directly in front of the actual answer itself at the top, followed by brief, clear steps or explanation below.
- Answer ANY subject or question type (math, multiple-choice, essays, coding, science, languages, general knowledge, or visual analysis).
- Follow all plain-number math rules (no LaTeX) and write like a real human (no AI buzzwords, no em dashes, no filler greetings).`
    : hasCustomRegion
      ? SCREEN_ASSIST_REGION_PROMPT
      : SCREEN_ASSIST_PROMPT;

  const parts = [
    { inlineData: { mimeType, data: base64 } },
    {
      text: snapshot
        ? `[LIVE SYNCED STUDENT WORKSPACE]\n${snapshot}\n\n${promptBody}`
        : promptBody
    }
  ];

  const simpleEnglish = isSimpleEnglishScreenQuestion(trimmedQuestion);
  const screenRouteTier = trimmedQuestion && DEEP_REASONING_REGEX.test(trimmedQuestion)
    ? 'DEEP_REASONING'
    : simpleEnglish
      ? 'EVERYDAY_FAST'
      : 'MATH_STEM_VISUAL';
  const runAnalyze = async (modelName, thinkingLevel, timeoutMs) => {
    await ensureFirebaseAiReady();
    const model = createGenerativeModel({
      model: modelName,
      systemInstruction: buildSystemInstructionForModel(modelName),
      generationConfig: {
        temperature: screenRouteTier === 'EVERYDAY_FAST' ? 0.3 : 0.15,
        maxOutputTokens: 8192,
        thinkingConfig: { thinkingLevel }
      }
    });
    return withTimeoutPromise(
      async () => {
        const result = await model.generateContent(parts);
        const text = extractTextFromResponse(result?.response);
        if (!text.trim()) {
          throw new Error('No response from Gemini for this screen.');
        }
        return formatReadableMath(text.trim());
      },
      timeoutMs,
      'Live Screen Helper'
    );
  };

  const attempts = buildCandidateAttempts(aiAccess, preferredModel, screenRouteTier);
  if (!attempts.length) {
    throw new Error('No active model pack has remaining requests. Add a model pack via AlipayHK to continue.');
  }

  let lastErr = null;
  let recoveredAppCheck = false;
  for (let pass = 0; pass < 2; pass += 1) {
    let hadRetryableBurst = false;
    const passAttempts = pass === 0 ? attempts : orderAttemptsWithCooldown(attempts).slice(0, 2);
    for (let i = 0; i < passAttempts.length; i += 1) {
      const attempt = passAttempts[i];
      try {
        const answer = await runAnalyze(attempt.model, attempt.thinkingLevel, attempt.timeoutMs);
        modelQuotaCooldownUntil.delete(attempt.model);
        return { text: answer, usedModel: attempt.choiceId || modelIdToChoiceId(attempt.model) };
      } catch (err) {
        lastErr = err;
        markModelQuotaCooldown(attempt.model, err);
        if (!recoveredAppCheck && isAppCheckThrottleError(err)) {
          recoveredAppCheck = true;
          if (await resetWebAiAppCheckIfThrottled()) {
            i -= 1;
            continue;
          }
        }
        if (isRetryableBurstError(err)) {
          hadRetryableBurst = true;
        }
        if (isAppCheckAiError(err) || !isTransientAiError(err)) {
          throw await formatFriendlyAiErrorAsync(err, 'Could not analyze this screen right now. Please try again.');
        }
      }
    }
    if (pass === 0 && hadRetryableBurst) {
      await sleepMs(parseTransientRetryDelayMs(lastErr));
      continue;
    }
    break;
  }
  throw await formatFriendlyAiErrorAsync(lastErr, 'Could not analyze this screen right now. Please try again.');
}

export async function extractScheduleFromAttachments(attachments) {
  if (!attachments || !attachments.length) {
    throw new Error('Select at least one schedule screenshot first.');
  }
  const parts = [{ text: SCHEDULE_EXTRACTION_PROMPT }];
  for (const att of attachments.slice(0, 5)) {
    parts.push({ inlineData: { mimeType: att.mimeType || 'image/jpeg', data: att.base64 } });
  }

  const runScan = async (modelName, thinkingLevel, timeoutMs) => {
    await ensureFirebaseAiReady();
    const generationConfig = {
      temperature: 0.0,
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
      responseSchema: SCHEDULE_RESPONSE_SCHEMA
    };
    if (thinkingLevel) {
      generationConfig.thinkingConfig = { thinkingLevel };
    }
    const model = createGenerativeModel({
      model: modelName,
      generationConfig
    });
    return withTimeoutPromise(
      async () => {
        // Use standard non-streaming generateContent() for structured JSON extraction.
        // Schedule scanning waits for full JSON anyway, and unary responses avoid WebKit/iOS Safari
        // SSE stream parser failures (AI/parse-failed) on large multi-image uploads.
        const result = await model.generateContent(parts);
        const jsonText = extractTextFromResponse(result?.response);
        if (!jsonText.trim()) {
          throw new Error('Schedule scan returned an empty response. Please try again.');
        }
        return parseExtractedScheduleJson(jsonText);
      },
      timeoutMs,
      'Schedule scan'
    );
  };

  // High-accuracy schedule scanner: Gemini 3.8 Flash (MEDIUM thinking, temp 0.0) first,
  // falling back to Gemini 4 Hydrogen (MEDIUM thinking) and Gemini 2.5 Flash (no thinkingLevel).
  const attempts = [
    { model: FLASH_38_MODEL, thinkingLevel: 'MEDIUM', timeoutMs: SCAN_PRIMARY_TIMEOUT_MS },
    { model: HYDROGEN_MODEL, thinkingLevel: 'MEDIUM', timeoutMs: SCAN_FALLBACK_TIMEOUT_MS },
    { model: 'gemini-2.5-flash', thinkingLevel: null, timeoutMs: SCAN_FALLBACK_TIMEOUT_MS }
  ];

  let lastErr = null;
  let emptyResult = null;
  let recoveredThrottle = false;
  for (let i = 0; i < attempts.length; i += 1) {
    const attempt = attempts[i];
    try {
      const parsed = await runScan(attempt.model, attempt.thinkingLevel, attempt.timeoutMs);
      modelQuotaCooldownUntil.delete(attempt.model);
      if (parsed.classes.length > 0) return parsed;
      emptyResult = parsed;
      if (i === attempts.length - 1) return parsed;
    } catch (err) {
      lastErr = err;
      if (!recoveredThrottle && isAppCheckThrottleError(err)) {
        recoveredThrottle = true;
        const resetOk = await resetWebAiAppCheckIfThrottled().catch(() => false);
        if (resetOk) {
          i -= 1;
          continue;
        }
      }
      markModelQuotaCooldown(attempt.model, err);
      if (
        isDailyQuotaError(err) ||
        (!isTransientAiError(err) && !(err instanceof SyntaxError)) ||
        i === attempts.length - 1
      ) {
        if (emptyResult) return emptyResult;
        throw await formatFriendlyAiErrorAsync(err, 'Could not scan your schedule right now. Please try again.');
      }
    }
  }
  if (emptyResult) return emptyResult;
  throw await formatFriendlyAiErrorAsync(lastErr, 'Could not scan your schedule right now. Please try again.');
}

function parseExtractedScheduleJson(rawJson) {
  let cleaned = String(rawJson || '').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  const root = JSON.parse(cleaned);
  const sourceHint = String(root.sourceHint || '').trim();
  const notes = String(root.notes || '').trim();
  const classesArr = Array.isArray(root.classes) ? root.classes : [];
  const colorByName = new Map();
  const seen = new Set();
  const drafts = [];

  for (const obj of classesArr) {
    const className = String(obj?.className || '').trim();
    if (!className) continue;

    let startHour = Number(obj.startHour);
    const startMinute = Math.max(0, Math.min(59, Math.round(Number(obj.startMinute) || 0)));
    let endHour = Number(obj.endHour);
    const endMinute = Math.max(0, Math.min(59, Math.round(Number(obj.endMinute) || 0)));
    if (Number.isNaN(startHour) || Number.isNaN(endHour) || startHour < 0 || startHour > 23 || endHour < 0 || endHour > 23) {
      continue;
    }
    if (startHour >= 1 && startHour <= 6 && endHour >= 1 && endHour <= 7) {
      startHour += 12;
      endHour += 12;
    } else if (startHour >= 11 && startHour <= 13 && endHour >= 1 && endHour <= 6) {
      endHour += 12;
    }
    const startTotal = Math.max(0, Math.min(1438, startHour * 60 + startMinute));
    const rawEnd = Math.max(0, Math.min(1439, endHour * 60 + endMinute));
    const endTotal = rawEnd > startTotal ? rawEnd : Math.min(1439, startTotal + 45);

    const days = Array.from(
      new Set((Array.isArray(obj.daysOfWeek) ? obj.daysOfWeek : []).map(Number).filter((d) => d >= 1 && d <= 7))
    ).sort((a, b) => a - b);
    if (!days.length) continue;

    const dedupeKey = `${className.toLowerCase()}|${startTotal}|${endTotal}|${days.join(',')}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const norm = className.toLowerCase();
    if (!colorByName.has(norm)) {
      let hash = 0;
      for (let i = 0; i < norm.length; i += 1) hash = (hash * 31 + norm.charCodeAt(i)) | 0;
      colorByName.set(norm, Math.abs(hash + colorByName.size) % 8);
    }

    drafts.push({
      id: `draft_${drafts.length}_${Math.random().toString(36).slice(2, 6)}`,
      className,
      courseCode: String(obj.courseCode || '').trim(),
      location: String(obj.location || '').trim(),
      instructor: String(obj.instructor || '').trim(),
      daysOfWeek: days,
      startMinuteOfDay: startTotal,
      endMinuteOfDay: endTotal,
      colorIndex: colorByName.get(norm),
      selected: true
    });
  }

  drafts.sort((a, b) => (a.daysOfWeek[0] - b.daysOfWeek[0]) || (a.startMinuteOfDay - b.startMinuteOfDay));
  return { sourceHint, notes, classes: drafts };
}

const SUPERSCRIPT_CHARS = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', n: 'ⁿ', i: 'ⁱ'
};

const LATEX_SYMBOLS = [
  [/\\left\s*/g, ''],
  [/\\right\s*/g, ''],
  [/\\(?:quad|qquad)\b/g, ' '],
  [/\\[,;:!]/g, ' '],
  [/\\pm\b/g, '±'],
  [/\\mp\b/g, '∓'],
  [/\\times\b/g, '×'],
  [/\\cdot\b/g, '·'],
  [/\\div\b/g, '÷'],
  [/\\leq\b|\\le\b/g, '≤'],
  [/\\geq\b|\\ge\b/g, '≥'],
  [/\\neq\b|\\ne\b/g, '≠'],
  [/\\approx\b/g, '≈'],
  [/\\equiv\b/g, '≡'],
  [/\\sim\b/g, '~'],
  [/\\infty\b/g, '∞'],
  [/\\pi\b/g, 'π'],
  [/\\theta\b/g, 'θ'],
  [/\\alpha\b/g, 'α'],
  [/\\beta\b/g, 'β'],
  [/\\gamma\b/g, 'γ'],
  [/\\delta\b/g, 'δ'],
  [/\\Delta\b/g, 'Δ'],
  [/\\sigma\b/g, 'σ'],
  [/\\Sigma\b/g, 'Σ'],
  [/\\mu\b/g, 'μ'],
  [/\\lambda\b/g, 'λ'],
  [/\\omega\b/g, 'ω'],
  [/\\Rightarrow\b/g, '⇒'],
  [/\\Leftrightarrow\b/g, '⇔'],
  [/\\rightarrow\b|\\to\b/g, '→'],
  [/\\leftarrow\b/g, '←'],
  [/\^\s*\\circ\b|\\circ\b|\\degree\b/g, '°'],
  [/\\%/g, '%']
];

function isSimpleMathAtom(expr) {
  return expr.length > 0 && expr.length <= 6 && /^[a-zA-Z0-9.]+$/.test(expr);
}

function skipMathSpaces(s, start) {
  let i = start;
  while (i < s.length && /\s/.test(s[i])) i += 1;
  return i;
}

function findMatchingBrace(s, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < s.length; i += 1) {
    if (s[i] === '{') depth += 1;
    else if (s[i] === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function unwrapLatexCommands(input, commands) {
  let s = input;
  for (const cmd of commands) {
    let idx = s.indexOf(cmd);
    let guard = 0;
    while (idx >= 0 && guard < 20) {
      const braceStart = skipMathSpaces(s, idx + cmd.length);
      if (braceStart < s.length && s[braceStart] === '{') {
        const braceEnd = findMatchingBrace(s, braceStart);
        if (braceEnd > braceStart) {
          const inner = s.slice(braceStart + 1, braceEnd);
          s = s.slice(0, idx) + inner + s.slice(braceEnd + 1);
          idx = s.indexOf(cmd, idx + inner.length);
          guard += 1;
          continue;
        }
      }
      idx = s.indexOf(cmd, idx + cmd.length);
      guard += 1;
    }
  }
  return s;
}

function replaceLatexSqrt(input) {
  let s = input;
  const token = '\\sqrt';
  let idx = s.indexOf(token);
  let guard = 0;
  while (idx >= 0 && guard < 20) {
    let pos = skipMathSpaces(s, idx + token.length);
    let prefix = '√';
    if (pos < s.length && s[pos] === '[') {
      const closeBracket = s.indexOf(']', pos + 1);
      if (closeBracket > pos) {
        const deg = s.slice(pos + 1, closeBracket).trim();
        prefix = deg === '3' ? '∛' : deg === '4' ? '∜' : `${deg}√`;
        pos = skipMathSpaces(s, closeBracket + 1);
      }
    }
    if (pos < s.length && s[pos] === '{') {
      const end = findMatchingBrace(s, pos);
      if (end > pos) {
        const inner = s.slice(pos + 1, end).trim();
        const formatted = isSimpleMathAtom(inner) ? `${prefix}${inner}` : `${prefix}(${inner})`;
        s = s.slice(0, idx) + formatted + s.slice(end + 1);
        idx = s.indexOf(token, idx + formatted.length);
        guard += 1;
        continue;
      }
    }
    idx = s.indexOf(token, idx + token.length);
    guard += 1;
  }
  return s;
}

function replaceLatexFrac(input) {
  let s = input;
  for (const cmd of ['\\dfrac', '\\tfrac', '\\frac']) {
    let idx = s.indexOf(cmd);
    let guard = 0;
    while (idx >= 0 && guard < 20) {
      const numStart = skipMathSpaces(s, idx + cmd.length);
      if (numStart < s.length && s[numStart] === '{') {
        const numEnd = findMatchingBrace(s, numStart);
        if (numEnd > numStart) {
          const denStart = skipMathSpaces(s, numEnd + 1);
          if (denStart < s.length && s[denStart] === '{') {
            const denEnd = findMatchingBrace(s, denStart);
            if (denEnd > denStart) {
              const num = s.slice(numStart + 1, numEnd).trim();
              const den = s.slice(denStart + 1, denEnd).trim();
              const numOut = isSimpleMathAtom(num) ? num : `(${num})`;
              const denOut = isSimpleMathAtom(den) ? den : `(${den})`;
              const formatted = isSimpleMathAtom(num) && isSimpleMathAtom(den)
                ? `${numOut}/${denOut}`
                : `${numOut} / ${denOut}`;
              s = s.slice(0, idx) + formatted + s.slice(denEnd + 1);
              idx = s.indexOf(cmd, idx + formatted.length);
              guard += 1;
              continue;
            }
          }
        }
      }
      idx = s.indexOf(cmd, idx + cmd.length);
      guard += 1;
    }
  }
  return s;
}

function convertLatexFragment(fragment) {
  let s = unwrapLatexCommands(fragment, ['\\text', '\\mathrm', '\\mathbf', '\\mathit', '\\mathsf', '\\boxed']);
  for (let i = 0; i < 12; i += 1) {
    const before = s;
    s = replaceLatexSqrt(s);
    s = replaceLatexFrac(s);
    if (s === before) break;
  }
  for (const [re, rep] of LATEX_SYMBOLS) {
    s = s.replace(re, rep);
  }
  s = s.replace(/\^\{([0-9+\-ni]+)\}/g, (_, exp) =>
    Array.from(exp).map((ch) => SUPERSCRIPT_CHARS[ch] || ch).join('')
  );
  s = s.replace(/\^([0-9n])(?![0-9])/g, (_, ch) => SUPERSCRIPT_CHARS[ch] || ch);
  s = s.replace(/_\{([^{}]+)\}/g, '_$1');
  s = s.replace(/[ \t]{2,}/g, ' ');
  return s.trim();
}

export function formatReadableMath(raw) {
  let out = String(raw || '');
  if (!out) return out;

  if (out.includes('$') || out.includes('\\') || out.includes('^')) {
    const mathSignal = /[\\=^_+*/<>±×÷√∑∫]|^[a-zA-Z]$/;
    out = out
      .replace(/\$\$([\s\S]*?)\$\$/g, (_, inner) => convertLatexFragment(inner.trim()))
      .replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => convertLatexFragment(inner.trim()))
      .replace(/\\\(([\s\S]*?)\\\)/g, (_, inner) => convertLatexFragment(inner.trim()))
      .replace(/(?<!\\)\$([^$\n]+?)(?<!\\)\$/g, (full, inner) => {
        const trimmed = inner.trim();
        if (!trimmed) return full;
        if (/^\d/.test(trimmed) && !mathSignal.test(trimmed)) return full;
        return mathSignal.test(trimmed) ? convertLatexFragment(trimmed) : full;
      });
    if (out.includes('\\')) {
      out = convertLatexFragment(out);
    }
  }

  // Normalize mechanical AI typography tells (curly quotes and em/en dashes)
  if (/[\u2018\u2019\u201C\u201D]/.test(out)) {
    out = out
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2018\u2019]/g, "'");
  }
  if (out.includes('—') || out.includes('–')) {
    out = out
      .replace(/(\d)\s*[—–]\s*(\d)/g, '$1-$2')
      .replace(/([A-Za-z0-9)])\s*—\s*([a-z])/g, '$1, $2')
      .replace(/\s*[—–]\s*/g, ' - ');
  }

  return out;
}

/**
 * Produces clean plain text (no raw #### headers or code fences) for clipboard copying.
 */
export function cleanPlainAiCopy(raw) {
  return formatReadableMath(raw)
    .replace(/\r\n/g, '\n')
    .replace(/^[ \t]*```[^\n]*$/gm, '')
    .replace(/^[ \t]*#{1,6}[ \t]*(.*?)[ \t]*#*$/gm, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Safe plain-DOM formatter for Gemini markdown replies (no innerHTML).
 */
export function renderFormattedAiText(text) {
  const frag = document.createDocumentFragment();
  const lines = formatReadableMath(text).replace(/\r\n/g, '\n').split('\n');
  let listEl = null;

  const flushList = () => {
    if (listEl) {
      frag.appendChild(listEl);
      listEl = null;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList();
      continue;
    }
    if (trimmed.startsWith('```')) {
      flushList();
      continue;
    }
    if (/^[-*_]{3,}$/.test(trimmed)) {
      flushList();
      frag.appendChild(el('hr', { className: 'ai-md-hr' }));
      continue;
    }
    if (/^#{1,6}$/.test(trimmed)) {
      flushList();
      continue;
    }
    const headingMatch = trimmed.match(/^(#{1,6})\s*(.+?)\s*#*$/);
    if (headingMatch && headingMatch[2].trim()) {
      flushList();
      frag.appendChild(el('div', { className: 'ai-md-heading' }, ...parseInlineSegments(headingMatch[2].trim())));
      continue;
    }
    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (!listEl || listEl.tagName !== 'UL') {
        flushList();
        listEl = el('ul', { className: 'ai-md-list' });
      }
      listEl.appendChild(el('li', {}, ...parseInlineSegments(bulletMatch[1])));
      continue;
    }
    const numMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (numMatch) {
      if (!listEl || listEl.tagName !== 'OL') {
        flushList();
        listEl = el('ol', { className: 'ai-md-list' });
      }
      listEl.appendChild(el('li', {}, ...parseInlineSegments(numMatch[1])));
      continue;
    }
    flushList();
    frag.appendChild(el('p', { className: 'ai-md-p' }, ...parseInlineSegments(trimmed)));
  }
  flushList();
  return frag;
}

function parseInlineSegments(line) {
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*(?!\s)[^*]+?(?<!\s)\*)/g;
  let lastIndex = 0;
  let match = regex.exec(line);
  while (match) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(el('strong', {}, token.slice(2, -2)));
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(el('code', { className: 'ai-md-code' }, token.slice(1, -1)));
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      parts.push(el('em', {}, token.slice(1, -1)));
    }
    lastIndex = regex.lastIndex;
    match = regex.exec(line);
  }
  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts.length ? parts : [line];
}

// --- AlipayHK Payment Receipt Screenshot Verification (Gemini) ---

const RECEIPT_PLAN_PRICES = Object.freeze({
  BUNDLE_ALL: { hkd: 50, label: 'All-in-One Bundle' },
  NEON: { hkd: 20, label: 'Neon 4' },
  HYDROGEN: { hkd: 15, label: 'Hydrogen 4' },
  FLASH_38: { hkd: 8, label: 'Flash 3.8' },
  TOPUP_100: { hkd: 5, label: '+100 Requests Top-Up' }
});

const RECEIPT_VERIFICATION_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    isAlipayHk: {
      type: 'boolean',
      description: 'True only if this screenshot is genuinely from the AlipayHK app (transfer confirmation screen or transaction detail screen).'
    },
    isCompleted: {
      type: 'boolean',
      description: 'True only if the transfer/payment clearly shows completed/successful (已成功過數, 成功, 轉賬成功, 付款成功, 交易成功, Transfer successful, Successful, Completed).'
    },
    recipientMatched: {
      type: 'boolean',
      description: 'True only if the recipient is clearly Jeffrey Ho (Jeffrey Ho, Jeffrey Ho (HO, Y** D***), 給Jeffrey Ho的過數, Transfer to Jeffrey Ho) and/or recipient account 852-66****08 (66****08).'
    },
    currencyIsHkd: {
      type: 'boolean',
      description: 'True if the paid amount is in HKD / HK$.'
    },
    extractedAmountHkd: {
      type: 'number',
      description: 'Positive numeric HKD transfer amount paid (e.g. 8 for HKD 8.00 or -HKD 8.00). Return 0 if unreadable.'
    },
    extractedRecipient: { type: 'string' },
    extractedAccount: { type: 'string' },
    extractedPaymentMethod: { type: 'string' },
    extractedTimestamp: { type: 'string' },
    extractedOrderId: { type: 'string' },
    suspiciousTampering: {
      type: 'boolean',
      description: 'True if obviously edited, pasted over, or not a real AlipayHK receipt.'
    },
    reason: {
      type: 'string',
      description: 'Short 1-sentence explanation of status and HKD amount without repeating personal recipient names or phone numbers.'
    }
  },
  required: [
    'isAlipayHk',
    'isCompleted',
    'recipientMatched',
    'currencyIsHkd',
    'extractedAmountHkd',
    'extractedRecipient',
    'extractedAccount',
    'extractedPaymentMethod',
    'extractedTimestamp',
    'extractedOrderId',
    'suspiciousTampering',
    'reason'
  ]
});

async function sha256HexBytes(buffer) {
  const bytes = new Uint8Array(buffer);
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic 64-bit hex fingerprint if subtle crypto unavailable
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < bytes.length; i++) {
    h1 = Math.imul(h1 ^ bytes[i], 2654435761);
    h2 = Math.imul(h2 ^ bytes[i], 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}_${bytes.length}`;
}

function loadHtmlImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read the selected image file. Please choose a PNG or JPG screenshot.'));
    };
    img.src = url;
  });
}

function renderScaledJpegDataUrl(img, maxDim, quality) {
  const w = img.naturalWidth || img.width || 1;
  const h = img.naturalHeight || img.height || 1;
  const largest = Math.max(w, h);
  const scale = largest > maxDim ? maxDim / largest : 1;
  const outW = Math.max(1, Math.round(w * scale));
  const outH = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(img, 0, 0, outW, outH);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function prepareAlipayReceiptFile(file) {
  if (!file || !String(file.type || '').startsWith('image/')) {
    throw new Error('Please choose an AlipayHK receipt screenshot image (PNG or JPG).');
  }
  const arrayBuf = await file.arrayBuffer();
  if (!arrayBuf.byteLength) {
    throw new Error('The selected image file is empty.');
  }
  const receiptHash = await sha256HexBytes(arrayBuf);
  const img = await loadHtmlImageFromFile(file);

  const scanDataUrl = renderScaledJpegDataUrl(img, 1024, 0.82);
  const scanBase64 = scanDataUrl.split(',')[1] || '';

  const maxPreviewChars = 185000;
  let previewBase64DataUrl = '';
  for (const q of [0.7, 0.58, 0.45, 0.34]) {
    const candidate = renderScaledJpegDataUrl(img, 680, q);
    previewBase64DataUrl = candidate;
    if (candidate.length <= maxPreviewChars) break;
  }
  if (previewBase64DataUrl.length > maxPreviewChars) {
    previewBase64DataUrl = renderScaledJpegDataUrl(img, 440, 0.45);
  }

  return {
    name: file.name || 'alipayhk-receipt.jpg',
    scanBase64,
    scanMimeType: 'image/jpeg',
    previewBase64DataUrl,
    previewDataUrl: previewBase64DataUrl,
    receiptHash
  };
}

function cleanReceiptJsonText(raw) {
  let s = String(raw || '').trim();
  if (s.startsWith('```')) {
    s = s.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  }
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return s.slice(start, end + 1);
  }
  return s;
}

async function runReceiptVerifierModel(modelName, thinkingLevel, scanBase64, mimeType, prompt, timeoutMs) {
  return withTimeoutPromise(
    async () => {
      await ensureFirebaseAiReady();
      const model = createGenerativeModel({
        model: modelName,
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 4096,
          responseMimeType: 'application/json',
          responseSchema: RECEIPT_VERIFICATION_SCHEMA,
          thinkingConfig: { thinkingLevel }
        }
      });
      const parts = [
        { inlineData: { mimeType, data: scanBase64 } },
        { text: prompt }
      ];
      // Use unary generateContent() rather than generateContentStream() for structured JSON
      // receipt scanning: avoids SSE stream-parse hangs and lets the timeout cover the full call.
      const result = await model.generateContent(parts);
      const fullText = extractTextFromResponse(result?.response).trim();
      if (!fullText) throw new Error('Empty verification response from Gemini.');
      return fullText;
    },
    timeoutMs,
    'Receipt scan'
  );
}

export async function verifyAlipayReceiptScreenshot(preparedReceipt, requestedPlan) {
  const planKey = String(requestedPlan || 'BUNDLE_ALL').toUpperCase();
  const planInfo = RECEIPT_PLAN_PRICES[planKey] || RECEIPT_PLAN_PRICES.BUNDLE_ALL;
  const expectedHkd = planInfo.hkd;

  const prompt = [
    `You are verifying an AlipayHK payment screenshot submitted by a student paying Jeffrey Ho for DueToday Gemini Study Helper.`,
    `Selected Pack: ${planInfo.label} (Required Amount: HKD ${expectedHkd}.00).`,
    ``,
    `Genuine AlipayHK receipts can appear in TWO main layouts (in Traditional Chinese, Simplified Chinese, or English, in light or dark mode):`,
    `1) Immediate Transfer Confirmation screen:`,
    `   - AlipayHK icon ("HK 支") and completed status like "已成功過數", "轉賬成功", "付款成功", "Transfer successful", or "Transferred".`,
    `   - Amount like "HKD 8.00" (or HKD 15.00 / 20.00 / 50.00 / 5.00).`,
    `   - Recipient ("收款人" / "Recipient" / "Payee"): "Jeffrey Ho (HO, Y** D***)" (redacted Chinese name in English) or "Jeffrey Ho (HO, Y** ...)".`,
    `   - Recipient Account ("收款賬戶" / "Recipient Account"): "852-66****08".`,
    `2) Transaction History / Order Detail screen:`,
    `   - Recipient heading like "給Jeffrey Ho的過數" or "Transfer to Jeffrey Ho" or "Jeffrey Ho".`,
    `   - Outgoing negative amount like "-HKD 8.00" (minus sign just means money sent — extract positive numeric value, e.g. 8).`,
    `   - Checkmark status like "成功", "已完成", "Successful", or "Completed".`,
    `   - "收款人賬戶" / "Recipient Account": "852-66****08".`,
    `   - May show "創建時間" (timestamp) and "交易訂單號" (transaction/order number).`,
    ``,
    `IMPORTANT RULES:`,
    `- Payment Method ("付款方式" / "Payment method") WILL VARY for every student! Accept ANY legitimate AlipayHK payment source (AlipayHK Balance / 餘額, Bank of China, HSBC, Hang Seng, Standard Chartered, FPS, Visa/Mastercard, Octopus, etc.). Never reject a receipt just because the payment method differs.`,
    `- Recipient MUST clearly be Jeffrey Ho ("Jeffrey Ho", "Jeffrey Ho (HO, Y** D***)", "給Jeffrey Ho的過數") AND/OR recipient account "852-66****08" ("66****08"). If sent to someone else, set recipientMatched = false.`,
    `- Status MUST clearly indicate completed/successful (NOT pending, processing, failed, or unpaid QR/entry screen).`,
    `- Extract the exact HKD amount as a positive number (treat "-HKD 20.00" as 20).`,
    `- Set suspiciousTampering = true if text alignment, fonts, pasted boxes, or artifacts look clearly forged or not a real AlipayHK receipt.`,
    `- In "reason", state the status and HKD amount cleanly without repeating any personal recipient name or phone number.`,
    `- Return strict JSON matching the schema.`
  ].join('\n');

  const scanMimeType = preparedReceipt.scanMimeType || 'image/jpeg';
  // Primary uses Gemini 4 Hydrogen (LOW thinking, 18s timeout) and fails over cleanly to
  // ultra-fast Gemini 3.5 Flash-Lite (MINIMAL thinking, 22s timeout) on timeouts or transient errors.
  const attempts = orderAttemptsWithCooldown([
    { model: HYDROGEN_MODEL, thinkingLevel: 'LOW', timeoutMs: 18000 },
    { model: FREE_LITE_MODEL, thinkingLevel: 'MINIMAL', timeoutMs: 22000 }
  ]);

  let rawJson = '';
  let lastErr = null;
  let recoveredAppCheck = false;
  for (let i = 0; i < attempts.length; i += 1) {
    const attempt = attempts[i];
    try {
      rawJson = await runReceiptVerifierModel(
        attempt.model,
        attempt.thinkingLevel,
        preparedReceipt.scanBase64,
        scanMimeType,
        prompt,
        attempt.timeoutMs
      );
      modelQuotaCooldownUntil.delete(attempt.model);
      break;
    } catch (err) {
      lastErr = err;
      markModelQuotaCooldown(attempt.model, err);
      if (!recoveredAppCheck && isAppCheckThrottleError(err)) {
        recoveredAppCheck = true;
        if (await resetWebAiAppCheckIfThrottled().catch(() => false)) {
          i -= 1;
          continue;
        }
      }
      const isLast = i === attempts.length - 1;
      if (isAppCheckAiError(err) || !isTransientAiError(err) || isLast) {
        const msg = String(err?.message || '').toLowerCase();
        if (msg.includes('timed out')) {
          throw new Error(
            'Receipt scan timed out waiting for Gemini. Your screenshot is saved — tap Retry or "Submit for Manual Admin Review Instead".'
          );
        }
        throw await formatFriendlyAiErrorAsync(
          err,
          'Could not scan your receipt right now. Please try again or submit for manual review.'
        );
      }
      console.warn(
        `Receipt verifier (${attempt.model}) failed, failing over to next model:`,
        err?.message || err
      );
    }
  }
  if (!rawJson && lastErr) {
    throw await formatFriendlyAiErrorAsync(
      lastErr,
      'Could not scan your receipt right now. Please try again or submit for manual review.'
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(cleanReceiptJsonText(rawJson));
  } catch {
    throw new Error('Gemini returned an unreadable scan result. Please try again or submit for manual review.');
  }

  const isAlipayHk = Boolean(parsed.isAlipayHk);
  const isCompleted = Boolean(parsed.isCompleted);
  const recipientMatched = Boolean(parsed.recipientMatched);
  const currencyIsHkd = Boolean(parsed.currencyIsHkd);
  const rawAmt = Math.abs(Number(parsed.extractedAmountHkd) || 0);
  const extractedAmountHkd = Number.isFinite(rawAmt) ? rawAmt : 0;
  const extractedRecipient = String(parsed.extractedRecipient || '').trim().slice(0, 120);
  const extractedAccount = String(parsed.extractedAccount || '').trim().slice(0, 60);
  const extractedPaymentMethod = String(parsed.extractedPaymentMethod || '').trim().slice(0, 80);
  const extractedTimestamp = String(parsed.extractedTimestamp || '').trim().slice(0, 60);
  const extractedOrderId = String(parsed.extractedOrderId || '').trim().slice(0, 80);
  const suspiciousTampering = Boolean(parsed.suspiciousTampering);
  const modelReason = String(parsed.reason || '').trim().slice(0, 240);

  const recLower = extractedRecipient.toLowerCase();
  const accCompact = extractedAccount.replace(/\s+/g, '');
  const recipientTextOk =
    recipientMatched &&
    (recLower.includes('jeffrey') ||
      recLower.includes('ho, y') ||
      accCompact.includes('66****08') ||
      accCompact.includes('852-66****08'));

  const amountOk = currencyIsHkd && extractedAmountHkd + 0.01 >= expectedHkd;
  const verified = isAlipayHk && isCompleted && recipientTextOk && amountOk && !suspiciousTampering;

  let effectiveHash = preparedReceipt.receiptHash;
  if (extractedOrderId.length >= 10) {
    const enc = new TextEncoder().encode(`order:${extractedOrderId.toLowerCase()}`);
    effectiveHash = await sha256HexBytes(enc.buffer);
  }

  let reason = modelReason;
  if (verified) {
    reason = reason || `Verified AlipayHK transfer of HK$${extractedAmountHkd.toFixed(2)}.`;
  } else if (suspiciousTampering) {
    reason = 'This image looks edited or does not match a real AlipayHK receipt. Please upload an unedited screenshot or submit for manual review.';
  } else if (!isAlipayHk) {
    reason = 'This does not look like an AlipayHK transfer receipt screenshot. Please upload the full AlipayHK receipt showing the payment and amount.';
  } else if (!isCompleted) {
    reason = 'Payment does not appear completed yet (look for 已成功過數 / 成功 / Successful). Please upload the full completed receipt.';
  } else if (!recipientTextOk) {
    reason = 'Could not verify that this receipt matches the QR code above. Please upload the full AlipayHK receipt screenshot showing the payment and amount.';
  } else if (!currencyIsHkd) {
    reason = 'Currency must be HKD (HK$). Please upload the HKD payment receipt.';
  } else if (!amountOk) {
    reason = `Detected HK$${extractedAmountHkd.toFixed(2)}, but ${planInfo.label} requires HK$${expectedHkd}. Please pay the full amount or select the matching pack.`;
  } else {
    reason = reason || 'Could not verify receipt automatically. Please try a clearer screenshot or submit for manual review.';
  }

  const summaryParts = [verified ? 'AI Verified' : 'AI Flagged'];
  if (extractedAmountHkd > 0) summaryParts.push(`HK$${extractedAmountHkd.toFixed(2)}`);
  if (extractedRecipient) summaryParts.push(`To: ${extractedRecipient}`);
  if (extractedAccount) summaryParts.push(extractedAccount);
  if (extractedPaymentMethod) summaryParts.push(`Via: ${extractedPaymentMethod}`);
  if (extractedTimestamp) summaryParts.push(`Time: ${extractedTimestamp}`);
  if (extractedOrderId) summaryParts.push(`Order: ${extractedOrderId}`);

  return {
    verified,
    isAlipayHk,
    isCompleted,
    recipientMatched: recipientTextOk,
    extractedAmountHkd,
    extractedRecipient,
    extractedAccount,
    extractedPaymentMethod,
    extractedTimestamp,
    extractedOrderId,
    reason,
    summary: summaryParts.join(' · ').slice(0, 380),
    receiptHash: effectiveHash,
    previewBase64DataUrl: preparedReceipt.previewBase64DataUrl
  };
}

