import type { Recording } from '../types/recording';
import { cleanKakaoDisplayName } from './kakaoParser';

/** 녹음자 이름 비교용: 기수 숫자, 괄호, 공백을 떼고 소문자로 */
export function normalizeRecorderName(name: string | undefined | null): string {
  if (!name) return '';
  return cleanKakaoDisplayName(name.normalize('NFC'))
    .replace(/\s+/g, '')
    .toLowerCase();
}

export function isSameRecorder(a: string | undefined | null, b: string | undefined | null): boolean {
  const na = normalizeRecorderName(a);
  const nb = normalizeRecorderName(b);
  if (!na || !nb || na === '익명' || nb === '익명') return false;
  return na === nb;
}

export interface SameLectureMatch {
  recording: Recording;
  /** 녹음자 이름까지 같으면 같은 녹음일 가능성이 아주 높다 */
  sameRecorder: boolean;
}

/**
 * 링크 주소가 달라도 같은 수업(같은 과목, 같은 수업 날짜)으로 이미 올라온 녹음을 찾는다.
 * 클로바노트는 같은 녹음이라도 공유 링크(/s/...)와 내 노트 주소(/w/...)가 달라서,
 * 링크만 비교하면 중복을 놓친다.
 */
export function findSameLectureRecordings(
  existing: Recording[],
  target: { url?: string | null; subject: string; lectureDate: string; recorder?: string },
): SameLectureMatch[] {
  if (!target.subject || !target.lectureDate) return [];
  return existing
    .filter(
      (r) =>
        !r.hidden &&
        r.url !== target.url &&
        r.subject === target.subject &&
        r.lectureDate === target.lectureDate,
    )
    .map((r) => ({ recording: r, sameRecorder: isSameRecorder(r.recorder, target.recorder) }))
    .sort((a, b) => Number(b.sameRecorder) - Number(a.sameRecorder));
}

export function formatKstShort(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('ko-KR', {
      timeZone: 'Asia/Seoul',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}
