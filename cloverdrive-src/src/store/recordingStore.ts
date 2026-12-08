import defaultSubjects from '../data/subjects.json';
import { SAMPLE_LIKES, SAMPLE_RECORDINGS } from '../data/sampleRecordings';
import type {
  ActivityLog,
  ActivityLogAction,
  AppSettings,
  DeviceInfo,
  Like,
  Recording,
  RecordingAddedBy,
  RecordingSource,
  RecordingTag,
  RevertResult,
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
  device: 'primer_rec_device',
} as const;

// ---------- 그룹 링크로 들어온 기기 ----------

export function getSavedDevice(): DeviceInfo | null {
  try {
    const raw = window.localStorage.getItem(KEYS.device);
    if (!raw) return null;
    const d = JSON.parse(raw) as DeviceInfo;
    if (d && d.key && d.groupId && d.username) return d;
    return null;
  } catch {
    return null;
  }
}

function saveDevice(d: DeviceInfo): void {
  try {
    window.localStorage.setItem(KEYS.device, JSON.stringify(d));
  } catch {
    // ignore
  }
}

export function clearSavedDevice(): void {
  try {
    window.localStorage.removeItem(KEYS.device);
  } catch {
    // ignore
  }
}

function isRpcMissing(error: { code?: string } | null): boolean {
  return Boolean(error && (error.code === 'PGRST202' || error.code === '42883'));
}

/** 그룹 링크로 처음 들어와 username을 정하면 기기 키를 받는다 */
export async function joinGroupAsync(
  groupId: string,
  groupName: string,
  username: string,
): Promise<{ ok: true; device: DeviceInfo } | { ok: false; error: string }> {
  const name = username.trim().slice(0, 20);
  if (!name) return { ok: false, error: '이름을 적어 주세요.' };
  if (!supabase) {
    const device: DeviceInfo = { key: createId('dev'), groupId, groupName, username: name };
    saveDevice(device);
    return { ok: true, device };
  }
  const { data, error } = await supabase.rpc('join_group', {
    p_group_id: groupId,
    p_username: name,
  });
  const row = ((data ?? []) as { device_key: string; group_id: string; group_name: string; username: string }[])[0];
  if (error || !row) {
    if (error?.message?.includes('GROUP_NOT_FOUND')) {
      return { ok: false, error: '없는 그룹 링크예요. 링크를 다시 확인해 주세요.' };
    }
    return { ok: false, error: '들어가지 못했어요. 잠시 후 다시 시도해 주세요.' };
  }
  const device: DeviceInfo = {
    key: row.device_key,
    groupId: row.group_id,
    groupName: row.group_name,
    username: row.username,
  };
  saveDevice(device);
  return { ok: true, device };
}

/** 저장된 기기 키가 서버에 아직 있는지 확인하고 최신 이름을 받는다. 서버에 없으면 지운다 */
export async function refreshDeviceAsync(): Promise<DeviceInfo | null> {
  const saved = getSavedDevice();
  if (!saved || !supabase) return saved;
  try {
    const { data, error } = await supabase.rpc('get_device', { p_device_key: saved.key });
    if (error) return saved; // 서버 오류면 그대로 둔다
    const row = ((data ?? []) as { group_id: string; group_name: string; username: string }[])[0];
    if (!row) {
      clearSavedDevice();
      return null;
    }
    const next: DeviceInfo = {
      key: saved.key,
      groupId: row.group_id,
      groupName: row.group_name,
      username: row.username,
    };
    saveDevice(next);
    return next;
  } catch {
    return saved;
  }
}

export async function setUsernameAsync(username: string): Promise<DeviceInfo | null> {
  const saved = getSavedDevice();
  const name = username.trim().slice(0, 20);
  if (!saved || !name) return null;
  if (supabase) {
    const { data, error } = await supabase.rpc('set_username', {
      p_device_key: saved.key,
      p_username: name,
    });
    if (error || data !== true) return null;
  }
  const next = { ...saved, username: name };
  saveDevice(next);
  return next;
}

