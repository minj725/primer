import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import type { Recording, Subject } from '../types/recording';
import {
  extractPrimaryWeekNumber,
  getWeekDisplayLabel,
  sortRecordingsForSession,
} from '../utils/ranking';
import { RecordingCard } from './RecordingCard';

interface RecordingListProps {
  subject: Subject | undefined;
  recordings: Recording[];
  selectedWeekLabel: string;
  likeCounts: Record<string, number>;
  likedIds: Set<string>;
  onToggleLike: (recordingId: string) => void;
  onOpenUpload: () => void;
  isAdmin?: boolean;
  onAdminEdit?: (recording: Recording) => void;
  onAdminToggleHide?: (recording: Recording) => void;
}

export function RecordingList({
  subject,
  recordings,
  selectedWeekLabel,
  likeCounts,
  likedIds,
  onToggleLike,
  onOpenUpload,
  isAdmin = false,
  onAdminEdit,
  onAdminToggleHide,
}: RecordingListProps) {
  const repDuration = subject?.typicalDurationMin ?? 150;

  if (recordings.length === 0) {
    return (
      <section className="rec-card" aria-label="녹음 목록 비어 있음">
        <VStack gap={2} hAlign="center" padding={4}>
          <Heading level={3}>
            아직 등록된 녹음이 없어요
          </Heading>
          <Text type="supporting" size="sm" justify="center">
            오른쪽 위 녹음 올리기 버튼으로 링크나 카톡 내보내기 파일을 올려 주세요
          </Text>
          <button type="button" className="rec-pill" onClick={onOpenUpload}>
            + 첫 녹음 올리기
          </button>
        </VStack>
      </section>
    );
  }

  const grouped = new Map<string, Recording[]>();
  for (const rec of recordings) {
    const label = getWeekDisplayLabel(rec);
    const list = grouped.get(label) ?? [];
    list.push(rec);
    grouped.set(label, list);
  }

  const sortedWeekLabels = [...grouped.keys()].sort((a, b) => {
    const numA = extractPrimaryWeekNumber(a) ?? 0;
    const numB = extractPrimaryWeekNumber(b) ?? 0;
    if (numB !== numA) return numB - numA;
    return a.localeCompare(b, 'ko');
  });

  return (
    <VStack gap={4}>
      {sortedWeekLabels.map((weekLabel) => {
        const items = grouped.get(weekLabel) ?? [];
        const ranked = sortRecordingsForSession(items, likeCounts, repDuration);

        return (
          <section key={weekLabel} aria-label={`${subject?.name ?? ''} ${weekLabel}`}>
            <div className="rec-section-header">
              <Heading level={2} weight="bold">
                {subject?.name ?? ''} {weekLabel}
              </Heading>
              <Text type="supporting" size="sm">
                총 {ranked.length}개 녹음
                {selectedWeekLabel === 'ALL' ? '' : ' 전체 녹음과 길이 추천순 정렬'}
              </Text>
            </div>

            <div className="rec-cards-grid">
              {ranked.map((item) => (
                <RecordingCard
                  key={item.recording.id}
                  item={item}
                  liked={likedIds.has(item.recording.id)}
                  onToggleLike={onToggleLike}
                  isAdmin={isAdmin}
                  onAdminEdit={onAdminEdit}
                  onAdminToggleHide={onAdminToggleHide}
                />
              ))}
            </div>
          </section>
        );
      })}
    </VStack>
  );
}
