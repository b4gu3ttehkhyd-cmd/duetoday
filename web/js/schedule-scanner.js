// 100% Free, Zero-API Schedule Importer for DueToday Web
// Supports:
//  1) On-device browser OCR (Tesseract.js) + Spatial Bounding-Box Timetable Grid Reconstructor
//  2) 100% Exact Copy-Paste parser (Alma / school portals / spreadsheets / plain text)
//  3) 100% Exact .ics iCalendar weekly timetable importer
// Zero Gemini API calls. Zero server billing. Works entirely inside the user's browser.

const TESSERACT_CDN_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
const TESSERACT_WORKER_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/worker.min.js';
const TESSERACT_CORE_PATH = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5/tesseract-core.wasm.js';

let tesseractLoadPromise = null;
let sharedOcrWorkerPromise = null;

const DAY_PATTERNS = [
  { day: 1, re: /\b(?:monday|mon\.?)\b/i },
  { day: 2, re: /\b(?:tuesday|tues?\.?)\b/i },
  { day: 3, re: /\b(?:wednesday|weds?\.?)\b/i },
  { day: 4, re: /\b(?:thursday|thurs?\.?|thu\.?)\b/i },
  { day: 5, re: /\b(?:friday|fri\.?)\b/i },
  { day: 6, re: /\b(?:saturday|sat\.?)\b/i },
  { day: 7, re: /\b(?:sunday|sun\.?)\b/i }
];

const ICS_DAY_MAP = {
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
  SU: 7
};

// Matches shorthand Alma & standard time ranges:
//   "8 - 8:10am", "8:15 - 9am", "9:05 - 9:50am", "11:45am - 12:35pm",
//   "1:30 - 2:15pm", "4 - 4:45pm", "08:15 - 09:00", "13:30–14:15"
const TIME_RANGE_RE =
  /(?:^|[^\d:])(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*(?:-|–|—|~|\bto\b)\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?(?=$|[^\d:])/i;

const SINGLE_TIME_RE = /(?:^|[^\d:])(\d{1,2}):(\d{2})\s*(a\.?m\.?|p\.?m\.?)?(?=$|[^\d:])/i;

const PERIOD_ONLY_RE = /^(?:p(?:eriod)?\s*\d{1,2}|block\s*[a-z0-9]{1,2}|hr|h|homeroom\s*#?\d*|\d{1,2})$/i;
const PERIOD_PREFIX_RE = /^(?:(?:period|per\.?|p)\s*(\d{1,2})|(?:block|blk\.?)\s*([a-z0-9]{1,2}))\b[\s:.\-|]*/i;
const TEACHER_LINE_RE = /^(?:mr\.?|mrs\.?|ms\.?|miss|dr\.?|prof\.?|coach|pastor|teacher)\s+[a-z]/i;
const ROOM_EXACT_RE =
  /^(?:(?:rm\.?|room|bldg\.?|building|lab|hall|studio|court|field|gym|library|auditorium|chapel|cafeteria|commons|theatre|theater)\b.*|(?:[A-Z]{1,3}[\s-]?\d{2,4}[A-Z]?)|(?:\d{3,4}[A-Z]?))$/i;

const NOISE_LINE_RE =
  /^(?:alma|getalma|canvas|schedule|timetable|weekly schedule|my schedule|week of|today|prev|next|print|export|calendar|classes|courses|dashboard|settings|help|logout|sign out|menu|home|all day|no classes|free period|unscheduled|break|recess|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:\s*[-–]\s*\d{1,2})?)$/i;

function normalizeMeridiem(raw) {
  if (!raw) return '';
  const c = String(raw).toLowerCase().replace(/\./g, '');
  if (c === 'am') return 'am';
  if (c === 'pm') return 'pm';
  return '';
}

function to24Hour(hour, meridiem) {
  let h = Number(hour);
  if (Number.isNaN(h) || h < 0 || h > 23) return null;
  if (meridiem === 'am') {
    if (h === 12) return 0;
    return h <= 12 ? h : null;
  }
  if (meridiem === 'pm') {
    if (h === 12) return 12;
    return h >= 1 && h <= 11 ? h + 12 : h <= 23 ? h : null;
  }
  return h;
}

/**
 * Parses a time range string like "8:15 - 9am", "11:45am - 12:35pm", "1:30 - 2:15pm", "4 - 4:45pm", "13:30-14:15".
 */
export function parseTimeRangeFromText(text) {
  if (!text) return null;
  // Clean common OCR confusions inside time tokens (e.g. "8;15", "9.05am", "O0")
  const cleaned = String(text)
    .replace(/(\d)[;](\d{2})/g, '$1:$2')
    .replace(/(\d{1,2})\.(\d{2})\s*(am|pm)/gi, '$1:$2$3')
    .replace(/[|]/g, ' ');
  const m = cleaned.match(TIME_RANGE_RE);
  if (!m) return null;

  const rawH1 = parseInt(m[1], 10);
  const min1 = m[2] != null ? parseInt(m[2], 10) : 0;
  let mer1 = normalizeMeridiem(m[3]);
  const rawH2 = parseInt(m[4], 10);
  const min2 = m[5] != null ? parseInt(m[5], 10) : 0;
  let mer2 = normalizeMeridiem(m[6]);

  if (min1 > 59 || min2 > 59 || rawH1 > 23 || rawH2 > 23) return null;
  // Guard against bare date ranges like "1 - 5" or "2024 - 2025" when neither has minutes or am/pm
  if (m[2] == null && m[5] == null && !mer1 && !mer2) return null;

  // Inherit meridiem when only end has am/pm (e.g. "8 - 8:10am", "1:30 - 2:15pm", "11:45 - 12:35pm")
  if (!mer1 && mer2) {
    if (mer2 === 'pm') {
      if (rawH1 >= 7 && rawH1 <= 11 && rawH2 === 12) {
        mer1 = 'am';
      } else if (rawH1 >= 1 && rawH1 <= 12) {
        mer1 = 'pm';
      }
    } else if (mer2 === 'am') {
      mer1 = 'am';
    }
  } else if (mer1 && !mer2) {
    if (mer1 === 'am' && rawH1 >= 10 && rawH2 <= 5) {
      mer2 = 'pm';
    } else {
      mer2 = mer1;
    }
  }

  let h1 = to24Hour(rawH1, mer1);
  let h2 = to24Hour(rawH2, mer2);
  if (h1 == null || h2 == null) return null;

  // School-day heuristic when AM/PM is omitted (7:00-11:59 = AM, 1:00-6:59 = PM)
  if (!mer1 && !mer2) {
    if (h1 >= 1 && h1 <= 6 && h2 >= 1 && h2 <= 7) {
      h1 += 12;
      h2 += 12;
    } else if (h1 >= 11 && h1 <= 13 && h2 >= 1 && h2 <= 6) {
      h2 += 12;
    }
  }

  let startMin = h1 * 60 + min1;
  let endMin = h2 * 60 + min2;
  if (endMin <= startMin && h2 < 12 && h2 + 12 <= 23) {
    endMin = (h2 + 12) * 60 + min2;
  }
  if (endMin <= startMin || endMin - startMin > 360) return null;

  const matchedText = m[0].trim();
  return { startMin, endMin, matchedText, index: m.index || 0 };
}

function parseSingleTimeMinutes(text) {
  const m = String(text || '').match(SINGLE_TIME_RE);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const mer = normalizeMeridiem(m[3]);
  if (min > 59 || h > 23) return null;
  h = to24Hour(h, mer);
  if (h == null) return null;
  if (!mer && h >= 1 && h <= 6) h += 12;
  return h * 60 + min;
}

function detectWeekdayExact(text) {
  const cleaned = String(text || '')
    .trim()
    .replace(/[^a-zA-Z\s.,/0-9-]/g, ' ')
    .replace(/\s+/g, ' ');
  if (!cleaned || cleaned.length > 28) return null;
  for (const { day, re } of DAY_PATTERNS) {
    if (re.test(cleaned)) {
      // Make sure it's a day header and not a long sentence or class name like "Monday Club"
      const stripped = cleaned
        .replace(re, '')
        .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/gi, '')
        .replace(/[\d/.,\-\s]/g, '');
      if (stripped.length <= 2) return day;
    }
  }
  return null;
}

