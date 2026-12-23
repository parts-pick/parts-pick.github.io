/* 파츠픽 — 지역·주제별 SEO 디렉터리 페이지 공통 스크립트
   1) 필터 칩: [data-filterbox="대상id"] 안의 [data-f] 칩 → 대상 안 [data-tags="a|b"] 항목 표시/숨김
   2) 검색: [data-search="선택자"] 입력 → 항목의 data-k(또는 글자)로 거르기, 빈 그룹 숨김 */
(function () {
  'use strict';

  function bindFilter(box) {
    var scopeId = box.getAttribute('data-filterbox');
    var scope = scopeId ? document.getElementById(scopeId) : document;
    if (!scope) return;
    var chips = [].slice.call(box.querySelectorAll('[data-f]'));
    var items = [].slice.call(scope.querySelectorAll('[data-tags]'));
    var cntSel = box.getAttribute('data-fcount');
    var empSel = box.getAttribute('data-fempty');
    var cnt = cntSel ? document.querySelector(cntSel) : null;
    var emp = empSel ? document.querySelector(empSel) : null;
    if (!chips.length || !items.length) return;

    function apply(f) {
      var shown = 0;
      for (var i = 0; i < items.length; i++) {
        var tags = '|' + (items[i].getAttribute('data-tags') || '') + '|';
        var ok = (f === 'all' || f === '') || tags.indexOf('|' + f + '|') >= 0;
        items[i].hidden = !ok;
        if (ok) shown++;
      }
      if (cnt) cnt.textContent = shown.toLocaleString('ko-KR');
      if (emp) emp.hidden = shown > 0;
      for (var j = 0; j < chips.length; j++) {
        chips[j].setAttribute('aria-pressed', chips[j].getAttribute('data-f') === f ? 'true' : 'false');
      }
    }
    box.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-f]') : null;
      if (!b) return;
      apply(b.getAttribute('data-f') || 'all');
    });
    apply('all');
    try {
      var p = new URLSearchParams(location.search).get('f');
      if (p) {
        for (var k = 0; k < chips.length; k++) {
          if (chips[k].getAttribute('data-f') === p) { apply(p); break; }
        }
      }
    } catch (_) {}
  }
  [].slice.call(document.querySelectorAll('[data-filterbox]')).forEach(bindFilter);

  function bindSearch(inp) {
    var sel = inp.getAttribute('data-search');
    if (!sel) return;
    var items = [].slice.call(document.querySelectorAll(sel));
    var cntId = inp.getAttribute('data-count');
    var empId = inp.getAttribute('data-empty');
    var grpSel = inp.getAttribute('data-hideempty');
    var cnt = cntId ? document.getElementById(cntId) : null;
    var emp = empId ? document.getElementById(empId) : null;
    var lastTok = sel.slice(sel.lastIndexOf(' ') + 1);
    var groups = grpSel ? [].slice.call(document.querySelectorAll(grpSel)) : [];
    if (!items.length) return;

    function run() {
      var q = inp.value.trim().toLowerCase();
      var words = q ? q.split(/\s+/) : [];
      var shown = 0;
      for (var i = 0; i < items.length; i++) {
        var el = items[i];
        var hay = (el.getAttribute('data-k') || el.textContent || '').toLowerCase();
        var ok = true;
        for (var w = 0; w < words.length; w++) {
          if (hay.indexOf(words[w]) < 0) { ok = false; break; }
        }
        el.hidden = !ok;
        if (ok) shown++;
      }
      if (cnt) cnt.textContent = shown.toLocaleString('ko-KR');
      if (emp) emp.hidden = shown > 0;
      for (var g = 0; g < groups.length; g++) {
        groups[g].hidden = !groups[g].querySelector(lastTok + ':not([hidden])');
      }
    }
    inp.addEventListener('input', run);
    run();
  }
  [].slice.call(document.querySelectorAll('[data-search]')).forEach(bindSearch);
})();
