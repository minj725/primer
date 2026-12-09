import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { KakaoEscape, canAutoOpen, detectInAppBrowser, openInExternalBrowser } from './components/KakaoEscape';
import './index.css';
import { gcOnceSoon } from './utils/gc';

// 카톡, 라인, 인스타그램, 페이스북, 스레드 안의 브라우저에서는 그룹 키를 만들지 않는다
const inApp = detectInAppBrowser();
if (inApp) gcOnceSoon(`cd-inapp-${inApp}`);
if (inApp && canAutoOpen(inApp)) {
  // 넘길 수 있으면 바로 바깥 브라우저로. 안 넘어가면 아래 안내 화면이 남는다
  openInExternalBrowser(inApp);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>{inApp ? <KakaoEscape kind={inApp} /> : <App />}</StrictMode>,
);