function extractDaysMentionedInLine(text) {
  const found = new Set();
  const s = String(text || '');
  if (/\b(?:mon\s*[-–to]+\s*fri|m\s*[-–]\s*f|weekdays?|daily|every\s*day)\b/i.test(s)) {
    [1, 2, 3, 4, 5].forEach((d) => found.add(d));
  }
  if (/\b(?:mon\s*[-–to]+\s*thu)\b/i.test(s)) {
    [1, 2, 3, 4].forEach((d) => found.add(d));
  }
  for (const { day, re } of DAY_PATTERNS) {
    if (re.test(s)) found.add(day);
  }
  // Compact day codes like "MWF", "TTh", "TuTh"
  if (/\bMWF\b/.test(s)) {
    [1, 3, 5].forEach((d) => found.add(d));
  }
  if (/\b(?:TTh|TuTh|TR)\b/.test(s)) {
    [2, 4].forEach((d) => found.add(d));
  }
  return Array.from(found).sort((a, b) => a - b);
}

const MAX_OCR_LINE_CHARS = 500;
const EDGE_PUNCTUATION_CHARS = new Set([' ', '\t', '\r', '\n', '\u00a0', '•', '·', '-', '–', '—', '|', ':', ';', ',']);

export function cleanCardTitle(raw) {
  const bounded = String(raw || '').slice(0, MAX_OCR_LINE_CHARS).replace(TIME_RANGE_RE, ' ');
  let start = 0;
  let end = bounded.length;
  while (start < end && EDGE_PUNCTUATION_CHARS.has(bounded[start])) start += 1;
  while (end > start && EDGE_PUNCTUATION_CHARS.has(bounded[end - 1])) end -= 1;
  return bounded.slice(start, end).replace(/\s+/g, ' ').trim();
}

function extractTrailingRoomLinear(rawLine) {
  const line = String(rawLine || '').slice(0, MAX_OCR_LINE_CHARS).trimEnd();
  if (line.length < 5) return null;
  // Scan only the final 32 chars for a trailing room token so matching is strictly O(1) bounded.
  const tailStart = Math.max(0, line.length - 32);
  const tail = line.slice(tailStart);
  const match = /(?:[-–|•,]\s*|\s+)(?:(?:rm\.?|room)\s+)?([A-Z]{1,3}[\s-]?\d{2,4}[A-Z]?|Gym|Library|Lab(?:\s?\d{1,3})?|Chapel|Auditorium)$/i.exec(tail);
  if (!match) return null;
  const matchIndexInLine = tailStart + match.index;
  if (matchIndexInLine < 3) return null;
  return {
    room: match[1].trim(),
    prefix: line.slice(0, matchIndexInLine).trim()
  };
}

