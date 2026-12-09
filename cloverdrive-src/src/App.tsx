import { gcOnce, gcOnceSoon } from './utils/gc';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Theme } from '@astryxdesign/core/theme';
import { usePrimerTheme } from './utils/primerTheme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import { AdminModal, type AdminTab } from './components/AdminModal';
import { findDuplicateClusters } from './utils/duplicates';
import { EditRecordingModal } from './components/EditRecordingModal';
import { Header } from './components/Header';
import { RecordingList } from './components/RecordingList';
import { SubjectWeekNav, type WeekOption } from './components/SubjectWeekNav';
import { UploadModal } from './components/UploadModal';
import { GroupJoinModal } from './components/GroupJoinModal';
import { ProfileModal } from './components/ProfileModal';
import { APP_NAME, APP_SUBTITLE, BUILD_TAG, GROUPS, NO_LINK_MODE } from './config/app';
import {
  addRecordingAsync,
  addRecordingsBatchAsync,
  addSubjectAsync,
  adminListActivityLogsAsync,
  adminRevertActivityAsync,
  adminSetVisibilityAsync,
  adminUpdateRecordingAsync,
  getSavedDevice,
  clearSavedDevice,
  joinGroupAsync,
  refreshDeviceAsync,
  setUsernameAsync,
  type NewRecordingInput,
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
import type { AppSettings, DeviceInfo, Recording, Subject } from './types/recording';

/** 주소의 ?key=그룹 id (없거나 모르는 그룹이면 null, 모르는 그룹이면 invalid) */
function readGroupKeyFromUrl(): { groupId: string | null; invalid: boolean } {
  try {
    const raw = new URLSearchParams(window.location.search).get('key');
    if (!raw) return { groupId: null, invalid: false };
    const id = raw.trim().toLowerCase();
    return GROUPS[id] ? { groupId: id, invalid: false } : { groupId: null, invalid: true };
  } catch {
    return { groupId: null, invalid: false };
  }
}

/** 이름을 정한 뒤 주소에서 ?key= 를 뗀다. 이름을 정하기 전에는 그대로 둔다(다른 브라우저로 옮겨도 따라가게) */
function removeKeyFromUrl(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    params.delete('key');
    const q = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${q ? `?${q}` : ''}${window.location.hash}`);
  } catch {
    // ignore
  }
}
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

  // 그룹 링크와 username
  const [device, setDevice] = useState<DeviceInfo | null>(() => getSavedDevice());
  const [urlGroup] = useState(() => readGroupKeyFromUrl());
  const [joinOpen, setJoinOpen] = useState(
    () => Boolean(urlGroup.groupId) && getSavedDevice()?.groupId !== urlGroup.groupId,
  );
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab | undefined>(undefined);
  const [noGroupNotice, setNoGroupNotice] = useState(false);

  const adminPinRef = useRef<string | null>(adminPin);
  adminPinRef.current = adminPin;

  const reloadFromStore = useCallback(async () => {
    try {
      const snap = await loadAllData(adminPinRef.current);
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
  }, [reloadFromStore, adminPin, device?.groupId]);

  // 이미 같은 그룹 기기면 주소의 ?key= 만 떼고, 저장된 기기 키가 서버에 있는지 확인
  useEffect(() => {
    if (urlGroup.groupId && getSavedDevice()?.groupId === urlGroup.groupId) removeKeyFromUrl();
    void refreshDeviceAsync().then((d) => setDevice(d));
  }, [urlGroup.groupId]);

  const handleJoin = async (username: string) => {
    if (!urlGroup.groupId) return;
    setJoinBusy(true);
    setJoinError('');
    try {
      const res = await joinGroupAsync(urlGroup.groupId, GROUPS[urlGroup.groupId], username);
      if (!res.ok) {
        setJoinError(res.error);
        return;
      }
      setDevice(res.device);
      setJoinOpen(false);
      gcOnce(`cd-join-${res.device.groupId}`);
      removeKeyFromUrl();
    } catch {
      setJoinError('들어가지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setJoinBusy(false);
    }
  };

  // 그룹에서 나가기: 이 기기에 저장한 키만 지운다. 서버의 기기 행은 그대로 두고 다시 쓰지 않는다
  const handleLeaveGroup = () => {
    clearSavedDevice();
    setDevice(null);
    setProfileOpen(false);
    gcOnce('cd-leave');
    void reloadFromStore();
  };

  const handleRename = async (name: string) => {
    const next = await setUsernameAsync(name);
    if (next) setDevice(next);
    return Boolean(next);
  };

  const handleOpenUpload = () => {
    if (!device && !adminPin) {
      setNoGroupNotice(true);
      return;
    }
    setUploadOpen(true);
    gcOnce('cd-upload-open');
  };
  const handleOpenUploadRef = useRef(handleOpenUpload);
  handleOpenUploadRef.current = handleOpenUpload;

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
        handleOpenUploadRef.current();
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
  useEffect(() => {
    if (!getSavedDevice() && !urlGroup.groupId && !adminPin) gcOnceSoon('cd-nolink');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const dupClusterCount = useMemo(
    () => (isAdmin ? findDuplicateClusters(recordings).length : 0),
    [isAdmin, recordings],
  );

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
    gcOnce('cd-subject');
    setSelectedSubjectId(id);
    setSelectedWeekLabel('ALL');
  };

  const handleToggleLike = async (recordingId: string) => {
    const currentlyLiked = likedIds.has(recordingId);
    if (!currentlyLiked) gcOnce('cd-like');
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

  const handleAddSingle = async (input: NewRecordingInput) => {
    const res = await addRecordingAsync(input, { asAdmin: Boolean(adminPin), adminPin });
    if (res.ok) {
      gcOnce('cd-upload-done');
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

  const handleAddBatch = async (inputs: NewRecordingInput[]) => {
    const res = await addRecordingsBatchAsync(inputs, { asAdmin: Boolean(adminPin), adminPin });
    await reloadFromStore();
    if (res.added.length > 0) {
      gcOnce('cd-upload-done');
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

  const handleSetVisibility = async (recordingId: string, visibility: string) => {
    if (!adminPin) return false;
    const ok = await adminSetVisibilityAsync(adminPin, recordingId, visibility);
    if (ok) await reloadFromStore();
    return ok;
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
          username={device?.username ?? null}
          groupName={!isAdmin ? device?.groupName ?? null : null}
          onLeaveGroup={handleLeaveGroup}
          onOpenUpload={handleOpenUpload}
          onOpenAdmin={() => (device && !isAdmin ? setProfileOpen(true) : setAdminOpen(true))}
        />

        <main className="rec-main">
          {urlGroup.invalid && !device && (
            <Banner
              status="warning"
              title="링크가 맞지 않아요. 단톡방의 CloverDrive 링크를 다시 눌러 주세요"
              collapsible={false}
            />
          )}

          {!device && !isAdmin && NO_LINK_MODE === 'global-only' && !joinOpen && (
            <Banner
              status="info"
              title="지금은 서민재 녹음만 보여요"
              description="단톡방에서 받은 CloverDrive 링크로 들어오면 우리 그룹 녹음도 보고 올릴 수 있어요."
              collapsible={false}
            />
          )}

          {isAdmin && dupClusterCount > 0 && (
            <Banner
              status="warning"
              title={`같은 녹음으로 의심되는 묶음이 ${dupClusterCount}개 있어요`}
              description="관리자 > 중복 의심에서 확인하고 숨길 수 있어요."
              collapsible={false}
              endContent={
                <button
                  type="button"
                  className="rec-pill"
                  onClick={() => {
                    setAdminInitialTab('dups');
                    setAdminOpen(true);
                  }}
                >
                  확인하기
                </button>
              }
            />
          )}

          {noGroupNotice && (
            <Banner
              status="warning"
              title="녹음은 단톡방의 CloverDrive 링크로 들어온 기기에서 올릴 수 있어요"
              isDismissable
              onDismiss={() => setNoGroupNotice(false)}
              collapsible={false}
            />
          )}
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
              onSelectWeek={(w) => {
                gcOnce('cd-week');
                setSelectedWeekLabel(w);
              }}
              searchQuery={searchQuery}
              onSearchChange={(q) => {
                if (q.trim().length >= 2) gcOnce('cd-search');
                setSearchQuery(q);
              }}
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
                onOpenUpload={handleOpenUpload}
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
          device={device}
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

        {urlGroup.groupId && (
          <GroupJoinModal
            isOpen={joinOpen}
            groupName={GROUPS[urlGroup.groupId]}
            defaultName={device?.username ?? ''}
            currentGroupName={device?.groupName ?? null}
            busy={joinBusy}
            error={joinError}
            onSubmit={(name) => void handleJoin(name)}
          />
        )}

        {device && (
          <ProfileModal
            isOpen={profileOpen}
            onOpenChange={setProfileOpen}
            device={device}
            onRename={handleRename}
            onOpenAdmin={() => setAdminOpen(true)}
          />
        )}

        {NO_LINK_MODE === 'block' && !device && !isAdmin && !joinOpen && !adminOpen && (
          <div
            role="dialog"
            aria-modal="true"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 50,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 24,
              background: 'var(--rec-bg, #F7F5F2)',
            }}
          >
            <div className="rec-card" style={{ maxWidth: 360, textAlign: 'center' }}>
              <p style={{ fontWeight: 700, margin: '0 0 8px' }}>개발자에게 링크를 요청하세요</p>
              <p style={{ margin: '0 0 12px' }}>CloverDrive는 단톡방에서 받은 링크로만 들어올 수 있어요.</p>
              <button type="button" className="rec-pill" onClick={() => setAdminOpen(true)}>
                관리자
              </button>
            </div>
          </div>
        )}

        <EditRecordingModal
          recording={editingRecording}
          subjects={subjects}
          onClose={() => setEditingRecording(null)}
          onSave={handleAdminUpdateRecording}
          onSetVisibility={handleSetVisibility}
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
          recordings={recordings}
          subjects={subjects}
          onHideRecording={handleAdminToggleHideCard}
          initialTab={adminInitialTab}
          onAddSubject={handleAddSubject}
          onUpdateSettings={handleUpdateSettings}
          onResetDemo={handleResetDemo}
        />
      </div>
    </Theme>
  );
}

export default App;
