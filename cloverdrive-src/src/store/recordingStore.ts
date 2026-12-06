import defaultSubjects from '../data/subjects.json';
import { SAMPLE_LIKES, SAMPLE_RECORDINGS } from '../data/sampleRecordings';
import type {
  ActivityLog,
  ActivityLogAction,
  AppSettings,
  Like,
  Recording,
  RecordingSource,
  RecordingTag,
  Subject,
  SubjectCategory,
  SubjectSlot,
  ThemeId,
} from '../types/recording';
import { isCloudMode, supabase } from './supabaseClient';

export { isCloudMode };

const KEYS = {
  recordings: 'primer_rec_recordings',
  likes: 'primer_rec_likes',
  subjects: 'primer_rec_subjects',
  settings: 'primer_rec_settings',
  voterKey: 'primer_rec_voter_key',
  theme: 'primer_rec_theme',
  logs: 'primer_rec_logs',
  adminPin: 'primer_rec_admin_pin',
} as const;

export function getSavedAdminPin(): string | null {
  try {
    const val =
      window.localStorage.getItem(KEYS.adminPin) ??
      window.sessionStorage.getItem(KEYS.adminPin);
    if (val && val.trim()) {
      window.localStorage.setItem(KEYS.adminPin, val);
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveAdminPin(pin: string): void {
  try {
    window.localStorage.setItem(KEYS.adminPin, pin);
    window.sessionStorage.removeItem(KEYS.adminPin);
  } catch {
    // ignore
  }
}

export function clearSavedAdminPin(): void {
  try {
    window.localStorage.removeItem(KEYS.adminPin);
    window.sessionStorage.removeItem(KEYS.adminPin);
  } catch {
    // ignore
  }
}

const DEFAULT_SETTINGS: AppSettings = {
  semesterStartDate: '2026-09-01',
  adminPin: '0000',
};

export interface StoreSnapshot {
  subjects: Subject[];
  recordings: Recording[];
  likeCounts: Record<string, number>;
  likedIds: Set<string>;
  settings: AppSettings;
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function getOrCreateVoterKey(): string {
  try {
    const existing = window.localStorage.getItem(KEYS.voterKey);
    if (existing) return existing;
    const created = createId('voter');
    window.localStorage.setItem(KEYS.voterKey, created);
    return created;
  } catch {
    return 'voter-ephemeral';
  }
}

function ensureLocalInitialized(): void {
  try {
    if (!window.localStorage.getItem(KEYS.recordings)) {
      safeWriteJson(KEYS.recordings, SAMPLE_RECORDINGS);
    }
    if (!window.localStorage.getItem(KEYS.likes)) {
      safeWriteJson(KEYS.likes, SAMPLE_LIKES);
    }
    if (!window.localStorage.getItem(KEYS.subjects)) {
      safeWriteJson(KEYS.subjects, defaultSubjects as Subject[]);
    }
    if (!window.localStorage.getItem(KEYS.settings)) {
      safeWriteJson(KEYS.settings, DEFAULT_SETTINGS);
    }
  } catch {
    // Fallback to in-memory sample data when storage is unavailable
  }
}

function buildLikeMaps(likes: Like[], voterKey: string): {
  likeCounts: Record<string, number>;
  likedIds: Set<string>;
} {
  const likeCounts: Record<string, number> = {};
  const likedIds = new Set<string>();
  for (const like of likes) {
    likeCounts[like.recordingId] = (likeCounts[like.recordingId] ?? 0) + 1;
    if (like.voterKey === voterKey) {
      likedIds.add(like.recordingId);
    }
  }
  return { likeCounts, likedIds };
}

export function loadLocalSnapshot(): StoreSnapshot {
  ensureLocalInitialized();
  const voterKey = getOrCreateVoterKey();
  const subjects = safeReadJson<Subject[]>(KEYS.subjects, defaultSubjects as Subject[]);
  const recordings = safeReadJson<Recording[]>(KEYS.recordings, SAMPLE_RECORDINGS);
  const likes = safeReadJson<Like[]>(KEYS.likes, SAMPLE_LIKES);
  const settings = safeReadJson<AppSettings>(KEYS.settings, DEFAULT_SETTINGS);
  const { likeCounts, likedIds } = buildLikeMaps(likes, voterKey);

  return {
    subjects,
    recordings,
    likeCounts,
    likedIds,
    settings,
  };
}

interface DbSubjectRow {
  id: string;
  name: string;
  category: string;
  aliases: string[] | null;
  slots: SubjectSlot[] | null;
  typical_duration_min: number | null;
}

interface DbRecordingRow {
  id: string;
  url: string;
  subject: string;
  week: number | null;
  week_label: string | null;
  lecture_date: string;
  professor: string | null;
  recorder: string;
  duration_min: number | null;
  tags: string[] | null;
  note: string | null;
  source: string;
  hidden: boolean;
  created_at: string;
}

interface DbLikeRow {
  recording_id: string;
  voter_key: string;
  created_at: string;
}

function mapDbSubject(row: DbSubjectRow): Subject {
  const category: SubjectCategory =
    row.category === '전공선택' || row.category === '교양' ? row.category : '전공필수';
  return {
    id: row.id,
    name: row.name,
    category,
    aliases: row.aliases ?? [],
    slots: row.slots ?? [],
    typicalDurationMin: row.typical_duration_min ?? 150,
  };
}

function mapDbRecording(row: DbRecordingRow): Recording {
  const source: RecordingSource = row.source === 'kakao' ? 'kakao' : 'web';
  return {
    id: row.id,
    url: row.url,
    subject: row.subject,
    week: row.week,
    weekLabel: row.week_label ?? undefined,
    lectureDate: row.lecture_date,
    professor: row.professor ?? undefined,
    recorder: row.recorder,
    durationMin: row.duration_min,
    tags: (row.tags ?? []) as RecordingTag[],
    note: row.note ?? undefined,
    source,
    hidden: row.hidden,
    createdAt: row.created_at,
  };
}

export async function loadAllData(): Promise<StoreSnapshot> {
  if (!supabase) {
    return loadLocalSnapshot();
  }

  const voterKey = getOrCreateVoterKey();

  const [subjRes, recRes, likeRes, settingsRes] = await Promise.all([
    supabase.from('subjects').select('*').order('created_at', { ascending: true }),
    supabase.from('recordings').select('*').order('created_at', { ascending: false }),
    supabase.from('likes').select('recording_id, voter_key, created_at'),
    supabase.rpc('get_public_settings'),
  ]);

  if (subjRes.error) throw subjRes.error;
  if (recRes.error) throw recRes.error;
  if (likeRes.error) throw likeRes.error;

  const subjects = ((subjRes.data ?? []) as DbSubjectRow[]).map(mapDbSubject);
  const recordings = ((recRes.data ?? []) as DbRecordingRow[]).map(mapDbRecording);
  const likes: Like[] = ((likeRes.data ?? []) as DbLikeRow[]).map((l) => ({
    recordingId: l.recording_id,
    voterKey: l.voter_key,
    createdAt: l.created_at,
  }));

  const { likeCounts, likedIds } = buildLikeMaps(likes, voterKey);

  const settingsRows = (settingsRes.data ?? []) as { semester_start_date?: string }[];
  const semesterStartDate =
    settingsRows[0]?.semester_start_date ?? DEFAULT_SETTINGS.semesterStartDate;

  return {
    subjects: subjects.length > 0 ? subjects : (defaultSubjects as Subject[]),
    recordings,
    likeCounts,
    likedIds,
    settings: {
      semesterStartDate,
      adminPin: '',
    },
  };
}

function appendLocalActivityLog(entry: {
  action: ActivityLogAction;
  actor: string;
  recordingId?: string | null;
  subjectId?: string | null;
  weekLabel?: string | null;
  summary: string;
  source: string;
}): void {
  const existing = safeReadJson<ActivityLog[]>(KEYS.logs, []);
  const next: ActivityLog = {
    id: createId('log'),
    action: entry.action,
    actor: entry.actor || '익명',
    recordingId: entry.recordingId ?? null,
    subjectId: entry.subjectId ?? null,
    weekLabel: entry.weekLabel ?? null,
    summary: entry.summary,
    source: entry.source,
    createdAt: new Date().toISOString(),
  };
  safeWriteJson(KEYS.logs, [next, ...existing].slice(0, 300));
}

function getLocalSubjectName(subjects: Subject[], subjectId: string): string {
  return subjects.find((s) => s.id === subjectId)?.name ?? subjectId;
}

export async function addRecordingAsync(
  input: Omit<Recording, 'id' | 'createdAt'>,
): Promise<{ ok: true; recording: Recording } | { ok: false; error: string }> {
  if (!supabase) {
    const snap = loadLocalSnapshot();
    if (snap.recordings.some((r) => r.url === input.url)) {
      return { ok: false, error: '이미 등록된 클로바노트 링크예요.' };
    }
    const created: Recording = {
      ...input,
      id: createId('rec'),
      createdAt: new Date().toISOString(),
    };
    const saved = safeWriteJson(KEYS.recordings, [created, ...snap.recordings]);
    if (!saved) {
      return { ok: false, error: '브라우저 저장 공간에 기록을 저장하지 못했어요.' };
    }
    const weekLbl = created.weekLabel || (created.week ? `${created.week}주차` : '1주차');
    appendLocalActivityLog({
      action: 'create',
      actor: created.recorder || '익명',
      recordingId: created.id,
      subjectId: created.subject,
      weekLabel: weekLbl,
      summary: `${getLocalSubjectName(snap.subjects, created.subject)} ${weekLbl} 녹음 등록 (녹음자 ${created.recorder || '익명'})`,
      source: created.source,
    });
    return { ok: true, recording: created };
  }

  const { data, error } = await supabase
    .from('recordings')
    .insert({
      url: input.url,
      subject: input.subject,
      week: input.week,
      week_label: input.weekLabel ?? null,
      lecture_date: input.lectureDate,
      professor: input.professor ?? null,
      recorder: input.recorder || '익명',
      duration_min: input.durationMin,
      tags: input.tags,
      note: input.note ?? null,
      source: input.source,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: '이미 등록된 클로바노트 링크예요.' };
    }
    return { ok: false, error: '서버에 저장하지 못했어요. 잠시 후 다시 시도해 주세요.' };
  }

  return { ok: true, recording: mapDbRecording(data as DbRecordingRow) };
}

export async function updateRecordingMetadataAsync(
  input: Omit<Recording, 'id' | 'createdAt'>,
): Promise<{ ok: true; recording: Recording } | { ok: false; error: string }> {
  if (!supabase) {
    const snap = loadLocalSnapshot();
    const targetIndex = snap.recordings.findIndex((r) => r.url === input.url);
    if (targetIndex < 0) {
      return { ok: false, error: '기존에 등록된 링크를 찾지 못했어요.' };
    }
    const prev = snap.recordings[targetIndex];
    const updated: Recording = {
      ...prev,
      subject: input.subject || prev.subject,
      week: input.week ?? prev.week,
      weekLabel: input.weekLabel?.trim() || prev.weekLabel,
      lectureDate: input.lectureDate || prev.lectureDate,
      professor: input.professor?.trim() || prev.professor,
      recorder: input.recorder.trim() || prev.recorder,
      durationMin: input.durationMin ?? prev.durationMin,
      tags: input.tags.length > 0 ? input.tags : prev.tags,
      note: input.note?.trim() || prev.note,
    };
    const nextList = [...snap.recordings];
    nextList[targetIndex] = updated;
    const saved = safeWriteJson(KEYS.recordings, nextList);
    if (!saved) {
      return { ok: false, error: '브라우저 저장 공간에 갱신된 정보를 저장하지 못했어요.' };
    }
    const weekLbl = updated.weekLabel || (updated.week ? `${updated.week}주차` : '1주차');
    appendLocalActivityLog({
      action: 'refresh',
      actor: updated.recorder || '익명',
      recordingId: updated.id,
      subjectId: updated.subject,
      weekLabel: weekLbl,
      summary: `${getLocalSubjectName(snap.subjects, updated.subject)} ${weekLbl} 정보 갱신 (녹음자 ${updated.recorder || '익명'})`,
      source: 'bookmarklet',
    });
    return { ok: true, recording: updated };
  }

  const { data, error } = await supabase.rpc('refresh_recording_metadata', {
    p_url: input.url,
    p_subject: input.subject,
    p_week: input.week,
    p_week_label: input.weekLabel ?? '',
    p_lecture_date: input.lectureDate,
    p_professor: input.professor ?? '',
    p_recorder: input.recorder ?? '',
    p_duration_min: input.durationMin,
    p_tags: input.tags,
    p_note: input.note ?? '',
  });

  if (error || !data) {
    return { ok: false, error: '기존 녹음 정보를 갱신하지 못했어요. 잠시 후 다시 시도해 주세요.' };
  }

  return { ok: true, recording: mapDbRecording(data as DbRecordingRow) };
}

export async function addRecordingsBatchAsync(
  inputs: Omit<Recording, 'id' | 'createdAt'>[],
): Promise<{ added: Recording[]; skippedCount: number }> {
  if (!supabase) {
    const snap = loadLocalSnapshot();
    const existingUrls = new Set(snap.recordings.map((r) => r.url));
    const added: Recording[] = [];
    let skippedCount = 0;

    for (const input of inputs) {
      if (existingUrls.has(input.url)) {
        skippedCount += 1;
        continue;
      }
      existingUrls.add(input.url);
      added.push({
        ...input,
        id: createId('rec'),
        createdAt: new Date().toISOString(),
      });
    }

    if (added.length > 0) {
      safeWriteJson(KEYS.recordings, [...added, ...snap.recordings]);
    }
    return { added, skippedCount };
  }

  const existingRes = await supabase.from('recordings').select('url');
  const existingUrls = new Set(
    ((existingRes.data ?? []) as { url: string }[]).map((r) => r.url),
  );

  const toInsert = [];
  let skippedCount = 0;
  for (const input of inputs) {
    if (existingUrls.has(input.url)) {
      skippedCount += 1;
      continue;
    }
    existingUrls.add(input.url);
    toInsert.push({
      url: input.url,
      subject: input.subject,
      week: input.week,
      week_label: input.weekLabel ?? null,
      lecture_date: input.lectureDate,
      professor: input.professor ?? null,
      recorder: input.recorder || '익명',
      duration_min: input.durationMin,
      tags: input.tags,
      note: input.note ?? null,
      source: input.source,
    });
  }

  if (toInsert.length === 0) {
    return { added: [], skippedCount };
  }

  const { data, error } = await supabase
    .from('recordings')
    .insert(toInsert)
    .select('*');

  if (error) {
    throw error;
  }

  const added = ((data ?? []) as DbRecordingRow[]).map(mapDbRecording);
  return { added, skippedCount };
}

export async function toggleLikeAsync(
  recordingId: string,
  currentlyLiked: boolean,
): Promise<void> {
  const voterKey = getOrCreateVoterKey();

  if (!supabase) {
    ensureLocalInitialized();
    const likes = safeReadJson<Like[]>(KEYS.likes, SAMPLE_LIKES);
    const existingIndex = likes.findIndex(
      (l) => l.recordingId === recordingId && l.voterKey === voterKey,
    );
    let nextLikes: Like[];
    if (existingIndex >= 0) {
      nextLikes = likes.filter((_, idx) => idx !== existingIndex);
    } else {
      nextLikes = [
        ...likes,
        {
          recordingId,
          voterKey,
          createdAt: new Date().toISOString(),
        },
      ];
    }
    safeWriteJson(KEYS.likes, nextLikes);
    return;
  }

  if (currentlyLiked) {
    const { error } = await supabase
      .from('likes')
      .delete()
      .eq('recording_id', recordingId)
      .eq('voter_key', voterKey);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('likes')
      .insert({ recording_id: recordingId, voter_key: voterKey });
    if (error && error.code !== '23505') throw error;
  }
}

export async function verifyAdminPinAsync(pin: string): Promise<boolean> {
  if (!supabase) {
    const snap = loadLocalSnapshot();
    return pin.trim() === snap.settings.adminPin;
  }
  const { data, error } = await supabase.rpc('verify_admin_pin', { p_pin: pin.trim() });
  if (error) return false;
  return Boolean(data);
}

export async function checkSavedAdminPinAsync(pin: string): Promise<'valid' | 'invalid' | 'error'> {
  if (!supabase) {
    return pin.trim() === loadLocalSnapshot().settings.adminPin ? 'valid' : 'invalid';
  }
  try {
    const { data, error } = await supabase.rpc('verify_admin_pin', { p_pin: pin.trim() });
    if (error) return 'error';
    return data === true ? 'valid' : 'invalid';
  } catch {
    return 'error';
  }
}

export async function setRecordingHiddenAsync(
  pin: string,
  recordingId: string,
  hidden: boolean,
): Promise<boolean> {
  if (!supabase) {
    const snap = loadLocalSnapshot();
    const target = snap.recordings.find((item) => item.id === recordingId);
    const updated = snap.recordings.map((item) =>
      item.id === recordingId ? { ...item, hidden } : item,
    );
    safeWriteJson(KEYS.recordings, updated);
    if (target) {
      const weekLbl = target.weekLabel || (target.week ? `${target.week}주차` : '1주차');
      appendLocalActivityLog({
        action: hidden ? 'hide' : 'restore',
        actor: '관리자',
        recordingId: target.id,
        subjectId: target.subject,
        weekLabel: weekLbl,
        summary: `${getLocalSubjectName(snap.subjects, target.subject)} ${weekLbl} 녹음 ${hidden ? '숨김 처리' : '복원'} (녹음자 ${target.recorder})`,
        source: 'admin',
      });
    }
    return true;
  }

  const { data, error } = await supabase.rpc('admin_set_recording_hidden', {
    p_pin: pin,
    p_recording_id: recordingId,
    p_hidden: hidden,
  });
  if (error) return false;
  return Boolean(data);
}

export interface AdminRecordingPatch {
  subject: string;
  week: number | null;
  weekLabel: string;
  lectureDate: string;
  professor?: string;
  recorder: string;
  durationMin: number | null;
  tags: RecordingTag[];
  note?: string;
}

export async function adminUpdateRecordingAsync(
  pin: string,
  recordingId: string,
  patch: AdminRecordingPatch,
): Promise<{ ok: true; recording: Recording } | { ok: false; error: string }> {
  if (!supabase) {
    const snap = loadLocalSnapshot();
    if (pin.trim() !== snap.settings.adminPin) {
      return { ok: false, error: '관리자 권한을 확인해 주세요.' };
    }
    const idx = snap.recordings.findIndex((r) => r.id === recordingId);
    if (idx < 0) {
      return { ok: false, error: '수정할 녹음을 찾지 못했어요.' };
    }
    const prev = snap.recordings[idx];
    const updated: Recording = {
      ...prev,
      subject: patch.subject,
      week: patch.week,
      weekLabel: patch.weekLabel.trim() || undefined,
      lectureDate: patch.lectureDate,
      professor: patch.professor?.trim() || undefined,
      recorder: patch.recorder.trim() || '익명',
      durationMin: patch.durationMin,
      tags: patch.tags,
      note: patch.note?.trim() || undefined,
    };
    const nextList = [...snap.recordings];
    nextList[idx] = updated;
    safeWriteJson(KEYS.recordings, nextList);
    const weekLbl = updated.weekLabel || (updated.week ? `${updated.week}주차` : '1주차');
    appendLocalActivityLog({
      action: 'admin_edit',
      actor: '관리자',
      recordingId: updated.id,
      subjectId: updated.subject,
      weekLabel: weekLbl,
      summary: `${getLocalSubjectName(snap.subjects, updated.subject)} ${weekLbl} 정보 수정 (녹음자 ${updated.recorder})`,
      source: 'admin',
    });
    return { ok: true, recording: updated };
  }

  const { data, error } = await supabase.rpc('admin_update_recording', {
    p_pin: pin,
    p_recording_id: recordingId,
    p_subject: patch.subject,
    p_week: patch.week,
    p_week_label: patch.weekLabel,
    p_lecture_date: patch.lectureDate,
    p_professor: patch.professor ?? '',
    p_recorder: patch.recorder || '익명',
    p_duration_min: patch.durationMin,
    p_tags: patch.tags,
    p_note: patch.note ?? '',
  });

  if (error || !data) {
    return { ok: false, error: '녹음 정보를 수정하지 못했어요. 관리자 비밀번호를 확인해 주세요.' };
  }

  return { ok: true, recording: mapDbRecording(data as DbRecordingRow) };
}

interface DbActivityLogRow {
  id: string;
  action: string;
  actor: string;
  recording_id: string | null;
  subject_id: string | null;
  week_label: string | null;
  summary: string;
  source: string;
  created_at: string;
}

export async function adminListActivityLogsAsync(
  pin: string,
  limit = 100,
): Promise<ActivityLog[]> {
  if (!supabase) {
    return safeReadJson<ActivityLog[]>(KEYS.logs, []).slice(0, limit);
  }

  const { data, error } = await supabase.rpc('admin_list_activity_logs', {
    p_pin: pin,
    p_limit: limit,
  });

  if (error || !data) return [];

  return (data as DbActivityLogRow[]).map((row) => ({
    id: row.id,
    action: (row.action as ActivityLogAction) || 'create',
    actor: row.actor,
    recordingId: row.recording_id,
    subjectId: row.subject_id,
    weekLabel: row.week_label,
    summary: row.summary,
    source: row.source,
    createdAt: row.created_at,
  }));
}

export async function addSubjectAsync(
  pin: string,
  subject: Omit<Subject, 'id'>,
): Promise<boolean> {
  const id = `subj-${Date.now().toString(36)}`;
  if (!supabase) {
    const snap = loadLocalSnapshot();
    safeWriteJson(KEYS.subjects, [...snap.subjects, { ...subject, id }]);
    return true;
  }

  const { data, error } = await supabase.rpc('admin_add_subject', {
    p_pin: pin,
    p_id: id,
    p_name: subject.name,
    p_category: subject.category,
    p_aliases: subject.aliases ?? [],
    p_slots: subject.slots,
    p_typical_duration: subject.typicalDurationMin,
  });
  if (error) return false;
  return Boolean(data);
}

export async function updateSettingsAsync(
  pin: string,
  partial: { semesterStartDate?: string; newPin?: string },
): Promise<boolean> {
  if (!supabase) {
    const snap = loadLocalSnapshot();
    const next: AppSettings = {
      semesterStartDate: partial.semesterStartDate || snap.settings.semesterStartDate,
      adminPin: partial.newPin || snap.settings.adminPin,
    };
    safeWriteJson(KEYS.settings, next);
    return true;
  }

  const { data, error } = await supabase.rpc('admin_update_settings', {
    p_pin: pin,
    p_semester_start_date: partial.semesterStartDate ?? '',
    p_new_pin: partial.newPin ?? '',
  });
  if (error) return false;
  return Boolean(data);
}

export function resetLocalDemoData(): void {
  safeWriteJson(KEYS.recordings, SAMPLE_RECORDINGS);
  safeWriteJson(KEYS.likes, SAMPLE_LIKES);
  safeWriteJson(KEYS.subjects, defaultSubjects as Subject[]);
  safeWriteJson(KEYS.settings, DEFAULT_SETTINGS);
}

export function getSavedTheme(): ThemeId {
  try {
    const val = window.localStorage.getItem(KEYS.theme);
    if (val === 'primer-crimson' || val === 'astryx-neutral') return val;
  } catch {
    // ignore
  }
  return 'primer-crimson';
}

export function saveTheme(theme: ThemeId): void {
  try {
    window.localStorage.setItem(KEYS.theme, theme);
  } catch {
    // ignore
  }
}

export function subscribeStorageSync(onSync: () => void): () => void {
  const handler = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith('primer_rec_')) {
      onSync();
    }
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}
