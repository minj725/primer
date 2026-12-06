// Primer 서비스 전환 버튼(<primer-switcher>)을 TSX에서 쓰기 위한 선언.
// 실제 모양과 동작은 저장소 맨 위 primer-nav.js 가 정한다.
import 'react';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'primer-switcher': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        current?: string;
        look?: string;
        'theme-toggle'?: string;
      };
    }
  }
}
