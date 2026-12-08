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

export interface DuplicateCluster {
  key: string;
  subject: string;
  lectureDate: string;
  recordings: Recording[];
  /** 녹음자 이름이 같은 게 있으면 true (아주 의심), 아니면 길이만 비슷 */
  sameRecorder: boolean;
}

/** 녹음 길이가 이만큼(분) 안으로 비슷하면 같은 녹음일 수 있다고 본다 */
const DURATION_TOLERANCE_MIN = 3;

/**
 * 이미 올라온 녹음 중 같은 녹음으로 의심되는 것끼리 묶는다.
 * 같은 과목, 같은 수업 날짜이면서 녹음자 이름이 같거나 녹음 길이가 거의 같으면 한 묶음.
 * 숨긴 녹음은 뺀다.
 */
export function findDuplicateClusters(recordings: Recording[]): DuplicateCluster[] {
  const visible = recordings.filter((r) => !r.hidden);
  const bySession = new Map<string, Recording[]>();
  for (const r of visible) {
    const k = `${r.subject}|${r.lectureDate}`;
    const list = bySession.get(k);
    if (list) list.push(r);
    else bySession.set(k, [r]);
  }

  const clusters: DuplicateCluster[] = [];
  for (const [k, list] of bySession) {
    if (list.length < 2) continue;
    const parent = list.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const sameRec: boolean[] = list.map(() => false);
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        const nameMatch = isSameRecorder(a.recorder, b.recorder);
        const durMatch =
          a.durationMin != null &&
          b.durationMin != null &&
          Math.abs(a.durationMin - b.durationMin) <= DURATION_TOLERANCE_MIN;
        if (nameMatch || durMatch) {
          parent[find(i)] = find(j);
          if (nameMatch) {
            sameRec[i] = true;
            sameRec[j] = true;
          }
        }
      }
    }
    const groups = new Map<number, number[]>();
    list.forEach((_, i) => {
      const root = find(i);
      const g = groups.get(root);
      if (g) g.push(i);
      else groups.set(root, [i]);
    });
    for (const [root, idxs] of groups) {
      if (idxs.length < 2) continue;
      const recs = idxs
        .map((i) => list[i])
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      clusters.push({
        key: `${k}|${root}`,
        subject: recs[0].subject,
        lectureDate: recs[0].lectureDate,
        recordings: recs,
        sameRecorder: idxs.some((i) => sameRec[i]),
      });
    }
  }
  return clusters.sort(
    (a, b) => Number(b.sameRecorder) - Number(a.sameRecorder) || b.lectureDate.localeCompare(a.lectureDate),
  );
}