function extractCardMetadata(lines, timeMatchText = '') {
  let className = '';
  let courseCode = '';
  let location = '';
  let instructor = '';

  const candidates = [];
  for (const rawLine of lines) {
    let line = String(rawLine || '').slice(0, MAX_OCR_LINE_CHARS).trim();
    if (!line) continue;
    if (timeMatchText) {
      line = line.replace(timeMatchText, ' ').trim();
    }
    line = line.replace(TIME_RANGE_RE, ' ').replace(/\s+/g, ' ').trim();
    if (!line || NOISE_LINE_RE.test(line)) continue;

    if (PERIOD_ONLY_RE.test(line)) {
      if (!courseCode) courseCode = line.toUpperCase();
      continue;
    }

    const periodPrefix = line.match(PERIOD_PREFIX_RE);
    if (periodPrefix) {
      if (!courseCode) {
        courseCode = periodPrefix[1] ? `P${periodPrefix[1]}` : `Block ${periodPrefix[2].toUpperCase()}`;
      }
      line = line.slice(periodPrefix[0].length).trim();
      if (!line) continue;
    }

    if (TEACHER_LINE_RE.test(line)) {
      if (!instructor) instructor = line;
      continue;
    }

    if (ROOM_EXACT_RE.test(line) && line.length <= 28) {
      if (!location) location = line;
      continue;
    }

    // Check inline "Room: C209" or " - C209" at end of line using bounded linear helper
    const trailingRoom = extractTrailingRoomLinear(line);
    if (trailingRoom && trailingRoom.prefix.length >= 2) {
      if (!location) location = trailingRoom.room;
      line = trailingRoom.prefix;
    }

    const cleaned = cleanCardTitle(line);
    if (cleaned.length >= 2 && /[a-zA-Z]/.test(cleaned)) {
      candidates.push(cleaned);
    }
  }

  if (candidates.length > 0) {
    className = candidates[0];
    // If there are leftover short lines, check if they look like location/teacher or subtitle
    for (let i = 1; i < candidates.length; i += 1) {
      const extra = candidates[i];
      if (!location && (/\d/.test(extra) || /\b(?:room|lab|hall|gym|wing|floor|building)\b/i.test(extra)) && extra.length <= 32) {
        location = extra;
      } else if (!instructor && /^[A-Z][a-z]+(?:\s+[A-Z][a-z.'-]+){1,2}$/.test(extra) && extra.length <= 32) {
        instructor = extra;
      } else if (className.length < 18 && extra.length <= 24 && !/\b(?:am|pm)\b/i.test(extra)) {
        // Sometimes wrapped 2-line course title like "AP Computer" + "Science A"
        className = `${className} ${extra}`;
      }
    }
  }

  return { className, courseCode, location, instructor };
}

function finalizeDraftList(rawSessions, sourceHint = '', notes = '') {
  // Group identical className + start + end + location + instructor across weekdays
  const grouped = new Map();
  for (const s of rawSessions) {
    const className = cleanCardTitle(s.className);
    if (!className || className.length < 2) continue;
    const startMin = Math.max(0, Math.min(1438, Math.round(Number(s.startMinuteOfDay))));
    const endMin = Math.max(startMin + 5, Math.min(1439, Math.round(Number(s.endMinuteOfDay))));
    const days = Array.from(new Set((s.daysOfWeek || []).map(Number).filter((d) => d >= 1 && d <= 7))).sort((a, b) => a - b);
    if (!days.length) continue;

    const location = String(s.location || '').trim();
    const instructor = String(s.instructor || '').trim();
    const courseCode = String(s.courseCode || '').trim();
    const groupKey = `${className.toLowerCase()}|${startMin}|${endMin}|${location.toLowerCase()}`;

    if (grouped.has(groupKey)) {
      const existing = grouped.get(groupKey);
      days.forEach((d) => existing.daysSet.add(d));
      if (!existing.courseCode && courseCode) existing.courseCode = courseCode;
      if (!existing.instructor && instructor) existing.instructor = instructor;
    } else {
      grouped.set(groupKey, {
        className,
        courseCode,
        location,
        instructor,
        daysSet: new Set(days),
        startMinuteOfDay: startMin,
        endMinuteOfDay: endMin
      });
    }
  }

  const colorByName = new Map();
  const drafts = [];
  for (const entry of grouped.values()) {
    const norm = entry.className.toLowerCase();
    if (!colorByName.has(norm)) {
      let hash = 0;
      for (let i = 0; i < norm.length; i += 1) hash = (hash * 31 + norm.charCodeAt(i)) | 0;
      colorByName.set(norm, Math.abs(hash + colorByName.size) % 8);
    }
    drafts.push({
      id: `draft_${drafts.length}_${Math.random().toString(36).slice(2, 6)}`,
      className: entry.className,
      courseCode: entry.courseCode,
      location: entry.location,
      instructor: entry.instructor,
      daysOfWeek: Array.from(entry.daysSet).sort((a, b) => a - b),
      startMinuteOfDay: entry.startMinuteOfDay,
      endMinuteOfDay: entry.endMinuteOfDay,
      colorIndex: colorByName.get(norm),
      selected: true
    });
  }

  drafts.sort(
    (a, b) =>
      (a.daysOfWeek[0] - b.daysOfWeek[0]) ||
      (a.startMinuteOfDay - b.startMinuteOfDay) ||
      a.className.localeCompare(b.className)
  );

  return { sourceHint, notes, classes: drafts };
}

// ============================================================================
// 1. SPATIAL BOUNDING-BOX TIMETABLE RECONSTRUCTOR (for OCR words/lines)
// ============================================================================

/**
 * Reconstructs weekly classes from OCR lines with pixel bounding boxes:
 *   ocrLines: Array<{ text: string, x0: number, y0: number, x1: number, y1: number }>
 */
export function reconstructScheduleFromOcrLines(ocrLines, imageWidth, imageHeight) {
  const cleanLines = (ocrLines || [])
    .map((l) => ({
      text: String(l.text || '').replace(/\s+/g, ' ').trim(),
      x0: Number(l.x0) || 0,
      y0: Number(l.y0) || 0,
      x1: Number(l.x1) || 0,
      y1: Number(l.y1) || 0
    }))
    .filter((l) => l.text.length > 0 && l.x1 > l.x0 && l.y1 > l.y0)
    .map((l) => ({
      ...l,
      cx: (l.x0 + l.x1) / 2,
      cy: (l.y0 + l.y1) / 2,
      h: Math.max(8, l.y1 - l.y0)
    }));

  if (!cleanLines.length) {
    return { sessions: [], sourceHint: '', note: '' };
  }

  // Step 1: Detect weekday header row (cluster lines that match Mon..Sun near top 40% of image or same horizontal band)
  const dayCandidates = [];
  for (const line of cleanLines) {
    const day = detectWeekdayExact(line.text);
    if (day != null) {
      dayCandidates.push({ ...line, day });
    }
  }

  // Find the horizontal band with the most distinct weekdays (a real timetable header row has >= 2 distinct days at similar Y)
  let headerRow = [];
  for (const anchor of dayCandidates) {
    const tol = Math.max(28, anchor.h * 2.2);
    const band = dayCandidates.filter((c) => Math.abs(c.cy - anchor.cy) <= tol);
    const uniqueByDay = new Map();
    for (const item of band) {
      if (!uniqueByDay.has(item.day) || item.x0 < uniqueByDay.get(item.day).x0) {
        uniqueByDay.set(item.day, item);
      }
    }
    if (uniqueByDay.size > headerRow.length) {
      headerRow = Array.from(uniqueByDay.values());
    }
  }
  headerRow.sort((a, b) => a.cx - b.cx);

  // If no multi-column header row was found, check if a single line contains multiple weekday words (e.g. "Mon Tue Wed Thu Fri")
  // Note: the caller also passes word-level headers, so headerRow usually catches them cleanly.

  // Step 2: Detect left-side time-axis labels if present
  const headerBottomY = headerRow.length >= 2 ? Math.max(...headerRow.map((h) => h.y1)) : 0;
  const firstColX = headerRow.length >= 2 ? headerRow[0].x0 : imageWidth * 0.14;
  const colSpacing =
    headerRow.length >= 2
      ? (headerRow[headerRow.length - 1].cx - headerRow[0].cx) / Math.max(1, headerRow.length - 1)
      : imageWidth / 5;
  const leftAxisCutoffX = headerRow.length >= 2 ? Math.max(0, headerRow[0].cx - colSpacing * 0.55) : imageWidth * 0.14;

  const sideTimeSlots = [];
  for (const line of cleanLines) {
    if (line.y0 < headerBottomY - 10) continue;
    if (line.cx <= leftAxisCutoffX) {
      const range = parseTimeRangeFromText(line.text);
      if (range) {
        sideTimeSlots.push({ cy: line.cy, y0: line.y0, y1: line.y1, startMin: range.startMin, endMin: range.endMin });
      } else {
        const single = parseSingleTimeMinutes(line.text);
        if (single != null) {
          sideTimeSlots.push({ cy: line.cy, y0: line.y0, y1: line.y1, startMin: single, endMin: null });
        }
      }
    }
  }
  sideTimeSlots.sort((a, b) => a.cy - b.cy);
  // Fill in missing endMin for side-axis single-time ticks using next tick
  for (let i = 0; i < sideTimeSlots.length; i += 1) {
    if (sideTimeSlots[i].endMin == null) {
      const next = sideTimeSlots[i + 1];
      sideTimeSlots[i].endMin =
        next && next.startMin > sideTimeSlots[i].startMin && next.startMin - sideTimeSlots[i].startMin <= 120
          ? next.startMin
          : Math.min(1439, sideTimeSlots[i].startMin + 45);
    }
  }

  const sessions = [];

  if (headerRow.length >= 2) {
    // Build column x-intervals from midpoints between header centers
    const columns = headerRow.map((hdr, idx) => {
      const left =
        idx === 0
          ? Math.max(leftAxisCutoffX, hdr.cx - colSpacing * 0.52)
          : (headerRow[idx - 1].cx + hdr.cx) / 2;
      const right =
        idx === headerRow.length - 1
          ? Math.min(imageWidth, hdr.cx + colSpacing * 0.58)
          : (hdr.cx + headerRow[idx + 1].cx) / 2;
      return { day: hdr.day, left, right, lines: [] };
    });

    // Assign every body line below headerRow to its column
    for (const line of cleanLines) {
      if (line.cy <= headerBottomY + 4) continue;
      if (line.cx <= leftAxisCutoffX) continue;
      // Ignore super-wide banner lines spanning 2+ columns
      if (line.x1 - line.x0 > colSpacing * 1.45) continue;
      const col = columns.find((c) => line.cx >= c.left && line.cx <= c.right);
      if (col) col.lines.push(line);
    }

    // For each column, segment lines vertically into individual class cards
    for (const col of columns) {
      col.lines.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
      if (!col.lines.length) continue;

      const medianH = col.lines
        .map((l) => l.h)
        .sort((a, b) => a - b)[Math.floor(col.lines.length / 2)] || 18;
      const cardGapThreshold = Math.max(medianH * 1.35, imageHeight * 0.018);

      // Build vertical clusters; start a new cluster when there's a vertical gap OR a second time range appears
      const cards = [];
      let current = [];
      let currentHasTime = false;

      for (const line of col.lines) {
        const lineTime = parseTimeRangeFromText(line.text);
        const prev = current[current.length - 1];
        const gap = prev ? line.y0 - prev.y1 : 0;

        if (current.length > 0 && (gap > cardGapThreshold || (lineTime && currentHasTime))) {
          // If the previous card had a time line right above this new card's title?
          // Keep current card and start a new one.
          cards.push(current);
          current = [];
          currentHasTime = false;
        }
        current.push(line);
        if (lineTime) currentHasTime = true;
      }
      if (current.length > 0) cards.push(current);

      // Post-split any card where a time line appears in the middle (title -> time -> next title -> next time)
      const splitCards = [];
      for (const card of cards) {
        const timeIndices = [];
        card.forEach((l, idx) => {
          if (parseTimeRangeFromText(l.text)) timeIndices.push(idx);
        });
        if (timeIndices.length <= 1) {
          splitCards.push(card);
        } else {
          // Split around each time anchor
          let startIdx = 0;
          for (let t = 0; t < timeIndices.length - 1; t += 1) {
            const cutAfter = timeIndices[t];
            // If next line after time looks like a room/teacher belonging to this card, include it
            let endIdx = cutAfter;
            while (
              endIdx + 1 < timeIndices[t + 1] &&
              (ROOM_EXACT_RE.test(card[endIdx + 1].text) || TEACHER_LINE_RE.test(card[endIdx + 1].text))
            ) {
              endIdx += 1;
            }
            splitCards.push(card.slice(startIdx, endIdx + 1));
            startIdx = endIdx + 1;
          }
          if (startIdx < card.length) splitCards.push(card.slice(startIdx));
        }
      }

      for (const card of splitCards) {
        const cardTexts = card.map((l) => l.text);
        let foundTime = null;
        for (const t of cardTexts) {
          const parsed = parseTimeRangeFromText(t);
          if (parsed) {
            foundTime = parsed;
            break;
          }
        }
        // Fallback: align card's vertical center to left-side time axis
        if (!foundTime && sideTimeSlots.length > 0) {
          const cardTop = card[0].y0;
          const cardCenter = (card[0].y0 + card[card.length - 1].y1) / 2;
          let best = null;
          let bestDist = Infinity;
          for (const slot of sideTimeSlots) {
            const dist = Math.min(Math.abs(slot.cy - cardCenter), Math.abs(slot.y0 - cardTop));
            if (dist < bestDist) {
              bestDist = dist;
              best = slot;
            }
          }
          if (best && bestDist <= Math.max(90, imageHeight * 0.08)) {
            foundTime = { startMin: best.startMin, endMin: best.endMin, matchedText: '' };
          }
        }
        if (!foundTime) continue;

        const meta = extractCardMetadata(cardTexts, foundTime.matchedText);
        if (!meta.className) continue;

        sessions.push({
          className: meta.className,
          courseCode: meta.courseCode,
          location: meta.location,
          instructor: meta.instructor,
          daysOfWeek: [col.day],
          startMinuteOfDay: foundTime.startMin,
          endMinuteOfDay: foundTime.endMin
        });
      }
    }

    return {
      sessions,
      sourceHint: 'On-Device OCR Grid',
      note: ''
    };
  }

  // Fallback when screenshot is a single-day vertical list (no multi-column weekday headers)
  const fullText = cleanLines
    .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
    .map((l) => l.text)
    .join('\n');
  const textParsed = parseScheduleFromPlainText(fullText);
  return {
    sessions: textParsed.classes,
    sourceHint: textParsed.sourceHint || 'On-Device OCR List',
    note: textParsed.notes
  };
}

// ============================================================================
// 2. 100% EXACT PLAIN-TEXT / ALMA COPY-PASTE PARSER
// ============================================================================

const MAX_SCHEDULE_TEXT_CHARS = 250_000;
const MAX_SCHEDULE_LINES = 2_000;
const MAX_SCHEDULE_LINE_LEN = 500;
const MAX_SCHEDULE_ICS_CHARS = 2_000_000;
const MAX_SCHEDULE_ICS_EVENTS = 250;

export function parseScheduleFromPlainText(rawText) {
  const rawString = String(rawText || '');
  // Check if user pasted raw .ics content directly before plain-text cap
  if (/BEGIN:VCALENDAR/i.test(rawString.slice(0, 4096)) || /BEGIN:VEVENT/i.test(rawString.slice(0, 8192))) {
    return parseScheduleFromIcs(rawString);
  }

  const text = rawString.slice(0, MAX_SCHEDULE_TEXT_CHARS).replace(/\r\n?/g, '\n').trim();
  if (!text) {
    return { sourceHint: '', notes: 'Paste your schedule text first.', classes: [] };
  }

  const lines = text
    .split('\n', MAX_SCHEDULE_LINES)
    .map((l) => l.trim().slice(0, MAX_SCHEDULE_LINE_LEN))
    .filter(Boolean);
  const sessions = [];

  // Check for Tab-Separated Table (e.g., copied directly from Alma / Excel / Google Sheets!)
  const tabbedHeaderIdx = lines.findIndex((line) => {
    const cells = line.split('\t').map((c) => c.trim());
    const dayHits = cells.filter((c) => detectWeekdayExact(c) != null);
    return dayHits.length >= 2;
  });

  if (tabbedHeaderIdx >= 0) {
    const headerCells = lines[tabbedHeaderIdx].split('\t').map((c) => c.trim());
    const colToDay = new Map();
    headerCells.forEach((cell, idx) => {
      const d = detectWeekdayExact(cell);
      if (d != null) colToDay.set(idx, d);
    });

    for (let r = tabbedHeaderIdx + 1; r < lines.length; r += 1) {
      const cells = lines[r].split('\t').map((c) => c.trim());
      const rowTime = parseTimeRangeFromText(cells[0] || '') || parseTimeRangeFromText(cells[1] || '');
      for (const [colIdx, day] of colToDay.entries()) {
        const cellText = cells[colIdx] || '';
        if (!cellText || PERIOD_ONLY_RE.test(cellText)) continue;
        const cellTime = parseTimeRangeFromText(cellText) || rowTime;
        if (!cellTime) continue;
        const parts = cellText.split(/\s*[|•/]\s*|\s{2,}/).filter(Boolean);
        const meta = extractCardMetadata(parts, cellTime.matchedText);
        if (!meta.className) continue;
        sessions.push({
          ...meta,
          daysOfWeek: [day],
          startMinuteOfDay: cellTime.startMin,
          endMinuteOfDay: cellTime.endMin
        });
      }
    }
    if (sessions.length > 0) {
      return finalizeDraftList(sessions, 'Exact Table Copy-Paste', '');
    }
  }

  // Sequential / Alma vertical-block copy-paste parser
  let activeDay = null;
  let inferredMonFri = false;
  let pendingLines = [];

  const flushPending = (nextTimeObj, nextLine) => {
    // No-op helper; handled in forward scan below
    void nextTimeObj;
    void nextLine;
  };
  void flushPending;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // Exact weekday heading (e.g. "Monday", "Tue 9/2", "Friday")
    const exactDay = detectWeekdayExact(line);
    if (exactDay != null) {
      activeDay = exactDay;
      pendingLines = [];
      continue;
    }

    const timeMatch = parseTimeRangeFromText(line);
    if (timeMatch) {
      const inlineDays = extractDaysMentionedInLine(line);
      let days = inlineDays.length ? inlineDays : activeDay ? [activeDay] : [];
      if (!days.length) {
        // Also check pending lines for days
        for (const p of pendingLines) {
          const pd = extractDaysMentionedInLine(p);
          if (pd.length) {
            days = pd;
            break;
          }
        }
      }
      if (!days.length) {
        days = [1, 2, 3, 4, 5];
        inferredMonFri = true;
      }

      // Collect lines around this time range:
      // 1) Remaining text on the same line (after removing time & day tokens)
      // 2) Up to 2 preceding non-noise lines (title is often right above the time in Alma)
      // 3) Up to 2 following non-time, non-day lines (room/teacher or title below time)
      const sameLineClean = line
        .replace(timeMatch.matchedText, ' ')
        .replace(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|weds?|thurs?|thu|fri|sat|sun)\b\.?,?/gi, ' ')
        .replace(/\b(?:MWF|TTh|TuTh|TR|M-F|Mon-Fri|Mon-Thu)\b/gi, ' ')
        .trim();

      const blockLines = [];
      if (sameLineClean && !NOISE_LINE_RE.test(sameLineClean)) {
        blockLines.push(sameLineClean);
      }
      if (!blockLines.length && pendingLines.length) {
        blockLines.push(...pendingLines.slice(-2));
      } else if (pendingLines.length) {
        // Keep pending line if it looks like a period or class name while sameLineClean is only a room
        if (ROOM_EXACT_RE.test(sameLineClean) || TEACHER_LINE_RE.test(sameLineClean)) {
          blockLines.unshift(...pendingLines.slice(-2));
        }
      }

      // Look ahead for room / instructor / title lines until next time or day header
      let consumedAhead = 0;
      for (let k = 1; k <= 3 && i + k < lines.length; k += 1) {
        const next = lines[i + k];
        if (detectWeekdayExact(next) != null || parseTimeRangeFromText(next)) break;
        if (NOISE_LINE_RE.test(next)) continue;
        // Stop looking ahead if we already have a class name and the next line looks like the title of the FOLLOWING class
        // (i.e., line i+k+1 has a time range!)
        if (blockLines.length > 0 && i + k + 1 < lines.length && parseTimeRangeFromText(lines[i + k + 1])) {
          if (!ROOM_EXACT_RE.test(next) && !TEACHER_LINE_RE.test(next)) {
            break;
          }
        }
        blockLines.push(next);
        consumedAhead = k;
      }

      const meta = extractCardMetadata(blockLines, timeMatch.matchedText);
      if (meta.className) {
        sessions.push({
          ...meta,
          daysOfWeek: days,
          startMinuteOfDay: timeMatch.startMin,
          endMinuteOfDay: timeMatch.endMin
        });
      }
      pendingLines = [];
      i += consumedAhead;
      continue;
    }

    if (!NOISE_LINE_RE.test(line)) {
      pendingLines.push(line);
      if (pendingLines.length > 3) pendingLines.shift();
    }
  }

  const note = inferredMonFri
    ? 'No weekday headers were detected, so classes defaulted to Mon–Fri. Tap Edit on any class to adjust days.'
    : '';
  return finalizeDraftList(sessions, 'Exact Text Import', note);
}

