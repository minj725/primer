import { useEffect, useRef, useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import type { AdminRecordingPatch } from '../store/recordingStore';
import { TAG_LABELS, type Recording, type RecordingTag, type Subject } from '../types/recording';
import { extractPrimaryWeekNumber, getWeekDisplayLabel } from '../utils/ranking';
import { GROUPS } from '../config/app';

function currentVisibility(rec: Recording): string {
  if (rec.isGlobal) return 'global';
  return rec.groupId ?? 'orche';
}

interface EditRecordingModalProps {
  recording: Recording | null;
  subjects: Subject[];
  onClose: () => void;
  onSave: (
    recordingId: string,
    patch: AdminRecordingPatch,
  ) => Promise<{ ok: true; recording: Recording } | { ok: false; error: string }>;
  onSetVisibility: (recordingId: string, visibility: string) => Promise<boolean>;
}

const ALL_TAGS: RecordingTag[] = ['full', 'partial', 'good-audio'];

export function EditRecordingModal({
  recording,
  subjects,
  onClose,
  onSave,
  onSetVisibility,
}: EditRecordingModalProps) {
  const [visibility, setVisibility] = useState('global');
  const [subjectId, setSubjectId] = useState('');
  const [weekLabel, setWeekLabel] = useState('1주차');
  const [lectureDate, setLectureDate] = useState('');
  const [recorder, setRecorder] = useState('');
  const [professor, setProfessor] = useState('');
  const [durationStr, setDurationStr] = useState('');
  const [tags, setTags] = useState<RecordingTag[]>([]);
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!recording) return;
    setSubjectId(recording.subject);
    setWeekLabel(getWeekDisplayLabel(recording));
    setLectureDate(recording.lectureDate);
    setRecorder(recording.recorder);
    setProfessor(recording.professor ?? '');
    setDurationStr(recording.durationMin ? String(recording.durationMin) : '');
    setTags(recording.tags);
    setNote(recording.note ?? '');
    setVisibility(currentVisibility(recording));
    setErrorMsg('');
  }, [recording]);

  const toggleTag = (tag: RecordingTag) => {
    setTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (tag === 'full') return [...prev.filter((t) => t !== 'partial'), 'full'];
      if (tag === 'partial') return [...prev.filter((t) => t !== 'full'), 'partial'];
      return [...prev, tag];
    });
  };

  const handleSubmit = async () => {
    if (!recording || saving) return;
    setErrorMsg('');
    setSaving(true);
    try {
      const cleanWeekLabel = weekLabel.trim() || '1주차';
      const parsedDuration = Number.parseInt(durationStr, 10);
      const res = await onSave(recording.id, {
        subject: subjectId,
        week: extractPrimaryWeekNumber(cleanWeekLabel),
        weekLabel: cleanWeekLabel,
        lectureDate: lectureDate || recording.lectureDate,
        professor: professor.trim() || undefined,
        recorder: recorder.trim() || '익명',
        durationMin: Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : null,
        tags,
        note: note.trim() || undefined,
      });
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      if (visibility !== currentVisibility(recording)) {
        const ok = await onSetVisibility(recording.id, visibility);
        if (!ok) {
          setErrorMsg('정보는 저장했지만 공개 범위를 바꾸지 못했어요.');
          return;
        }
      }
      onClose();
    } catch {
      setErrorMsg('수정 중 오류가 발생했어요.');
    } finally {
      setSaving(false);
    }
  };

  const submitActionRef = useRef<() => Promise<void>>(async () => {});
  submitActionRef.current = handleSubmit;

  useEffect(() => {
    if (!recording || saving) return undefined;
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
      e.preventDefault();
      e.stopPropagation();
      void submitActionRef.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [recording, saving]);

  return (
    <Dialog
      isOpen={Boolean(recording)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      width={600}
      maxHeight="85dvh"
      purpose="form"
      padding={0}
    >
      <div className="rec-modal-shell" tabIndex={-1} data-autofocus="true">
        <div className="rec-modal-header">
          <div className="rec-modal-title-group">
            <Heading level={2} weight="bold">
              녹음 정보 수정
            </Heading>
            <Text type="supporting" size="sm">
              관리자 권한으로 등록된 녹음 정보를 바로 수정해요
            </Text>
          </div>
          <button
            type="button"
            className="rec-modal-close"
            aria-label="닫기"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="rec-modal-body">
          <VStack gap={3}>
            {errorMsg && <Banner status="error" title={errorMsg} collapsible={false} />}

            {recording && (
              <Text type="supporting" size="sm" wordBreak="break-all">
                {recording.url}
              </Text>
            )}

            <div className="rec-form-grid">
              <div className="rec-field">
                <label className="rec-field-label" htmlFor="edit-visibility">
                  공개 범위
                </label>
                <select
                  id="edit-visibility"
                  className="rec-native-select"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                >
                  <option value="global">모두에게 공개</option>
                  {Object.entries(GROUPS).map(([gid, name]) => (
                    <option key={gid} value={gid}>
                      {name} 그룹에만
                    </option>
                  ))}
                </select>
              </div>

              <div className="rec-field">
                <label className="rec-field-label" htmlFor="edit-subj">
                  과목
                </label>
                <select
                  id="edit-subj"
                  className="rec-native-select"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.category})
                    </option>
                  ))}
                </select>
              </div>

              <div className="rec-field">
                <label className="rec-field-label" htmlFor="edit-week">
                  주차 (예: 10주차)
                </label>
                <input
                  id="edit-week"
                  type="text"
                  className="rec-native-input"
                  value={weekLabel}
                  onChange={(e) => setWeekLabel(e.target.value)}
                />
              </div>

              <div className="rec-field">
                <label className="rec-field-label" htmlFor="edit-date">
                  녹음 날짜 (클로바노트 생성일)
                </label>
                <input
                  id="edit-date"
                  type="date"
                  className="rec-native-input"
                  value={lectureDate}
                  onChange={(e) => setLectureDate(e.target.value)}
                />
              </div>

              <div className="rec-field">
                <label className="rec-field-label" htmlFor="edit-recorder">
                  녹음자 이름
                </label>
                <input
                  id="edit-recorder"
                  type="text"
                  className="rec-native-input"
                  value={recorder}
                  onChange={(e) => setRecorder(e.target.value)}
                  placeholder="비워두면 익명"
                />
              </div>

              <div className="rec-field">
                <label className="rec-field-label" htmlFor="edit-prof">
                  교수님 성함 (선택)
                </label>
                <input
                  id="edit-prof"
                  type="text"
                  className="rec-native-input"
                  value={professor}
                  onChange={(e) => setProfessor(e.target.value)}
                />
              </div>

              <div className="rec-field">
                <label className="rec-field-label" htmlFor="edit-dur">
                  녹음 길이 분 (선택)
                </label>
                <input
                  id="edit-dur"
                  type="number"
                  min={1}
                  max={400}
                  className="rec-native-input"
                  value={durationStr}
                  onChange={(e) => setDurationStr(e.target.value)}
                />
              </div>

              <div className="rec-field rec-field-full">
                <label className="rec-field-label" htmlFor="edit-note">
                  한 줄 메모 (선택)
                </label>
                <input
                  id="edit-note"
                  type="text"
                  className="rec-native-input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>

            <div className="rec-field">
              <span className="rec-field-label">녹음 상태 태그</span>
              <div className="rec-pill-row">
                {ALL_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="rec-week-pill"
                    aria-pressed={tags.includes(tag)}
                    onClick={() => toggleTag(tag)}
                  >
                    {TAG_LABELS[tag]}
                  </button>
                ))}
              </div>
            </div>

            <HStack gap={2} justify="end">
              <Button variant="ghost" size="sm" label="취소" onClick={onClose} />
              <Button
                variant="primary"
                size="sm"
                isLoading={saving}
                label="수정 저장 ↵"
                onClick={handleSubmit}
              />
            </HStack>
          </VStack>
        </div>
      </div>
    </Dialog>
  );
}
