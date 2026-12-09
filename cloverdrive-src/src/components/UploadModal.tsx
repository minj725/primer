import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Dialog } from '@astryxdesign/core/Dialog';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import {
  TAG_LABELS,
  type DeviceInfo,
  type Recording,
  type RecordingTag,
  type Subject,
} from '../types/recording';
import type { AdminRecordingPatch, NewRecordingInput } from '../store/recordingStore';
import { GROUPS } from '../config/app';
import { normalizeRecorderName } from '../utils/duplicates';

/** 관리자가 올릴 때 공개 범위. auto = 서민재 녹음이면 모두에게, 아니면 그룹에만 */
type VisibilityChoice = 'auto' | 'global' | string;

function isMinjae(name: string): boolean {
  const n = normalizeRecorderName(name);
  return n === '서민재' || n === '민재';
}

function resolveChoice(choice: VisibilityChoice, recorder: string, device: DeviceInfo | null): string {
  if (choice !== 'auto') return choice;
  return isMinjae(recorder) ? 'global' : (device?.groupId ?? 'orche');
}

function visibilityLabel(vis: string): string {
  return vis === 'global' ? '모두에게 공개' : `${GROUPS[vis] ?? vis} 그룹에만`;
}

function VisibilitySelect({
  id,
  value,
  onChange,
}: {
  id: string;
  value: VisibilityChoice;
  onChange: (v: VisibilityChoice) => void;
}) {
  return (
    <div className="rec-field">
      <label className="rec-field-label" htmlFor={id}>
        공개 범위 (관리자)
      </label>
      <select id={id} className="rec-native-select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="global">모두에게 공개 (링크 없이 온 사람과 모든 그룹)</option>
        {Object.entries(GROUPS).map(([gid, name]) => (
          <option key={gid} value={gid}>
            {name} 그룹에만
          </option>
        ))}
        <option value="auto">자동 (서민재 녹음은 모두에게, 나머지는 그룹에만)</option>
      </select>
    </div>
  );
}
import {
  buildBookmarkletCode,
  type BookmarkletImportData,
} from '../utils/bookmarklet';
import {
  computeWeekFromDate,
  parseClovaSharePaste,
  parseKakaoFile,
  SAMPLE_KAKAO_TXT,
  type ParsedKakaoCandidate,
} from '../utils/kakaoParser';
import { extractPrimaryWeekNumber } from '../utils/ranking';
import {
  findSameLectureRecordings,
  formatKstShort,
  type SameLectureMatch,
} from '../utils/duplicates';

function describeExisting(rec: Recording): string {
  const who = rec.addedBy === 'admin' ? `${rec.recorder} (관리자가 등록)` : rec.recorder;
  const dur = rec.durationMin ? ` ${rec.durationMin}분` : '';
  return `${who}${dur}, ${formatKstShort(rec.createdAt)} 등록`;
}

function SameLectureList({ matches }: { matches: SameLectureMatch[] }) {
  return (
    <VStack gap={1}>
      {matches.slice(0, 5).map(({ recording, sameRecorder }) => (
        <Text key={recording.id} type="supporting" size="sm">
          {sameRecorder ? '같은 녹음자 ' : ''}
          {describeExisting(recording)}
        </Text>
      ))}
      {matches.length > 5 && (
        <Text type="supporting" size="sm">
          외 {matches.length - 5}개
        </Text>
      )}
    </VStack>
  );
}

interface UploadModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  subjects: Subject[];
  defaultSubjectId: string;
  semesterStartDate: string;
  existingRecordings: Recording[];
  incomingBookmarklet: BookmarkletImportData | null;
  onConsumeBookmarklet: () => void;
  adminPin: string | null;
  device: DeviceInfo | null;
  onAddSingle: (
    input: NewRecordingInput,
  ) => Promise<{ ok: true; recording: Recording } | { ok: false; error: string }>;
  onUpdateExisting: (
    input: Omit<Recording, 'id' | 'createdAt'>,
  ) => Promise<{ ok: true; recording: Recording } | { ok: false; error: string }>;
  onAdminUpdateExisting: (
    recordingId: string,
    patch: AdminRecordingPatch,
  ) => Promise<{ ok: true; recording: Recording } | { ok: false; error: string }>;
  onAddBatch: (
    inputs: NewRecordingInput[],
  ) => Promise<{ added: Recording[]; skippedCount: number }>;
}

function BookmarkletInstallBox() {
  const anchorRef = useRef<HTMLAnchorElement | null>(null);
  const [clickedHint, setClickedHint] = useState(false);

  const bookmarkletCode = useMemo(() => {
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    return buildBookmarkletCode(baseUrl);
  }, []);

  useEffect(() => {
    if (anchorRef.current) {
      anchorRef.current.setAttribute('href', bookmarkletCode);
    }
  }, [bookmarkletCode]);

  return (
    <div className="rec-candidate-card" style={{ width: '100%' }}>
      <Text type="label" size="sm" weight="semibold">
        제목이 없거나 녹음 길이를 자동으로 가져오려면
      </Text>
      <Text type="supporting" size="sm">
        1 아래 버튼을 브라우저 북마크(즐겨찾기) 바로 끌어다 놓기
      </Text>
      <Text type="supporting" size="sm">
        2 클로바노트 공유 링크 화면에서 북마크 클릭하기
      </Text>
      <Text type="supporting" size="sm">
        3 제목 녹음 날짜 녹음 길이가 이 창에 자동 입력됨
      </Text>
      <HStack gap={2} align="center" wrap="wrap">
        <a
          ref={anchorRef}
          className="rec-pill"
          style={{
            background: 'var(--rec-accent)',
            borderColor: 'var(--rec-accent)',
            color: 'var(--rec-on-accent)',
            fontWeight: 700,
            textDecoration: 'none',
            cursor: 'grab',
          }}
          draggable
          onClick={(e) => {
            e.preventDefault();
            setClickedHint(true);
          }}
        >
          CloverDrive로 보내기
        </a>
        {clickedHint && (
          <Text type="supporting" size="sm">
            클릭하지 말고 브라우저 즐겨찾기 바로 끌어다 놓아 주세요
          </Text>
        )}
      </HStack>
    </div>
  );
}

