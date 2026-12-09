export type RecordingTag = 'full' | 'partial' | 'good-audio';

export type RecordingSource = 'web' | 'kakao';

export interface Recording {
  id: string;
  url: string;
  subject: string;
  week: number | null;
  weekLabel?: string;
  period?: number;
  lectureDate: string;
  professor?: string;
  recorder: string;
  durationMin: number | null;
  tags: RecordingTag[];
  note?: string;
  source: RecordingSource;
  hidden?: boolean;
  /** 'admin'이면 관리자 모드에서 올린 녹음 */
  addedBy?: RecordingAddedBy;
  /** 올린 그룹 (orche, beomsa) */
  groupId?: string | null;
  /** 모두에게 공개 (서민재 녹음) */
  isGlobal?: boolean;
  createdAt: string;
}

/** 그룹 링크로 들어온 이 기기 */
export interface DeviceInfo {
  key: string;
  groupId: string;
  groupName: string;
  username: string;
}

/** 관리자가 올릴 때 공개 범위: 'global' 또는 그룹 id */
export type RecordingVisibility = string;

export type RecordingAddedBy = 'user' | 'admin';

export interface Like {
  recordingId: string;
  voterKey: string;
  createdAt: string;
}

export type SubjectCategory = '전공필수' | '전공선택' | '교양';

export interface SubjectSlot {
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  start: string;
  end: string;
}

export interface Subject {
  id: string;
  name: string;
  category: SubjectCategory;
  aliases?: string[];
  slots: SubjectSlot[];
  typicalDurationMin: number;
}

export interface AppSettings {
  semesterStartDate: string;
  adminPin: string;
}

export type ThemeId = 'astryx-neutral' | 'primer-crimson';

export type ActivityLogAction =
  | 'create'
  | 'refresh'
  | 'admin_edit'
  | 'hide'
  | 'restore'
  | 'revert';

export interface ActivityLog {
  id: string;
  action: ActivityLogAction;
  actor: string;
  recordingId?: string | null;
  subjectId?: string | null;
  weekLabel?: string | null;
  summary: string;
  source: string;
  createdAt: string;
  /** 바뀌기 전 녹음 내용 (되돌리기용). 예전 로그에는 없음 */
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
  /** 이 로그를 되돌린 시각. 없으면 아직 안 되돌림 */
  revertedAt?: string | null;
  recordingHidden?: boolean | null;
  recordingAddedBy?: RecordingAddedBy | null;
}

export type RevertResult =
  | 'OK'
  | 'UNAUTHORIZED'
  | 'LOG_NOT_FOUND'
  | 'ALREADY_REVERTED'
  | 'RECORDING_GONE'
  | 'NO_SNAPSHOT'
  | 'NOT_REVERTIBLE'
  | 'NEEDS_MIGRATION'
  | 'ERROR';

export const TAG_LABELS: Record<RecordingTag, string> = {
  full: '전체 녹음',
  partial: '일부만',
  'good-audio': '음질 좋음',
};
