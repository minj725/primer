import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { APP_SUBTITLE } from '../config/app';

interface GroupMenuProps {
  groupName: string;
  onLeave: () => void;
}

/** 로고 옆 '(그룹) 그룹으로 로그인됨 ▾'. 누르면 그룹 관련 메뉴(지금 그룹, 그룹에서 나가기). 이름 바꾸기는 오른쪽 이름 버튼이 맡는다 */
export function GroupMenu({ groupName, onLeave }: GroupMenuProps) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [popStyle, setPopStyle] = useState<CSSProperties>({});

  useEffect(() => {
    if (!open) {
      setConfirming(false);
      return;
    }
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    const onScroll = () => setOpen(false);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll);
    };
  }, [open]);

  return (
    <div className="rec-group-menu" ref={ref}>
      <button
        type="button"
        className="rec-group-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          // 화면 오른쪽을 넘지 않게 펼칠 자리를 정한다
          const r = e.currentTarget.getBoundingClientRect();
          const w = Math.min(300, window.innerWidth - 32);
          const left = Math.max(16, Math.min(r.left, window.innerWidth - 16 - w));
          setPopStyle({ position: 'fixed', top: r.bottom + 6, left, width: w });
          setOpen((v) => !v);
        }}
      >
        <b>{groupName}</b> 그룹으로 로그인됨 <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="rec-group-pop" role="menu" style={popStyle}>
          <div className="rec-group-pop-info">
            <b>{groupName}</b> 그룹 녹음과 서민재 녹음이 보여요.
            <div className="rec-group-pop-sub">CloverDrive, {APP_SUBTITLE}</div>
          </div>
          {!confirming ? (
            <button type="button" role="menuitem" className="rec-group-pop-item" onClick={() => setConfirming(true)}>
              그룹에서 나가기
            </button>
          ) : (
            <div className="rec-group-pop-confirm">
              <div>나가면 서민재 녹음만 보여요. 다시 들어오려면 단톡방 링크를 눌러야 해요.</div>
              <div className="rec-group-pop-actions">
                <button type="button" className="rec-group-pop-item" onClick={() => setConfirming(false)}>
                  취소
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="rec-group-pop-item rec-group-pop-danger"
                  onClick={() => {
                    setOpen(false);
                    onLeave();
                  }}
                >
                  나가기
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
