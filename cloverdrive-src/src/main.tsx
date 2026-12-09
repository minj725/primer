import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { KakaoEscape, isKakaoInAppBrowser, openInExternalBrowser } from './components/KakaoEscape';
import './index.css';

const inKakao = isKakaoInAppBrowser();
if (inKakao) {
  // 카톡이면 바로 바깥 브라우저로 넘긴다. 안 넘어가면 아래 안내 화면이 남는다
  openInExternalBrowser();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>{inKakao ? <KakaoEscape /> : <App />}</StrictMode>,
);
