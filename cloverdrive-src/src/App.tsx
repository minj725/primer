import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Theme } from '@astryxdesign/core/theme';
import { usePrimerTheme } from './utils/primerTheme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import { AdminModal } from './components/AdminModal';
import { EditRecordingModal } from './components/EditRecordingModal';
import { Header } from './components/Header';
import { RecordingList } from './components/RecordingList';
import { SubjectWeekNav, type WeekOption } from './components/SubjectWeekNav';
import { UploadModal } from './components/UploadModal';
import { APP_NAME, APP_SUBTITLE, BUILD_TAG } from './config/app';
import {
  addRecordingAsync,
  addRecordingsBatchAsync,
  addSubjectAsync,
  adminListActivityLogsAsync,
  adminRevertActivityAsync,
  adminUpdateRecordingAsync,
  checkSavedAdminPinAsync,
  clearSavedAdminPin,
  getSavedAdminPin,
  isCloudMode,
  loadAllData,
  loadLocalSnapshot,
  resetLocalDemoData,
  saveAdminPin,
  setRecordingHiddenAsync,
  subscribeStorageSync,
  toggleLikeAsync,
  updateRecordingMetadataAsync,
  updateSettingsAsync,
  verifyAdminPinAsync,
  type AdminRecordingPatch,
} from './store/recordingStore';
import type { AppSettings, Recording, Subject } from './types/recording';
import { parseBookmarkletQuery, type BookmarkletImportData } from './utils/bookmarklet';
import { matchesHangulQuery } from './utils/hangulSearch';
import { extractPrimaryWeekNumber, getWeekDisplayLabel } from './utils/ranking';

