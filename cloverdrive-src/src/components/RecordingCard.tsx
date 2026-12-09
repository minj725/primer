import { gcOnce } from '../utils/gc';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { GROUPS } from '../config/app';
import { Button } from '@astryxdesign/core/Button';
import { TAG_LABELS, type Recording } from '../types/recording';
import { getWeekDisplayLabel, type RankedRecording } from '../utils/ranking';

interface RecordingCardProps {
  item: RankedRecording;
  liked: boolean;
  onToggleLike: (recordingId: string) => void;
  isAdmin?: boolean;
  onAdminEdit?: (recording: Recording) => void;
  onAdminToggleHide?: (recording: Recording) => void;
}

export function RecordingCard({
  item,
  liked,
  onToggleLike,
  isAdmin = false,
  onAdminEdit,
  onAdminToggleHide,
}: RecordingCardProps) {
  const { recording, likeCount, isBest, isOvertimeSuspected } = item;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointerDown = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <article
      className={`rec-card ${isBest ? 'rec-card-best' : ''} ${recording.hidden ? 'rec-card-hidden' : ''}`}
    >
      <div className="rec-card-top">
        <div className="rec-badge-row">
          {isBest && <span className="rec-best-pill">베스트 녹음</span>}
          <Badge variant="neutral" label={getWeekDisplayLabel(recording)} />
          {recording.tags.map((tag) => (
            <Badge
              key={tag}
              variant={
                tag === 'full' ? 'success' : tag === 'good-audio' ? 'info' : 'warning'
              }
              label={TAG_LABELS[tag]}
            />
          ))}
          {isOvertimeSuspected && <Badge variant="warning" label="시간 초과" />}
          {recording.hidden && <Badge variant="error" label="숨김 상태" />}
          {isAdmin && (
            <Badge
              variant="neutral"
              label={(recording.isGlobal ?? ['서민재', '민재'].includes(recording.recorder.replace(/\s+/g, ''))) ? '모두에게' : `${GROUPS[recording.groupId ?? 'orche'] ?? recording.groupId}만`}
            />
          )}
        </div>

        <div className="rec-card-top-right">
          <span className="rec-meta-label" title="클로바노트 녹음 생성일">
            {recording.lectureDate}
          </span>
          {isAdmin && (
            <div className="rec-kebab-wrap" ref={menuWrapRef}>
              <button
                type="button"
                className="rec-kebab-btn"
                aria-label="녹음 관리 메뉴"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                ⋮
              </button>
              {menuOpen && (
                <div className="rec-kebab-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="rec-kebab-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onAdminEdit?.(recording);
                    }}
                  >
                    정보 수정
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={`rec-kebab-item ${recording.hidden ? '' : 'rec-kebab-item-danger'}`}
                    onClick={() => {
                      setMenuOpen(false);
                      onAdminToggleHide?.(recording);
                    }}
                  >
                    {recording.hidden ? '숨김 해제 (복원)' : '녹음 숨기기'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="rec-meta-grid">
        <div className="rec-meta-item">
          <span className="rec-meta-label">녹음자</span>
          <span className="rec-meta-value">{recording.recorder || '익명'}</span>
        </div>

        {recording.professor && (
          <div className="rec-meta-item">
            <span className="rec-meta-label">교수님</span>
            <span className="rec-meta-value">{recording.professor}</span>
          </div>
        )}

        <div className="rec-meta-item">
          <span className="rec-meta-label">녹음 길이</span>
          <span className="rec-meta-value">
            {recording.durationMin ? `${recording.durationMin}분` : '시간 미입력'}
          </span>
        </div>
      </div>

      {recording.note && <div className="rec-note-box">{recording.note}</div>}

      <div className="rec-card-actions">
        <button
          type="button"
          className="rec-like-btn"
          aria-pressed={liked}
          onClick={() => onToggleLike(recording.id)}
        >
          <span aria-hidden="true">{liked ? '♥' : '♡'}</span>
          <span>{likeCount}</span>
        </button>

        <div className="rec-action-group">
          <Button
            variant={isBest ? 'primary' : 'secondary'}
            size="sm"
            label="클로바노트 열기"
            href={recording.url}
            onClick={(e) => {
              e.preventDefault();
              gcOnce('cd-open-clova');
              window.open(recording.url, '_blank', 'noopener,noreferrer');
            }}
          />
        </div>
      </div>
    </article>
  );
}