// ============================================================================
// 3. 100% EXACT .ICS CALENDAR TIMETABLE IMPORTER
// ============================================================================

function parseIcsDateTimeLocal(rawValue) {
  const val = String(rawValue || '').trim();
  const m = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10) - 1;
  const day = parseInt(m[3], 10);
  const hour = parseInt(m[4], 10);
  const minute = parseInt(m[5], 10);
  const isUtc = Boolean(m[7]);
  const d = isUtc
    ? new Date(Date.UTC(year, month, day, hour, minute, 0))
    : new Date(year, month, day, hour, minute, 0);
  if (Number.isNaN(d.getTime())) return null;
  const jsDay = d.getDay(); // 0=Sun..6=Sat
  const isoDay = jsDay === 0 ? 7 : jsDay;
  return {
    date: d,
    isoDay,
    minuteOfDay: d.getHours() * 60 + d.getMinutes()
  };
}

export function parseScheduleFromIcs(icsText) {
  // Unfold RFC 5545 folded lines within strict size bounds
  const boundedIcs = String(icsText || '').slice(0, MAX_SCHEDULE_ICS_CHARS);
  const unfolded = boundedIcs
    .replace(/\r\n[ \t]/g, '')
    .replace(/\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1, MAX_SCHEDULE_ICS_EVENTS + 1);
  const sessions = [];

  for (const rawBlock of blocks) {
    const endIdx = rawBlock.search(/END:VEVENT/i);
    const body = (endIdx >= 0 ? rawBlock.slice(0, endIdx) : rawBlock).slice(0, 32_000);
    const lines = body.split(/\r?\n/, 200);
    let summary = '';
    let location = '';
    let description = '';
    let dtStartRaw = '';
    let dtEndRaw = '';
    let rrule = '';

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx <= 0) continue;
      const key = line.slice(0, colonIdx).toUpperCase().split(';')[0];
      const value = line.slice(colonIdx + 1).trim();
      if (key === 'SUMMARY') summary = value.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/gi, ' ');
      else if (key === 'LOCATION') location = value.replace(/\\,/g, ',').replace(/\\;/g, ';');
      else if (key === 'DESCRIPTION') description = value.replace(/\\n/gi, ' ');
      else if (key === 'DTSTART') dtStartRaw = value;
      else if (key === 'DTEND') dtEndRaw = value;
      else if (key === 'RRULE') rrule = value;
    }

    if (!summary || !dtStartRaw) continue;
    const start = parseIcsDateTimeLocal(dtStartRaw);
    if (!start) continue; // skip all-day non-timed events
    const end = parseIcsDateTimeLocal(dtEndRaw);
    const startMin = start.minuteOfDay;
    const endMin = end && end.minuteOfDay > startMin ? end.minuteOfDay : Math.min(1439, startMin + 45);
    if (endMin - startMin > 360) continue;

    let days = [start.isoDay];
    const byDayMatch = rrule.match(/BYDAY=([A-Z,]+)/i);
    if (byDayMatch) {
      const parsedDays = byDayMatch[1]
        .split(',')
        .map((code) => ICS_DAY_MAP[code.trim().toUpperCase()])
        .filter(Boolean);
      if (parsedDays.length) days = parsedDays;
    }

    let instructor = '';
    const teacherMatch = description.match(/(?:instructor|teacher)\s*:\s*([^\n,;]+)/i);
    if (teacherMatch) instructor = teacherMatch[1].trim();

    sessions.push({
      className: summary,
      courseCode: '',
      location,
      instructor,
      daysOfWeek: days,
      startMinuteOfDay: startMin,
      endMinuteOfDay: endMin
    });
  }

  return finalizeDraftList(
    sessions,
    'Exact .ics Calendar Import',
    sessions.length ? '' : 'No timed class events were found in this .ics file.'
  );
}

