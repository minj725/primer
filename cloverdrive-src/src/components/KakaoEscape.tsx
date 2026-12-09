import { useState } from 'react';

/** 카톡 안에서 열린 브라우저인지. 카톡은 브라우저 정보에 KAKAOTALK를 붙인다 */
export function isKakaoInAppBrowser(): boolean {
  try {
    return /KAKAOTALK/i.test(navigator.userAgent);
  } catch {
    return false;
  }
}

/** 카톡이 제공하는 주소로 기본 브라우저(크롬, 사파리)를 연다. ?key= 도 그대로 따라간다 */
export function openInExternalBrowser(): void {
  try {
    window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(window.location.href)}`;
  } catch {
    // ignore
  }
}

/**
 * 카톡 내장 브라우저에서는 그룹 키를 만들지 않고 바깥 브라우저로 넘긴다.
 * 카톡에서 키를 만들면 크롬으로 옮겼을 때 이름을 또 정해야 하고, 같은 사람이 둘로 보이기 때문.
 */
export function KakaoEscape() {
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
        카톡 안에서는 CloverDrive를 쓸 수 없어요. 아래 버튼을 눌러 주세요.
      </p>
      <button
        type="button"
        onClick={openInExternalBrowser}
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
      </button>
      <p style={{ margin: 0, maxWidth: 320, fontSize: 14, opacity: 0.75 }}>
        안 열리면 화면 구석의 점 세 개(⋮ 또는 ···) 메뉴에서 '다른 브라우저로 열기'를 눌러 주세요.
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
