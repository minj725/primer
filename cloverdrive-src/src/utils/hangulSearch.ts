const CHOSEONG = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ',
  'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
] as const;

const JUNGSEONG = [
  'ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅗㅏ',
  'ㅗㅐ', 'ㅗㅣ', 'ㅛ', 'ㅜ', 'ㅜㅓ', 'ㅜㅔ', 'ㅜㅣ', 'ㅠ', 'ㅡ', 'ㅡㅣ', 'ㅣ',
] as const;

const JONGSEONG = [
  '', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ',
  'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ',
  'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
] as const;

const COMPOUND_COMPAT: Record<string, string> = {
  ㄳ: 'ㄱㅅ',
  ㄵ: 'ㄴㅈ',
  ㄶ: 'ㄴㅎ',
  ㄺ: 'ㄹㄱ',
  ㄻ: 'ㄹㅁ',
  ㄼ: 'ㄹㅂ',
  ㄽ: 'ㄹㅅ',
  ㄾ: 'ㄹㅌ',
  ㄿ: 'ㄹㅍ',
  ㅀ: 'ㄹㅎ',
  ㅄ: 'ㅂㅅ',
  ㅘ: 'ㅗㅏ',
  ㅙ: 'ㅗㅐ',
  ㅚ: 'ㅗㅣ',
  ㅝ: 'ㅜㅓ',
  ㅞ: 'ㅜㅔ',
  ㅟ: 'ㅜㅣ',
  ㅢ: 'ㅡㅣ',
};

const CHOSEONG_ONLY_RE = /^[ㄱ-ㅎ\s]+$/;

export function disassembleHangul(input: string): string {
  const normalized = input.normalize('NFC').toLowerCase();
  let out = '';

  for (const ch of normalized) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const offset = code - 0xac00;
      const choIdx = Math.floor(offset / (21 * 28));
      const jungIdx = Math.floor((offset % (21 * 28)) / 28);
      const jongIdx = offset % 28;
      out += CHOSEONG[choIdx] + JUNGSEONG[jungIdx] + JONGSEONG[jongIdx];
    } else if (ch in COMPOUND_COMPAT) {
      out += COMPOUND_COMPAT[ch];
    } else {
      out += ch;
    }
  }

  return out;
}

export function extractChoseong(input: string): string {
  const normalized = input.normalize('NFC').toLowerCase();
  let out = '';

  for (const ch of normalized) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const choIdx = Math.floor((code - 0xac00) / (21 * 28));
      out += CHOSEONG[choIdx];
    } else {
      out += ch;
    }
  }

  return out;
}

export function matchesHangulQuery(target: string, query: string): boolean {
  const cleanQuery = query.normalize('NFC').trim().toLowerCase();
  if (!cleanQuery) return true;
  if (!target) return false;

  const cleanTarget = target.normalize('NFC').toLowerCase();
  if (cleanTarget.includes(cleanQuery)) return true;

  if (disassembleHangul(cleanTarget).includes(disassembleHangul(cleanQuery))) {
    return true;
  }

  if (CHOSEONG_ONLY_RE.test(cleanQuery)) {
    const compactTargetCho = extractChoseong(cleanTarget).replace(/\s+/g, '');
    const compactQueryCho = cleanQuery.replace(/\s+/g, '');
    if (compactTargetCho.includes(compactQueryCho)) {
      return true;
    }
  }

  return false;
}