// ============================================================================
// 4. FREE BROWSER OCR (TESSERACT.JS) IMAGE PREPROCESSOR + RUNNER
// ============================================================================

const OCR_WORKER_TIMEOUT_MS = 25000;
const OCR_PREPROCESS_TIMEOUT_MS = 15000;
const OCR_RECOGNIZE_TIMEOUT_MS = 45000;

function withTimeout(promise, ms, message) {
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function loadTesseractScript() {
  if (typeof window !== 'undefined' && window.Tesseract) {
    return Promise.resolve(window.Tesseract);
  }
  if (tesseractLoadPromise) return tesseractLoadPromise;
  tesseractLoadPromise = withTimeout(
    new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = TESSERACT_CDN_URL;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (window.Tesseract) resolve(window.Tesseract);
        else reject(new Error('Free OCR engine loaded without global Tesseract object.'));
      };
      script.onerror = () => {
        reject(new Error('Could not load the free in-browser OCR engine. Check your connection or use the Exact Paste / .ics tab.'));
      };
      document.head.appendChild(script);
    }),
    OCR_WORKER_TIMEOUT_MS,
    'Loading the in-browser OCR engine timed out. Check your connection or use the Paste / .ics tab.'
  ).catch((err) => {
    tesseractLoadPromise = null;
    throw err;
  });
  return tesseractLoadPromise;
}