/** 이 기기에서 볼 수 있는 녹음인지 (로컬 저장 모드용. 서버 모드에서는 서버가 거른다) */
function canSeeLocally(rec: Recording, device: DeviceInfo | null, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  // 예전 로컬 데이터(그룹 칸 없음)는 서버 이전 규칙과 같게: 오케 그룹, 민재 녹음은 모두에게
  const isGlobal = rec.isGlobal ?? ['서민재', '민재'].includes((rec.recorder ?? '').replace(/\s+/g, ''));
  if (isGlobal) return true;
  return Boolean(device && (rec.groupId ?? 'orche') === device.groupId);
}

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
  added_by?: string | null;
  group_id?: string | null;
  is_global?: boolean | null;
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
    addedBy: row.added_by === 'admin' ? 'admin' : 'user',
    groupId: row.group_id ?? null,
    isGlobal: row.is_global ?? false,
    createdAt: row.created_at,
  };
}

/** 새 칸(added_by 등)이 DB에 아직 없을 때 나는 오류인지 (마이그레이션 전) */
function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === 'PGRST204' || error.code === '42703') return true;
  const msg = error.message ?? '';
  return msg.includes('added_by') || msg.includes('submitter_key');
}

export interface AddOptions {
  /** 관리자 모드에서 올리는지. 로그에 '관리자'로 남고 나중에 골라 되돌릴 수 있다 */
  asAdmin?: boolean;
  /** 관리자 PIN (서버 함수가 확인) */
  adminPin?: string | null;
}

/** 관리자가 아니면 기기 그룹, 관리자면 고른 공개 범위. 'global'이면 모두에게 */
function resolveVisibility(
  input: { visibility?: string },
  opts: AddOptions,
  device: DeviceInfo | null,
): { groupId: string | null; isGlobal: boolean } {
  if (opts.asAdmin) {
    const vis = input.visibility;
    if (vis === 'global') return { groupId: device?.groupId ?? 'orche', isGlobal: true };
    if (vis) return { groupId: vis, isGlobal: false };
    return { groupId: device?.groupId ?? 'orche', isGlobal: false };
  }
  return { groupId: device?.groupId ?? null, isGlobal: false };
}

function toRpcRow(input: Omit<Recording, 'id' | 'createdAt'> & { visibility?: string }) {
  return {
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
    visibility: input.visibility ?? null,
  };
}

function toDbInsertRow(input: NewRecordingInput, opts: AddOptions) {
  return {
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
    added_by: (opts.asAdmin ? 'admin' : 'user') as RecordingAddedBy,
    submitter_key: getOrCreateVoterKey(),
  };
}

function withoutNewColumns<T extends { added_by?: unknown; submitter_key?: unknown }>(row: T) {
  const { added_by: _a, submitter_key: _b, ...rest } = row;
  return rest;
}

function weekLabelOf(rec: Recording): string {
  return rec.weekLabel || (rec.week ? `${rec.week}주차` : '1주차');
}

function snapshotOf(rec: Recording): Record<string, unknown> {
  return JSON.parse(JSON.stringify(rec)) as Record<string, unknown>;
}

export async function loadAllData(adminPin: string | null = null): Promise<StoreSnapshot> {
  if (!supabase) {
    const snap = loadLocalSnapshot();
    const device = getSavedDevice();
    const isAdmin = Boolean(adminPin) && adminPin === snap.settings.adminPin;
    return { ...snap, recordings: snap.recordings.filter((r) => canSeeLocally(r, device, isAdmin)) };
  }

  const voterKey = getOrCreateVoterKey();
  const device = getSavedDevice();

  const [subjRes, recRpcRes, likeRes, settingsRes] = await Promise.all([
    supabase.from('subjects').select('*').order('created_at', { ascending: true }),
    supabase.rpc('list_recordings', {
      p_device_key: device?.key ?? '',
      p_admin_pin: adminPin ?? '',
    }),
    supabase.from('likes').select('recording_id, voter_key, created_at'),
    supabase.rpc('get_public_settings'),
  ]);

  // 서버에 그룹 기능(migration_261208a.sql)이 아직 없으면 예전처럼 표에서 바로 읽는다
  const recRes = isRpcMissing(recRpcRes.error)
    ? await supabase.from('recordings').select('*').order('created_at', { ascending: false })
    : recRpcRes;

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
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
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
    beforeData: entry.beforeData ?? null,
    afterData: entry.afterData ?? null,
    revertedAt: null,
  };
  safeWriteJson(KEYS.logs, [next, ...existing].slice(0, 300));
}

