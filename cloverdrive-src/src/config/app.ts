export const APP_NAME = 'CloverDrive';
export const APP_SUBTITLE = 'a Primer project';
export const BUILD_TAG = '261209c';

/** 그룹 링크 ?key=그룹 id. 서버 groups 표와 같게 */
export const GROUPS: Record<string, string> = {
  orche: '오케',
  beomsa: '범죄와사회',
  kumcbang: 'KUMC 알림방',
};

/** 그룹 링크 없이 들어온 사람: 'global-only' = 서민재 녹음만 보기, 'block' = 화면을 막고 링크 요청 안내 */
export const NO_LINK_MODE: 'global-only' | 'block' = 'global-only';
