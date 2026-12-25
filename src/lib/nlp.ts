import type { Priority, Recurrence } from '../types';
import { fromKey, nextWeekday, pad2, toKey, todayKey, weekdayIndex } from './date';

export interface ParsedInput {
  title: string;
  due: string | null;
  time: string | null;
  priority: Priority;
  tags: string[];
  recurrence: Recurrence;
  projectId: string | null;
}

const AR_INDIC = '٠١٢٣٤٥٦٧٨٩';
const FA_INDIC = '۰۱۲۳۴۵۶۷۸۹';

export const normalizeDigits = (input: string) =>
  input
    .replace(/[٠-٩]/g, (d) => String(AR_INDIC.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(FA_INDIC.indexOf(d)));

const B = '(?<![\\p{L}\\p{N}])';
const E = '(?![\\p{L}\\p{N}])';
const word = (pattern: string) => new RegExp(`${B}(?:${pattern})${E}`, 'iu');

const WEEKDAY_RE = new RegExp(
  `${B}(?:(?:next|coming|الجاي|الجاية|القادم|القادمة)\\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|الأحد|الاحد|الاثنين|الإثنين|الثلاثاء|الأربعاء|الاربعاء|الخميس|الجمعة|السبت)(?:\\s+(?:next|الجاي|الجاية|القادم|القادمة))?${E}`,
  'iu',
);

const normTime = (hourRaw: number, minuteRaw: number, mark: string) => {
  let h = hourRaw;
  const m = minuteRaw;
  const mk = mark.toLowerCase();
  const pm = /^(pm|p\.m\.|م|مساء|مساءً|مساءا|ظهرا|ظهرًا|عصرا|عصرًا|ليلا|ليلًا|ليلة)/.test(mk);
  const am = /^(am|a\.m\.|ص|صباحا|صباحًا|صباحاً)/.test(mk);
  if (pm && h < 12) h += 12;
  if (am && h === 12) h = 0;
  if (h > 23 || m > 59) return null;
  return `${pad2(h)}:${pad2(m)}`;
};

const PRIORITY_ALIASES: Record<string, Priority> = {
  high: 3,
  h: 3,
  عالية: 3,
  عالي: 3,
  عاليه: 3,
  '1': 3,
  '3': 3,
  medium: 2,
  med: 2,
  m: 2,
  متوسطة: 2,
  متوسطه: 2,
  متوسط: 2,
  '2': 2,
  low: 1,
  l: 1,
  منخفضة: 1,
  منخفضه: 1,
  منخفض: 1,
};

export const parseInput = (raw: string, projects: { id: string; name: string }[] = []): ParsedInput => {
  let s = ` ${normalizeDigits(raw)} `;
  const tags: string[] = [];
  let priority: Priority = 0;
  let recurrence: Recurrence = 'none';
  let projectId: string | null = null;
  let due: string | null = null;
  let time: string | null = null;
  const today = todayKey();

  const take = (re: RegExp, keep = false): RegExpExecArray | null => {
    const m = re.exec(s);
    if (!m) return null;
    s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)} `;
    return keep ? m : null;
  };

  // tags
  s = s.replace(/#([\p{L}\p{N}_-]+)/gu, (_full, tag: string) => {
    const clean = tag.trim();
    if (clean && !tags.includes(clean)) tags.push(clean);
    return ' ';
  });

  // priority: "!!" means high
  s = s.replace(new RegExp(`${B}!{2,}${E}`, 'gu'), ' !high ');
  const prMatch = new RegExp(`${B}!(?<tok>[\\p{L}\\p{N}]+)?`, 'iu').exec(s);
  if (prMatch) {
    const token = (prMatch.groups?.tok ?? '').toLowerCase();
    priority = token ? (PRIORITY_ALIASES[token] ?? 0) : 2;
    s = `${s.slice(0, prMatch.index)} ${s.slice(prMatch.index + prMatch[0].length)} `;
  }

  // project
  const projMatch = new RegExp(`${B}~(?<name>[\\p{L}\\p{N}_-]+)`, 'iu').exec(s);
  if (projMatch) {
    const name = projMatch.groups?.name?.toLowerCase() ?? '';
    const found = projects.find((p) => p.name.toLowerCase() === name);
    if (found) {
      projectId = found.id;
      s = `${s.slice(0, projMatch.index)} ${s.slice(projMatch.index + projMatch[0].length)} `;
    }
  }

  // recurrence
  const recurrenceRules: [RegExp, Recurrence][] = [
    [word('every\\s+day|daily|كل\\s+يوم|يوميًا|يوميا'), 'daily'],
    [word('every\\s+week|weekly|كل\\s+أسبوع|كل\\s+اسبوع|أسبوعيًا|اسبوعيا'), 'weekly'],
    [word('every\\s+month|monthly|كل\\s+شهر|شهريًا|شهريا'), 'monthly'],
    [word('every\\s+year|yearly|كل\\s+سنة|كل\\s+سنه|سنويًا|سنويا'), 'yearly'],
    [word('weekdays|أيام\\s+العمل|ايام\\s+العمل|أيام\\s+الأسبوع|ايام\\s+الاسبوع'), 'weekdays'],
  ];
  for (const [re, rule] of recurrenceRules) {
    if (re.test(s)) {
      recurrence = rule;
      take(re);
      break;
    }
  }

  // dates
  if (due === null) {
    const words: [RegExp, number][] = [
      [word('today|النهاردة|النهارده|اليوم'), 0],
      [word('tomorrow|بكرة|بكره|غدا|غدًا|غداً'), 1],
      [word('day\\s+after\\s+tomorrow|after\\s+tomorrow|بعد\\s+بكرة|بعد\\s+بكره|بعد\\s+غد'), 2],
    ];
    for (const [re, offset] of words) {
      if (re.test(s)) {
        due = offset === 0 ? today : toKey(new Date(Date.now() + offset * 86_400_000));
        take(re);
        break;
      }
    }
  }

  if (due === null) {
    const rel = new RegExp(`${B}(?:in|بعد)\\s+(\\d{1,3})\\s*(?:days?|يوم|أيام|ايام|يومًا)${E}`, 'iu').exec(s);
    if (rel) {
      due = toKey(new Date(Date.now() + Number(rel[1]) * 86_400_000));
      s = `${s.slice(0, rel.index)} ${s.slice(rel.index + rel[0].length)} `;
    }
  }

  if (due === null) {
    const wd = WEEKDAY_RE.exec(s);
    if (wd) {
      const idx = weekdayIndex(wd[1]);
      if (idx >= 0) {
        due = nextWeekday(today, idx);
        s = `${s.slice(0, wd.index)} ${s.slice(wd.index + wd[0].length)} `;
      }
    }
  }

  if (due === null) {
    const iso = new RegExp(`${B}(\\d{4})-(\\d{1,2})-(\\d{1,2})${E}`, 'u').exec(s);
    const dmy = iso ? null : new RegExp(`${B}(\\d{1,2})[/.-](\\d{1,2})(?:[/.-](\\d{2,4}))?${E}`, 'u').exec(s);
    if (iso) {
      const [, y, m, d] = iso;
      const key = `${y}-${pad2(Number(m))}-${pad2(Number(d))}`;
      if (!Number.isNaN(fromKey(key).getTime())) due = key;
      s = `${s.slice(0, iso.index)} ${s.slice(iso.index + iso[0].length)} `;
    } else if (dmy) {
      const day = Number(dmy[1]);
      const month = Number(dmy[2]);
      const year = dmy[3] ? Number(dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]) : new Date().getFullYear();
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
        const key = `${year}-${pad2(month)}-${pad2(day)}`;
        due = key;
      }
      s = `${s.slice(0, dmy.index)} ${s.slice(dmy.index + dmy[0].length)} `;
    }
  }

  // times
  const timeWithMark = new RegExp(
    `${B}(?:(?:at|الساعة|الساعه|الساعة\\s*ال)\\s*)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.|صباحا|صباحًا|صباحاً|مساء|مساءً|مساءا|ظهرا|ظهرًا|عصرا|عصرًا|ليلا|ليلًا|ص|م)${E}`,
    'iu',
  );
  const timeBare = new RegExp(`${B}(?:at|الساعة|الساعه)\\s*(\\d{1,2})(?::(\\d{2}))?${E}`, 'iu');
  const named = word('noon|midnight|الظهر|منتصف\\s+الليل');

  const tMarked = timeWithMark.exec(s);
  if (tMarked) {
    const parsed = normTime(Number(tMarked[1]), Number(tMarked[2] ?? 0), tMarked[3]);
    if (parsed) time = parsed;
    s = `${s.slice(0, tMarked.index)} ${s.slice(tMarked.index + tMarked[0].length)} `;
  } else {
    const tBare = timeBare.exec(s);
    if (tBare) {
      const parsed = normTime(Number(tBare[1]), Number(tBare[2] ?? 0), '');
      if (parsed) time = parsed;
      s = `${s.slice(0, tBare.index)} ${s.slice(tBare.index + tBare[0].length)} `;
    } else if (named.test(s)) {
      const isNoon = /noon|الظهر/iu.test(s);
      time = isNoon ? '12:00' : '00:00';
      take(named);
    }
  }

  const title = s.replace(/\s+/g, ' ').trim();
  if (time && !due) due = today;

  return { title, due, time, priority, tags, recurrence, projectId };
};

export const hasDateWords = (raw: string) => {
  const s = normalizeDigits(raw);
  return [
    word('today|tomorrow|tonight|النهاردة|النهارده|اليوم|بكرة|بكره|غدا'),
    /(?<!\p{L})\d{1,2}[/.-]\d{1,2}/u,
    /(?<!\p{L})\d{1,2}\s*(am|pm|ص|م)(?!\p{L})/iu,
  ].some((re) => re.test(s));
};
