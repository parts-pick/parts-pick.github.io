/* 파츠픽 전국 세차장 SEO 페이지 — 유형 필터 (전체/손세차/셀프/자동/24시간/가격표 있음) */
(function () {
  var box = document.getElementById('cwFilters');
  var list = document.getElementById('cwList');
  if (!box || !list) return;
  var chips = [].slice.call(box.querySelectorAll('.cwchip'));
  var cards = [].slice.call(list.querySelectorAll('.cwcard'));
  var cnt = document.getElementById('cwCount');
  var empty = document.getElementById('cwEmpty');
  function match(c, f) {
    if (f === 'all') return true;
    if (f === '24') return c.getAttribute('data-h24') === '1';
    if (f === 'priced') return c.getAttribute('data-priced') === '1';
    var types = c.getAttribute('data-types') || '';
    return ('|' + types + '|').indexOf('|' + f + '|') >= 0;
  }
  function apply(f) {
    var shown = 0;
    for (var i = 0; i < cards.length; i++) {
      var ok = match(cards[i], f);
      cards[i].hidden = !ok;
      if (ok) shown++;
    }
    if (cnt) cnt.textContent = shown.toLocaleString('ko-KR');
    if (empty) empty.hidden = shown > 0;
    for (var j = 0; j < chips.length; j++) {
      chips[j].setAttribute('aria-pressed', chips[j].getAttribute('data-f') === f ? 'true' : 'false');
    }
  }
  box.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.cwchip') : null;
    if (!b) return;
    apply(b.getAttribute('data-f') || 'all');
  });
  if (/[?&]type=/.test(location.search)) {
    try {
      var t = new URLSearchParams(location.search).get('type');
      if (t) apply(t);
    } catch (e) {}
  }
})();
