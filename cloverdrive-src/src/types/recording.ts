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
  createdAt: string;
}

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

export type ActivityLogAction = 'create' | 'refresh' | 'admin_edit' | 'hide' | 'restore';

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
}

export const TAG_LABELS: Record<RecordingTag, string> = {
  full: '전체 녹음',
  partial: '일부만',
  'good-audio': '음질 좋음',
};
