import type { Recording } from '../types/recording';

export const RANKING_WEIGHTS = {
  fullTag: 100,
  durationMax: 30,
  likeMultiplier: 22,
  graceOverMin: 25,
  overtimePenaltyPerMin: 0.4,
  minOvertimeDurationScore: 5,
  overtimeWarningMin: 30,
} as const;

export interface RankedRecording {
  recording: Recording;
  likeCount: number;
  score: number;
  isBest: boolean;
  isOvertimeSuspected: boolean;
}

export function computeSessionReferenceDuration(
  recordings: Recording[],
  fallbackDuration: number,
): number {
  const safeFallback = fallbackDuration > 0 ? fallbackDuration : 150;
  const durations = recordings
    .map((r) => r.durationMin)
    .filter((d): d is number => typeof d === 'number' && d > 0)
    .sort((a, b) => a - b);

  if (durations.length <= 1) {
    return safeFallback;
  }

  if (durations.length === 2) {
    if (durations[1] - durations[0] > 40) {
      return Math.min(durations[0], safeFallback);
    }
    return Math.min(Math.round((durations[0] + durations[1]) / 2), safeFallback);
  }

  const mid = Math.floor(durations.length / 2);
  const median =
    durations.length % 2 === 1
      ? durations[mid]
      : Math.round((durations[mid - 1] + durations[mid]) / 2);

  return Math.min(median, safeFallback);
}

export function isOvertimeRecording(
  durationMin: number | null,
  referenceDuration: number,
): boolean {
  if (!durationMin || durationMin <= 0) return false;
  const safeRef = referenceDuration > 0 ? referenceDuration : 150;
  return durationMin > safeRef + RANKING_WEIGHTS.overtimeWarningMin;
}

export function computeRecordingScore(
  recording: Recording,
  likeCount: number,
  referenceDuration: number,
): number {
  const safeRef = referenceDuration > 0 ? referenceDuration : 150;
  const fullScore = recording.tags.includes('full') ? RANKING_WEIGHTS.fullTag : 0;

  let durationScore = 0;
  const duration = recording.durationMin;
  if (duration && duration > 0) {
    const overtimeLimit = safeRef + RANKING_WEIGHTS.graceOverMin;
    if (duration <= overtimeLimit) {
      durationScore = (Math.min(duration, safeRef) / safeRef) * RANKING_WEIGHTS.durationMax;
    } else {
      const excess = duration - overtimeLimit;
      durationScore = Math.max(
        RANKING_WEIGHTS.minOvertimeDurationScore,
        RANKING_WEIGHTS.durationMax - excess * RANKING_WEIGHTS.overtimePenaltyPerMin,
      );
    }
  }

  const likeScore = Math.log2(1 + Math.max(likeCount, 0)) * RANKING_WEIGHTS.likeMultiplier;
  return fullScore + durationScore + likeScore;
}

export function getWeekDisplayLabel(recording: Recording): string {
  if (recording.weekLabel && recording.weekLabel.trim()) {
    return recording.weekLabel.trim();
  }
  if (recording.week !== null && Number.isFinite(recording.week)) {
    return `${recording.week}주차`;
  }
  return '주차 미지정';
}

export function extractPrimaryWeekNumber(weekLabel: string): number | null {
  const match = weekLabel.match(/\d+/);
  if (!match) return null;
  const parsed = Number.parseInt(match[0], 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export function sortRecordingsForSession(
  recordings: Recording[],
  likeCounts: Record<string, number>,
  representativeDuration: number,
): RankedRecording[] {
  const sessionRefDuration = computeSessionReferenceDuration(
    recordings,
    representativeDuration,
  );

  const scored = recordings.map((recording) => {
    const likeCount = likeCounts[recording.id] ?? 0;
    const score = computeRecordingScore(recording, likeCount, sessionRefDuration);
    return {
      recording,
      likeCount,
      score,
      isBest: false,
      isOvertimeSuspected: isOvertimeRecording(recording.durationMin, sessionRefDuration),
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.recording.createdAt.localeCompare(a.recording.createdAt);
  });

  if (scored.length > 0) {
    scored[0].isBest = true;
  }

  return scored;
}
