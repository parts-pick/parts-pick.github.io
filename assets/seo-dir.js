/* 파츠픽 — 지역·주제별 SEO 페이지 공통 스크립트
   1) 필터 칩: [data-filterbox="대상id"] 안의 [data-f] 칩 → 대상 안 [data-tags="a|b"] 항목 표시/숨김
   2) 검색: [data-search="선택자"] 입력 → 항목의 data-k(또는 글자)로 거르기, 빈 그룹 숨김
   3) 공유: [data-share] 버튼 → navigator.share(지원 시) 또는 링크 복사 + 토스트 "링크가 복사됐어요"
   4) DOT 계산: #dotIn 입력 → 제조 연월·경과 연수·교체 권장 배지 (타이어 가이드 페이지)
   5) 조회수 클릭 추적: 쿠팡 링크(a[data-coupang], a[href*="link.coupang.com"])는 coupang-click, 공유는 share-click */
(function () {
  'use strict';

  /* ── 토스트 ─────────────────────────────────────────────── */
  var toastT;
  function toast(msg) {
    var el = document.getElementById('seoToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'seoToast';
      el.className = 'seo-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.classList.remove('on'); }, 2600);
  }
  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(txt).then(function () { return true; }).catch(function () { return fallbackCopy(txt); });
    }
    return Promise.resolve(fallbackCopy(txt));
  }
  function fallbackCopy(txt) {
    try {
      var ta = document.createElement('textarea');
      ta.value = txt; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }
  function shareText(u) { return u || (location.href.split('#')[0]); }

  function shareUrl(u, title, text) {
    var url = shareText(u);
    if (navigator.share) {
      navigator.share({ title: title || document.title, text: text || '', url: url })
        .catch(function () { /* 사용자가 취소한 경우는 안내하지 않는다 */ });
      return;
    }
    copyText(url).then(function (ok) {
      toast(ok ? '링크가 복사됐어요' : '복사가 막혀 있습니다 — 주소창의 링크를 복사하세요');
    });
  }
  window.PPSeoShare = shareUrl;

  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-share]') : null;
    if (!b) return;
    e.preventDefault();
    var u = b.getAttribute('data-url') || '';
    if (!u) {
      var c = document.querySelector('link[rel="canonical"]');
      u = c ? c.getAttribute('href') : location.href.split('#')[0];
    }
    shareUrl(u, b.getAttribute('data-title') || document.title, b.getAttribute('data-text') || '');
    try { if (window.trackCar) window.trackCar('share-click'); } catch (_) {}
  });

  /* 쿠팡 클릭 추적은 각 페이지의 인라인 Abacus 스크립트가 담당한다(중복 집계 방지). */

  /* ── 필터 칩 ─────────────────────────────────────────────── */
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
        /* 그룹 헤더 행(data-group)은 표시/숨김만 하고 표시 개수에는 넣지 않는다 */
        if (ok && !items[i].hasAttribute('data-group')) shown++;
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

  /* ── 검색 ───────────────────────────────────────────────── */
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

  /* ── DOT 제조년월 계산 ─────────────────────────────────── */
  var dotIn = document.getElementById('dotIn');
  if (dotIn) {
    var dotOut = document.getElementById('dotOut');
    var dotCalc = function () {
      var v = String(dotIn.value || '').replace(/[^0-9]/g, '');
      dotIn.value = v.slice(0, 4);
      if (!dotOut) return;
      if (v.length < 4) {
        dotOut.innerHTML = '<p style="margin:0;color:var(--sub);font-size:12.5px">4자리를 넣으면 제조년월이 나옵니다.</p>';
        return;
      }
      var wk = parseInt(v.slice(0, 2), 10), yr = 2000 + parseInt(v.slice(2), 10);
      if (!(wk >= 1 && wk <= 53)) {
        dotOut.innerHTML = '<p style="margin:0;color:#b91c1c;font-size:12.5px">앞 2자리(주차)는 01~53 사이여야 합니다.</p>';
        return;
      }
      var jan4 = new Date(yr, 0, 4);
      var dow = jan4.getDay() || 7;
      var w1 = new Date(yr, 0, 4 - (dow - 1) + (wk - 1) * 7);
      var ageD = (Date.now() - w1.getTime()) / 86400000 / 365.25;
      var st, cls;
      if (ageD >= 6) { st = '교체 권장 — 제조 6년 경과'; cls = 'red'; }
      else if (ageD >= 5) { st = '점검 필요 — 5년 경과'; cls = 'amber'; }
      else { st = '사용 가능'; cls = 'green'; }
      dotOut.innerHTML = '<b>' + w1.getFullYear() + '년 ' + (w1.getMonth() + 1) + '월 ' + w1.getDate() + '일경 제조</b>' +
        '<p>' + wk + '주차 · ' + yr + '년 생산 · 지금 약 <b>' + ageD.toFixed(1) + '년</b> 경과</p>' +
        '<p><span class="bdg ' + cls + '">' + st + '</span></p>';
    };
    dotIn.addEventListener('input', dotCalc);
    dotCalc();
  }

  /* ── 품번 복사 버튼 (정비부품 개별 페이지) ───────────────── */
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-copy]') : null;
    if (!b) return;
    var txt = b.getAttribute('data-copy') || '';
    if (!txt) return;
    copyText(txt).then(function (ok) {
      toast(ok ? txt + ' 복사 완료' : '복사가 막혀 있습니다 — 길게 눌러 선택하세요');
    });
    try { if (window.trackCar) window.trackCar('copy-click'); } catch (_) {}
  });
})();