function getLocalSubjectName(subjects: Subject[], subjectId: string): string {
  return subjects.find((s) => s.id === subjectId)?.name ?? subjectId;
}

function logLocalCreate(subjects: Subject[], created: Recording): void {
  const weekLbl = weekLabelOf(created);
  const isAdmin = created.addedBy === 'admin';
  appendLocalActivityLog({
    action: 'create',
    actor: isAdmin ? '관리자' : created.recorder || '익명',
    recordingId: created.id,
    subjectId: created.subject,
    weekLabel: weekLbl,
    summary: `${getLocalSubjectName(subjects, created.subject)} ${weekLbl} 녹음 등록 (녹음자 ${created.recorder || '익명'})${isAdmin ? ' 관리자가 등록' : ''}`,
    source: isAdmin ? 'admin' : created.source,
    afterData: snapshotOf(created),
  });
}

export type NewRecordingInput = Omit<Recording, 'id' | 'createdAt'> & { visibility?: string };

const NO_GROUP_ERROR = '그룹 링크로 들어온 기기에서만 올릴 수 있어요. 단톡방의 CloverDrive 링크로 다시 들어와 주세요.';

export async function addRecordingAsync(
  input: NewRecordingInput,
  opts: AddOptions = {},
): Promise<{ ok: true; recording: Recording } | { ok: false; error: string }> {
  const device = getSavedDevice();
  if (!device && !opts.asAdmin) {
    return { ok: false, error: NO_GROUP_ERROR };
  }
  if (!supabase) {
    const snap = loadLocalSnapshot();
    if (snap.recordings.some((r) => r.url === input.url)) {
      return { ok: false, error: '이미 등록된 클로바노트 링크예요.' };
    }
    const { visibility: _v, ...rest } = input;
    const created: Recording = {
      ...rest,
      ...resolveVisibility(input, opts, device),
      addedBy: opts.asAdmin ? 'admin' : 'user',
      id: createId('rec'),
      createdAt: new Date().toISOString(),
    };
    const saved = safeWriteJson(KEYS.recordings, [created, ...snap.recordings]);
    if (!saved) {
      return { ok: false, error: '브라우저 저장 공간에 기록을 저장하지 못했어요.' };
    }
    logLocalCreate(snap.subjects, created);
    return { ok: true, recording: created };
  }

  const rpc = await supabase.rpc('add_recordings', {
    p_device_key: device?.key ?? '',
    p_admin_pin: opts.adminPin ?? '',
    p_rows: [toRpcRow(input)],
  });
  let data: unknown = ((rpc.data ?? []) as unknown[])[0];
  let error = rpc.error;
  if (isRpcMissing(error)) {
    // 서버에 그룹 기능이 아직 없으면 예전처럼 표에 바로 넣는다
    const row = toDbInsertRow(input, opts);
    ({ data, error } = await supabase.from('recordings').insert(row).select('*').single());
    if (isMissingColumnError(error)) {
      ({ data, error } = await supabase
        .from('recordings')
        .insert(withoutNewColumns(row))
        .select('*')
        .single());
    }
  }

  if (error || !data) {
    if (error?.code === '23505') {
      return { ok: false, error: '이미 등록된 클로바노트 링크예요.' };
    }
    if (error?.message?.includes('NO_GROUP')) {
      clearSavedDevice();
      return { ok: false, error: NO_GROUP_ERROR };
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
      beforeData: snapshotOf(prev),
      afterData: snapshotOf(updated),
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
  inputs: NewRecordingInput[],
  opts: AddOptions = {},
): Promise<{ added: Recording[]; skippedCount: number }> {
  const device = getSavedDevice();
  if (!device && !opts.asAdmin) {
    throw new Error(NO_GROUP_ERROR);
  }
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
      const { visibility: _v, ...rest } = input;
      added.push({
        ...rest,
        ...resolveVisibility(input, opts, device),
        addedBy: opts.asAdmin ? 'admin' : 'user',
        id: createId('rec'),
        createdAt: new Date().toISOString(),
      });
    }

    if (added.length > 0) {
      safeWriteJson(KEYS.recordings, [...added, ...snap.recordings]);
      for (const rec of added) logLocalCreate(snap.subjects, rec);
    }
    return { added, skippedCount };
  }

  // 다른 그룹 녹음까지 포함해 이미 있는 링크를 서버에서 확인
  const urls = inputs.map((i) => i.url);
  let existingRes = await supabase.rpc('recording_url_exists', { p_urls: urls });
  const groupRpc = !isRpcMissing(existingRes.error);
  if (!groupRpc) {
    existingRes = await supabase.from('recordings').select('url');
  }
  const existingUrls = new Set(
    ((existingRes.data ?? []) as (string | { url: string; recording_url_exists?: string })[]).map((r) =>
      typeof r === 'string' ? r : r.recording_url_exists ?? r.url,
    ),
  );

  const fresh: NewRecordingInput[] = [];
  let skippedCount = 0;
  for (const input of inputs) {
    if (existingUrls.has(input.url)) {
      skippedCount += 1;
      continue;
    }
    existingUrls.add(input.url);
    fresh.push(input);
  }

  if (fresh.length === 0) {
    return { added: [], skippedCount };
  }

  if (groupRpc) {
    const { data, error } = await supabase.rpc('add_recordings', {
      p_device_key: device?.key ?? '',
      p_admin_pin: opts.adminPin ?? '',
      p_rows: fresh.map(toRpcRow),
    });
    if (error) throw error;
    return { added: ((data ?? []) as DbRecordingRow[]).map(mapDbRecording), skippedCount };
  }

  const toInsert = fresh.map((input) => toDbInsertRow(input, opts));
  let { data, error } = await supabase.from('recordings').insert(toInsert).select('*');
  if (isMissingColumnError(error)) {
    ({ data, error } = await supabase
      .from('recordings')
      .insert(toInsert.map(withoutNewColumns))
      .select('*'));
  }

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
        beforeData: snapshotOf(target),
        afterData: snapshotOf({ ...target, hidden }),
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
      beforeData: snapshotOf(prev),
      afterData: snapshotOf(updated),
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
  before_data?: Record<string, unknown> | null;
  after_data?: Record<string, unknown> | null;
  reverted_at?: string | null;
  recording_hidden?: boolean | null;
  recording_added_by?: string | null;
}

