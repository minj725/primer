/**
 * GoatCounter 이벤트. 앞머리 cd-, 이 브라우저에서 이름마다 한 번만 센다(localStorage cd_gc_v1, index.html과 같은 저장소).
 * 이벤트 목록은 맥 Primer_집계_이벤트_설명서.md 참고.
 */
export function gcOnce(name: string): void {
  try {
    const k = name.replace(/^cd-/, '');
    const s = JSON.parse(localStorage.getItem('cd_gc_v1') || '{}') as Record<string, number>;
    if (s[k]) return;
    const g = (window as unknown as { goatcounter?: { count?: (o: object) => void } }).goatcounter;
    if (!g || typeof g.count !== 'function') return;
    g.count({ path: name, title: name, event: true });
    s[k] = 1;
    localStorage.setItem('cd_gc_v1', JSON.stringify(s));
  } catch {
    // ignore
  }
}

/** count.js가 늦게 오면 잠깐 기다렸다 센다 */
export function gcOnceSoon(name: string): void {
  let tries = 0;
  const tick = () => {
    const g = (window as unknown as { goatcounter?: { count?: unknown } }).goatcounter;
    if (g && typeof g.count === 'function') return gcOnce(name);
    if (++tries < 20) window.setTimeout(tick, 500);
  };
  tick();
}
