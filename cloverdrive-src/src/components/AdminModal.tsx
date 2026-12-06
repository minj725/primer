import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import type {
  ActivityLog,
  ActivityLogAction,
  AppSettings,
  Subject,
  SubjectCategory,
} from '../types/recording';

interface AdminModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  isCloudMode: boolean;
  adminPin: string | null;
  settings: AppSettings;
  onVerifyPin: (pin: string) => Promise<boolean>;
  onAdminUnlocked: (pin: string) => void;
  onAdminLogout: () => void;
  onLoadLogs: (pin: string) => Promise<ActivityLog[]>;
  onAddSubject: (pin: string, subject: Omit<Subject, 'id'>) => Promise<boolean>;
  onUpdateSettings: (
    pin: string,
    partial: { semesterStartDate?: string; newPin?: string },
  ) => Promise<boolean>;
  onResetDemo: () => void;
}

const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'] as const;

const ACTION_META: Record<
  ActivityLogAction,
  { label: string; variant: 'success' | 'info' | 'warning' | 'neutral' }
> = {
  create: { label: '등록', variant: 'success' },
  refresh: { label: '갱신', variant: 'info' },
  admin_edit: { label: '수정', variant: 'info' },
  hide: { label: '숨김', variant: 'warning' },
  restore: { label: '복원', variant: 'neutral' },
};

const SOURCE_LABELS: Record<string, string> = {
  bookmarklet: '북마클릿',
  kakao: '카톡',
  admin: '관리자',
  web: '웹',
};

function formatKstLogTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('ko-KR', {
      timeZone: 'Asia/Seoul',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export function AdminModal({
  isOpen,
  onOpenChange,
  isCloudMode,
  adminPin,
  settings,
  onVerifyPin,
  onAdminUnlocked,
  onAdminLogout,
  onLoadLogs,
  onAddSubject,
  onUpdateSettings,
  onResetDemo,
}: AdminModalProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'logs' | 'subjects' | 'settings'>('logs');

  // Activity logs
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  // New subject form
  const [subjName, setSubjName] = useState('');
  const [subjCategory, setSubjCategory] = useState<SubjectCategory>('전공선택');
  const [subjAliases, setSubjAliases] = useState('');
  const [subjWeekday, setSubjWeekday] = useState<0 | 1 | 2 | 3 | 4 | 5 | 6>(2);
  const [subjStart, setSubjStart] = useState('09:00');
  const [subjEnd, setSubjEnd] = useState('11:45');
  const [subjMsg, setSubjMsg] = useState<{ status: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Settings form
  const [startDateInput, setStartDateInput] = useState(settings.semesterStartDate);
  const [newPinInput, setNewPinInput] = useState('');
  const [settingsMsg, setSettingsMsg] = useState<{
    status: 'success' | 'error';
    text: string;
  } | null>(null);

  const refreshLogs = useCallback(
    async (pin: string) => {
      setLogsLoading(true);
      try {
        const list = await onLoadLogs(pin);
        setLogs(list);
      } finally {
        setLogsLoading(false);
      }
    },
    [onLoadLogs],
  );

  useEffect(() => {
    if (isOpen && adminPin && tab === 'logs') {
      void refreshLogs(adminPin);
    }
  }, [isOpen, adminPin, tab, refreshLogs]);

  useEffect(() => {
    if (!isOpen) return;
    setStartDateInput(settings.semesterStartDate);
    setNewPinInput('');
  }, [isOpen, settings.semesterStartDate]);

  const handleClose = (open: boolean) => {
    if (!open) {
      setPinError('');
      setSubjMsg(null);
      setSettingsMsg(null);
    }
    onOpenChange(open);
  };

  const handleUnlock = async () => {
    const cleanPin = pinInput.trim();
    if (!cleanPin || verifying) return;
    setVerifying(true);
    setPinError('');
    try {
      const ok = await onVerifyPin(cleanPin);
      if (ok) {
        onAdminUnlocked(cleanPin);
        setPinInput('');
      } else {
        setPinError('비밀번호가 맞지 않아요.');
      }
    } catch {
      setPinError('확인 중 오류가 발생했어요.');
    } finally {
      setVerifying(false);
    }
  };

  const handleCreateSubject = async () => {
    if (!adminPin || busy) return;
    const cleanName = subjName.trim();
    if (!cleanName) {
      setSubjMsg({ status: 'error', text: '과목 이름을 입력해 주세요.' });
      return;
    }
    setBusy(true);
    setSubjMsg(null);
    try {
      const aliases = subjAliases
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const ok = await onAddSubject(adminPin, {
        name: cleanName,
        category: subjCategory,
        aliases,
        slots: [{ weekday: subjWeekday, start: subjStart, end: subjEnd }],
        typicalDurationMin: 120,
      });

      if (ok) {
        setSubjName('');
        setSubjAliases('');
        setSubjMsg({ status: 'success', text: `'${cleanName}' 과목을 추가했어요.` });
      } else {
        setSubjMsg({
          status: 'error',
          text: '과목 추가에 실패했어요. 관리자 권한을 확인해 주세요.',
        });
      }
    } catch {
      setSubjMsg({ status: 'error', text: '과목 추가 중 오류가 발생했어요.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!adminPin || busy) return;
    setBusy(true);
    setSettingsMsg(null);
    try {
      const nextPin = newPinInput.trim();
      const ok = await onUpdateSettings(adminPin, {
        semesterStartDate: startDateInput || settings.semesterStartDate,
        newPin: nextPin || undefined,
      });
      if (ok) {
        if (nextPin) onAdminUnlocked(nextPin);
        setNewPinInput('');
        setSettingsMsg({ status: 'success', text: '설정을 저장했어요.' });
      } else {
        setSettingsMsg({ status: 'error', text: '설정 저장에 실패했어요.' });
      }
    } catch {
      setSettingsMsg({ status: 'error', text: '설정 저장 중 오류가 발생했어요.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={handleClose}
      width={620}
      maxHeight="85dvh"
      purpose="form"
      padding={0}
    >
      <div className="rec-modal-shell">
        <div className="rec-modal-header">
          <div className="rec-modal-title-group">
            <Heading level={2} weight="bold">
              관리자 모드
            </Heading>
            <Text type="supporting" size="sm">
              활동 로그 조회 과목 추가 개강일 설정
            </Text>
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
          {!adminPin ? (
            <VStack gap={3}>
              <Banner
                status="info"
                title="관리자 비밀번호를 입력하면 메인 화면에서 바로 수정할 수 있어요"
                description="로그인 후 각 녹음 카드 오른쪽 위 점 세 개(⋮) 버튼으로 정보를 수정하거나 숨길 수 있어요."
                collapsible={false}
              />
              {pinError && <Banner status="error" title={pinError} collapsible={false} />}
              <form onSubmit={(e) => e.preventDefault()} autoComplete="on">
                <div className="rec-field">
                  <label className="rec-field-label" htmlFor="admin-pin-input">
                    관리자 비밀번호
                  </label>
                  <HStack gap={2} align="center">
                    <input
                      type="text"
                      name="username"
                      autoComplete="username"
                      value="관리자"
                      readOnly
                      tabIndex={-1}
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        width: 1,
                        height: 1,
                        opacity: 0,
                        pointerEvents: 'none',
                      }}
                    />
                    <input
                      id="admin-pin-input"
                      name="cloverdrive_admin_pin"
                      type="password"
                      autoComplete="current-password"
                      className="rec-native-input"
                      style={{ flex: 1 }}
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          void handleUnlock();
                        }
                      }}
                      placeholder="비밀번호 입력"
                    />
                    <div style={{ flexShrink: 0 }}>
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={verifying}
                        label="확인 ↵"
                        onClick={handleUnlock}
                      />
                    </div>
                  </HStack>
                </div>
              </form>
            </VStack>
          ) : (
            <VStack gap={3}>
              <SegmentedControl
                label="관리자 탭"
                layout="fill"
                size="sm"
                value={tab}
                onChange={(val) => {
                  if (val === 'logs' || val === 'subjects' || val === 'settings') {
                    setTab(val);
                  }
                }}
              >
                <SegmentedControlItem value="logs" label="활동 로그" />
                <SegmentedControlItem value="subjects" label="과목 추가" />
                <SegmentedControlItem value="settings" label="설정" />
              </SegmentedControl>

              {tab === 'logs' && (
                <VStack gap={3}>
                  <Banner
                    status="info"
                    title="각 녹음의 수정과 숨김은 메인 화면 카드 오른쪽 위(⋮) 메뉴에서 바로 할 수 있어요"
                    collapsible={false}
                  />

                  <HStack justify="between" align="center">
                    <Text type="supporting" size="sm">
                      최근 기록 {logs.length}건
                    </Text>
                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={logsLoading}
                      label="새로고침"
                      onClick={() => void refreshLogs(adminPin)}
                    />
                  </HStack>

                  {logsLoading && logs.length === 0 ? (
                    <Text type="supporting" size="sm">
                      활동 로그를 불러오는 중이에요...
                    </Text>
                  ) : logs.length === 0 ? (
                    <Text type="supporting" size="sm">
                      아직 기록된 활동 로그가 없어요.
                    </Text>
                  ) : (
                    <div className="rec-log-list">
                      {logs.map((entry) => {
                        const meta = ACTION_META[entry.action] ?? ACTION_META.create;
                        return (
                          <div key={entry.id} className="rec-log-row">
                            <div className="rec-card-top">
                              <div className="rec-badge-row">
                                <Badge variant={meta.variant} label={meta.label} />
                                <Badge
                                  variant="neutral"
                                  label={SOURCE_LABELS[entry.source] ?? entry.source}
                                />
                                <Text type="label" size="sm" weight="semibold">
                                  {entry.actor}
                                </Text>
                              </div>
                              <span className="rec-meta-label">
                                {formatKstLogTime(entry.createdAt)}
                              </span>
                            </div>
                            <Text type="supporting" size="sm">
                              {entry.summary}
                            </Text>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </VStack>
              )}

              {tab === 'subjects' && (
                <VStack gap={3}>
                  {subjMsg && (
                    <Banner status={subjMsg.status} title={subjMsg.text} collapsible={false} />
                  )}
                  <div className="rec-form-grid">
                    <div className="rec-field">
                      <label className="rec-field-label" htmlFor="new-subj-name">
                        새 과목 이름 (예: 범죄와사회)
                      </label>
                      <input
                        id="new-subj-name"
                        type="text"
                        className="rec-native-input"
                        value={subjName}
                        onChange={(e) => setSubjName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            void handleCreateSubject();
                          }
                        }}
                        placeholder="과목 이름"
                      />
                    </div>

                    <div className="rec-field">
                      <label className="rec-field-label" htmlFor="new-subj-cat">
                        구분
                      </label>
                      <select
                        id="new-subj-cat"
                        className="rec-native-select"
                        value={subjCategory}
                        onChange={(e) => setSubjCategory(e.target.value as SubjectCategory)}
                      >
                        <option value="전공필수">전공필수</option>
                        <option value="전공선택">전공선택</option>
                        <option value="교양">교양</option>
                      </select>
                    </div>

                    <div className="rec-field">
                      <label className="rec-field-label" htmlFor="new-subj-alias">
                        줄임말 (쉼표로 구분)
                      </label>
                      <input
                        id="new-subj-alias"
                        type="text"
                        className="rec-native-input"
                        value={subjAliases}
                        onChange={(e) => setSubjAliases(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            void handleCreateSubject();
                          }
                        }}
                        placeholder="예: 범사"
                      />
                    </div>

                    <div className="rec-field">
                      <label className="rec-field-label" htmlFor="new-subj-day">
                        요일 및 시작 종료 시간
                      </label>
                      <HStack gap={1}>
                        <select
                          id="new-subj-day"
                          className="rec-native-select"
                          value={subjWeekday}
                          onChange={(e) =>
                            setSubjWeekday(
                              Number.parseInt(e.target.value, 10) as 0 | 1 | 2 | 3 | 4 | 5 | 6,
                            )
                          }
                        >
                          {WEEKDAY_NAMES.map((day, idx) => (
                            <option key={day} value={idx}>
                              {day}요일
                            </option>
                          ))}
                        </select>
                        <input
                          type="time"
                          className="rec-native-input"
                          value={subjStart}
                          onChange={(e) => setSubjStart(e.target.value)}
                        />
                        <input
                          type="time"
                          className="rec-native-input"
                          value={subjEnd}
                          onChange={(e) => setSubjEnd(e.target.value)}
                        />
                      </HStack>
                    </div>
                  </div>

                  <HStack justify="end">
                    <Button
                      variant="primary"
                      size="sm"
                      isLoading={busy}
                      label="과목 추가하기 ↵"
                      onClick={handleCreateSubject}
                    />
                  </HStack>
                </VStack>
              )}

              {tab === 'settings' && (
                <VStack gap={3}>
                  {settingsMsg && (
                    <Banner
                      status={settingsMsg.status}
                      title={settingsMsg.text}
                      collapsible={false}
                    />
                  )}
                  <div className="rec-form-grid">
                    <div className="rec-field">
                      <label className="rec-field-label" htmlFor="setting-start-date">
                        2학기 개강일 (주차 자동 계산 기준)
                      </label>
                      <input
                        id="setting-start-date"
                        type="date"
                        className="rec-native-input"
                        value={startDateInput}
                        onChange={(e) => setStartDateInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            void handleSaveSettings();
                          }
                        }}
                      />
                    </div>
                    <div className="rec-field">
                      <label className="rec-field-label" htmlFor="setting-admin-pin">
                        새 관리자 비밀번호 (바꿀 때만 입력)
                      </label>
                      <input
                        id="setting-admin-pin"
                        name="cloverdrive_new_admin_pin"
                        type="password"
                        autoComplete="new-password"
                        data-1p-ignore="true"
                        data-lpignore="true"
                        className="rec-native-input"
                        value={newPinInput}
                        onChange={(e) => setNewPinInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            void handleSaveSettings();
                          }
                        }}
                        placeholder="유지하려면 비워두기"
                      />
                    </div>
                  </div>

                  <HStack gap={2} justify="between" wrap="wrap">
                    <HStack gap={2} wrap="wrap">
                      <Button
                        variant="secondary"
                        size="sm"
                        label="관리자 로그아웃"
                        onClick={() => {
                          onAdminLogout();
                          handleClose(false);
                        }}
                      />
                      {!isCloudMode && (
                        <Button
                          variant="destructive"
                          size="sm"
                          label="샘플 데이터로 초기화"
                          onClick={() => {
                            onResetDemo();
                            setSettingsMsg({
                              status: 'success',
                              text: '샘플 데이터로 초기화했어요.',
                            });
                          }}
                        />
                      )}
                    </HStack>
                    <Button
                      variant="primary"
                      size="sm"
                      isLoading={busy}
                      label="설정 저장 ↵"
                      onClick={handleSaveSettings}
                    />
                  </HStack>
                </VStack>
              )}
            </VStack>
          )}
        </div>
      </div>
    </Dialog>
  );
}
