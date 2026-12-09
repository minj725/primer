import { useState } from 'react';

export type InAppKind = 'kakao' | 'line' | 'instagram' | 'facebook' | 'threads';

const APP_NAME: Record<InAppKind, string> = {
  kakao: '카톡',
  line: '라인',
  instagram: '인스타그램',
  facebook: '페이스북',
  threads: '스레드',
};

/** 앱 안에 들어 있는 브라우저인지. 각 앱은 브라우저 정보에 자기 이름을 붙인다 */
export function detectInAppBrowser(): InAppKind | null {
  try {
    const ua = navigator.userAgent;
    if (/KAKAOTALK/i.test(ua)) return 'kakao';
    if (/\bLine\//i.test(ua)) return 'line';
    if (/Barcelona/i.test(ua)) return 'threads';
    if (/Instagram/i.test(ua)) return 'instagram';
    if (/FBAN|FBAV|FB_IAB|FBIOS|Messenger/i.test(ua)) return 'facebook';
    return null;
  } catch {
    return null;
  }
}

/** 예전 이름 유지 */
export function isKakaoInAppBrowser(): boolean {
  return detectInAppBrowser() === 'kakao';
}

function isAndroid(): boolean {
  try {
    return /Android/i.test(navigator.userAgent);
  } catch {
    return false;
  }
}

/** 자동으로 바깥 브라우저를 열 수 있는지. 아이폰 인스타, 페북, 스레드는 막혀 있어 안내만 한다 */
export function canAutoOpen(kind: InAppKind): boolean {
  return kind === 'kakao' || kind === 'line' || isAndroid();
}

/** 바깥 브라우저(크롬, 사파리)를 연다. ?key= 도 그대로 따라간다 */
export function openInExternalBrowser(kind: InAppKind | null = detectInAppBrowser()): void {
  try {
    const href = window.location.href;
    if (kind === 'kakao') {
      window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(href)}`;
      return;
    }
    if (kind === 'line') {
      const u = new URL(href);
      if (u.searchParams.get('openExternalBrowser') === '1') return;
      u.searchParams.set('openExternalBrowser', '1');
      window.location.href = u.toString();
      return;
    }
    if (isAndroid()) {
      const noScheme = href.replace(/^https?:\/\//, '');
      window.location.href = `intent://${noScheme}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
    }
  } catch {
    // ignore
  }
}

/**
 * 카톡 내장 브라우저에서는 그룹 키를 만들지 않고 바깥 브라우저로 넘긴다.
 * 카톡에서 키를 만들면 크롬으로 옮겼을 때 이름을 또 정해야 하고, 같은 사람이 둘로 보이기 때문.
 */
export function KakaoEscape({ kind = 'kakao' }: { kind?: InAppKind }) {
  const app = APP_NAME[kind];
  const auto = canAutoOpen(kind);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 24,
        textAlign: 'center',
        fontFamily: 'system-ui, sans-serif',
        background: '#F7F5F2',
        color: '#221a1c',
        lineHeight: 1.6,
      }}
    >
      <h1 style={{ fontSize: 20, margin: 0 }}>크롬이나 사파리에서 열어 주세요</h1>
      <p style={{ margin: 0, maxWidth: 320 }}>
        {auto
          ? `${app} 안에서는 CloverDrive를 쓸 수 없어요. 아래 버튼을 눌러 주세요.`
          : `${app} 안에서는 CloverDrive를 쓸 수 없어요. 오른쪽 위 점 세 개(···) 메뉴에서 '외부 브라우저로 열기'를 눌러 주세요.`}
      </p>
      {auto && (<button
        type="button"
        onClick={() => openInExternalBrowser(kind)}
        style={{
          padding: '12px 20px',
          borderRadius: 10,
          border: 'none',
          background: '#8B0029',
          color: '#fff',
          fontSize: 16,
          fontWeight: 700,
        }}
      >
        다른 브라우저로 열기
      </button>)}
      <p style={{ margin: 0, maxWidth: 320, fontSize: 14, opacity: 0.75 }}>
        {auto
          ? "안 열리면 화면 구석의 점 세 개(⋮ 또는 ···) 메뉴에서 '다른 브라우저로 열기'를 눌러 주세요."
          : '메뉴가 없으면 주소를 복사해서 사파리나 크롬에 붙여 넣어 주세요.'}
      </p>
      <button
        type="button"
        onClick={() => void copy()}
        style={{
          padding: '8px 14px',
          borderRadius: 10,
          border: '1px solid #999',
          background: 'transparent',
          fontSize: 14,
        }}
      >
        {copied ? '주소를 복사했어요' : '주소 복사하기'}
      </button>
    </div>
  );
}