async function getOcrWorker(onProgress) {
  if (!sharedOcrWorkerPromise) {
    sharedOcrWorkerPromise = withTimeout(
      (async () => {
        onProgress?.('Loading free on-device OCR engine (first time only)…');
        const Tesseract = await loadTesseractScript();
        const worker = await Tesseract.createWorker('eng', 1, {
          workerPath: TESSERACT_WORKER_URL,
          corePath: TESSERACT_CORE_PATH,
          langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int',
          logger: (m) => {
            if (m?.status === 'recognizing text' && typeof m.progress === 'number') {
              onProgress?.(`Reading timetable text… ${Math.round(m.progress * 100)}%`);
            }
          }
        });
        await worker.setParameters({
          tessedit_pageseg_mode: '11', // Sparse text: finds text inside colored timetable cards cleanly
          preserve_interword_spaces: '1'
        });
        return worker;
      })(),
      OCR_WORKER_TIMEOUT_MS,
      'Starting the in-browser OCR engine timed out. Try again or use the Paste / .ics tab.'
    ).catch((err) => {
      sharedOcrWorkerPromise = null;
      throw err;
    });
  }
  return sharedOcrWorkerPromise;
}

const MAX_OCR_SOURCE_EDGE_PX = 16000;
const MAX_OCR_EDGE_PX = 2400;
const MAX_OCR_PIXELS = 4_500_000;
const MAX_OCR_UPSCALE = 2.0;

