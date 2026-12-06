import { useEffect, useState } from 'react';

// 다크 화면 (2026-12-06): 화면 색은 index.html 첫 스크립트와 primer-nav.js 의 "다크 화면" 스위치가 정한다.
// Astryx <Theme mode> 가 <html data-theme> 를 다시 쓰므로, 그 값을 읽어 Theme 에 그대로 넘긴다.
export type PrimerThemeMode = 'light' | 'dark';

function readMode(): PrimerThemeMode {
  try {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function usePrimerTheme(): PrimerThemeMode {
  const [mode, setMode] = useState<PrimerThemeMode>(readMode);
  useEffect(() => {
    const onChange = (e: Event) => {
      const t = (e as CustomEvent<{ theme?: string }>).detail?.theme;
      setMode(t === 'dark' ? 'dark' : 'light');
    };
    document.addEventListener('primer-theme-change', onChange);
    return () => document.removeEventListener('primer-theme-change', onChange);
  }, []);
  return mode;
}