export async function adminListActivityLogsAsync(
  pin: string,
  limit = 100,
): Promise<ActivityLog[]> {
  if (!supabase) {
    const recs = safeReadJson<Recording[]>(KEYS.recordings, []);
    const byId = new Map(recs.map((r) => [r.id, r]));
    return safeReadJson<ActivityLog[]>(KEYS.logs, [])
      .slice(0, limit)
      .map((log) => {
        const rec = log.recordingId ? byId.get(log.recordingId) : undefined;
        return {
          ...log,
          recordingHidden: rec ? Boolean(rec.hidden) : null,
          recordingAddedBy: rec?.addedBy ?? null,
        };
      });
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
    beforeData: row.before_data ?? null,
    afterData: row.after_data ?? null,
    revertedAt: row.reverted_at ?? null,
    recordingHidden: row.recording_hidden ?? null,
    recordingAddedBy:
      row.recording_added_by === 'admin'
        ? 'admin'
        : row.recording_added_by === 'user'
          ? 'user'
          : null,
  }));
}

/** 관리자: 녹음 공개 범위 바꾸기 ('global' 또는 그룹 id) */
export async function adminSetVisibilityAsync(
  pin: string,
  recordingId: string,
  visibility: string,
): Promise<boolean> {
  if (!supabase) {
    const snap = loadLocalSnapshot();
    const list = snap.recordings.map((r) =>
      r.id !== recordingId
        ? r
        : visibility === 'global'
          ? { ...r, isGlobal: true }
          : { ...r, isGlobal: false, groupId: visibility },
    );
    return safeWriteJson(KEYS.recordings, list);
  }
  const { data, error } = await supabase.rpc('admin_set_recording_visibility', {
    p_pin: pin,
    p_recording_id: recordingId,
    p_visibility: visibility,
  });
  return !error && data === true;
}