export function computeSafeOcrDimensions(srcW, srcH) {
  if (
    !Number.isFinite(srcW) ||
    !Number.isFinite(srcH) ||
    srcW <= 0 ||
    srcH <= 0 ||
    srcW > MAX_OCR_SOURCE_EDGE_PX ||
    srcH > MAX_OCR_SOURCE_EDGE_PX
  ) {
    throw new Error('This screenshot is too large or invalid for browser OCR. Crop it or use a smaller PNG/JPG.');
  }
  const desiredScale = Math.min(MAX_OCR_UPSCALE, Math.max(1.0, 1800 / srcW));
  const edgeCapScale = Math.min(MAX_OCR_EDGE_PX / srcW, MAX_OCR_EDGE_PX / srcH);
  const pixelCapScale = Math.sqrt(MAX_OCR_PIXELS / (srcW * srcH));
  const scale = Math.min(desiredScale, edgeCapScale, pixelCapScale);
  const width = Math.max(1, Math.min(MAX_OCR_EDGE_PX, Math.floor(srcW * scale)));
  const height = Math.max(1, Math.min(MAX_OCR_EDGE_PX, Math.floor(srcH * scale)));
  if (width * height > MAX_OCR_PIXELS) {
    throw new Error('This screenshot exceeds the safe browser OCR memory limit.');
  }
  return { width, height };
}

/**
 * Enhances a timetable screenshot for maximum OCR accuracy:
 * - Upscales small screenshots within strict edge/pixel memory caps so fonts stay crisp
 * - Automatically detects dark mode (avg luminance < 115) and inverts to black-on-white
 * - Boosts contrast slightly while preserving faint grey text on colored cards
 */
