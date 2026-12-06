import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import type { Subject } from '../types/recording';

export interface WeekOption {
  label: string;
  count: number;
}

interface SubjectWeekNavProps {
  subjects: Subject[];
  subjectCounts: Record<string, number>;
  selectedSubjectId: string;
  onSelectSubject: (subjectId: string) => void;
  weekOptions: WeekOption[];
  selectedWeekLabel: string;
  onSelectWeek: (weekLabel: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  isAdmin?: boolean;
  showHidden?: boolean;
  hiddenCount?: number;
  onToggleShowHidden?: () => void;
}

export function SubjectWeekNav({
  subjects,
  subjectCounts,
  selectedSubjectId,
  onSelectSubject,
  weekOptions,
  selectedWeekLabel,
  onSelectWeek,
  searchQuery,
  onSearchChange,
  isAdmin = false,
  showHidden = false,
  hiddenCount = 0,
  onToggleShowHidden,
}: SubjectWeekNavProps) {
  return (
    <section className="rec-nav-panel" aria-label="과목 및 주차 필터">
      <div className="rec-field">
        <Text type="supporting" size="sm" weight="semibold">
          과목 선택
        </Text>
        <div className="rec-pill-row" role="group" aria-label="과목 목록">
          {subjects.map((subject) => {
            const active = subject.id === selectedSubjectId;
            const count = subjectCounts[subject.id] ?? 0;
            return (
              <button
                key={subject.id}
                type="button"
                className="rec-pill"
                aria-pressed={active}
                onClick={() => onSelectSubject(subject.id)}
              >
                <span>{subject.name}</span>
                <span className="rec-pill-count">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rec-field">
        <Text type="supporting" size="sm" weight="semibold">
          주차 선택
        </Text>
        <div className="rec-pill-row" role="group" aria-label="주차 목록">
          <button
            type="button"
            className="rec-week-pill"
            aria-pressed={selectedWeekLabel === 'ALL'}
            onClick={() => onSelectWeek('ALL')}
          >
            전체 주차
          </button>
          {weekOptions.map((opt) => (
            <button
              key={opt.label}
              type="button"
              className="rec-week-pill"
              aria-pressed={selectedWeekLabel === opt.label}
              onClick={() => onSelectWeek(opt.label)}
            >
              {opt.label} ({opt.count})
            </button>
          ))}
        </div>
      </div>

      <TextInput
        label="녹음자 교수님 메모 검색"
        isLabelHidden
        type="search"
        autoComplete="off"
        enterKeyHint="search"
        size="sm"
        value={searchQuery}
        onChange={onSearchChange}
        placeholder="교수님 성함, 녹음자 이름, 메모로 찾기"
        hasClear
      />

      {isAdmin && hiddenCount > 0 && onToggleShowHidden && (
        <div className="rec-pill-row">
          <button
            type="button"
            className="rec-week-pill"
            aria-pressed={showHidden}
            onClick={onToggleShowHidden}
          >
            숨긴 녹음 보기 ({hiddenCount})
          </button>
        </div>
      )}
    </section>
  );
}
