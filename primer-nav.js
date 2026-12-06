// Primer 서비스 목록 + 서비스 전환 버튼
// 이 파일 하나만 고치면 모든 Primer 서비스의 전환 메뉴(오른쪽 위 점 9개 버튼)가 같이 바뀝니다.
// 배포 위치: minj725.github.io/primer/primer-nav.js
//
// 1) 서비스 목록: 아래 services에 한 줄씩 적습니다.
//    name(이름)과 url(https:// 로 시작)은 꼭 있어야 하고, id와 desc(한 줄 설명)는 있으면 좋습니다.
//    id는 "지금 여기" 표시에 씁니다. 주소가 바뀌어도 id는 바꾸지 않습니다.
// 2) 전환 버튼: 각 서비스 화면에 <primer-switcher current="서비스 id"></primer-switcher> 를 넣고
//    이 파일을 <script src="/primer/primer-nav.js" defer></script> 로 불러오면 버튼이 그려집니다.
//    색은 그 화면의 --primer-* 색 값(없으면 먼작기 라이트 색)을 따라갑니다.
//    버튼을 열 때 primer-nav-open, 다른 서비스로 갈 때 primer-nav-go(detail.id) 이벤트를 냅니다.
window.PRIMER_NAV = {
  version: 1,
  services: [
    { id: 'meonjakgi', name: '먼작기', desc: '작년 기출 변형 N제와 4초 O/X 릴스', url: 'https://minj725.github.io/primer/' },
    { id: 'cloverdrive', name: 'CloverDrive', desc: '과목과 주차별로 모은 강의 녹음', url: 'https://minj725.github.io/primer/cloverdrive/' }
    // Notes Live는 서버 연결 뒤 배포(#18)하는 날 아래 줄의 // 를 지우고 위 줄 끝에 쉼표를 붙입니다.
    // { id: 'notes-live', name: 'Notes Live', desc: '수업 들으며 쓰는 필기', url: 'https://minj725.github.io/primer/notes-live/' }
  ]
};

