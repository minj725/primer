import type { RecordingTag, Subject } from '../types/recording';

const CLOVA_RE = /https?:\/\/(?:[\w-]+\.)?clovanote\.naver\.com\/[^\s)>\],"']+/gi;

export interface ParsedKakaoCandidate {
  tempId: string;
  url: string;
  subject: string;
  week: number | null;
  weekLabel: string;
  lectureDate: string;
  professor: string;
  recorder: string;
  durationMin: number | null;
  note: string;
  tags: RecordingTag[];
  rawSnippet: string;
  isDuplicate: boolean;
}

export interface ParsedSharePaste {
  url: string;
  subjectId: string;
  week: number | null;
  weekLabel: string;
  lectureDate: string;
  professor: string;
  durationMin: number | null;
  note: string;
}

export function normalizeClovaUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'clovanote.naver.com' && !host.endsWith('.clovanote.naver.com')) {
      return null;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.protocol}//${host}${cleanPath}`;
  } catch {
    return null;
  }
}

export function cleanKakaoDisplayName(rawName: string): string {
  const withoutParens = rawName.replace(/\([^)]*\)/g, '').trim();
  const withoutCohort = withoutParens.replace(/^\d{2}\s+/, '').trim();
  return withoutCohort || rawName.trim() || '익명';
}

export function extractDurationMin(text: string): number | null {
  const hourHalf = text.match(/(\d+)\s*시간\s*반/);
  if (hourHalf) {
    return Number.parseInt(hourHalf[1], 10) * 60 + 30;
  }
  const hourMin = text.match(/(\d+)\s*시간\s*(\d+)\s*분/);
  if (hourMin) {
    return Number.parseInt(hourMin[1], 10) * 60 + Number.parseInt(hourMin[2], 10);
  }
  const hourOnly = text.match(/(\d+)\s*시간(?!\s*까지)/);
  if (hourOnly) {
    return Number.parseInt(hourOnly[1], 10) * 60;
  }
  const minOnly = text.match(/(\d+)\s*분(?!부터|까지|쯤)/);
  if (minOnly) {
    const val = Number.parseInt(minOnly[1], 10);
    if (val > 0 && val <= 400) return val;
  }
  return null;
}

export function extractProfessor(text: string): string {
  const match = text.match(/([가-힣]{2,4})\s*교수님/);
  return match ? `${match[1]} 교수님` : '';
}

export function extractLectureDateFromBody(text: string, fallbackDateStr: string): string {
  const yearMatch = fallbackDateStr.match(/^(\d{4})-/);
  const year = yearMatch ? Number.parseInt(yearMatch[1], 10) : 2026;

  const korDate = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (korDate) {
    const month = Number.parseInt(korDate[1], 10);
    const day = Number.parseInt(korDate[2], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return formatDateYmd(year, month, day);
    }
  }

  const slashOrDot = text.match(/(?:^|[\s(])(\d{1,2})\s*[./]\s*(\d{1,2})(?:$|[\s()_,-])/);
  if (slashOrDot) {
    const month = Number.parseInt(slashOrDot[1], 10);
    const day = Number.parseInt(slashOrDot[2], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return formatDateYmd(year, month, day);
    }
  }

  return fallbackDateStr;
}

function extractNoteMemo(text: string, partPrefix: string): string {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^\[?\s*클로바노트\s*공유\s*\]?$/.test(line))
    .filter((line) => !/^비밀번호\s*[:：]/i.test(line))
    .map((line) => line.replace(CLOVA_RE, '').trim())
    .filter(Boolean);

  const joined = lines.join(' / ');
  if (partPrefix && !joined.includes(partPrefix)) {
    return joined ? `${partPrefix} ${joined}` : partPrefix;
  }
  return joined.slice(0, 120);
}