const ALL_TAGS: RecordingTag[] = ['full', 'partial', 'good-audio'];

function getTodayKst(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
}

export function UploadModal({
  isOpen,
  onOpenChange,
  subjects,
  defaultSubjectId,
  semesterStartDate,
  existingRecordings,
  incomingBookmarklet,
  onConsumeBookmarklet,
  adminPin,
  device,
  onAddSingle,
  onUpdateExisting,
  onAdminUpdateExisting,
  onAddBatch,
}: UploadModalProps) {
  const [view, setView] = useState<'main' | 'confirm' | 'kakao' | 'bookmarklet'>('main');

  // Direct registration state
  const [pasteText, setPasteText] = useState('');
  const [detectedUrl, setDetectedUrl] = useState<string | null>(null);
  const [subjectId, setSubjectId] = useState(defaultSubjectId || subjects[0]?.id || '');
  const [lectureDate, setLectureDate] = useState(() => getTodayKst());
  const [weekLabel, setWeekLabel] = useState(() => {
    const w = computeWeekFromDate(getTodayKst(), semesterStartDate);
    return w ? `${w}주차` : '1주차';
  });
  const [professor, setProfessor] = useState('');
  const [recorder, setRecorder] = useState('');
  const [durationStr, setDurationStr] = useState('');
  const [note, setNote] = useState('');
  const [tags, setTags] = useState<RecordingTag[]>([]);
  const [showDetails, setShowDetails] = useState(false);
  const [bookmarkletLoaded, setBookmarkletLoaded] = useState(false);
  const [manualEditedForUrl, setManualEditedForUrl] = useState<string | null>(null);
  const [directError, setDirectError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sameLectureAck, setSameLectureAck] = useState(false);
  const [visibility, setVisibility] = useState<VisibilityChoice>('global');
  const [kakaoVisibility, setKakaoVisibility] = useState<VisibilityChoice>('global');
  const mergedForIdRef = useRef<string | null>(null);

  // Kakao CSV/TXT import state
  const [candidates, setCandidates] = useState<ParsedKakaoCandidate[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [kakaoFileName, setKakaoFileName] = useState('');
  const [kakaoError, setKakaoError] = useState('');

  useEffect(() => {
    if (!isOpen || incomingBookmarklet || pasteText.trim()) return;
    const today = getTodayKst();
    const w = computeWeekFromDate(today, semesterStartDate);
    setSubjectId(defaultSubjectId || subjects[0]?.id || '');
    setLectureDate(today);
    setWeekLabel(w ? `${w}주차` : '1주차');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // 그룹 링크로 들어온 기기면 녹음자 칸에 내 이름을 미리 채운다 (관리자는 다른 사람 녹음을 올릴 때가 많아 비워 둔다)
  useEffect(() => {
    if (isOpen && device && !adminPin && !recorder.trim()) setRecorder(device.username);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, device?.username, adminPin]);

  useEffect(() => {
    if (!incomingBookmarklet) return;
    setView('main');
    setDirectError('');
    setPasteText(`${incomingBookmarklet.rawTitle}\n${incomingBookmarklet.url}`);
    setDetectedUrl(incomingBookmarklet.url);
    setSubjectId(incomingBookmarklet.subjectId);
    setLectureDate(incomingBookmarklet.lectureDate);
    setWeekLabel(incomingBookmarklet.weekLabel);
    setProfessor(incomingBookmarklet.professor);
    setDurationStr(incomingBookmarklet.durationMin ? String(incomingBookmarklet.durationMin) : '');
    setNote(incomingBookmarklet.note);
    setManualEditedForUrl(incomingBookmarklet.url);
    setBookmarkletLoaded(true);
    onConsumeBookmarklet();
  }, [incomingBookmarklet, onConsumeBookmarklet]);

  const existingUrls = useMemo(
    () => new Set(existingRecordings.map((r) => r.url)),
    [existingRecordings],
  );

  const existingMatch = useMemo(
    () => (detectedUrl ? existingRecordings.find((r) => r.url === detectedUrl) ?? null : null),
    [detectedUrl, existingRecordings],
  );

  const isDirectDuplicate = Boolean(existingMatch);
  const isBookmarkletUpdate = Boolean(bookmarkletLoaded && existingMatch);
  const isUpdateMode = Boolean(existingMatch && (bookmarkletLoaded || adminPin));
  const isPersonalWorkspaceUrl = Boolean(detectedUrl && detectedUrl.includes('/w/'));

  // 링크 주소가 달라도 같은 수업에 이미 올라온 녹음 (중복 추가 방지)
  const sameLectureMatches = useMemo(
    () =>
      detectedUrl && !isUpdateMode
        ? findSameLectureRecordings(existingRecordings, {
            url: detectedUrl,
            subject: subjectId,
            lectureDate,
            recorder,
          })
        : [],
    [detectedUrl, isUpdateMode, existingRecordings, subjectId, lectureDate, recorder],
  );
  const hasSameRecorderMatch = sameLectureMatches.some((m) => m.sameRecorder);
  // 관리자는 같은 수업 녹음이 하나라도 있으면, 일반 사용자는 같은 녹음자 녹음이 있으면 확인을 받는다
  const needsSameLectureAck =
    sameLectureMatches.length > 0 && (Boolean(adminPin) || hasSameRecorderMatch);

  useEffect(() => {
    setSameLectureAck(false);
  }, [detectedUrl, subjectId, lectureDate]);

  useEffect(() => {
    if (!isUpdateMode || !existingMatch) return;
    if (mergedForIdRef.current === existingMatch.id) return;
    mergedForIdRef.current = existingMatch.id;

    if (!recorder.trim() && existingMatch.recorder) {
      setRecorder(existingMatch.recorder);
    }
    if (tags.length === 0 && existingMatch.tags.length > 0) {
      setTags(existingMatch.tags);
    }
    if (!professor.trim() && existingMatch.professor) {
      setProfessor(existingMatch.professor);
    }
    if (existingMatch.note?.trim()) {
      setNote(existingMatch.note);
    }
    if (!durationStr.trim() && existingMatch.durationMin) {
      setDurationStr(String(existingMatch.durationMin));
    }
    if (!bookmarkletLoaded && adminPin) {
      setShowDetails(true);
    }
  }, [
    isUpdateMode,
    existingMatch,
    bookmarkletLoaded,
    adminPin,
    recorder,
    tags,
    professor,
    note,
    durationStr,
  ]);

  const missingFields = useMemo(() => {
    const missing: string[] = [];
    if (!recorder.trim()) missing.push('녹음자 이름');
    if (!professor.trim()) missing.push('교수님 성함');
    if (!durationStr.trim()) missing.push('녹음 길이');
    if (!note.trim()) missing.push('한 줄 메모');
    return missing;
  }, [recorder, professor, durationStr, note]);

  const resetDirectForm = () => {
    const today = getTodayKst();
    const w = computeWeekFromDate(today, semesterStartDate);
    setView('main');
    setPasteText('');
    setDetectedUrl(null);
    setSubjectId(defaultSubjectId || subjects[0]?.id || '');
    setLectureDate(today);
    setWeekLabel(w ? `${w}주차` : '1주차');
    setProfessor('');
    setRecorder('');
    setDurationStr('');
    setNote('');
    setTags([]);
    setShowDetails(false);
    setBookmarkletLoaded(false);
    setManualEditedForUrl(null);
    setDirectError('');
    setSameLectureAck(false);
    mergedForIdRef.current = null;
  };

  const handleClose = (open: boolean) => {
    if (!open) {
      setView('main');
      setDirectError('');
      setKakaoError('');
      // 취소하면 카톡 파일에서 고른 내용도 비운다. 다시 열면 빈 상태
      setCandidates([]);
      setSelectedIds(new Set());
      setKakaoFileName('');
    }
    onOpenChange(open);
  };

  const handlePasteChange = (nextText: string) => {
    setPasteText(nextText);
    setDirectError('');

    const parsed = parseClovaSharePaste(nextText, subjects, semesterStartDate);
    if (!parsed) {
      setDetectedUrl(null);
      setManualEditedForUrl(null);
      return;
    }

    const urlChanged = parsed.url !== detectedUrl;
    setDetectedUrl(parsed.url);

    if (urlChanged || manualEditedForUrl !== parsed.url) {
      if (urlChanged) {
        setManualEditedForUrl(null);
        mergedForIdRef.current = null;
        setBookmarkletLoaded(false);
      }
      setSubjectId(parsed.subjectId);
      setLectureDate(parsed.lectureDate);
      setWeekLabel(parsed.weekLabel);
      setProfessor(parsed.professor);
      setDurationStr(parsed.durationMin ? String(parsed.durationMin) : '');
      setNote(parsed.note);
    }
  };

  const markManualEdit = () => {
    if (detectedUrl) setManualEditedForUrl(detectedUrl);
  };

  const toggleDirectTag = (tag: RecordingTag) => {
    setTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (tag === 'full') return [...prev.filter((t) => t !== 'partial'), 'full'];
      if (tag === 'partial') return [...prev.filter((t) => t !== 'full'), 'partial'];
      return [...prev, tag];
    });
  };

  const handleDateChange = (nextDate: string) => {
    markManualEdit();
    setLectureDate(nextDate);
    const calc = computeWeekFromDate(nextDate, semesterStartDate);
    if (calc) setWeekLabel(`${calc}주차`);
  };

  const handleStartDirectConfirm = () => {
    setDirectError('');
    if (!detectedUrl) {
      setDirectError('클로바노트 공유 문구나 clovanote.naver.com 링크를 붙여넣어 주세요.');
      return;
    }
    if (isDirectDuplicate && !isUpdateMode) {
      setDirectError('이미 등록된 클로바노트 링크예요.');
      return;
    }
    if (!subjectId) {
      setDirectError('과목을 선택해 주세요.');
      return;
    }
    if (needsSameLectureAck && !sameLectureAck) {
      setDirectError('같은 수업에 이미 올라온 녹음이 있어요. 아래 목록을 확인하고 체크해 주세요.');
      return;
    }
    setView('confirm');
  };

  const handleCommitDirect = async () => {
    if (!detectedUrl || submitting) return;
    setSubmitting(true);
    try {
      const parsedDuration = Number.parseInt(durationStr, 10);
      const cleanWeekLabel = weekLabel.trim() || '1주차';
      const cleanDuration =
        Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : null;
      const payload: NewRecordingInput = {
        visibility: adminPin
          ? resolveChoice(visibility, recorder.trim() || existingMatch?.recorder || '', device)
          : undefined,
        url: detectedUrl,
        subject: subjectId,
        week: extractPrimaryWeekNumber(cleanWeekLabel),
        weekLabel: cleanWeekLabel,
        lectureDate: lectureDate || getTodayKst(),
        professor: professor.trim() || undefined,
        recorder: recorder.trim() || existingMatch?.recorder || '익명',
        durationMin: cleanDuration,
        tags,
        note: note.trim() || undefined,
        source: existingMatch?.source ?? 'web',
      };
      const result =
        isUpdateMode && existingMatch
          ? adminPin
            ? await onAdminUpdateExisting(existingMatch.id, {
                subject: payload.subject,
                week: payload.week,
                weekLabel: cleanWeekLabel,
                lectureDate: payload.lectureDate,
                professor: payload.professor,
                recorder: payload.recorder,
                durationMin: payload.durationMin,
                tags: payload.tags,
                note: payload.note,
              })
            : await onUpdateExisting(payload)
          : await onAddSingle(payload);

      if (!result.ok) {
        setDirectError(result.error);
        setView('main');
        return;
      }

      resetDirectForm();
      onOpenChange(false);
    } catch {
      setDirectError('등록 중 오류가 발생했어요. 잠시 후 다시 시도해 주세요.');
      setView('main');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmActionRef = useRef<() => void>(() => {});
  const commitActionRef = useRef<() => Promise<void>>(async () => {});
  confirmActionRef.current = handleStartDirectConfirm;
  commitActionRef.current = handleCommitDirect;

  useEffect(() => {
    if (!isOpen || submitting) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key !== 'Enter' ||
        e.isComposing ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.shiftKey
      ) {
        return;
      }
      const active = document.activeElement;
      if (active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement) {
        return;
      }
      if (active instanceof HTMLButtonElement && !active.textContent?.includes('↵')) {
        return;
      }

      if (view === 'main') {
        if (active instanceof HTMLInputElement || (bookmarkletLoaded && !showDetails)) {
          e.preventDefault();
          e.stopPropagation();
          confirmActionRef.current();
        }
      } else if (view === 'confirm') {
        e.preventDefault();
        e.stopPropagation();
        void commitActionRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, bookmarkletLoaded, submitting, view, showDetails]);

  const processKakaoContent = (text: string, name: string) => {
    setKakaoError('');
    setKakaoFileName(name);
    try {
      const parsed = parseKakaoFile(text, subjects, semesterStartDate, existingUrls, name);
      setCandidates(parsed);
      // 링크가 같거나, 같은 수업에 같은 녹음자 녹음이 이미 있으면 처음부터 빼 둔다
      setSelectedIds(
        new Set(
          parsed
            .filter(
              (c) =>
                !c.isDuplicate &&
                !findSameLectureRecordings(existingRecordings, c).some((m) => m.sameRecorder),
            )
            .map((c) => c.tempId),
        ),
      );
      if (parsed.length === 0) {
        setKakaoError('파일에서 클로바노트 공유 링크를 찾지 못했어요.');
      }
    } catch {
      setKakaoError('파일을 읽는 중 문제가 생겼어요. UTF-8 csv 또는 txt 파일인지 확인해 주세요.');
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      processKakaoContent(text, file.name);
    } catch {
      setKakaoError('파일을 읽지 못했어요.');
    } finally {
      e.target.value = '';
    }
  };

  const updateCandidate = (tempId: string, patch: Partial<ParsedKakaoCandidate>) => {
    setCandidates((prev) =>
      prev.map((c) => (c.tempId === tempId ? { ...c, ...patch } : c)),
    );
  };

  const toggleCandidateSelect = (tempId: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(tempId);
      else next.delete(tempId);
      return next;
    });
  };

  const toggleCandidateTag = (tempId: string, tag: RecordingTag) => {
    setCandidates((prev) =>
      prev.map((c) => {
        if (c.tempId !== tempId) return c;
        let nextTags = c.tags.includes(tag)
          ? c.tags.filter((t) => t !== tag)
          : [...c.tags, tag];
        if (tag === 'full' && nextTags.includes('full')) {
          nextTags = nextTags.filter((t) => t !== 'partial');
        }
        if (tag === 'partial' && nextTags.includes('partial')) {
          nextTags = nextTags.filter((t) => t !== 'full');
        }
        return { ...c, tags: nextTags };
      }),
    );
  };

  const selectedCandidates = candidates.filter(
    (c) => selectedIds.has(c.tempId) && !c.isDuplicate,
  );

  const handleCommitKakao = async () => {
    if (selectedCandidates.length === 0 || submitting) return;
    setSubmitting(true);
    setKakaoError('');
    try {
      const inputs: NewRecordingInput[] = selectedCandidates.map((c) => ({
        visibility: adminPin ? resolveChoice(kakaoVisibility, c.recorder, device) : undefined,
        url: c.url,
        subject: c.subject,
        week: extractPrimaryWeekNumber(c.weekLabel) ?? c.week,
        weekLabel: c.weekLabel.trim() || '1주차',
        lectureDate: c.lectureDate,
        professor: c.professor.trim() || undefined,
        recorder: c.recorder.trim() || '익명',
        durationMin: c.durationMin,
        tags: c.tags,
        note: c.note.trim() || undefined,
        source: 'kakao',
      }));

      await onAddBatch(inputs);
      setCandidates([]);
      setSelectedIds(new Set());
      setKakaoFileName('');
      setView('main');
      onOpenChange(false);
    } catch {
      setKakaoError('일괄 등록 중 오류가 발생했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedSubjectName =
    subjects.find((s) => s.id === subjectId)?.name ?? '선택한 과목';

  const modalTitle =
    view === 'kakao'
      ? '카톡 대화파일 불러오기'
      : view === 'bookmarklet'
        ? '컴퓨터용 북마크 설치'
        : '녹음 링크 올리기';

  const modalSubtitle =
    view === 'kakao'
      ? '카톡 대화 내보내기(.csv 또는 .txt)에서 링크를 한 번에 불러와요'
      : view === 'bookmarklet'
        ? '클로바노트 화면에서 제목 날짜 녹음 길이를 한 번에 가져와요'
        : undefined;

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={handleClose}
      width={620}
      maxHeight="85dvh"
      purpose="form"
      padding={0}
    >
      <div className="rec-modal-shell" tabIndex={-1} data-autofocus="true">
        <div className="rec-modal-header">
          <div className="rec-modal-title-group">
            <Heading level={2} weight="bold">
              {modalTitle}
            </Heading>
            {modalSubtitle && (
              <Text type="supporting" size="sm">
                {modalSubtitle}
              </Text>
            )}
          </div>
          <button
            type="button"
            className="rec-modal-close"
            aria-label="닫기"
            onClick={() => handleClose(false)}
          >
            ✕
          </button>
        </div>

        <div className="rec-modal-body">
          {view === 'main' && (
            <VStack gap={3}>
              {bookmarkletLoaded && (
                <Banner
                  status="success"
                  title="클로바노트 화면에서 제목 날짜 길이를 자동으로 불러왔어요"
                  collapsible={false}
                />
              )}
              {directError && (
                <Banner status="error" title={directError} collapsible={false} />
              )}
              {isUpdateMode && !directError && (
                <Banner
                  status="info"
                  title={
                    isBookmarkletUpdate
                      ? '이미 등록된 링크예요. 새로 감지한 정보로 갱신할 수 있어요'
                      : '관리자 모드: 이미 등록된 링크를 수정하는 모드로 열렸어요'
                  }
                  description={
                    isBookmarkletUpdate
                      ? '기존 녹음자 이름, 태그, 메모는 유지되며 새로 감지한 길이와 날짜로 업데이트됩니다.'
                      : `${existingMatch ? describeExisting(existingMatch) + '한 녹음이에요. ' : ''}새로 등록되지 않고 이 녹음 정보를 덮어써요. 잘못 바꿨다면 관리자 모드 활동 로그에서 되돌릴 수 있어요.`
                  }
                  collapsible={false}
                />
              )}
              {isDirectDuplicate && !isUpdateMode && !directError && (
                <Banner
                  status="warning"
                  title="이미 등록된 클로바노트 링크예요"
                  collapsible={false}
                />
              )}
              {sameLectureMatches.length > 0 && (
                <div className="rec-candidate-card">
                  <Banner
                    status={needsSameLectureAck ? 'warning' : 'info'}
                    title={
                      hasSameRecorderMatch
                        ? '같은 녹음자가 이 수업에 올린 녹음이 이미 있어요'
                        : `이 수업(같은 과목, 같은 날짜)에 이미 녹음 ${sameLectureMatches.length}개가 있어요`
                    }
                    description="클로바노트는 같은 녹음이라도 링크 주소가 다를 수 있어요. 이미 있는 녹음과 같은 녹음인지 확인해 주세요."
                    collapsible={false}
                  />
                  <SameLectureList matches={sameLectureMatches} />
                  {needsSameLectureAck && (
                    <CheckboxInput
                      label="다른 녹음이 맞아요. 새로 올릴게요"
                      size="sm"
                      value={sameLectureAck}
                      onChange={(checked) => {
                        setSameLectureAck(checked);
                        if (checked) setDirectError('');
                      }}
                    />
                  )}
                </div>
              )}
              {isPersonalWorkspaceUrl && (
                <Banner
                  status="warning"
                  title="공유 링크(/s/...)가 아닌 내 노트 주소로 보여요"
                  description="다른 동기들이 열 수 있도록 클로바노트 공유 버튼으로 복사한 링크(/s/...)인지 확인해 주세요."
                  collapsible={false}
                />
              )}

              <div className="rec-field">
                <label className="rec-field-label" htmlFor="rec-share-paste">
                  클로바노트 링크를 그대로 붙여넣어주세요.
                </label>
                <textarea
                  id="rec-share-paste"
                  rows={4}
                  className="rec-native-textarea"
                  value={pasteText}
                  onChange={(e) => handlePasteChange(e.target.value)}
                  placeholder={'[클로바노트 공유]\n생화학 10.30\nhttps://clovanote.naver.com/s/...'}
                />
              </div>

              {detectedUrl && (
                <div className="rec-candidate-card">
                  <div className="rec-card-top">
                    <Text type="label" size="sm" weight="semibold">
                      자동 인식 결과
                    </Text>
                    <HStack gap={2} align="center">
                      <Badge variant="success" label="링크 확인됨" />
                      <Button
                        variant="secondary"
                        size="sm"
                        label={showDetails ? '닫기' : '수정'}
                        onClick={() => setShowDetails((prev) => !prev)}
                      />
                    </HStack>
                  </div>
                  <div className="rec-meta-grid">
                    <div className="rec-meta-item">
                      <span className="rec-meta-label">과목</span>
                      <span className="rec-meta-value">{selectedSubjectName}</span>
                    </div>
                    <div className="rec-meta-item">
                      <span className="rec-meta-label">주차</span>
                      <span className="rec-meta-value">{weekLabel || '1주차'}</span>
                    </div>
                    <div className="rec-meta-item">
                      <span className="rec-meta-label">수업 날짜</span>
                      <span className="rec-meta-value">{lectureDate}</span>
                    </div>
                    {professor.trim() && (
                      <div className="rec-meta-item">
                        <span className="rec-meta-label">교수님</span>
                        <span className="rec-meta-value">{professor.trim()}</span>
                      </div>
                    )}
                    {durationStr && (
                      <div className="rec-meta-item">
                        <span className="rec-meta-label">녹음 길이</span>
                        <span className="rec-meta-value">{durationStr}분</span>
                      </div>
                    )}
                  </div>

                  {!showDetails && missingFields.length > 0 && (
                    <p className="rec-missing-hint">
                      {missingFields.join(', ')} 항목이 비어 있어요. 오른쪽 수정 버튼으로 직접 추가할 수 있어요.
                    </p>
                  )}

                  {showDetails && (
                    <div
                      className="rec-form-grid"
                      style={{
                        paddingTop: '10px',
                        borderTop: '1px solid var(--rec-border)',
                      }}
                    >
                      <div className="rec-field">
                        <label className="rec-field-label" htmlFor="rec-subject-select">
                          과목
                        </label>
                        <select
                          id="rec-subject-select"
                          className="rec-native-select"
                          value={subjectId}
                          onChange={(e) => {
                            markManualEdit();
                            setSubjectId(e.target.value);
                          }}
                        >
                          {subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.category})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="rec-field">
                        <label className="rec-field-label" htmlFor="rec-week-input">
                          주차 (예: 10주차)
                        </label>
                        <input
                          id="rec-week-input"
                          type="text"
                          className="rec-native-input"
                          value={weekLabel}
                          onChange={(e) => {
                            markManualEdit();
                            setWeekLabel(e.target.value);
                          }}
                          placeholder="10주차"
                        />
                      </div>

                      <div className="rec-field">
                        <label className="rec-field-label" htmlFor="rec-date-input">
                          녹음 날짜 (클로바노트 생성일)
                        </label>
                        <input
                          id="rec-date-input"
                          type="date"
                          className="rec-native-input"
                          value={lectureDate}
                          onChange={(e) => handleDateChange(e.target.value)}
                        />
                      </div>

                      <div className="rec-field">
                        <label className="rec-field-label" htmlFor="rec-recorder-input">
                          녹음자 이름
                        </label>
                        <HStack gap={2} align="center">
                          <input
                            id="rec-recorder-input"
                            type="text"
                            className="rec-native-input"
                            style={{ flex: 1 }}
                            value={recorder}
                            onChange={(e) => {
                              markManualEdit();
                              setRecorder(e.target.value);
                            }}
                            placeholder="비워두면 익명"
                          />
                          <div style={{ flexShrink: 0 }}>
                            <Button
                              variant="secondary"
                              size="sm"
                              label="익명"
                              onClick={() => {
                                markManualEdit();
                                setRecorder('익명');
                              }}
                            />
                          </div>
                        </HStack>
                      </div>

                      <div className="rec-field">
                        <label className="rec-field-label" htmlFor="rec-prof-input">
                          교수님 성함 (선택)
                        </label>
                        <input
                          id="rec-prof-input"
                          type="text"
                          className="rec-native-input"
                          value={professor}
                          onChange={(e) => {
                            markManualEdit();
                            setProfessor(e.target.value);
                          }}
                          placeholder="예: 박석인 교수님"
                        />
                      </div>

                      <div className="rec-field">
                        <label className="rec-field-label" htmlFor="rec-duration-input">
                          녹음 길이 분 (선택)
                        </label>
                        <input
                          id="rec-duration-input"
                          type="number"
                          min={1}
                          max={400}
                          className="rec-native-input"
                          value={durationStr}
                          onChange={(e) => {
                            markManualEdit();
                            setDurationStr(e.target.value);
                          }}
                          placeholder="예: 145"
                        />
                      </div>

                      <div className="rec-field rec-field-full">
                        <label className="rec-field-label" htmlFor="rec-note-input">
                          한 줄 메모 (선택)
                        </label>
                        <input
                          id="rec-note-input"
                          type="text"
                          className="rec-native-input"
                          value={note}
                          onChange={(e) => {
                            markManualEdit();
                            setNote(e.target.value);
                          }}
                          placeholder="예: 2부 9시 24분부터"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="rec-field">
                <span className="rec-field-label">녹음 상태 태그</span>
                <div className="rec-pill-row">
                  {ALL_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className="rec-week-pill"
                      aria-pressed={tags.includes(tag)}
                      onClick={() => toggleDirectTag(tag)}
                    >
                      {TAG_LABELS[tag]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rec-or-divider">
                <span>또는</span>
              </div>

              <div className="rec-alt-stack">
                <Button
                  variant="secondary"
                  size="sm"
                  label="카톡 대화파일"
                  onClick={() => setView('kakao')}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  label="컴퓨터용 북마크 설치"
                  onClick={() => setView('bookmarklet')}
                />
              </div>

              {bookmarkletLoaded && !showDetails && (
                <p className="rec-enter-hint">
                  엔터(↵)를 두 번 누르면 수정 없이 바로 반영돼요
                </p>
              )}

              <HStack gap={2} justify="end" align="center">
                <Button
                  variant="ghost"
                  size="sm"
                  label="취소"
                  onClick={() => handleClose(false)}
                />
                <Button
                  variant="primary"
                  size="sm"
                  label={
                    isUpdateMode
                      ? detectedUrl
                        ? '갱신하기 ↵'
                        : '갱신하기'
                      : detectedUrl
                        ? '확인 ↵'
                        : '확인'
                  }
                  onClick={handleStartDirectConfirm}
                />
              </HStack>
            </VStack>
          )}

          {view === 'confirm' && (
            <VStack gap={3}>
              <Banner
                status={isUpdateMode ? 'info' : 'warning'}
                title={
                  isUpdateMode
                    ? '아래 새로 감지한 정보로 기존 녹음을 갱신할까요?'
                    : '등록하면 수정하거나 삭제할 수 없어요'
                }
                description={
                  isUpdateMode
                    ? '기존 녹음의 좋아요와 등록 기록은 그대로 유지됩니다.'
                    : '잘못 올린 경우 관리자 모드에서만 숨길 수 있어요. 아래 내용을 확인해 주세요.'
                }
                collapsible={false}
              />

              <div className="rec-card">
                <div className="rec-badge-row">
                  <Badge variant="neutral" label={selectedSubjectName} />
                  <Badge variant="neutral" label={weekLabel.trim() || '1주차'} />
                  {tags.map((tag) => (
                    <Badge key={tag} variant="info" label={TAG_LABELS[tag]} />
                  ))}
                </div>
                <div className="rec-meta-grid">
                  <div className="rec-meta-item">
                    <span className="rec-meta-label">녹음자</span>
                    <span className="rec-meta-value">{recorder.trim() || '익명'}</span>
                  </div>
                  {professor.trim() && (
                    <div className="rec-meta-item">
                      <span className="rec-meta-label">교수님</span>
                      <span className="rec-meta-value">{professor.trim()}</span>
                    </div>
                  )}
                  <div className="rec-meta-item">
                    <span className="rec-meta-label">날짜</span>
                    <span className="rec-meta-value">{lectureDate}</span>
                  </div>
                  <div className="rec-meta-item">
                    <span className="rec-meta-label">길이</span>
                    <span className="rec-meta-value">
                      {durationStr ? `${durationStr}분` : '시간 미입력'}
                    </span>
                  </div>
                </div>
                {note.trim() && <div className="rec-note-box">{note.trim()}</div>}
                <Text type="supporting" size="sm" wordBreak="break-all">
                  {detectedUrl}
                </Text>
              </div>

              {adminPin && !isUpdateMode && (
                <>
                  <VisibilitySelect id="rec-visibility" value={visibility} onChange={setVisibility} />
                  <Text type="supporting" size="sm">
                    {visibilityLabel(resolveChoice(visibility, recorder.trim(), device))}
                  </Text>
                </>
              )}
              {!adminPin && device && !isUpdateMode && (
                <Text type="supporting" size="sm">
                  {device.groupName} 그룹과 관리자에게만 보여요.
                </Text>
              )}

              <HStack gap={2} justify="end">
                <Button
                  variant="secondary"
                  size="sm"
                  label="뒤로 고치기"
                  onClick={() => setView('main')}
                />
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={submitting}
                  label={isUpdateMode ? '기존 정보 갱신하기 ↵' : '이대로 등록하기 ↵'}
                  onClick={handleCommitDirect}
                />
              </HStack>
            </VStack>
          )}

          {view === 'bookmarklet' && (
            <VStack gap={3}>
              <HStack justify="start">
                <Button
                  variant="secondary"
                  size="sm"
                  label="← 돌아가기"
                  onClick={() => setView('main')}
                />
              </HStack>
              <BookmarkletInstallBox />
            </VStack>
          )}

          {view === 'kakao' && (
            <VStack gap={3}>
              <HStack justify="start">
                <Button
                  variant="secondary"
                  size="sm"
                  label="← 돌아가기"
                  onClick={() => setView('main')}
                />
              </HStack>

              <Banner
                status="info"
                title="파일 내용은 이 기기 밖으로 나가지 않아요"
                description="카톡 대화 내보내기(.csv 또는 .txt)에서 클로바노트 링크가 포함된 줄만 골라내요."
                collapsible={false}
              />

              <HStack gap={2} wrap="wrap" align="center">
                <label
                  htmlFor="kakao-file-upload"
                  className="rec-pill"
                  style={{ cursor: 'pointer' }}
                >
                  파일 선택 (.csv / .txt)
                </label>
                <input
                  id="kakao-file-upload"
                  type="file"
                  accept=".csv,.txt,text/csv,text/plain"
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                />
                {adminPin && (
                  <Button
                    variant="secondary"
                    size="sm"
                    label="샘플 카톡 파일로 체험하기"
                    onClick={() => processKakaoContent(SAMPLE_KAKAO_TXT, '샘플_대화.csv')}
                  />
                )}
                {kakaoFileName && (
                  <Text type="supporting" size="sm">
                    {kakaoFileName}
                  </Text>
                )}
              </HStack>

              {kakaoError && (
                <Banner status="error" title={kakaoError} collapsible={false} />
              )}

              {candidates.length > 0 && (
                <>
                  <Banner
                    status="warning"
                    title={`추출된 링크 ${candidates.length}개 중 ${selectedCandidates.length}개 등록 예정`}
                    description="등록하면 수정하거나 삭제할 수 없으니 과목과 주차 녹음자를 확인하고 체크해 주세요."
                    collapsible={false}
                  />

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      maxHeight: '240px',
                      overflowY: 'auto',
                    }}
                  >
                    {candidates.map((cand) => {
                      const candMatches = cand.isDuplicate
                        ? []
                        : findSameLectureRecordings(existingRecordings, cand);
                      const candSameRecorder = candMatches.some((m) => m.sameRecorder);
                      return (
                      <div
                        key={cand.tempId}
                        className={`rec-candidate-card ${cand.isDuplicate ? 'rec-candidate-dup' : ''}`}
                      >
                        <div className="rec-card-top">
                          <CheckboxInput
                            label={cand.isDuplicate ? '이미 등록됨' : '등록 포함'}
                            size="sm"
                            isDisabled={cand.isDuplicate}
                            value={!cand.isDuplicate && selectedIds.has(cand.tempId)}
                            onChange={(checked) => toggleCandidateSelect(cand.tempId, checked)}
                          />
                          {cand.isDuplicate && <Badge variant="warning" label="중복 링크" />}
                          {!cand.isDuplicate && candMatches.length > 0 && (
                            <Badge
                              variant="warning"
                              label={candSameRecorder ? '같은 녹음자 녹음 있음' : '같은 수업 녹음 있음'}
                            />
                          )}
                        </div>
                        {candMatches.length > 0 && <SameLectureList matches={candMatches} />}

                        <Text type="supporting" size="sm" wordBreak="break-all">
                          {cand.url}
                        </Text>

                        <div className="rec-form-grid">
                          <div className="rec-field">
                            <span className="rec-field-label">과목</span>
                            <select
                              className="rec-native-select"
                              disabled={cand.isDuplicate}
                              value={cand.subject}
                              onChange={(e) =>
                                updateCandidate(cand.tempId, { subject: e.target.value })
                              }
                            >
                              {subjects.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="rec-field">
                            <span className="rec-field-label">주차</span>
                            <input
                              type="text"
                              className="rec-native-input"
                              disabled={cand.isDuplicate}
                              value={cand.weekLabel}
                              onChange={(e) =>
                                updateCandidate(cand.tempId, { weekLabel: e.target.value })
                              }
                            />
                          </div>

                          <div className="rec-field">
                            <span className="rec-field-label">녹음자</span>
                            <HStack gap={1} align="center">
                              <input
                                type="text"
                                className="rec-native-input"
                                style={{ flex: 1 }}
                                disabled={cand.isDuplicate}
                                value={cand.recorder}
                                onChange={(e) =>
                                  updateCandidate(cand.tempId, { recorder: e.target.value })
                                }
                              />
                              <div style={{ flexShrink: 0 }}>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  label="익명"
                                  isDisabled={cand.isDuplicate}
                                  onClick={() => updateCandidate(cand.tempId, { recorder: '익명' })}
                                />
                              </div>
                            </HStack>
                          </div>

                          <div className="rec-field">
                            <span className="rec-field-label">교수님 / 시간(분)</span>
                            <HStack gap={1}>
                              <input
                                type="text"
                                className="rec-native-input"
                                disabled={cand.isDuplicate}
                                value={cand.professor}
                                placeholder="교수님"
                                onChange={(e) =>
                                  updateCandidate(cand.tempId, { professor: e.target.value })
                                }
                              />
                              <input
                                type="number"
                                className="rec-native-input"
                                disabled={cand.isDuplicate}
                                value={cand.durationMin ?? ''}
                                placeholder="분"
                                style={{ maxWidth: '76px' }}
                                onChange={(e) => {
                                  const n = Number.parseInt(e.target.value, 10);
                                  updateCandidate(cand.tempId, {
                                    durationMin: Number.isFinite(n) && n > 0 ? n : null,
                                  });
                                }}
                              />
                            </HStack>
                          </div>
                        </div>

                        <div className="rec-pill-row">
                          {ALL_TAGS.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              className="rec-week-pill"
                              disabled={cand.isDuplicate}
                              aria-pressed={cand.tags.includes(tag)}
                              onClick={() => toggleCandidateTag(cand.tempId, tag)}
                            >
                              {TAG_LABELS[tag]}
                            </button>
                          ))}
                        </div>
                      </div>
                      );
                    })}
                  </div>

                  {adminPin && (
                    <VisibilitySelect
                      id="rec-kakao-visibility"
                      value={kakaoVisibility}
                      onChange={setKakaoVisibility}
                    />
                  )}

                  <HStack gap={2} justify="end">
                    <Button
                      variant="secondary"
                      size="sm"
                      label="취소"
                      onClick={() => handleClose(false)}
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      isLoading={submitting}
                      isDisabled={selectedCandidates.length === 0}
                      label={`선택한 ${selectedCandidates.length}개 등록하기`}
                      onClick={handleCommitKakao}
                    />
                  </HStack>
                </>
              )}
            </VStack>
          )}
        </div>
      </div>
    </Dialog>
  );
}
