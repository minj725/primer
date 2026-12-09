/* 과목, 주차 칩이 여러 줄로 나뉠 때 줄마다 개수가 고르게 나뉘도록 줄 폭을 줄인다 (5+1 -> 3+3).
   줄 수는 그대로 두고, 그 줄 수를 만드는 가장 좁은 폭을 찾아 max-width로 건다. 칩 수와 화면 폭이 바뀌어도 다시 계산. */
(function () {
  var queued = false;
  function rowCount(row) {
    var tops = {}, n = 0;
    for (var i = 0; i < row.children.length; i++) {
      var t = row.children[i].offsetTop;
      if (!tops[t]) { tops[t] = 1; n++; }
    }
    return n;
  }
  function balance(row) {
    row.style.maxWidth = '';
    if (row.children.length < 3) return;
    var rows = rowCount(row);
    if (rows < 2) return;
    var lo = 0, hi = Math.floor(row.getBoundingClientRect().width);
    for (var i = 0; i < row.children.length; i++) {
      lo = Math.max(lo, Math.ceil(row.children[i].getBoundingClientRect().width));
    }
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      row.style.maxWidth = mid + 'px';
      if (rowCount(row) <= rows) hi = mid; else lo = mid + 1;
    }
    row.style.maxWidth = hi + 'px';
  }
  function run() {
    queued = false;
    var rows = document.querySelectorAll('.rec-pill-row');
    for (var i = 0; i < rows.length; i++) balance(rows[i]);
  }
  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(run);
  }
  window.addEventListener('resize', queue);
  new MutationObserver(queue).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
  queue();
})();