const REVERTIBLE_ACTIONS: ActivityLogAction[] = ['create', 'admin_edit', 'refresh', 'hide', 'restore'];

export function canRevertLog(log: ActivityLog): boolean {
  if (log.revertedAt) return false;
  if (!log.recordingId) return false;
  if (!REVERTIBLE_ACTIONS.includes(log.action)) return false;
  if ((log.action === 'admin_edit' || log.action === 'refresh') && !log.beforeData) return false;
  return true;
}

/**
 * 로그 한 줄을 되돌린다.
 * 등록 → 그 녹음을 숨김(지우지 않음), 수정/갱신 → 바뀌기 전 내용으로, 숨김/복원 → 반대로.
 */
export async function adminRevertActivityAsync(pin: string, logId: string): Promise<RevertResult> {
  if (!supabase) {
    const snap = loadLocalSnapshot();
    if (pin.trim() !== snap.settings.adminPin) return 'UNAUTHORIZED';
    const logs = safeReadJson<ActivityLog[]>(KEYS.logs, []);
    const log = logs.find((l) => l.id === logId);
    if (!log) return 'LOG_NOT_FOUND';
    if (log.revertedAt) return 'ALREADY_REVERTED';
    if (log.action === 'revert') return 'NOT_REVERTIBLE';
    const idx = snap.recordings.findIndex((r) => r.id === log.recordingId);
    if (idx < 0) return 'RECORDING_GONE';
    const prev = snap.recordings[idx];
    let next: Recording;
    let what: string;
    if (log.action === 'create') {
      next = { ...prev, hidden: true };
      what = '등록 되돌림 (숨김)';
    } else if (log.action === 'admin_edit' || log.action === 'refresh') {
      if (!log.beforeData) return 'NO_SNAPSHOT';
      const b = log.beforeData as Partial<Recording>;
      next = {
        ...prev,
        subject: b.subject ?? prev.subject,
        week: b.week ?? null,
        weekLabel: b.weekLabel,
        lectureDate: b.lectureDate ?? prev.lectureDate,
        professor: b.professor,
        recorder: b.recorder ?? prev.recorder,
        durationMin: b.durationMin ?? null,
        tags: b.tags ?? [],
        note: b.note,
      };
      what = log.action === 'admin_edit' ? '수정 되돌림' : '갱신 되돌림';
    } else {
      next = { ...prev, hidden: log.action === 'restore' };
      what = log.action === 'hide' ? '숨김 되돌림 (다시 보이기)' : '복원 되돌림 (다시 숨김)';
    }
    const list = [...snap.recordings];
    list[idx] = next;
    if (!safeWriteJson(KEYS.recordings, list)) return 'ERROR';
    safeWriteJson(
      KEYS.logs,
      logs.map((l) => (l.id === logId ? { ...l, revertedAt: new Date().toISOString() } : l)),
    );
    const weekLbl = weekLabelOf(next);
    appendLocalActivityLog({
      action: 'revert',
      actor: '관리자',
      recordingId: next.id,
      subjectId: next.subject,
      weekLabel: weekLbl,
      summary: `${getLocalSubjectName(snap.subjects, next.subject)} ${weekLbl} ${what} (녹음자 ${next.recorder})`,
      source: 'admin',
      beforeData: snapshotOf(prev),
      afterData: snapshotOf(next),
    });
    return 'OK';
  }

  try {
    const { data, error } = await supabase.rpc('admin_revert_activity', {
      p_pin: pin,
      p_log_id: logId,
    });
    if (error) {
      // 함수가 없으면 마이그레이션(migration_261206b.sql)을 아직 안 돌린 것
      if (error.code === 'PGRST202' || error.code === '42883') return 'NEEDS_MIGRATION';
      return 'ERROR';
    }
    return (typeof data === 'string' ? data : 'ERROR') as RevertResult;
  } catch {
    return 'ERROR';
  }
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