function preprocessImageForOcr(previewUrl) {
  return withTimeout(
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const srcW = img.naturalWidth || img.width;
          const srcH = img.naturalHeight || img.height;
          if (!Number.isFinite(srcW) || !Number.isFinite(srcH) || srcW <= 0 || srcH <= 0) {
            reject(new Error('This screenshot could not be decoded. Try a PNG or JPG image.'));
            return;
          }
          const { width: w, height: h } = computeSafeOcrDimensions(srcW, srcH);

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            reject(new Error('Could not prepare image canvas for OCR.'));
            return;
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // Measure average brightness across sampled pixels
        let lumSum = 0;
        let samples = 0;
        for (let i = 0; i < data.length; i += 64) {
          lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          samples += 1;
        }
        const isDarkTheme = samples > 0 && lumSum / samples < 118;

        // Convert to crisp high-contrast grayscale (black text on white background)
        for (let i = 0; i < data.length; i += 4) {
          let lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          if (isDarkTheme) lum = 255 - lum;
          // Gentle S-curve contrast stretch around midtone
          lum = Math.max(0, Math.min(255, (lum - 128) * 1.45 + 135));
          data[i] = lum;
          data[i + 1] = lum;
          data[i + 2] = lum;
          data[i + 3] = 255;
        }
        ctx.putImageData(imgData, 0, 0);
        resolve({ canvas, width: w, height: h });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Could not decode schedule screenshot.'));
    img.src = previewUrl;
  }),
    OCR_PREPROCESS_TIMEOUT_MS,
    'Preparing this screenshot for OCR timed out. Try a smaller PNG or JPG screenshot.'
  );
}

function extractLinesFromTesseractResult(data) {
  const result = [];
  // Prefer individual words clustered into same-card lines so multi-column text on the same Y doesn't merge across columns!
  const words = Array.isArray(data?.words)
    ? data.words
        .filter((w) => String(w?.text || '').trim().length > 0 && (w.confidence == null || w.confidence >= 22))
        .map((w) => ({
          text: String(w.text).trim(),
          x0: w.bbox.x0,
          y0: w.bbox.y0,
          x1: w.bbox.x1,
          y1: w.bbox.y1,
          cy: (w.bbox.y0 + w.bbox.y1) / 2,
          h: Math.max(8, w.bbox.y1 - w.bbox.y0)
        }))
    : [];

  if (!words.length) {
    // Fallback to Tesseract lines
    for (const line of data?.lines || []) {
      const txt = String(line?.text || '').trim();
      if (!txt || !line.bbox) continue;
      result.push({
        text: txt,
        x0: line.bbox.x0,
        y0: line.bbox.y0,
        x1: line.bbox.x1,
        y1: line.bbox.y1
      });
    }
    return result;
  }

  // Group words into tight horizontal runs (same visual line AND small horizontal gap < 1.9 * fontHeight)
  // This prevents "Monday" and "Tuesday" or adjacent column cards from merging into a single wide line!
  words.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const rows = [];
  for (const word of words) {
    let placed = false;
    for (let r = rows.length - 1; r >= Math.max(0, rows.length - 12); r -= 1) {
      const row = rows[r];
      if (Math.abs(word.cy - row.cy) <= Math.max(word.h, row.h) * 0.65) {
        row.words.push(word);
        row.cy = (row.cy * (row.words.length - 1) + word.cy) / row.words.length;
        row.h = Math.max(row.h, word.h);
        placed = true;
        break;
      }
    }
    if (!placed) {
      rows.push({ cy: word.cy, h: word.h, words: [word] });
    }
  }

  for (const row of rows) {
    row.words.sort((a, b) => a.x0 - b.x0);
    let run = [row.words[0]];
    for (let i = 1; i < row.words.length; i += 1) {
      const prev = run[run.length - 1];
      const curr = row.words[i];
      const gap = curr.x0 - prev.x1;
      const maxSpaceGap = Math.max(22, Math.max(prev.h, curr.h) * 1.9);
      if (gap > maxSpaceGap) {
        result.push({
          text: run.map((w) => w.text).join(' '),
          x0: Math.min(...run.map((w) => w.x0)),
          y0: Math.min(...run.map((w) => w.y0)),
          x1: Math.max(...run.map((w) => w.x1)),
          y1: Math.max(...run.map((w) => w.y1))
        });
        run = [curr];
      } else {
        run.push(curr);
      }
    }
    result.push({
      text: run.map((w) => w.text).join(' '),
      x0: Math.min(...run.map((w) => w.x0)),
      y0: Math.min(...run.map((w) => w.y0)),
      x1: Math.max(...run.map((w) => w.x1)),
      y1: Math.max(...run.map((w) => w.y1))
    });
  }

  return result;
}

/**
 * Scans 1–5 schedule screenshots 100% locally in the browser using free Tesseract.js OCR
 * + Spatial Timetable Grid Reconstruction. Zero Gemini API calls, $0 cost forever.
 */
export async function extractScheduleLocallyFromScreenshots(attachments, { onProgress } = {}) {
  if (!attachments || !attachments.length) {
    throw new Error('Select at least one schedule screenshot first.');
  }

  const worker = await getOcrWorker(onProgress);
  const allSessions = [];
  const notes = [];

  for (let i = 0; i < Math.min(attachments.length, 5); i += 1) {
    const att = attachments[i];
    onProgress?.(`Enhancing & scanning screenshot ${i + 1} of ${attachments.length}…`);
    const srcUrl = att.previewUrl || `data:${att.mimeType || 'image/jpeg'};base64,${att.base64}`;
    const { canvas, width, height } = await preprocessImageForOcr(srcUrl);
    let data;
    try {
      const recognized = await withTimeout(
        worker.recognize(canvas),
        OCR_RECOGNIZE_TIMEOUT_MS,
        'Scanning this screenshot took too long. Try cropping closer to the timetable or use the Paste / .ics tab.'
      );
      data = recognized?.data;
    } catch (err) {
      sharedOcrWorkerPromise = null;
      try {
        worker.terminate?.();
      } catch {
        // Ignore terminate errors
      }
      throw err;
    } finally {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    const ocrLines = extractLinesFromTesseractResult(data);
    const reconstructed = reconstructScheduleFromOcrLines(ocrLines, width, height);
    allSessions.push(...reconstructed.sessions);
    if (reconstructed.note && !notes.includes(reconstructed.note)) {
      notes.push(reconstructed.note);
    }
  }

  return finalizeDraftList(
    allSessions,
    'Free On-Device OCR',
    notes.join(' ') ||
      (allSessions.length
        ? 'Scanned 100% locally ($0 AI cost). Review any slot or tap Edit before importing.'
        : 'No timetable grid could be read from this screenshot. For 100% exact results, try the "Paste / .ics" tab.')
  );
}
