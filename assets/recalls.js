/* 파츠픽 차종별 공공 리콜 이력 (data/recalls.json)
   ─ index.html 상세 화면의 #recallBlock 하나에만 렌더한다(기존 UI 침습 최소).
   ─ 데이터: 공공데이터포털「한국교통안전공단_자동차결함 리콜현황」 공식 CSV(무료·비로그인).
   ─ 상세 화면을 처음 열 때 1회만 지연 로드(fetch)하고 메모리에 캐시한다.
   ─ 차대번호(VIN) 단위 대상 확인은 자동차리콜센터(car.go.kr) 무료 조회로 안내한다. */
(function () {
  'use strict';

  var DATA_URL = 'data/recalls.json';
  var LOOKUP_URL = 'https://www.car.go.kr/ri/recall/list.do';
  var SHOW_FIRST = 5;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function track(ev) { try { if (window.trackCar) window.trackCar(ev); } catch (e) {} }

  var DATA = null;        // { meta, reasons, byModel }
  var dataPromise = null;
  var loadFailed = false;
  var lastModelId = null;
  var sectionOpen = true; // 섹션 접기/펼치기
  var showAll = false;    // 5건 초과분 더 보기
  var hlTimer = null;     // 상단 배지 클릭 시 하이라이트 타이머

  /* ── 스타일 (한 번만 주입) ─────────────────────────────────
     index.html 기존 변수(--card·--line·--line2·--bg·--shadow·--blue 등)를 그대로 쓴다. */
  function injectCSS() {
    if ($('#rcCss')) return;
    var st = document.createElement('style');
    st.id = 'rcCss';
    st.textContent =
      '#recallBlock{scroll-margin-top:calc(var(--pp-sticky-top,0px) + 10px)}' +
      '.rc-top{display:flex;align-items:center;justify-content:center;gap:5px;width:calc(100% - 4px);height:34px;margin:0 2px 8px;padding:0 12px;box-sizing:border-box;border:1px solid rgba(249,115,22,.34);border-radius:999px;background:var(--orange-soft);color:#b45309;font:inherit;font-size:12.5px;font-weight:800;letter-spacing:-.01em;line-height:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;font-variant-numeric:tabular-nums;box-shadow:0 1px 2px rgba(15,37,68,.04);-webkit-tap-highlight-color:transparent}' +
      '.rc-top:hover{border-color:rgba(249,115,22,.55)}' +
      '.rc-top:active{filter:brightness(.97)}' +
      '.rc-top:focus-visible{outline:2px solid var(--orange);outline-offset:2px}' +
      '@keyframes rcFlash{0%{box-shadow:0 0 0 0 rgba(249,115,22,.55),var(--shadow)}70%{box-shadow:0 0 0 6px rgba(249,115,22,0),var(--shadow)}100%{box-shadow:0 0 0 0 rgba(249,115,22,0),var(--shadow)}}' +
      '.rc-hl{animation:rcFlash 1.4s ease-out}' +
      '.rc{margin:14px 2px 0;background:var(--card);border:1px solid var(--line);border-radius:16px;box-shadow:var(--shadow);overflow:hidden}' +
      '.rc-empty{box-shadow:0 1px 2px rgba(15,37,68,.04)}' +
      '.rc-hd{display:flex;align-items:center;gap:10px;width:100%;padding:13px 14px;border:0;background:transparent;text-align:left;cursor:pointer;font:inherit;color:inherit}' +
      '.rc-hd.static{cursor:default}' +
      '.rc-ic{width:32px;height:32px;border-radius:10px;background:var(--orange-soft);display:grid;place-items:center;font-size:16px;line-height:1;flex:0 0 auto}' +
      '.rc-tt{display:flex;align-items:center;gap:7px;min-width:0;flex:1}' +
      '.rc-tt b{font-size:14.5px;font-weight:800;letter-spacing:-.02em;color:var(--ink)}' +
      '.rc-tt em{font-style:normal;font-size:11.5px;font-weight:800;color:#b45309;background:var(--orange-soft);border-radius:999px;padding:3px 8px;white-space:nowrap;font-variant-numeric:tabular-nums}' +
      '.rc-empty .rc-tt em{color:var(--sub);background:var(--line2)}' +
      '.rc-arw{color:var(--mute);font-size:14px;line-height:1;transition:transform .15s;flex:0 0 auto}' +
      '.rc-hd[aria-expanded="false"] .rc-arw{transform:rotate(-90deg)}' +
      '.rc-bd{padding:0 14px 14px;border-top:1px solid var(--line2)}' +
      '.rc-src{margin:9px 0 0;font-size:11px;color:var(--sub);line-height:1.5}' +
      '.rc-src b{color:var(--ink2);font-weight:700}' +
      '.rc-list{list-style:none;margin:9px 0 0;padding:0;display:grid;gap:7px}' +
      '.rc-it{background:var(--bg);border:1px solid var(--line2);border-radius:12px;padding:10px 11px 9px}' +
      '.rc-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap}' +
      '.rc-date{font-size:11px;font-weight:800;color:#1d4ed8;background:var(--blue-soft);border-radius:6px;padding:2px 6px;font-variant-numeric:tabular-nums;letter-spacing:.01em}' +
      '.rc-name{margin-left:auto;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;font-weight:700;color:var(--ink2);background:var(--card);border:1px solid var(--line);border-radius:6px;padding:2px 6px}' +
      '.rc-prod{margin:6px 0 0;font-size:11.5px;color:var(--sub);line-height:1.45}' +
      '.rc-reason{margin:6px 0 0;font-size:12.5px;color:var(--ink);line-height:1.55;letter-spacing:-.01em;word-break:keep-all;overflow-wrap:anywhere}' +
      '.rc-more{display:block;width:100%;margin:9px 0 0;border:1px solid var(--line);background:var(--card);border-radius:11px;padding:10px;font:inherit;font-size:12.5px;font-weight:700;color:var(--ink2);cursor:pointer}' +
      '.rc-more:active{background:var(--line2)}' +
      '.rc-link{display:block;margin:10px 0 0;background:var(--blue);color:#fff;border-radius:11px;padding:11px 12px;text-align:center;font-size:13px;font-weight:800;letter-spacing:-.01em;text-decoration:none;line-height:1.35}' +
      '.rc-link:active{filter:brightness(.95)}' +
      '.rc-none{margin:10px 0 0;font-size:12.5px;color:var(--ink2);line-height:1.55;word-break:keep-all}' +
      '.rc-foot{margin:8px 0 0;font-size:11px;color:var(--sub);line-height:1.5}' +
      '.rc-load{display:flex;align-items:center;gap:10px;padding:13px 14px;color:var(--sub);font-size:12.5px}' +
      '@media (min-width:721px){.rc{margin:16px 0 0}.rc-hd{padding:15px 17px}.rc-bd{padding:0 17px 16px}.rc-reason{font-size:13px}}';
    (document.head || document.documentElement).appendChild(st);
  }

  function loadData() {
    if (DATA) return Promise.resolve(DATA);
    if (dataPromise) return dataPromise;
    loadFailed = false;
    dataPromise = fetch(DATA_URL, { cache: 'no-store' })
      .then(function (r) { if (!r || !r.ok) throw new Error('HTTP ' + (r ? r.status : 0)); return r.json(); })
      .then(function (j) {
        DATA = (j && j.byModel) ? j : { meta: {}, reasons: [], byModel: {} };
        return DATA;
      })
      .catch(function () { loadFailed = true; dataPromise = null; return null; });
    return dataPromise;
  }

  function lookupLink() {
    return '<a class="rc-link" href="' + LOOKUP_URL + '" target="_blank" rel="noopener">자동차리콜센터에서 내 차 무료 조회 →</a>';
  }

  function headHTML(count, isButton) {
    var cd = isButton
      ? '<button class="rc-hd" type="button" id="rcToggle" aria-expanded="' + (sectionOpen ? 'true' : 'false') + '" aria-controls="rcBd">'
      : '<div class="rc-hd static">';
    return cd +
      '<span class="rc-ic" aria-hidden="true">🚨</span>' +
      '<span class="rc-tt"><b>이 차종 리콜 이력</b><em>' + count + '건</em></span>' +
      (isButton ? '<span class="rc-arw" aria-hidden="true">▾</span>' : '') +
      (isButton ? '</button>' : '</div>');
  }

  function loadingHTML() {
    return '<div class="rc rc-empty"><div class="rc-load"><span class="rc-ic" aria-hidden="true">🚨</span>' +
      '<span>이 차종 리콜 이력 불러오는 중…</span></div></div>';
  }

  function errorHTML() {
    return '<div class="rc rc-empty">' + headHTML(0, false) +
      '<div class="rc-bd"><p class="rc-none">리콜 정보를 불러오지 못했습니다. 아래 자동차리콜센터에서 차대번호로 직접 확인해 주세요.</p>' +
      lookupLink() + '</div></div>';
  }

  function emptyHTML() {
    return '<div class="rc rc-empty">' + headHTML(0, false) +
      '<div class="rc-bd"><p class="rc-none">현재 공개 데이터 기준 해당 차명 리콜 이력이 없거나, 차대번호로 직접 확인해 주세요.</p>' +
      lookupLink() + '<p class="rc-foot">자동차리콜센터는 자동차 등록번호 또는 차대번호(VIN)로 내 차의 리콜 대상·조치 여부를 무료로 확인할 수 있습니다.</p></div></div>';
  }

  function recordsOf(model) {
    if (!DATA || !DATA.byModel || !model) return [];
    var arr = DATA.byModel[model.id];
    if (!arr || !arr.length) return [];
    // 최신 리콜개시일 내림차순, 같으면 생산기간(부터) 내림차순
    return arr.slice().sort(function (a, b) {
      if (a.recallDate !== b.recallDate) return a.recallDate < b.recallDate ? 1 : -1;
      if (a.prodStart !== b.prodStart) return a.prodStart < b.prodStart ? 1 : -1;
      return String(a.prodEnd) < String(b.prodEnd) ? 1 : -1;
    });
  }

  function itemHTML(r) {
    var reasons = (DATA && DATA.reasons) || [];
    var reason = reasons[r.reasonId] || '';
    return '<li class="rc-it">' +
      '<div class="rc-top"><span class="rc-date">리콜개시 ' + esc(r.recallDate) + '</span>' +
      (r.model ? '<span class="rc-name" title="' + esc((r.maker ? r.maker + ' · ' : '') + r.model) + '">' + esc(r.model) + '</span>' : '') + '</div>' +
      '<p class="rc-prod">생산기간 ' + esc(r.prodStart) + ' ~ ' + esc(r.prodEnd) +
      (r.maker ? ' · ' + esc(r.maker) : '') + '</p>' +
      (reason ? '<p class="rc-reason">' + esc(reason) + '</p>' : '') +
      '</li>';
  }

  function fullHTML(model) {
    var recs = recordsOf(model);
    if (!recs.length) return emptyHTML();
    var meta = (DATA && DATA.meta) || {};
    var range = meta.dateRange ? '<b>' + esc(meta.dateRange) + '</b> 공개분' : '공개분';
    var visible = showAll ? recs : recs.slice(0, SHOW_FIRST);
    var more = '';
    if (recs.length > SHOW_FIRST) {
      more = '<button class="rc-more" type="button" id="rcMore" aria-expanded="' + (showAll ? 'true' : 'false') + '">' +
        (showAll ? '접기' : '더 보기 (' + (recs.length - SHOW_FIRST) + '건)') + '</button>';
    }
    return '<div class="rc">' + headHTML(recs.length, true) +
      '<div class="rc-bd" id="rcBd"' + (sectionOpen ? '' : ' hidden') + '>' +
      '<p class="rc-src">출처 — 한국교통안전공단 자동차결함 리콜현황 · ' + range + ' 기준</p>' +
      '<ol class="rc-list">' + visible.map(itemHTML).join('') + '</ol>' +
      more +
      lookupLink() +
      '<p class="rc-foot">차대번호(VIN) 단위로 내 차가 실제 대상인지 자동차리콜센터에서 무료로 확인하세요. 위 목록은 공개 리콜 현황에서 이 차명과 일치하는 건만 모은 참고 정보입니다.</p>' +
      '</div></div>';
  }

  /* ── 상단 1줄 리콜 배지 (제목 카드 .mhead 바로 아래) ─────────
     리콜이 있는 차종(N>0)에만 표시하고, 없으면 공간도 차지하지 않게 제거한다. */
  function removeBadge() {
    var old = document.getElementById('rcTopBadge');
    if (old && old.parentNode) old.parentNode.removeChild(old);
  }

  function scrollToRecall() {
    var box = $('#recallBlock');
    if (!box) return;
    /* 접혀 있으면 먼저 펼친다 */
    if (!sectionOpen) {
      sectionOpen = true;
      var bd = $('#rcBd', box), tg = $('#rcToggle', box);
      if (bd) bd.hidden = false;
      if (tg) tg.setAttribute('aria-expanded', 'true');
    }
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var card = $('.rc', box) || box;
    card.classList.remove('rc-hl');
    void card.offsetWidth; /* 애니메이션 재시작 */
    card.classList.add('rc-hl');
    clearTimeout(hlTimer);
    hlTimer = setTimeout(function () { card.classList.remove('rc-hl'); }, 1600);
    track('recall-top-badge');
  }

  function renderBadge(model) {
    var sec = $('#detailSec');
    var n = (DATA && !loadFailed && model) ? recordsOf(model).length : 0;
    if (!n || !sec) { removeBadge(); return; }
    var btn = document.getElementById('rcTopBadge');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'rcTopBadge';
      btn.type = 'button';
      btn.className = 'rc-top';
      btn.setAttribute('aria-controls', 'recallBlock');
      var mhead = $('.mhead', sec);
      var trims = $('#trimRow', sec);
      if (mhead && mhead.parentNode) mhead.parentNode.insertBefore(btn, mhead.nextSibling);
      else if (trims && trims.parentNode) trims.parentNode.insertBefore(btn, trims);
      else sec.insertBefore(btn, sec.firstChild);
    }
    btn.textContent = '🚨 리콜 ' + n + '건 · 확인하기 ↓';
    btn.onclick = scrollToRecall;
  }

  function paint(model) {
    var box = $('#recallBlock');
    if (!box || !model) return;
    renderBadge(model);
    if (loadFailed) { box.innerHTML = errorHTML(); box.hidden = false; return; }
    if (!DATA) { box.innerHTML = loadingHTML(); box.hidden = false; return; }
    box.innerHTML = fullHTML(model);
    box.hidden = false;
    var tg = $('#rcToggle', box);
    if (tg) tg.onclick = function () {
      sectionOpen = !sectionOpen;
      var bd = $('#rcBd', box);
      if (bd) bd.hidden = !sectionOpen;
      tg.setAttribute('aria-expanded', String(sectionOpen));
      track('recall-section-toggle');
    };
    var more = $('#rcMore', box);
    if (more) more.onclick = function () {
      showAll = !showAll;
      paint(model);
      track('recall-more');
    };
    var link = $('.rc-link', box);
    if (link) link.addEventListener('click', function () { track('recall-lookup'); });
  }

  function show(model) {
    if (!model || !model.id) return;
    var box = $('#recallBlock');
    if (!box) return;
    injectCSS();
    if (model.id !== lastModelId) {
      lastModelId = model.id;
      sectionOpen = true;
      showAll = false;
      removeBadge(); /* 차종 전환 시 이전 차종 배지 잔류 방지 */
    }
    if (DATA) { paint(model); return; }
    paint(model); // 로딩 표시
    loadData().then(function () {
      if (lastModelId === model.id) paint(model);
    });
  }

  function syncFromCurrent() {
    var ds = $('#detailSec');
    if (!ds || ds.hidden) return;
    if (!window.PP || !window.PP.current) return;
    var cur = window.PP.current();
    if (cur && cur.model) show(cur.model);
  }

  function init() {
    injectCSS();
    document.addEventListener('detail-rendered', function (e) {
      if (e && e.detail && e.detail.model) show(e.detail.model);
    });
    /* 상세 화면을 새로고침·딥링크로 바로 연 경우(defer 스크립트가 늦게 실림) 한 번 맞춘다 */
    setTimeout(syncFromCurrent, 300);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
