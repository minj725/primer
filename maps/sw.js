// 한 번 열면 인터넷이 없어도 열리게 저장해 둔다. 새 판이 나오면 다음에 열 때 바뀐다
// 정식판(/)과 시험판(/test/)은 같은 주소 아래라 저장해 둔 파일이 한곳에 모인다. 이름에 자기 폴더를 넣어 상대 판의 파일은 건드리지 않는다
const HERE = new URL('./', location).pathname, MINE = `med-nav-${HERE}-`, NAME = MINE + 'cf9d6b2698', FILES = ['./', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(MINE) && k !== NAME).map(k => caches.delete(k)))).then(() => clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(HERE) || u.pathname.startsWith(HERE + 'test/')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(NAME).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.open(NAME).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || c.match('./')))));
});