export function App() {
  const themeMode = usePrimerTheme();
  const initialLocal = useMemo(() => loadLocalSnapshot(), []);

  const [subjects, setSubjects] = useState<Subject[]>(initialLocal.subjects);
  const [recordings, setRecordings] = useState<Recording[]>(
    isCloudMode ? [] : initialLocal.recordings,
  );
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>(
    isCloudMode ? {} : initialLocal.likeCounts,
  );
  const [likedIds, setLikedIds] = useState<Set<string>>(
    isCloudMode ? new Set() : initialLocal.likedIds,
  );
  const [settings, setSettings] = useState<AppSettings>(initialLocal.settings);
  const [loadingCloud, setLoadingCloud] = useState<boolean>(isCloudMode);
  const [cloudError, setCloudError] = useState<string>('');

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    () =>
      initialLocal.subjects.find((s) => s.id === 'biochem')?.id ??
      initialLocal.subjects[0]?.id ??
      '',
  );
  const [selectedWeekLabel, setSelectedWeekLabel] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [incomingBookmarklet, setIncomingBookmarklet] = useState<BookmarkletImportData | null>(
    null,
  );
  const [uploadOpen, setUploadOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminPin, setAdminPin] = useState<string | null>(() => getSavedAdminPin());
  const [showHidden, setShowHidden] = useState(false);
  const [editingRecording, setEditingRecording] = useState<Recording | null>(null);
  const [syncNotice, setSyncNotice] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);

  const reloadFromStore = useCallback(async () => {
    try {
      const snap = await loadAllData();
      setSubjects(snap.subjects);
      setRecordings(snap.recordings);
      setLikeCounts(snap.likeCounts);
      setLikedIds(snap.likedIds);
      setSettings(snap.settings);
      setCloudError('');
    } catch {
      if (isCloudMode) {
        setCloudError('서버에서 녹음 목록을 불러오지 못했어요. 새로고침해 주세요.');
      }
    } finally {
      setLoadingCloud(false);
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.design = 'primer-crimson';
  }, []);

  useEffect(() => {
    void reloadFromStore();
  }, [reloadFromStore]);

  // 올리기 창을 열 때마다 최신 목록을 다시 받아 온다.
  // 페이지를 열어 둔 사이 다른 사람이 올린 녹음을 모른 채 또 올리는 일을 막기 위함.
  useEffect(() => {
    if (uploadOpen) void reloadFromStore();
  }, [uploadOpen, reloadFromStore]);

  useEffect(() => {
    const saved = getSavedAdminPin();
    if (!saved) return;
    void checkSavedAdminPinAsync(saved).then((status) => {
      if (status === 'invalid') {
        clearSavedAdminPin();
        setAdminPin(null);
      }
    });
  }, []);

  const bookmarkletHandledRef = useRef(false);
  useEffect(() => {
    if (loadingCloud || bookmarkletHandledRef.current) return;
    bookmarkletHandledRef.current = true;
    const parsed = parseBookmarkletQuery(
      window.location.search,
      subjects,
      settings.semesterStartDate,
    );
    if (parsed) {
      setIncomingBookmarklet(parsed);
      setUploadOpen(true);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [loadingCloud, subjects, settings.semesterStartDate]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === 'primer_rec_admin_pin') {
        const nextPin = getSavedAdminPin();
        setAdminPin(nextPin);
        if (!nextPin) {
          setShowHidden(false);
          setEditingRecording(null);
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (isCloudMode) return undefined;
    return subscribeStorageSync(() => {
      void reloadFromStore();
      setSyncNotice(true);
    });
  }, [reloadFromStore]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setUploadOpen(true);
      }
      if (e.key === 'Escape') {
        setUploadOpen(false);
        setAdminOpen(false);
        setEditingRecording(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      setTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const isAdmin = Boolean(adminPin);

  const hiddenCount = useMemo(
    () => recordings.filter((r) => r.hidden).length,
    [recordings],
  );

  const visibleRecordings = useMemo(
    () => (isAdmin && showHidden ? recordings : recordings.filter((r) => !r.hidden)),
    [recordings, isAdmin, showHidden],
  );

  const subjectCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of visibleRecordings) {
      counts[r.subject] = (counts[r.subject] ?? 0) + 1;
    }
    return counts;
  }, [visibleRecordings]);

  const subjectRecordings = useMemo(
    () => visibleRecordings.filter((r) => r.subject === selectedSubjectId),
    [visibleRecordings, selectedSubjectId],
  );

  const weekOptions: WeekOption[] = useMemo(() => {
    const map = new Map<string, number>();
    for (const rec of subjectRecordings) {
      const label = getWeekDisplayLabel(rec);
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return [...map.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => {
        const na = extractPrimaryWeekNumber(a.label) ?? 0;
        const nb = extractPrimaryWeekNumber(b.label) ?? 0;
        if (na !== nb) return na - nb;
        return a.label.localeCompare(b.label, 'ko');
      });
  }, [subjectRecordings]);

  const filteredRecordings = useMemo(() => {
    const query = searchQuery.trim();
    return subjectRecordings.filter((rec) => {
      if (selectedWeekLabel !== 'ALL' && getWeekDisplayLabel(rec) !== selectedWeekLabel) {
        return false;
      }
      if (!query) return true;
      return (
        matchesHangulQuery(rec.recorder, query) ||
        matchesHangulQuery(rec.professor ?? '', query) ||
        matchesHangulQuery(rec.note ?? '', query)
      );
    });
  }, [subjectRecordings, selectedWeekLabel, searchQuery]);

  const handleSelectSubject = (id: string) => {
    setSelectedSubjectId(id);
    setSelectedWeekLabel('ALL');
  };

  const handleToggleLike = async (recordingId: string) => {
    const currentlyLiked = likedIds.has(recordingId);
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (currentlyLiked) next.delete(recordingId);
      else next.add(recordingId);
      return next;
    });
    setLikeCounts((prev) => ({
      ...prev,
      [recordingId]: Math.max(0, (prev[recordingId] ?? 0) + (currentlyLiked ? -1 : 1)),
    }));

    try {
      await toggleLikeAsync(recordingId, currentlyLiked);
    } catch {
      await reloadFromStore();
    }
  };

  const handleAddSingle = async (input: Omit<Recording, 'id' | 'createdAt'>) => {
    const res = await addRecordingAsync(input, { asAdmin: Boolean(adminPin) });
    if (res.ok) {
      await reloadFromStore();
      setSelectedSubjectId(res.recording.subject);
      setSelectedWeekLabel(getWeekDisplayLabel(res.recording));
    }
    return res;
  };

  const handleUpdateExisting = async (input: Omit<Recording, 'id' | 'createdAt'>) => {
    const res = await updateRecordingMetadataAsync(input);
    if (res.ok) {
      await reloadFromStore();
      setSelectedSubjectId(res.recording.subject);
      setSelectedWeekLabel(getWeekDisplayLabel(res.recording));
    }
    return res;
  };

  const handleAddBatch = async (inputs: Omit<Recording, 'id' | 'createdAt'>[]) => {
    const res = await addRecordingsBatchAsync(inputs, { asAdmin: Boolean(adminPin) });
    await reloadFromStore();
    if (res.added.length > 0) {
      setSelectedSubjectId(res.added[0].subject);
      setSelectedWeekLabel('ALL');
    }
    return res;
  };

  const handleAdminUnlocked = (pin: string) => {
    saveAdminPin(pin);
    setAdminPin(pin);
  };

  const handleAdminLogout = () => {
    clearSavedAdminPin();
    setAdminPin(null);
    setShowHidden(false);
    setEditingRecording(null);
  };

  const handleAdminUpdateRecording = async (
    recordingId: string,
    patch: AdminRecordingPatch,
  ) => {
    if (!adminPin) {
      return { ok: false as const, error: '관리자 로그인이 필요해요.' };
    }
    const res = await adminUpdateRecordingAsync(adminPin, recordingId, patch);
    if (res.ok) {
      await reloadFromStore();
      setSelectedSubjectId(res.recording.subject);
      setSelectedWeekLabel(getWeekDisplayLabel(res.recording));
    }
    return res;
  };

  const handleAdminToggleHideCard = async (rec: Recording) => {
    if (!adminPin) return;
    const ok = await setRecordingHiddenAsync(adminPin, rec.id, !rec.hidden);
    if (ok) await reloadFromStore();
  };

  const handleRevertLog = async (pin: string, logId: string) => {
    const result = await adminRevertActivityAsync(pin, logId);
    if (result === 'OK') await reloadFromStore();
    return result;
  };

  const handleAddSubject = async (pin: string, subject: Omit<Subject, 'id'>) => {
    const ok = await addSubjectAsync(pin, subject);
    if (ok) await reloadFromStore();
    return ok;
  };

  const handleUpdateSettings = async (
    pin: string,
    partial: { semesterStartDate?: string; newPin?: string },
  ) => {
    const ok = await updateSettingsAsync(pin, partial);
    if (ok) await reloadFromStore();
    return ok;
  };

  const handleResetDemo = () => {
    resetLocalDemoData();
    void reloadFromStore();
  };

  const currentSubject = subjects.find((s) => s.id === selectedSubjectId);

  return (
    <Theme theme={neutralTheme} mode={themeMode}>
      <div className={`rec-app-shell ${tabHidden ? 'rec-paused-animations' : ''}`}>
        <Header
          isAdmin={isAdmin}
          onOpenUpload={() => setUploadOpen(true)}
          onOpenAdmin={() => setAdminOpen(true)}
        />

        <main className="rec-main">
          {cloudError && (
            <Banner status="error" title={cloudError} collapsible={false} />
          )}

          {syncNotice && (
            <Banner
              status="info"
              title="다른 탭에서 새로 올라온 녹음을 반영했어요"
              isDismissable
              onDismiss={() => setSyncNotice(false)}
              collapsible={false}
            />
          )}

          <div className="rec-workspace-grid">
            <SubjectWeekNav
              subjects={subjects}
              subjectCounts={subjectCounts}
              selectedSubjectId={selectedSubjectId}
              onSelectSubject={handleSelectSubject}
              weekOptions={weekOptions}
              selectedWeekLabel={selectedWeekLabel}
              onSelectWeek={setSelectedWeekLabel}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              isAdmin={isAdmin}
              showHidden={showHidden}
              hiddenCount={hiddenCount}
              onToggleShowHidden={() => setShowHidden((prev) => !prev)}
            />

            {loadingCloud ? (
              <section className="rec-card">
                <span>녹음 목록을 불러오는 중이에요...</span>
              </section>
            ) : (
              <RecordingList
                subject={currentSubject}
                recordings={filteredRecordings}
                selectedWeekLabel={selectedWeekLabel}
                likeCounts={likeCounts}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onOpenUpload={() => setUploadOpen(true)}
                isAdmin={isAdmin}
                onAdminEdit={(rec) => setEditingRecording(rec)}
                onAdminToggleHide={(rec) => void handleAdminToggleHideCard(rec)}
              />
            )}
          </div>
        </main>

        <footer className="rec-footer">
          <span>
            {APP_NAME} - {APP_SUBTITLE}
          </span>
          <span>
            {isCloudMode ? '클라우드 동기화' : '로컬 저장 모드'} 빌드 {BUILD_TAG}
          </span>
        </footer>

        <UploadModal
          isOpen={uploadOpen}
          onOpenChange={setUploadOpen}
          subjects={subjects}
          defaultSubjectId={selectedSubjectId}
          semesterStartDate={settings.semesterStartDate}
          existingRecordings={recordings}
          incomingBookmarklet={incomingBookmarklet}
          onConsumeBookmarklet={() => setIncomingBookmarklet(null)}
          adminPin={adminPin}
          onAddSingle={handleAddSingle}
          onUpdateExisting={handleUpdateExisting}
          onAdminUpdateExisting={handleAdminUpdateRecording}
          onAddBatch={handleAddBatch}
        />

        <EditRecordingModal
          recording={editingRecording}
          subjects={subjects}
          onClose={() => setEditingRecording(null)}
          onSave={handleAdminUpdateRecording}
        />

        <AdminModal
          isOpen={adminOpen}
          onOpenChange={setAdminOpen}
          isCloudMode={isCloudMode}
          adminPin={adminPin}
          settings={settings}
          onVerifyPin={verifyAdminPinAsync}
          onAdminUnlocked={handleAdminUnlocked}
          onAdminLogout={handleAdminLogout}
          onLoadLogs={adminListActivityLogsAsync}
          onRevertLog={handleRevertLog}
          onAddSubject={handleAddSubject}
          onUpdateSettings={handleUpdateSettings}
          onResetDemo={handleResetDemo}
        />
      </div>
    </Theme>
  );
}

export default App;