(function () {
  'use strict';
  try {
    if (!window.customElements || !window.HTMLElement || customElements.get('primer-switcher')) return;
  } catch (e) { return; }

  function cleanServices(list) {
    var out = [];
    if (!Array.isArray(list)) return out;
    list.forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      if (typeof it.name !== 'string' || typeof it.url !== 'string') return;
      if (!it.name || it.url.indexOf('https://') !== 0) return;
      out.push({
        id: typeof it.id === 'string' ? it.id : '',
        name: it.name,
        desc: typeof it.desc === 'string' ? it.desc : '',
        url: it.url
      });
    });
    return out;
  }

  var CSS = [
    ':host{position:relative;display:inline-flex;flex:0 0 auto;vertical-align:middle;',
    '--_a:var(--primer-accent,#8b0029);--_as:var(--primer-accent-soft,#f3e2e7);',
    '--_s:var(--primer-surface,#fff);--_i:var(--primer-ink,#221a1c);--_m:var(--primer-muted,#6f6467);',
    '--_l:var(--primer-line,#ddd6cc);--_sh:var(--primer-shadow,0 10px 30px rgba(34,26,28,.16),0 2px 6px rgba(34,26,28,.08))}',
    ':host([hidden]){display:none!important}',
    '*{box-sizing:border-box}',
    '.btn{position:relative;width:36px;height:36px;padding:0;margin:0;border:1.5px solid var(--_l);border-radius:999px;',
    'background:var(--_s);color:var(--_a);display:flex;align-items:center;justify-content:center;cursor:pointer;',
    'font:inherit;-webkit-tap-highlight-color:transparent;transition:background-color .15s,border-color .15s}',
    '.btn::before{content:"";position:absolute;inset:-5px;border-radius:999px}',
    '.btn:hover,.btn[aria-expanded="true"]{background:var(--_as);border-color:var(--_a)}',
    '.btn:focus-visible{outline:2px solid var(--_a);outline-offset:2px}',
    '.btn svg{width:16px;height:16px;display:block}',
    '.panel{position:absolute;right:0;top:calc(100% + 8px);z-index:1000;width:288px;max-width:calc(100vw - 24px);',
    'background:var(--_s);color:var(--_i);border:1px solid var(--_l);border-radius:14px;box-shadow:var(--_sh);',
    'padding:6px;display:flex;flex-direction:column;gap:2px;text-align:left;font-size:14px;line-height:1.45}',
    '.panel[hidden]{display:none}',
    '.title{display:flex;align-items:center;gap:6px;padding:8px 10px 6px;font-weight:800;font-size:13px;letter-spacing:.06em;color:var(--_m)}',
    '.title b{color:var(--_a);font-weight:900;letter-spacing:0;font-size:15px}',
    '.row{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:10px;align-items:center;min-height:52px;',
    'padding:8px 10px;border-radius:10px;color:var(--_i);text-decoration:none;outline:none}',
    '.row:hover,.row:focus-visible{background:var(--_as)}',
    '.row:focus-visible{box-shadow:inset 0 0 0 2px var(--_a)}',
    '.name{grid-column:1;font-weight:700;font-size:15px}',
    '.desc{grid-column:1;color:var(--_m);font-size:12.5px;word-break:keep-all}',
    '.here,.go{grid-column:2;grid-row:1 / span 2;white-space:nowrap}',
    '.here{font-size:12px;font-weight:700;color:var(--_a);background:var(--_as);border-radius:999px;padding:3px 10px}',
    '.go{width:16px;height:16px;color:var(--_m)}',
    '.row[aria-current="page"]{cursor:default}',
    '.row[aria-current="page"]:hover{background:transparent}',
    '@media (prefers-reduced-motion:no-preference){.panel:not([hidden]){animation:pin .14s ease-out}',
    '@keyframes pin{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}}'
  ].join('');

  var DOTS = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">' +
    [2, 8, 14].map(function (y) { return [2, 8, 14].map(function (x) { return '<circle cx="' + x + '" cy="' + y + '" r="1.6"/>'; }).join(''); }).join('') +
    '</svg>';
  var ARROW = '<svg class="go" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h6.5V10M12.5 3.5 4 12"/></svg>';

  class PrimerSwitcher extends HTMLElement {}

  PrimerSwitcher.prototype.connectedCallback = function () {
    try { this._setup(); } catch (e) { try { console.warn('Primer 전환 버튼을 그리지 못했어요:', e); } catch (_) {} }
  };
  PrimerSwitcher.prototype.disconnectedCallback = function () {
    try {
      if (this._onDoc) document.removeEventListener('pointerdown', this._onDoc, true);
      if (this._onKey) document.removeEventListener('keydown', this._onKey, true);
    } catch (e) {}
  };

  PrimerSwitcher.prototype._setup = function () {
    var self = this;
    var current = this.getAttribute('current') || '';
    var services = cleanServices(window.PRIMER_NAV && window.PRIMER_NAV.services);
    var others = services.filter(function (s) { return s.id !== current; });
    // 갈 곳이 자기 하나뿐이면 버튼을 숨긴다
    if (!others.length) { this.hidden = true; return; }
    this.hidden = false;

    var root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    root.innerHTML = '';
    var style = document.createElement('style');
    style.textContent = CSS;
    root.appendChild(style);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.setAttribute('aria-label', 'Primer 서비스');
    btn.setAttribute('title', 'Primer 서비스');
    btn.setAttribute('aria-haspopup', 'true');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'primer-nav-panel');
    btn.innerHTML = DOTS;
    root.appendChild(btn);

    var panel = document.createElement('div');
    panel.className = 'panel';
    panel.id = 'primer-nav-panel';
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', 'Primer 서비스 목록');
    panel.hidden = true;
    var title = document.createElement('div');
    title.className = 'title';
    var b = document.createElement('b');
    b.textContent = 'Primer';
    title.appendChild(b);
    panel.appendChild(title);

    services.forEach(function (sv) {
      var a = document.createElement('a');
      a.className = 'row';
      a.href = sv.url;
      var nm = document.createElement('span');
      nm.className = 'name';
      nm.textContent = sv.name;
      a.appendChild(nm);
      if (sv.desc) {
        var ds = document.createElement('span');
        ds.className = 'desc';
        ds.textContent = sv.desc;
        a.appendChild(ds);
      }
      if (sv.id && sv.id === current) {
        a.setAttribute('aria-current', 'page');
        var here = document.createElement('span');
        here.className = 'here';
        here.textContent = '지금 여기';
        a.appendChild(here);
        a.addEventListener('click', function (e) { e.preventDefault(); self._close(true); });
      } else {
        a.target = '_blank';
        a.rel = 'noopener';
        a.insertAdjacentHTML('beforeend', ARROW);
        a.addEventListener('click', function () {
          self._emit('primer-nav-go', { id: sv.id, url: sv.url });
          setTimeout(function () { self._close(false); }, 0);
        });
      }
      panel.appendChild(a);
    });
    root.appendChild(panel);

    this._btn = btn;
    this._panel = panel;
    btn.addEventListener('click', function (e) {
      if (panel.hidden) self._open(e && e.detail === 0);
      else self._close(false);
    });
    panel.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var rows = Array.prototype.slice.call(panel.querySelectorAll('a.row'));
      var i = rows.indexOf(root.activeElement);
      if (i < 0) return;
      e.preventDefault();
      var n = rows[(i + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length];
      try { n.focus(); } catch (_) {}
    });
    if (!this._onDoc) {
      this._onDoc = function (e) {
        if (!self._panel || self._panel.hidden) return;
        var path = e.composedPath ? e.composedPath() : [];
        if (path.indexOf(self) >= 0) return;
        self._close(false);
      };
      this._onKey = function (e) {
        if (e.key !== 'Escape' || !self._panel || self._panel.hidden) return;
        e.stopPropagation();
        self._close(true);
      };
    }
    document.addEventListener('pointerdown', this._onDoc, true);
    document.addEventListener('keydown', this._onKey, true);
  };

  PrimerSwitcher.prototype._emit = function (name, detail) {
    try { this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true, detail: detail || {} })); } catch (e) {}
  };
  PrimerSwitcher.prototype._open = function (viaKeyboard) {
    if (!this._panel) return;
    var panel = this._panel;
    panel.style.right = '';
    panel.hidden = false;
    // 버튼이 화면 오른쪽 끝에 있지 않아도 창이 화면 밖으로 나가지 않게 옮긴다
    try {
      var r = panel.getBoundingClientRect();
      var vw = document.documentElement.clientWidth || window.innerWidth;
      var shift = 0;
      if (r.left < 12) shift = r.left - 12;
      else if (r.right > vw - 12) shift = r.right - (vw - 12);
      if (shift) panel.style.right = shift + 'px';
    } catch (e) {}
    this._btn.setAttribute('aria-expanded', 'true');
    this._emit('primer-nav-open');
    if (viaKeyboard) {
      var first = this._panel.querySelector('a.row:not([aria-current])') || this._panel.querySelector('a.row');
      try { if (first) first.focus(); } catch (e) {}
    }
  };
  PrimerSwitcher.prototype._close = function (focusBtn) {
    if (!this._panel || this._panel.hidden) return;
    this._panel.hidden = true;
    this._btn.setAttribute('aria-expanded', 'false');
    if (focusBtn) { try { this._btn.focus(); } catch (e) {} }
  };

  try { customElements.define('primer-switcher', PrimerSwitcher); } catch (e) {}
})();