function to24Hour(period: string, hourStr: string, minStr: string): number {
  let hour = Number.parseInt(hourStr, 10);
  const minute = Number.parseInt(minStr, 10);
  if (period === '오후' && hour < 12) hour += 12;
  if (period === '오전' && hour === 12) hour = 0;
  return hour * 60 + minute;
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((v) => Number.parseInt(v, 10));
  return h * 60 + m;
}

export function formatDateYmd(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeWeekFromDate(lectureDate: string, semesterStartDate: string): number | null {
  const lec = new Date(`${lectureDate}T00:00:00+09:00`);
  const start = new Date(`${semesterStartDate}T00:00:00+09:00`);
  if (Number.isNaN(lec.getTime()) || Number.isNaN(start.getTime())) return null;
  const diffDays = Math.floor((lec.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 1;
  return Math.floor(diffDays / 7) + 1;
}

/** 글에 과목 이름이나 줄임말이 들어 있는지 */
function hasSubjectKeyword(text: string, subjects: Subject[]): boolean {
  const t = text.replace(/\s+/g, '').toLowerCase();
  return subjects.some((s) =>
    [s.name, ...(s.aliases ?? [])].some((k) => {
      const kk = k.replace(/\s+/g, '').toLowerCase();
      return kk.length > 0 && t.includes(kk);
    }),
  );
}

export function inferSubjectAndWeek(
  lectureDate: string,
  minuteOfDay: number,
  text: string,
  subjects: Subject[],
  semesterStartDate: string,
): { subjectId: string; week: number | null; weekLabel: string } {
  const normalizedText = text.replace(/\s+/g, '').toLowerCase();
  let matchedSubjectId = '';

  const candidates: { keyword: string; subjectId: string }[] = [];
  for (const subj of subjects) {
    candidates.push({
      keyword: subj.name.replace(/\s+/g, '').toLowerCase(),
      subjectId: subj.id,
    });
    for (const alias of subj.aliases ?? []) {
      const cleanAlias = alias.replace(/\s+/g, '').toLowerCase();
      if (cleanAlias) {
        candidates.push({ keyword: cleanAlias, subjectId: subj.id });
      }
    }
  }
  candidates.sort((a, b) => b.keyword.length - a.keyword.length);

  for (const item of candidates) {
    if (normalizedText.includes(item.keyword)) {
      matchedSubjectId = item.subjectId;
      break;
    }
  }

  if (!matchedSubjectId) {
    const dateObj = new Date(`${lectureDate}T00:00:00+09:00`);
    if (!Number.isNaN(dateObj.getTime())) {
      const weekday = dateObj.getDay();
      for (const subj of subjects) {
        const hit = subj.slots.some((slot) => {
          if (slot.weekday !== weekday) return false;
          const startMin = parseTimeToMinutes(slot.start) - 30;
          const endMin = parseTimeToMinutes(slot.end) + 45;
          return minuteOfDay >= startMin && minuteOfDay <= endMin;
        });
        if (hit) {
          matchedSubjectId = subj.id;
          break;
        }
      }
    }
  }

  if (!matchedSubjectId && subjects.length > 0) {
    matchedSubjectId = subjects[0].id;
  }

  const explicitMerged = text.match(/(\d+\+\d+)\s*주차/);
  if (explicitMerged) {
    const first = Number.parseInt(explicitMerged[1].split('+')[0], 10);
    return {
      subjectId: matchedSubjectId,
      week: Number.isFinite(first) ? first : null,
      weekLabel: `${explicitMerged[1]}주차`,
    };
  }

  const explicitWeek = text.match(/(\d{1,2})\s*주차/);
  if (explicitWeek) {
    const weekNum = Number.parseInt(explicitWeek[1], 10);
    return {
      subjectId: matchedSubjectId,
      week: weekNum,
      weekLabel: `${weekNum}주차`,
    };
  }

  const calcWeek = computeWeekFromDate(lectureDate, semesterStartDate);
  return {
    subjectId: matchedSubjectId,
    week: calcWeek,
    weekLabel: calcWeek ? `${calcWeek}주차` : '1주차',
  };
}

interface RawMessage {
  dateStr: string;
  minuteOfDay: number;
  sender: string;
  text: string;
}

const IOS_KO_RE = /^(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(오전|오후)\s*(\d{1,2}):(\d{2}),\s*(.+?)\s*:\s*(.*)$/;
const ANDROID_KO_RE = /^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일\s*(오전|오후)\s*(\d{1,2}):(\d{2}),\s*(.+?)\s*:\s*(.*)$/;
const PC_KO_DATE_RE = /^-+\s*(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일.*-+$/;
const PC_KO_LINE_RE = /^\[(.+?)\]\s*\[(오전|오후)\s*(\d{1,2}):(\d{2})\]\s*(.*)$/;

function parseRfc4180Csv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function parseKakaoCsvMessages(cleaned: string): RawMessage[] {
  const rows = parseRfc4180Csv(cleaned);
  if (rows.length <= 1) return [];

  const header = rows[0].map((col) => col.trim().toLowerCase());
  const dateIdx = header.indexOf('date');
  const userIdx = header.indexOf('user');
  const msgIdx = header.indexOf('message');

  const dCol = dateIdx >= 0 ? dateIdx : 0;
  const uCol = userIdx >= 0 ? userIdx : 1;
  const mCol = msgIdx >= 0 ? msgIdx : 2;

  const messages: RawMessage[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const cols = rows[i];
    if (cols.length < 3) continue;
    const rawDate = (cols[dCol] ?? '').trim();
    const sender = (cols[uCol] ?? '').trim();
    const text = (cols[mCol] ?? '').trim();
    if (!text) continue;

    const dtMatch = rawDate.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})/);
    const dateStr = dtMatch ? dtMatch[1] : rawDate.slice(0, 10);
    const minuteOfDay = dtMatch
      ? Number.parseInt(dtMatch[2], 10) * 60 + Number.parseInt(dtMatch[3], 10)
      : 12 * 60;

    messages.push({
      dateStr,
      minuteOfDay,
      sender,
      text,
    });
  }

  return messages;
}

function detectTxtFormat(lines: string[]): 'ios_ko' | 'android_ko' | 'pc_ko' {
  const sample = lines.slice(0, 50);
  let iosCount = 0;
  let androidCount = 0;
  let pcCount = 0;

  for (const line of sample) {
    if (IOS_KO_RE.test(line)) iosCount += 1;
    else if (ANDROID_KO_RE.test(line)) androidCount += 1;
    else if (PC_KO_LINE_RE.test(line) || PC_KO_DATE_RE.test(line)) pcCount += 1;
  }

  if (pcCount >= iosCount && pcCount >= androidCount && pcCount > 0) return 'pc_ko';
  if (androidCount >= iosCount && androidCount > 0) return 'android_ko';
  return 'ios_ko';
}

function parseKakaoTxtMessages(cleaned: string, semesterStartDate: string): RawMessage[] {
  const lines = cleaned.split('\n');
  const format = detectTxtFormat(lines);

  const messages: RawMessage[] = [];
  let currentDate = semesterStartDate;
  let currentMsg: RawMessage | null = null;

  for (const line of lines) {
    if (format === 'pc_ko') {
      const dateMatch = line.match(PC_KO_DATE_RE);
      if (dateMatch) {
        currentDate = formatDateYmd(
          Number.parseInt(dateMatch[1], 10),
          Number.parseInt(dateMatch[2], 10),
          Number.parseInt(dateMatch[3], 10),
        );
        continue;
      }
      const lineMatch = line.match(PC_KO_LINE_RE);
      if (lineMatch) {
        if (currentMsg) messages.push(currentMsg);
        currentMsg = {
          dateStr: currentDate,
          minuteOfDay: to24Hour(lineMatch[2], lineMatch[3], lineMatch[4]),
          sender: lineMatch[1].trim(),
          text: lineMatch[5],
        };
        continue;
      }
    } else {
      const re = format === 'android_ko' ? ANDROID_KO_RE : IOS_KO_RE;
      const m = line.match(re);
      if (m) {
        if (currentMsg) messages.push(currentMsg);
        currentMsg = {
          dateStr: formatDateYmd(
            Number.parseInt(m[1], 10),
            Number.parseInt(m[2], 10),
            Number.parseInt(m[3], 10),
          ),
          minuteOfDay: to24Hour(m[4], m[5], m[6]),
          sender: m[7].trim(),
          text: m[8],
        };
        continue;
      }
    }

    if (currentMsg && line.trim()) {
      currentMsg.text = `${currentMsg.text}\n${line}`;
    }
  }
  if (currentMsg) messages.push(currentMsg);
  return messages;
}

function isSystemMessage(text: string): boolean {
  return (
    /님이 들어왔습니다\.?$/.test(text) ||
    /님이 나갔습니다\.?$/.test(text) ||
    /삭제된 메시지입니다\.?$/.test(text)
  );
}

export function parseKakaoFile(
  rawText: string,
  subjects: Subject[],
  semesterStartDate: string,
  existingUrls: Set<string>,
  fileName = '',
): ParsedKakaoCandidate[] {
  const cleaned = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .normalize('NFC');

  const firstLine = cleaned.split('\n', 1)[0]?.trim().toLowerCase() ?? '';
  const isCsv =
    fileName.toLowerCase().endsWith('.csv') ||
    firstLine === 'date,user,message' ||
    firstLine.startsWith('date,user,message');

  const messages = isCsv
    ? parseKakaoCsvMessages(cleaned)
    : parseKakaoTxtMessages(cleaned, semesterStartDate);

  const candidates: ParsedKakaoCandidate[] = [];
  const seenInBatch = new Set<string>();

  messages.forEach((msg, msgIdx) => {
    if (isSystemMessage(msg.text)) return;

    const urlMatches = [...msg.text.matchAll(CLOVA_RE)];
    if (urlMatches.length === 0) return;

    const lectureDate = extractLectureDateFromBody(msg.text, msg.dateStr);
    const { subjectId, week, weekLabel } = inferSubjectAndWeek(
      lectureDate,
      msg.minuteOfDay,
      msg.text,
      subjects,
      semesterStartDate,
    );
    const durationMin = extractDurationMin(msg.text);
    const professor = extractProfessor(msg.text);
    const recorder = cleanKakaoDisplayName(msg.sender);

    const tags: RecordingTag[] = [];
    if (/전체|풀녹음|처음부터/.test(msg.text)) {
      tags.push('full');
    } else if (/일부|중간|끊김|늦게|부터|까지/.test(msg.text)) {
      tags.push('partial');
    }
    if (/음질/.test(msg.text)) {
      tags.push('good-audio');
    }

    urlMatches.forEach((match, linkIdx) => {
      const normalized = normalizeClovaUrl(match[0]);
      if (!normalized) return;

      const isDuplicate = existingUrls.has(normalized) || seenInBatch.has(normalized);
      seenInBatch.add(normalized);

      let partPrefix = '';
      if (urlMatches.length > 1) {
        const matchStart = match.index ?? 0;
        const prevEnd = linkIdx > 0 ? (urlMatches[linkIdx - 1].index ?? 0) + urlMatches[linkIdx - 1][0].length : 0;
        const segmentBefore = msg.text.slice(prevEnd, matchStart).trim();
        const partHit = segmentBefore.match(/(\d부[^/\n]*)/);
        partPrefix = partHit ? partHit[1].trim() : `${linkIdx + 1}번째 링크`;
      }

      const note = extractNoteMemo(msg.text, partPrefix);

      // 한 메시지에 링크가 여럿이고 링크 바로 앞 글에 과목 이름이 있으면(정리 목록) 그 글로 과목, 날짜, 주차를 따로 정한다
      let own = { subjectId, week, weekLabel, lectureDate, professor, durationMin, tags };
      if (urlMatches.length > 1) {
        const matchStart = match.index ?? 0;
        const prevEnd = linkIdx > 0 ? (urlMatches[linkIdx - 1].index ?? 0) + urlMatches[linkIdx - 1][0].length : 0;
        const seg = msg.text.slice(prevEnd, matchStart).trim();
        if (seg && hasSubjectKeyword(seg, subjects)) {
          const segDate = extractLectureDateFromBody(seg, msg.dateStr);
          const inf = inferSubjectAndWeek(segDate, msg.minuteOfDay, seg, subjects, semesterStartDate);
          const segTags: RecordingTag[] = [];
          if (/전체|풀녹음|처음부터/.test(seg)) segTags.push('full');
          else if (/일부|중간|끊김|늦게|부터|까지/.test(seg)) segTags.push('partial');
          if (/음질/.test(seg)) segTags.push('good-audio');
          own = {
            subjectId: inf.subjectId,
            week: inf.week,
            weekLabel: inf.weekLabel,
            lectureDate: segDate,
            professor: extractProfessor(seg) || professor,
            durationMin: extractDurationMin(seg) ?? durationMin,
            tags: segTags,
          };
        }
      }

      candidates.push({
        tempId: `kakao-${msgIdx}-${linkIdx}-${Math.random().toString(36).slice(2, 7)}`,
        url: normalized,
        subject: own.subjectId,
        week: own.week,
        weekLabel: own.weekLabel,
        lectureDate: own.lectureDate,
        professor: own.professor,
        recorder,
        durationMin: own.durationMin,
        note,
        tags: [...own.tags],
        rawSnippet: msg.text.replace(/\n+/g, ' ').slice(0, 140),
        isDuplicate,
      });
    });
  });

  return candidates;
}

export function parseClovaSharePaste(
  rawText: string,
  subjects: Subject[],
  semesterStartDate: string,
  fallbackDateStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }),
): ParsedSharePaste | null {
  const cleaned = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .normalize('NFC');

  const urlMatches = [...cleaned.matchAll(CLOVA_RE)];
  if (urlMatches.length === 0) return null;

  const normalizedUrl = normalizeClovaUrl(urlMatches[0][0]);
  if (!normalizedUrl) return null;

  const lectureDate = extractLectureDateFromBody(cleaned, fallbackDateStr);
  const nowKst = new Date();
  const minuteOfDay = nowKst.getHours() * 60 + nowKst.getMinutes();
  const { subjectId, week, weekLabel } = inferSubjectAndWeek(
    lectureDate,
    minuteOfDay,
    cleaned,
    subjects,
    semesterStartDate,
  );
  const professor = extractProfessor(cleaned);
  const durationMin = extractDurationMin(cleaned);
  const note = extractNoteMemo(cleaned, '');

  return {
    url: normalizedUrl,
    subjectId,
    week,
    weekLabel,
    lectureDate,
    professor,
    durationMin,
    note,
  };
}

export const parseKakaoTxt = parseKakaoFile;

export const SAMPLE_KAKAO_TXT = `Date,User,Message
2026-11-13 11:52:10,"민재","[클로바노트 공유]
11/13(금) 생화학 - 김현수 교수님 전체 녹음 145분
https://clovanote.naver.com/s/kakao-sample-biochem-w11"
2026-11-13 16:10:05,"서준","[클로바노트 공유]
생화학 실습 11주차 1시간 50분 음질 좋음
https://clovanote.naver.com/s/kakao-sample-biochemlab-w11"
2026-11-18 11:48:20,"도윤","[클로바노트 공유]
11/18(수) 의학유전학 중간부터 켜서 일부만 녹음 95분
https://clovanote.naver.com/s/kakao-sample-genetics-w12"`;
