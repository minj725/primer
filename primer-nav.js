// Primer 서비스 목록 + 서비스 전환 버튼
// 이 파일 하나만 고치면 모든 Primer 서비스의 전환 메뉴(오른쪽 위 전환 버튼)와 /primer/ 첫 화면의 서비스 목록이 같이 바뀝니다.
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
    { id: 'meonjakgi', name: '먼작기', desc: '작년 기출 변형 N제와 4초 O/X 릴스', url: 'https://minj725.github.io/primer/meonjakgi/' },
    { id: 'cloverdrive', name: 'CloverDrive', desc: '과목과 주차별로 모은 강의 녹음', url: 'https://minj725.github.io/primer/cloverdrive/' },
    // soon: true 면 흐리게 "준비 중"으로 보이고 눌리지 않습니다. Notes Live 배포(#18) 날 soon: true 를 지웁니다.
    { id: 'notes-live', name: 'Notes Live', desc: '수업 들으며 쓰는 필기', url: 'https://minj725.github.io/primer/notes-live/', soon: true }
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
        url: it.url,
        soon: it.soon === true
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
    '.btn.look-logo,.btn.look-text,.btn.look-grid{width:auto;gap:4px;padding:0 9px 0 5px}',
    '.btn.look-text,.btn.look-grid{padding:0 9px 0 11px}',
    '.btn svg.logo{width:24px;height:24px}',
    '.btn svg.chev{width:12px;height:12px;color:var(--_m);transition:transform .15s}',
    '.btn[aria-expanded="true"] svg.chev{transform:rotate(180deg)}',
    '.lt{font-weight:800;font-size:14px;letter-spacing:-.01em;color:var(--_i)}',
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
    '.sep{height:1px;background:var(--_l);margin:4px 8px}',
    '.trow{width:100%;border:0;background:transparent;font:inherit;text-align:left;cursor:pointer;min-height:44px}',
    '.sw{grid-column:2;grid-row:1;position:relative;width:38px;height:22px;border-radius:999px;background:var(--_l);transition:background-color .15s}',
    '.sw::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:var(--_s);box-shadow:0 1px 2px rgba(0,0,0,.25);transition:transform .15s}',
    '.trow[aria-checked="true"] .sw{background:var(--_a)}',
    '.trow[aria-checked="true"] .sw::after{transform:translateX(16px)}',
    '.row.soon{cursor:default;opacity:.55}.row.soon:hover{background:transparent}.row.soon .here{color:var(--_m);background:transparent;border:1px solid var(--_l)}',
    '.row[aria-current="page"]:hover{background:transparent}',
    '@media (prefers-reduced-motion:no-preference){.panel:not([hidden]){animation:pin .14s ease-out}',
    '@keyframes pin{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}}'
  ].join('');

  var DOTS = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">' +
    [2, 8, 14].map(function (y) { return [2, 8, 14].map(function (x) { return '<circle cx="' + x + '" cy="' + y + '" r="1.6"/>'; }).join(''); }).join('') +
    '</svg>';
  // 버튼 모양(look): logo = P_ 로고 + 꺾쇠, text = "Primer" 글자 + 꺾쇠, grid = 네모 4칸 + 꺾쇠(기본, 민재 선택 2026-12-06), dots = 예전 점 9개
  var LOGO = '<svg class="logo" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="5.5" fill="#e8dcd3"/>' +
    '<path d="M5.2 4.6h6.1c3.1 0 5 1.8 5 4.6s-1.9 4.6-5 4.6H8.3v5.6H5.2zM8.3 7.3v3.8h2.8c1.3 0 2-.7 2-1.9s-.7-1.9-2-1.9z" fill="#8b0029"/>' +
    '<rect x="13.4" y="16.6" width="6.4" height="2.2" rx=".4" fill="#0fa3a3"/></svg>';
  var GRID = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.6"/><rect x="9" y="1.5" width="5.5" height="5.5" rx="1.6"/><rect x="1.5" y="9" width="5.5" height="5.5" rx="1.6"/><rect x="9" y="9" width="5.5" height="5.5" rx="1.6" opacity=".45"/></svg>';
  var CHEV = '<svg class="chev" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5 6 7.5 9 4.5"/></svg>';
  var ARROW = '<svg class="go" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h6.5V10M12.5 3.5 4 12"/></svg>';

  var THEME_KEY = 'primer_theme_v1';
  function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }
  function applyTheme(t) {
    if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.setAttribute('data-theme', 'light');
    try { document.dispatchEvent(new CustomEvent('primer-theme-change', { detail: { theme: t } })); } catch (e) {}
  }
  function setTheme(t) {
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    applyTheme(t);
  }
  var following = false;
  function followSystem() {
    if (following) return;
    following = true;
    try {
      var mq = matchMedia('(prefers-color-scheme: dark)');
      var on = function () {
        var saved = null;
        try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
        if (!saved) applyTheme(mq.matches ? 'dark' : 'light');
      };
      if (mq.addEventListener) mq.addEventListener('change', on); else if (mq.addListener) mq.addListener(on);
    } catch (e) {}
  }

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
    var others = services.filter(function (s) { return s.id !== current && !s.soon; });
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
    var look = this.getAttribute('look') || 'grid';
    btn.className = 'btn look-' + look;
    btn.innerHTML = look === 'grid' ? GRID + CHEV : look === 'text' ? '<span class="lt">Primer</span>' + CHEV : look === 'dots' ? DOTS : LOGO + CHEV;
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
      if (sv.soon && sv.id !== current) {
        var na = document.createElement('div');
        na.className = 'row soon';
        na.setAttribute('aria-disabled', 'true');
        while (a.firstChild) na.appendChild(a.firstChild);
        var soon = document.createElement('span');
        soon.className = 'here';
        soon.textContent = '준비 중';
        na.appendChild(soon);
        panel.appendChild(na);
        return;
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
    // theme-toggle 속성이 있는 서비스(CloverDrive, Notes Live)는 창 맨 아래에 다크 화면 스위치를 둔다.
    // 고른 값은 primer_theme_v1 에 저장하고, 고른 적이 없으면 기기 설정을 따른다. 먼작기는 자기 버튼을 쓴다.
    if (this.hasAttribute('theme-toggle')) {
      var sep = document.createElement('div');
      sep.className = 'sep';
      panel.appendChild(sep);
      var tr = document.createElement('button');
      tr.type = 'button';
      tr.className = 'row trow';
      tr.setAttribute('role', 'switch');
      var tl = document.createElement('span');
      tl.className = 'name';
      tl.textContent = '다크 화면';
      tr.appendChild(tl);
      var sw = document.createElement('span');
      sw.className = 'sw';
      sw.setAttribute('aria-hidden', 'true');
      tr.appendChild(sw);
      var sync = function () { tr.setAttribute('aria-checked', String(isDark())); };
      sync();
      tr.addEventListener('click', function () { setTheme(isDark() ? 'light' : 'dark'); sync(); });
      document.addEventListener('primer-theme-change', sync);
      panel.appendChild(tr);
      followSystem();
    }
    root.appendChild(panel);

    this._btn = btn;
    this._panel = panel;
    btn.addEventListener('click', function (e) {
      if (panel.hidden) self._open(e && e.detail === 0);
      else self._close(false);
    });
    panel.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var rows = Array.prototype.slice.call(panel.querySelectorAll('a.row,button.row'));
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
