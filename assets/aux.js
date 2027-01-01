/* ── 파츠픽 확장 화면 ─────────────────────────────────────────────
   2026-12-17 4대 메뉴 개편분. index.html 뒤에 붙어 다음 세 영역을 맡는다.

     #nearSec   내 주변 찾기 (공임나라 + 앞으로 세차장·서비스센터를 꽂는 자리)
     #helperSec 운전자 필수 도우미 — 주행거리 정비 알리미 · 자동차 검사 기간 · 리콜/무상수리 ·
                유류비 계산 · 계기판 경고등 도감(41종) · 보험사 긴급출동/사고 대처 ·
                교통 과태료·범칙금표 · 타이어 DOT·공기압
     #calcSec   취등록세 · 자동차세 · 월 할부 계산기

   주소(해시)는 기존 화면과 나눠 쓴다.
     #near · #helper · #helper/{maint|inspect|recall|fuel|lights|emergency|fines|tire} · #calc[?car=…&fuel=…&t=…]
   차종 상세의 순정 정비부품 블록(#rpBlock)은 window.PPRepair 가 그린다.
   데이터: window.CARPARTS(cars.js) · window.CAR_INTERVALS(intervals.json) · data/repair-parts.json
*/
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function won(n) { return Math.round(n || 0).toLocaleString('ko-KR'); }
  function wonW(n) { return won(n) + '원'; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^0-9.-]/g, '')); return isFinite(n) ? n : 0; }
  function track(ev) { try { if (window.trackCar) window.trackCar(ev); } catch (e) {} }
  function copyText(txt, msg) {
    try {
      if (navigator.clipboard) { navigator.clipboard.writeText(txt); }
      else {
        var ta = document.createElement('textarea');
        ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      toast(msg || '복사했습니다');
      return true;
    } catch (e) { toast('복사가 막혀 있습니다 — 길게 눌러 선택하세요'); return false; }
  }
  var toastT;
  function toast(msg) {
    var el = $('#auxToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'auxToast'; el.className = 'aux-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg; el.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.classList.remove('on'); }, 2600);
  }
  function coupang(q) {
    if (window.PP && window.PP.coupang) return window.PP.coupang(q);
    return 'https://www.coupang.com/np/search?component=&q=' + encodeURIComponent(q) + '&channel=user&sorter=saleCountDesc';
  }
  function coupangLink(q, label, cls) {
    return '<a class="' + (cls || 'cg') + '" href="' + esc(coupang(q)) + '" target="_blank" ' +
      'rel="noopener noreferrer nofollow sponsored" referrerpolicy="no-referrer">' + esc(label) + '</a>';
  }
  /* 공유하기 — 본 사이트 window.PPShare(네이티브 공유 시트 → 링크 복사 토스트)를 쓰고,
     없으면 직접 처리한다. 추적 이벤트는 window.trackCar('share-click'). */
  function sharePage(url, title, text) {
    function done(msg) { toast(msg || '링크가 복사됐어요'); }
    try { if (window.trackCar) window.trackCar('share-click'); } catch (e) {}
    if (window.PPShare) { window.PPShare({ url: url, title: title, text: text || '' }); return; }
    if (navigator.share) {
      navigator.share({ title: title || document.title, text: text || '', url: url }).catch(function () {});
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { done('링크가 복사됐어요'); }, function () { copyText(url, '링크가 복사됐어요'); });
    } else {
      copyText(url, '링크가 복사됐어요');
    }
  }

  var NEAR = $('#nearSec'), HE = $('#helperSec'), CA = $('#calcSec');
  var VIEWS = [NEAR, HE, CA].filter(Boolean);
  function hideAll() {
    VIEWS.forEach(function (s) { s.hidden = true; });
    document.body.classList.remove('aux-open');
  }
  function show(sec) {
    hideAll();
    sec.hidden = false;
    document.body.classList.add('aux-open');
    document.body.classList.remove('est-open');
    ['#listSec', '#detailSec', '#gongimSec', '#estimateSec'].forEach(function (s) {
      var el = $(s); if (el) el.hidden = true;
    });
    if (window.Est && $('#estBar')) $('#estBar').hidden = true;
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /* ══ 라우팅 ══════════════════════════════════════════════ */
  function auxId(id) {
    id = String(id || '');
    if (id === 'near/gongim' || id.indexOf('near/gongim?') === 0) return '';   /* 공임나라는 index.html 화면이 맡는다 */
    return /^(near|helper|calc)(\/|\?|$)/.test(id) ? id : '';
  }
  function route(id) {
    var raw = String(id || '');
    var qs = raw.split('?')[1] || '';
    var path = raw.split('?')[0];
    if (path === 'near' || path.indexOf('near/') === 0) {
      var sub = path.split('/')[1] || 'hub';
      /* 세차장 SEO 페이지의 ‘파츠픽 지도에서 보기’ — #near/carwash?sido=충남&sggu=서산시&q=상호명 */
      cwPendingQuery = (sub === 'carwash' && qs) ? parseCWQuery(qs) : null;
      var cwWasMounted = (sub === 'carwash' && nearMounted === 'carwash');
      /* 서비스센터·검사소 SEO 페이지의 ‘파츠픽 지도에서 보기’ — #near/centers?sido=충남&sggu=서산시&q=상호명&brand=현대 */
      var cenQ = (sub === 'centers' || sub === 'inspection') ? (qs ? parseCenQuery(qs) : null) : null;
      if (sub === 'centers' || sub === 'inspection') {
        cenPendingQuery = cenQ;
        if (cenQ) setCenQueryState(sub, cenQ);
      }
      show(NEAR); nearGo(sub); track('near-open');
      /* 이미 세차장 화면이 떠 있으면 mountCarwash 가 다시 돌지 않으므로(해시만 바뀐 이동) 여기서 바로 적용 */
      if (cwWasMounted && cwPendingQuery) { var pq0 = cwPendingQuery; cwPendingQuery = null; applyCWQuery(pq0); }
      /* 서비스센터·검사소도 대상 데이터가 이미 있으면 해시 이동만으로 다시 걸러 준다(없으면 로딩 콜백이 적용) */
      if (cenPendingQuery && nearMounted === sub && CEN) { var cpq0 = cenPendingQuery; cenPendingQuery = null; applyCenQueryUI(cpq0); }
      return true;
    }
    if (path === 'helper' || path.indexOf('helper/') === 0) {
      show(HE); helperRender(); helperGo(path.split('/')[1] || 'home'); track('helper-open'); return true;
    }
    if (path === 'calc') {
      show(CA); calcRender(); calcFromQuery(qs); track('taxcalc-open'); return true;
    }
    return false;
  }
  window.addEventListener('hashchange', function () {
    if (!auxId(location.hash.slice(1))) hideAll();
  });

  /* ══ 1. 내 주변 찾기 ═════════════════════════════════════
     한 화면 허브 — 공임나라(index.html #gongim) · 공식 서비스센터 3,489 ·
     자동차검사소 2,039 · 전국 세차장 19,383.
     데이터는 data/near/ 에서 그때 받는다(첫 화면 로딩과 무관).
       index.json            건수·시도·브랜드         6KB
       centers.json          서비스센터+검사소 압축배열 1.0MB (gzip 90KB)
       carwash/{slug}.json   시도별 세차장 — 최대 1.4MB (gzip 200KB) */
  var NI = null, niLoad = null, CEN = null, cenLoad = null;
  var NSUB = 'hub', nearMounted = '';
  var cwPendingQuery = null;
  var cenPendingQuery = null;
  var GEO = { lat: null, lng: null };
  var DOM6 = ['제네시스', '현대', '기아', 'KGM', '르노코리아', '쉐보레'];
  var BRANDS = DOM6.concat(['벤츠', 'BMW', 'MINI', '아우디', '폭스바겐', '볼보', '포르쉐', '렉서스', '토요타',
    '테슬라', '랜드로버', '지프', '푸조', '캐딜락', '포드', '혼다', '폴스타', 'BYD']);
  var CV = { q: '', sido: '', sggu: '', brand: '', dir: '', sort: 'brand', limit: 24, kind: 'centers' };
  var IV = { q: '', sido: '', sggu: '', kind: '', test: '', sort: '', limit: 24 };
  var CW = { sido: '', loadedSido: '', slug: '', rows: null, load: null, sggu: '', type: '', q: '', sort: 'name', limit: 24, only24: false, priced: false };
  var NICO = {
    naver: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.4 8.5L5.8 2H2v12h3.6V7.5L10.2 14H14V2h-3.6z" fill="#fff"/></svg>',
    kakao: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2C4.1 2 1 4.4 1 7.4c0 1.9 1.2 3.6 3.1 4.5l-.7 2.8c-.1.3.2.5.4.3l3.2-2.1c.3 0 .6.1 1 .1 3.9 0 7-2.4 7-5.6S11.9 2 8 2z" fill="#3C1E1E"/></svg>'
  };

  function nnum(n) { return n == null || n === '' ? '' : Number(n).toLocaleString('ko-KR'); }
  function fetchJson(url) {
    return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function nearIndex() {
    if (NI) return Promise.resolve(NI);
    if (niLoad) return niLoad;
    niLoad = fetchJson('data/near/index.json').then(function (j) { if (j) { NI = j; nearIdxApply(); } niLoad = null; return NI; });
    return niLoad;
  }
  function nearCenters() {
    if (CEN) return Promise.resolve(CEN);
    if (cenLoad) return cenLoad;
    cenLoad = fetchJson('data/near/centers.json').then(function (j) { if (j) CEN = j; cenLoad = null; return CEN; });
    return cenLoad;
  }
  function cenList(kind) {
    if (!CEN) return [];
    if (kind === 'inspection') {
      if (!CEN._s) CEN._s = CEN.s.map(function (r) { return { name: r[0], type: r[1], sido: r[2], sggu: r[3], addr: r[4], tel: r[5], hours: r[6], lat: r[7], lng: r[8], inspect: r[9] ? r[9].split('|') : [], daeyong: !!r[10] }; });
      return CEN._s;
    }
    if (!CEN._c) CEN._c = CEN.c.map(function (r) { return { name: r[0], brand: r[1], type: r[2], sido: r[3], sggu: r[4], addr: r[5], tel: r[6], hours: r[7], lat: r[8], lng: r[9], also: r[10] ? r[10].split('|') : [] }; });
    return CEN._c;
  }
  function nearSidoMeta(name) {
    if (!NI || !NI.carwash) return null;
    var out = null;
    (NI.carwash.sido || []).forEach(function (m) { if (m.n === name) out = m; });
    return out;
  }
  function nearWash(sido) {
    if (CW.rows && CW.loadedSido === sido) return Promise.resolve(CW.rows);
    var meta = nearSidoMeta(sido);
    if (!meta) return Promise.resolve(null);
    CW.load = fetchJson('data/near/carwash/' + meta.slug + '.json').then(function (j) {
      var rows = (j && j.rows ? j.rows : []).map(function (r) {
        return { name: r[0], types: r[1] ? r[1].split('|') : [], sggu: r[2], addr: r[3], tel: r[4], hours: r[5],
          lat: r[6], lng: r[7], feats: r[8] ? r[8].split('|') : [], price: r[9] || [],
          pmin: r[10], pmax: r[11], h24: !!r[12], home: r[13] || '' };
      });
      CW.rows = rows; CW.loadedSido = sido; CW.sido = sido; CW.slug = meta.slug; CW.load = null;
      return rows;
    });
    return CW.load;
  }
  function distKm(la1, lo1, la2, lo2) {
    if (la1 == null || la2 == null) return null;
    var R = 6371, d1 = (la2 - la1) * Math.PI / 180, d2 = (lo2 - lo1) * Math.PI / 180;
    var s = Math.sin(d1 / 2) * Math.sin(d1 / 2) +
      Math.cos(la1 * Math.PI / 180) * Math.cos(la2 * Math.PI / 180) * Math.sin(d2 / 2) * Math.sin(d2 / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  function distTxt(km) {
    if (km == null) return '';
    return km < 1 ? Math.round(km * 1000) + 'm' : (km < 10 ? km.toFixed(1) : Math.round(km)) + 'km';
  }
  function nearKm(r) { return GEO.lat == null ? null : distKm(GEO.lat, GEO.lng, r.lat, r.lng); }
  function askGeo(cb) {
    if (GEO.lat != null) { if (cb) cb(); return; }
    if (!navigator.geolocation) { toast('이 브라우저에서는 위치를 쓸 수 없습니다'); return; }
    toast('위치를 허용하면 가까운 순서로 보여드립니다');
    navigator.geolocation.getCurrentPosition(function (p) {
      GEO.lat = p.coords.latitude; GEO.lng = p.coords.longitude;
      if (cb) cb();
    }, function () {
      toast('위치를 받지 못했습니다 — 시·도에서 골라 주세요');
    }, { timeout: 9000, maximumAge: 600000 });
  }
  function telA(tel) {
    if (!tel) return '';
    return '<a class="ncall" href="tel:' + esc(String(tel).replace(/[^0-9+]/g, '')) + '" aria-label="전화 걸기">📞 전화</a>';
  }
  function mapLk(name, addr, lat, lng) {
    var M = window.PPMap;
    var hasLL = lat != null && lng != null;
    var nv = M ? M.naver(name, addr) : 'https://map.naver.com/p/search/' + encodeURIComponent(name + ' ' + (addr || ''));
    var kk = M ? M.kakao(name, addr, lat, lng) : 'https://map.kakao.com/link/search/' + encodeURIComponent(name + ' ' + (addr || ''));
    /* 길찾기 — 좌표가 있으면 카카오맵 길찾기로 바로, 없으면 주소·상호로 검색한 카카오맵으로 보낸다.
       좌표 없는 매장에도 길찾기 버튼이 빠지지 않게 모든 카드에 노출한다. */
    var rt = (M && M.route) ? M.route(name, lat, lng, addr)
      : (hasLL ? 'https://map.kakao.com/link/to/' + encodeURIComponent(name) + ',' + lat + ',' + lng
               : 'https://map.kakao.com/link/search/' + encodeURIComponent(name + ' ' + (addr || '')));
    return '<div class="lk">' +
      '<a class="naver" href="' + esc(nv) + '" target="_blank" rel="noopener">' + NICO.naver + '네이버지도</a>' +
      '<a class="kakao" href="' + esc(kk) + '" target="_blank" rel="noopener">' + NICO.kakao + '카카오맵</a>' +
      '<a class="off" href="' + esc(rt) + '" target="_blank" rel="noopener">길찾기</a>' +
      '</div>';
  }
  function hShort(h) {
    h = String(h == null ? '' : h).trim();
    if (!h) return '';
    h = h.replace(/\s*\/\s*/g, ' · ');
    if (h.length <= 24) return h;
    var parts = h.split(/\s*,\s*/).filter(Boolean);
    if (parts.length >= 3) {
      var times = [];
      parts.forEach(function (p) {
        var m = p.match(/(\d{1,2}:\d{2})\s*[~\-]\s*(\d{1,2}:\d{2})/);
        if (m) times.push(m[1] + '~' + m[2]);
      });
      var uniq = {};
      times.forEach(function (t) { uniq[t] = 1; });
      var keys = Object.keys(uniq);
      if (times.length >= 3 && keys.length === 1) {
        return (parts.length >= 6 ? '매일 ' : '월~' + parts[parts.length - 1].slice(0, 1) + ' ') + keys[0];
      }
      if (parts.length >= 3) return parts[0] + ' 외 ' + (parts.length - 1) + '일';
    }
    return h.length > 30 ? h.slice(0, 29) + '…' : h;
  }
  function nmatch(q, hay) {
    if (!q) return true;
    var h = hay.toLowerCase();
    return q.toLowerCase().split(/\s+/).every(function (w) { return !w || h.indexOf(w) >= 0; });
  }

  /* ── 허브 ─────────────────────────────────────────────── */
  function nearRender() {
    var hub = $('#nearHub'), view = $('#nearView');
    if (!hub || !view) return;
    var top = $('#nearTopBar');
    if (NSUB === 'hub') {
      /* 화면을 지우지 않고 숨기기만 한다 — 뒤로/앞으로 와도 필터·목록이 그대로 */
      hub.hidden = false; view.hidden = true;
      if (top) top.hidden = false;
      return;
    }
    hub.hidden = true; view.hidden = false;
    if (top) top.hidden = true;
    if (NSUB === 'centers' || NSUB === 'inspection') { mountCenters(NSUB); cenRender(); }
    else if (NSUB === 'carwash') { mountCarwash(); cwRender(); }
  }
  function nearGo(sub) {
    if (['centers', 'inspection', 'carwash'].indexOf(sub) < 0) sub = 'hub';
    NSUB = sub;
    sheetClose(true);   /* 화면을 옮길 때는 기록을 건드리지 않고 시트만 닫는다 */
    nearRender();
    /* 탭을 옮기면 늘 맨 위부터 — 허브 아래쪽에서 들어와도 목록 처음부터 보인다 */
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  /* 탭·필터는 스크롤해도 상단에 고정되는 .ppstick 묶음으로 넣는다.
     제목(.gmhead)과 뒤로가기(.backbar)는 스크롤하면 자연스럽게 올라간다. */
  function nearShell(active, head, filter, body) {
    return '<div class="backbar"><button class="back" data-nback="1" type="button">‹ 내 주변 찾기</button>' +
      '<button class="info" data-ninfo="1" type="button">데이터 출처</button></div>' +
      '<div class="gmhead"><div class="hd"><span class="ic" aria-hidden="true">' + head.icon + '</span>' +
      '<div><h2>' + esc(head.title) + '</h2><p>' + head.sub + '</p></div></div></div>' +
      '<div class="ppstick">' + nearTabs(active) + (filter || '') + '</div>' + body;
  }
  function nearTabs(active) {
    var T = [['gongim', '공임나라'], ['centers', '서비스센터'], ['inspection', '검사소'],
      ['carwash', '세차장']];
    return '<div class="ntabs" role="tablist" aria-label="내 주변 찾기">' + T.map(function (t) {
      return '<button type="button" role="tab" data-ntab="' + t[0] + '" aria-pressed="' + (t[0] === active) + '">' + t[1] + '</button>';
    }).join('') + '</div>';
  }
  function nearIdxApply() {
    if (!NI) return;
    var c = NI.centers, s = NI.stations, w = NI.carwash;
    function set(id, html) { var el = $('#' + id); if (el) el.innerHTML = html; }
    set('nearSubCenters', '25개 브랜드 · ' + nnum(c.total) + '곳');
    set('nearSubInsp', '공단 직영 ' + nnum(s.gukdo) + ' · 민간 ' + nnum(s.min) + '곳');
    set('nearSubWash', nnum(w.total) + '곳 · 가격표 ' + nnum(w.priced) + '곳');
    set('nearHubNote', '공임나라 586지점 · 서비스센터 ' + nnum(c.total) + '곳 · 검사소 ' + nnum(s.total) + '곳 · 세차장 ' + nnum(w.total) + '곳을 한 화면에 모았습니다. 가까운 순서로 찾아 전화·지도로 바로 이어집니다.');
  }

  function bindNearCommon(box) {
    box.addEventListener('click', function (e) {
      var t = e.target;
      var tab = t.closest ? t.closest('[data-ntab]') : null;
      if (tab) {
        var k = tab.getAttribute('data-ntab');
        /* 공임나라는 별도 화면 — 앞으로 한 칸 쌓아 두면 뒤로가기가 원래 탭으로 돌아온다 */
        if (k === 'gongim') { if (k !== NSUB) PPNavGo('#near/gongim'); return; }
        if (k !== NSUB) PPNavReplace('#near/' + k);    /* 탭끼리는 같은 화면 — 기록을 쌓지 않는다 */
        return;
      }
      if (t.closest && t.closest('[data-nback]')) { PPNavBack(); return; }
      if (t.closest && t.closest('[data-ninfo]')) { nearInfoSheet(); return; }
    });
  }

  /* 라우터(window.PPNav)를 같이 쓴다 — 없으면 해시 대입으로 되돌아간다 */
  function PPNavGo(h) { if (window.PPNav) window.PPNav.go(h); else location.hash = h; }
  function PPNavReplace(h) { if (window.PPNav) window.PPNav.replace(h); else location.hash = h; }
  function PPNavBack() { if (window.PPNav) window.PPNav.back(); else location.hash = ''; }
  function PPNavOverlay(id) { if (window.PPNav) window.PPNav.overlay(id); }
  function PPNavCloseOverlay(id) { if (window.PPNav) return window.PPNav.closeOverlay(id); return false; }

  /* ── 공식 서비스센터 · 자동차검사소 ─────────────────────── */
  function mountCenters(kind) {
    if (nearMounted === kind) return;
    nearMounted = kind;
    var V = $('#nearView');
    var insp = kind === 'inspection';
    var st = insp ? IV : CV;
    st.limit = 24;
    var head = insp
      ? { icon: '🧾', title: '자동차 검사소', sub: '<span id="cvSub">전국 <b>2,039</b>곳 · 공단 직영 61 + 민간 1,978</span>' }
      : { icon: '🏢', title: '공식 서비스센터', sub: '<span id="cvSub">전국 <b>3,489</b>곳 · 국산 6 + 수입 19 브랜드</span>' };
    V.innerHTML = nearShell(insp ? 'inspection' : 'centers', head,
      '<div class="gf">' +
      '  <div class="nrow3">' +
      '    <select id="cvSido" aria-label="시·도"><option value="">전체 시/도</option></select>' +
      '    <select id="cvSggu" aria-label="시·군·구"><option value="">전체 시/군/구</option></select>' +
      '    <select id="cvSort" aria-label="정렬">' +
           (insp ? '<option value="">이름순</option><option value="dist">거리순</option>'
                 : '<option value="brand">브랜드순</option><option value="">이름순</option><option value="dist">거리순</option>') +
      '    </select>' +
      '  </div>' +
      '  <div class="gkw"><input id="cvQ" type="search" autocomplete="off" aria-label="이름·주소 검색" placeholder="' + (insp ? '검사소명·주소 검색 — 예: 서산, 종합검사' : '센터명·주소 검색 — 예: 서산, 하이테크') + '"></div>' +
      '  <div class="nrow2">' +
           (insp
             ? '<select id="cvKind" aria-label="구분"><option value="">구분 전체</option><option value="gukdo">공단 직영</option><option value="min">민간 지정</option></select>' +
               '<select id="cvTest" aria-label="검사 종류"><option value="">검사 전체</option><option value="종합검사">종합검사</option><option value="정기검사">정기검사</option><option value="이륜차검사">이륜차검사</option><option value="대형">5.5톤 대형</option></select>'
             : '<select id="cvBrand" aria-label="브랜드"><option value="">브랜드 전체</option></select>' +
               '<select id="cvDir" aria-label="직영·지정 구분"><option value="">구분 전체</option><option value="direct">직영·하이테크만</option><option value="designated">지정정비(블루핸즈 등)</option></select>') +
      '  </div>' +
      (insp ? '' : '<div class="nact"><button class="ngeo" id="cvGeo" type="button">📍 내 위치로 가까운 순</button></div>') +
      '</div>',
      '<div class="gcnt" id="cvCnt"></div>' +
      '<div class="glist" id="cvList"></div>' +
      '<button class="gmore" id="cvMore" type="button" hidden></button>');

    bindNearCommon(V);
    var qEl = $('#cvQ'), sgEl = $('#cvSggu'), sortEl = $('#cvSort'), sidoEl = $('#cvSido');
    if (sortEl) sortEl.value = st.sort || '';
    qEl.addEventListener('input', function () { st.q = qEl.value.trim(); st.limit = 24; cenRender(); });
    sidoEl.addEventListener('change', function () { st.sido = sidoEl.value; st.sggu = ''; st.limit = 24; cenFillStatic(); cenRender(); });
    sgEl.addEventListener('change', function () { st.sggu = sgEl.value; st.limit = 24; cenRender(); });
    if (sortEl) sortEl.addEventListener('change', function () {
      st.sort = sortEl.value;
      var gb0 = $('#cvGeo');
      if (gb0) gb0.setAttribute('aria-pressed', String(st.sort === 'dist'));
      if (st.sort === 'dist') askGeo(function () { cenRender(); });
      cenRender();
    });
    if (insp) {
      $('#cvKind').addEventListener('change', function () { IV.kind = this.value; IV.limit = 24; cenRender(); });
      $('#cvTest').addEventListener('change', function () { IV.test = this.value; IV.limit = 24; cenRender(); });
    } else {
      $('#cvBrand').addEventListener('change', function () { CV.brand = this.value; CV.limit = 24; cenRender(); fillSggu(); });
      $('#cvDir').addEventListener('change', function () { CV.dir = this.value; CV.limit = 24; cenRender(); });
      var gb = $('#cvGeo');
      if (gb) gb.addEventListener('click', function () {
        askGeo(function () { CV.sort = 'dist'; if (sortEl) sortEl.value = 'dist'; gb.setAttribute('aria-pressed', 'true'); cenRender(); });
      });
    }
    cenFillStatic();
  }

  function cenFillStatic() {
    var insp = nearMounted === 'inspection';
    var st = insp ? IV : CV;
    var sidoSel = $('#cvSido');
    if (!sidoSel) return;
    var all = cenList(nearMounted);
    var cnt = {};
    all.forEach(function (r) { cnt[r.sido] = (cnt[r.sido] || 0) + 1; });
    var order = (NI && NI.sido ? NI.sido : Object.keys(cnt)).filter(function (x) { return cnt[x]; });
    sidoSel.innerHTML = '<option value="">전체 시/도</option>' +
      order.map(function (x) {
        return '<option value="' + esc(x) + '">' + esc(x) + ' (' + nnum(cnt[x] || 0) + ')</option>';
      }).join('');
    sidoSel.value = st.sido || '';
    if (!insp && $('#cvBrand') && NI) {
      var sel = $('#cvBrand'), cur = CV.brand;
      var dom = [], imp = [];
      (NI.centers.brands || []).forEach(function (b) { (DOM6.indexOf(b.n) >= 0 ? dom : imp).push(b); });
      function og(label, list) {
        return list.length ? '<optgroup label="' + label + '">' + list.map(function (b) {
          return '<option value="' + esc(b.n) + '">' + esc(b.n) + ' (' + nnum(b.c) + ')</option>';
        }).join('') + '</optgroup>' : '';
      }
      sel.innerHTML = '<option value="">브랜드 전체</option>' + og('국산', dom) + og('수입', imp);
      sel.value = cur;
    }
    fillSggu();
  }
  function fillSggu() {
    var insp = nearMounted === 'inspection';
    var st = insp ? IV : CV;
    var sel = $('#cvSggu');
    if (!sel || !CEN) return;
    var map = insp ? CEN.ssggu : CEN.sggu;
    var names = st.sido ? (map[st.sido] || []) : [];
    if (!st.sido) {
      var s = {};
      Object.keys(map).forEach(function (k) { (map[k] || []).forEach(function (n) { s[n] = 1; }); });
      names = Object.keys(s).sort(function (a, b) { return a.localeCompare(b, 'ko'); });
    }
    sel.innerHTML = '<option value="">전체 시/군/구</option>' + names.map(function (n) {
      return '<option value="' + esc(n) + '">' + esc(n) + '</option>';
    }).join('');
    sel.value = st.sggu || '';
  }

  /* 서비스센터 구분 — 직영·하이테크(공장 직영) / 블루핸즈·오토큐·지정정비 /
     그 밖의 수입차 공식 서비스센터 등은 ''로 둔다. */
  function cenKind(r) {
    if (r.type === '하이테크센터' || r.type === '직영서비스센터') return 'direct';
    if (/블루핸즈|오토큐|전문서비스|종합서비스/.test(r.type)) return 'designated';
    if (/지정서비스|블루핸즈|오토큐/.test(r.name)) return 'designated';
    if (/직영|사업소|하이테크/.test(r.name)) return 'direct';
    return '';
  }

  function cenFiltered() {
    var insp = nearMounted === 'inspection';
    var st = insp ? IV : CV;
    var arr = cenList(nearMounted).filter(function (r) {
      if (st.sido && r.sido !== st.sido) return false;
      if (st.sggu && r.sggu !== st.sggu) return false;
      if (!insp) {
        if (CV.brand && r.brand !== CV.brand && r.also.indexOf(CV.brand) < 0) return false;
        if (CV.dir) {
          var kd = cenKind(r);
          if (CV.dir === 'direct' ? kd !== 'direct' : kd !== 'designated') return false;
        }
      } else {
        if (IV.kind === 'gukdo' && r.type.indexOf('직영') !== 0) return false;
        if (IV.kind === 'min' && r.type.indexOf('직영') === 0) return false;
        if (IV.test === '대형') { if (!r.daeyong) return false; }
        else if (IV.test && (r.type + '|' + r.inspect.join('|')).indexOf(IV.test) < 0) return false;
      }
      return nmatch(st.q, [r.name, r.sggu, r.addr, r.sido, insp ? r.type : r.brand + ' ' + r.type].join(' '));
    });
    if (st.sort === 'dist' && GEO.lat != null) {
      arr = arr.map(function (r) { r._km = nearKm(r); return r; })
        .sort(function (a, b) { return (a._km == null ? 1e9 : a._km) - (b._km == null ? 1e9 : b._km); });
    } else if (!insp && st.sort === 'brand') {
      arr = arr.slice().sort(function (a, b) {
        var ia = BRANDS.indexOf(a.brand), ib = BRANDS.indexOf(b.brand);
        if (ia < 0) ia = 90; if (ib < 0) ib = 90;
        return (ia - ib) || a.name.localeCompare(b.name, 'ko');
      });
    } else {
      arr = arr.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
    }
    return arr;
  }

  function cenCard(r) {
    var insp = nearMounted === 'inspection';
    var km = r._km;
    var bds = insp
      ? '<span class="bd' + (r.type.indexOf('직영') === 0 ? ' day' : '') + '">' + esc(r.type) + '</span>' +
        (r.daeyong ? '<span class="bd tire">5.5톤 대형</span>' : '')
      : '<span class="bd">' + esc(r.type) + '</span>' +
        r.also.map(function (b) { return '<span class="bd imp">' + esc(b) + '</span>'; }).join('');
    var meta = [telA(r.tel), r.hours ? '<span class="hr">' + esc(hShort(r.hours)) + '</span>' : ''].filter(Boolean).join(' ');
    return '<article class="gcard">' +
      '<div class="r1"><span class="nm">' + esc(r.name) + '</span>' +
      (insp ? '' : '<span class="brd">' + esc(r.brand) + '</span>') + bds +
      (km != null ? '<span class="dst">' + distTxt(km) + '</span>' : '') + '</div>' +
      '<p class="ad">' + esc(r.addr) + '</p>' +
      (meta ? '<div class="mt">' + meta + '</div>' : '') +
      mapLk(r.name, r.addr, r.lat, r.lng) +
      '</article>';
  }

  /* ── 서비스센터·검사소 SEO 페이지 → 파츠픽 내 주변 찾기 (시·도·시군구·검색어·브랜드로 걸러 열기) ── */
  function parseCenQuery(qs) {
    try {
      var p = new URLSearchParams(qs);
      var o = { sido: p.get('sido') || '', sggu: p.get('sggu') || '', q: (p.get('q') || '').trim(),
        brand: p.get('brand') || '', dir: p.get('dir') || '', kind: p.get('kind') || '', test: p.get('test') || '' };
      if (!o.sido && !o.q && !o.brand && !o.dir && !o.kind && !o.test) return null;
      return o;
    } catch (e) { return null; }
  }
  function setCenQueryState(sub, pq) {
    var insp = sub === 'inspection';
    var st = insp ? IV : CV;
    st.sido = pq.sido || ''; st.sggu = pq.sggu || ''; st.q = pq.q || ''; st.limit = 24;
    if (insp) { IV.kind = pq.kind || ''; IV.test = pq.test || ''; }
    else { CV.brand = pq.brand || ''; CV.dir = pq.dir || ''; }
  }
  function applyCenQueryUI(pq) {
    if (!CEN) return;
    if (pq) setCenQueryState(nearMounted, pq);
    var insp = nearMounted === 'inspection';
    if (nearMounted !== 'centers' && !insp) return;
    var st = insp ? IV : CV;
    cenFillStatic();
    var qEl = $('#cvQ'); if (qEl) qEl.value = st.q || '';
    var kEl = $('#cvKind'); if (kEl && insp) kEl.value = IV.kind || '';
    var tEl = $('#cvTest'); if (tEl && insp) tEl.value = IV.test || '';
    var bEl = $('#cvBrand'); if (bEl && !insp) bEl.value = CV.brand || '';
    var dEl = $('#cvDir'); if (dEl && !insp) dEl.value = CV.dir || '';
    cenRender();
  }

  function cenRender() {
    if (NSUB !== 'centers' && NSUB !== 'inspection') return;
    if ($('#nearView').hidden) return;
    var insp = nearMounted === 'inspection';
    var st = insp ? IV : CV;
    var list = $('#cvList'), cntEl = $('#cvCnt'), more = $('#cvMore');
    if (!list) return;
    if (!CEN) {
      cntEl.textContent = '';
      list.innerHTML = '<div class="gempty">' + (insp ? '검사소' : '센터') + ' 정보를 불러오는 중입니다…</div>';
      more.hidden = true;
      Promise.all([nearCenters(), nearIndex()]).then(function () {
        if (!CEN) { list.innerHTML = '<div class="gempty"><b>데이터를 불러오지 못했습니다</b>잠시 뒤 다시 시도해 주세요.</div>'; return; }
        cenFillStatic(); cenRender();
        if (cenPendingQuery) { var pq = cenPendingQuery; cenPendingQuery = null; applyCenQueryUI(pq); }
      });
      return;
    }
    var res = cenFiltered();
    var part = res.slice(0, st.limit);
    cntEl.innerHTML = '<b>' + nnum(res.length) + '</b>곳' +
      (st.sido ? ' · ' + esc(st.sido) : '') + (st.sggu ? ' ' + esc(st.sggu) : '') +
      (!insp && CV.brand ? ' · ' + esc(CV.brand) : '') +
      (insp && IV.kind ? ' · ' + (IV.kind === 'gukdo' ? '공단 직영' : '민간 지정') : '') +
      (!insp && CV.dir ? ' · ' + (CV.dir === 'direct' ? '직영·하이테크만' : '지정정비') : '') +
      (st.sort === 'dist' && GEO.lat != null ? ' · 가까운 순' : '');
    list.innerHTML = part.length ? part.map(cenCard).join('')
      : '<div class="gempty"><b>조건에 맞는 ' + (insp ? '검사소가' : '센터가') + ' 없습니다</b>시·도나 검색어를 바꿔 보세요.</div>';
    more.hidden = res.length <= part.length;
    more.textContent = '더 보기 (' + part.length + '/' + nnum(res.length) + ')';
    more.onclick = function () { st.limit += 30; cenRender(); };
  }

  /* ── 전국 세차장 ──────────────────────────────────────── */
  function mountCarwash() {
    if (nearMounted === 'carwash') return;
    nearMounted = 'carwash';
    CW.rows = null; CW.loadedSido = ''; CW.sido = ''; CW.slug = ''; CW.sggu = ''; CW.type = ''; CW.q = ''; CW.limit = 24; CW.only24 = false; CW.priced = false;
    var V = $('#nearView');
    V.innerHTML = nearShell('carwash',
      { icon: '🚿', title: '전국 세차장', sub: '<span id="cwSub">전국 <b>19,383</b>곳 · 사장님 가격표 4,277곳</span>' },
      '<div class="gf">' +
      '  <div class="nrow3">' +
      '    <select id="cwSido" aria-label="시·도"><option value="">전체 시/도</option></select>' +
      '    <select id="cwSggu" aria-label="시·군·구"><option value="">전체 시/군/구</option></select>' +
      '    <select id="cwSort" aria-label="정렬"><option value="name">이름순</option><option value="price">가격 낮은순</option><option value="priced">가격 높은순</option><option value="dist">거리순</option></select>' +
      '  </div>' +
      '  <div class="gkw"><input id="cwQ" type="search" autocomplete="off" aria-label="세차장 이름·주소 검색" placeholder="세차장 이름·주소 검색 — 예: 손세차, 역삼"></div>' +
      '  <div class="schips cats" id="cwType" style="margin-top:8px" hidden></div>' +
      '  <div class="nact"><button class="ngeo" id="cwGeo" type="button">📍 내 위치로 가까운 곳</button>' +
      '    <button class="nflag" id="cwPriced" type="button" aria-pressed="false">가격표 있는 곳</button>' +
      '    <button class="nflag" id="cw24" type="button" aria-pressed="false">24시간</button></div>' +
      '</div>',
      '<div class="gcnt" id="cwCnt"></div>' +
      '<div class="glist" id="cwList"></div>' +
      '<button class="gmore" id="cwMore" type="button" hidden></button>' +
      '<p class="nearnote">지역별 세차장 주소·전화번호·가격표·영업시간을 시·군·구별로 정리한 페이지 — <a href="/carwash/">전국 세차장 가격표·영업시간 →</a></p>');
    bindNearCommon(V);
    nearIndex().then(function () {
      if (!NI) return;
      var ss = $('#cwSido');
      if (ss) {
        ss.innerHTML = '<option value="">전체 시/도</option>' + (NI.carwash.sido || []).map(function (m) {
          return '<option value="' + esc(m.n) + '">' + esc(m.n) + ' (' + nnum(m.c) + ')</option>';
        }).join('');
        ss.value = CW.sido || '';
      }
      var sub = $('#cwSub');
      if (sub) sub.innerHTML = '전국 <b>' + nnum(NI.carwash.total) + '</b>곳 · 사장님 가격표 ' + nnum(NI.carwash.priced) + '곳';
      var pq = cwPendingQuery;
      cwPendingQuery = null;
      if (pq && pq.sido) { applyCWQuery(pq); return; }
      var saved = '';
      try { saved = localStorage.getItem('parts_near_sido') || ''; } catch (e) {}
      if (!CW.sido && saved && nearSidoMeta(saved)) cwPickSido(saved, true);
      else cwRender();
    });
    $('#cwSido').addEventListener('change', function () { cwPickSido(this.value); });
    $('#cwSggu').addEventListener('change', function () { CW.sggu = this.value; CW.limit = 24; cwRender(); });
    $('#cwGeo').addEventListener('click', function () {
      var btn = this;
      askGeo(function () {
        var best = null, bestKm = 1e9;
        (NI && NI.carwash.sido ? NI.carwash.sido : []).forEach(function (m) {
          var km = distKm(GEO.lat, GEO.lng, m.lat, m.lng);
          if (km != null && km < bestKm) { bestKm = km; best = m; }
        });
        btn.setAttribute('aria-pressed', 'true');
        CW.sort = 'dist';
        var sel = $('#cwSort'); if (sel) sel.value = 'dist';
        if (best) cwPickSido(best.n, true); else cwRender();
      });
    });
    $('#cwQ').addEventListener('input', function () { CW.q = this.value.trim(); CW.limit = 24; cwRender(); });
    $('#cwSort').addEventListener('change', function () {
      CW.sort = this.value;
      if (CW.sort === 'dist') askGeo(function () { cwRender(); });
      cwRender();
    });
    $('#cwPriced').addEventListener('click', function () {
      CW.priced = !CW.priced; this.setAttribute('aria-pressed', String(CW.priced)); CW.limit = 24; cwRender();
    });
    $('#cw24').addEventListener('click', function () {
      CW.only24 = !CW.only24; this.setAttribute('aria-pressed', String(CW.only24)); CW.limit = 24; cwRender();
    });
    $('#cwMore').onclick = function () { CW.limit += 30; cwRender(); };
  }

  function cwPickSido(sido, keepPick) {
    sido = sido || '';
    if (CW.loadedSido !== sido) { CW.rows = null; CW.loadedSido = ''; CW.slug = ''; }
    CW.sido = sido; CW.sggu = ''; CW.type = ''; CW.q = ''; CW.limit = 24;
    try {
      if (sido) localStorage.setItem('parts_near_sido', sido);
      else localStorage.removeItem('parts_near_sido');
    } catch (e) {}
    var qEl = $('#cwQ'); if (qEl) qEl.value = '';
    var sEl = $('#cwSido'); if (sEl) sEl.value = sido;
    cwFillSggu();
    cwRender();
  }

  function cwFillSggu() {
    var sel = $('#cwSggu');
    if (!sel) return;
    if (!CW.sido) {
      sel.innerHTML = '<option value="">전체 시/군/구</option>';
      sel.value = ''; sel.disabled = true;
      return;
    }
    sel.disabled = false;
    var seen = {}, names = [];
    (CW.rows || []).forEach(function (r) {
      if (r.sggu && !seen[r.sggu]) { seen[r.sggu] = 1; names.push(r.sggu); }
    });
    names.sort(function (a, b) { return a.localeCompare(b, 'ko'); });
    sel.innerHTML = '<option value="">전체 시/군/구</option>' + names.map(function (n) {
      return '<option value="' + esc(n) + '">' + esc(n) + '</option>';
    }).join('');
    sel.value = CW.sggu || '';
  }

  function cwFiltered() {
    var rows = CW.rows || [];
    var arr = rows.filter(function (r) {
      if (CW.sggu && r.sggu !== CW.sggu) return false;
      if (CW.type && r.types.indexOf(CW.type) < 0) return false;
      if (CW.only24 && !r.h24) return false;
      if (CW.priced && !r.price.length) return false;
      return nmatch(CW.q, [r.name, r.sggu, r.addr, r.types.join(' ')].join(' '));
    });
    if (CW.sort === 'dist' && GEO.lat != null) {
      arr = arr.map(function (r) { r._km = nearKm(r); return r; })
        .sort(function (a, b) { return (a._km == null ? 1e9 : a._km) - (b._km == null ? 1e9 : b._km); });
    } else if (CW.sort === 'price') {
      arr = arr.slice().sort(function (a, b) {
        var pa = a.pmin == null ? 1e12 : a.pmin, pb = b.pmin == null ? 1e12 : b.pmin;
        return (pa - pb) || a.name.localeCompare(b.name, 'ko');
      });
    } else if (CW.sort === 'priced') {
      arr = arr.slice().sort(function (a, b) {
        var pa = a.pmax == null ? -1 : a.pmax, pb = b.pmax == null ? -1 : b.pmax;
        return (pb - pa) || a.name.localeCompare(b.name, 'ko');
      });
    } else {
      arr = arr.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
    }
    return arr;
  }

  function cwCard(r, i) {
    var km = r._km;
    var bds = r.types.map(function (t) { return '<span class="bd">' + esc(t) + '</span>'; }).join('') +
      (r.h24 ? '<span class="bd day">24시간</span>' : '');
    var priceLine = '';
    if (r.price.length) {
      priceLine = '<div class="cwprice"><span class="pv">' + (r.pmin !== r.pmax ? nnum(r.pmin) + '~' + nnum(r.pmax) : nnum(r.pmin)) + '원</span>' +
        '<span class="pn">가격표 ' + r.price.length + '개</span>' +
        '<button type="button" data-cwd="' + i + '">가격표 보기</button></div>';
    } else {
      priceLine = '<div class="cwprice"><span class="pn">가격표 미등록</span><button type="button" data-cwd="' + i + '">상세 보기</button></div>';
    }
    var meta = [telA(r.tel), r.hours ? '<span class="hr">' + esc(hShort(r.hours)) + '</span>' : ''].filter(Boolean).join(' ');
    return '<article class="gcard">' +
      '<div class="r1"><span class="nm">' + esc(r.name) + '</span>' + bds +
      (km != null ? '<span class="dst">' + distTxt(km) + '</span>' : '') + '</div>' +
      '<p class="ad">' + esc(r.addr) + '</p>' +
      (meta ? '<div class="mt">' + meta + '</div>' : '') +
      priceLine + '</article>';
  }

  function cwRender() {
    if (NSUB !== 'carwash') return;
    var list = $('#cwList'), cntEl = $('#cwCnt'), more = $('#cwMore');
    if (!list) return;
    var tbox0 = $('#cwType');
    if (!CW.sido) {
      cntEl.textContent = ''; more.hidden = true;
      if (tbox0) { tbox0.innerHTML = ''; tbox0.hidden = true; }
      cwFillSggu();
      list.innerHTML = '<div class="gempty"><b>시·도를 선택해 주세요</b>위에서 시·도를 고르면 그 지역 세차장을 가격·영업시간까지 보여 줍니다.</div>';
      return;
    }
    var target = CW.sido;
    if (!CW.rows) {
      list.innerHTML = '<div class="gempty">' + esc(CW.sido) + ' 세차장을 불러오는 중입니다…</div>';
      cntEl.textContent = '';
      more.hidden = true;
      if (tbox0) { tbox0.innerHTML = ''; tbox0.hidden = true; }
      Promise.all([nearWash(CW.sido), nearIndex()]).then(function (r) {
        if (CW.sido !== target) return;
        if (!r[0]) { list.innerHTML = '<div class="gempty"><b>데이터를 불러오지 못했습니다</b>잠시 뒤 다시 시도해 주세요.</div>'; return; }
        cwFillFilters();
        cwRender();
      });
      return;
    }
    cwFillSggu();
    var res = cwFiltered();
    var part = res.slice(0, CW.limit);
    cntEl.innerHTML = esc(CW.sido) + (CW.sggu ? ' ' + esc(CW.sggu) : '') + ' <b>' + nnum(res.length) + '</b>곳' +
      (CW.type ? ' · ' + esc(CW.type) : '') + (CW.priced ? ' · 가격표 있음' : '') +
      (CW.only24 ? ' · 24시간' : '') + (CW.sort === 'dist' && GEO.lat != null ? ' · 가까운 순' : '');
    list.innerHTML = part.length ? part.map(function (r, i) { return cwCard(r, i); }).join('')
      : '<div class="gempty"><b>조건에 맞는 세차장이 없습니다</b>유형·검색어를 바꿔 보세요.</div>';
    more.hidden = res.length <= part.length;
    more.textContent = '더 보기 (' + part.length + '/' + nnum(res.length) + ')';
    $$('#cwList [data-cwd]').forEach(function (b) {
      b.onclick = function () { cwSheet(Number(b.getAttribute('data-cwd'))); };
    });
  }

  function cwFillFilters() {
    var tbox = $('#cwType');
    if (!tbox || !NI) return;
    cwFillSggu();
    var rows = CW.rows || [], cnt = {}, total = rows.length;
    rows.forEach(function (r) { r.types.forEach(function (t) { cnt[t] = (cnt[t] || 0) + 1; }); });
    var order = ['셀프', '노터치', '자동', '주유소', '손세차', '디테일링', '스팀', '출장', '일반', '기타'];
    tbox.hidden = !rows.length;
    tbox.innerHTML = '<button class="schip" data-t="" aria-pressed="' + (!CW.type) + '">유형 전체<b>' + nnum(total) + '</b></button>' +
      order.filter(function (t) { return cnt[t]; }).map(function (t) {
        return '<button class="schip" data-t="' + esc(t) + '" aria-pressed="' + (CW.type === t) + '">' + esc(t) + '<b>' + nnum(cnt[t]) + '</b></button>';
      }).join('');
    $$('#cwType .schip').forEach(function (b) {
      b.onclick = function () { CW.type = b.getAttribute('data-t'); CW.limit = 24; cwFillFilters(); cwRender(); };
    });
  }

  /* ── 세차장 상세 시트 ─────────────────────────────────── */
  function sheetOpen(html) {
    var el = $('#nearSheet');
    if (!el) {
      el = document.createElement('div');
      el.id = 'nearSheet'; el.className = 'nsheet';
      el.innerHTML = '<div class="nsh-bd" data-x="1"></div><div class="nsh-pnl" role="dialog" aria-modal="true"><div id="nshBody"></div></div>';
      document.body.appendChild(el);
      el.addEventListener('click', function (e) {
        if (e.target.getAttribute && e.target.getAttribute('data-x')) sheetClose();
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') sheetClose(); });
    }
    $('#nshBody').innerHTML = html;
    el.classList.add('on');
    document.body.style.overflow = 'hidden';
    /* 시트도 한 칸 기록을 남긴다 — 폰 뒤로가기하면 화면을 닫지 않고 시트부터 닫힌다 */
    PPNavOverlay('nearsheet');
  }
  function sheetClose(fromHistory) {
    var el = $('#nearSheet');
    if (el) el.classList.remove('on');
    document.body.style.overflow = '';
    if (!fromHistory && PPNavCloseOverlay('nearsheet')) return;
  }
  function cwSheet(i) {
    var r = (cwFiltered())[i] || (CW.rows || [])[i];
    if (!r) return;
    var km = GEO.lat != null ? nearKm(r) : null;
    var h = '<div class="nsh-h"><div><span class="nsh-k">' + r.types.map(esc).join(' · ') + '</span>' +
      '<h3>' + esc(r.name) + '</h3></div><button class="nsh-x" type="button" data-x="1" aria-label="닫기">✕</button></div>';
    h += '<p class="nsh-ad">' + esc(r.addr) + (km != null ? ' <span class="dst">' + distTxt(km) + '</span>' : '') + '</p>';
    h += '<div class="nsh-mt">' + (r.tel ? telA(r.tel) : '<span class="hr">전화번호 미등록</span>') +
      (r.hours ? '<span class="hr">' + esc(r.hours) + '</span>' : '') +
      (r.h24 ? '<span class="bd day">24시간</span>' : '') + '</div>';
    if (r.feats.length) {
      h += '<div class="nsh-tags">' + r.feats.map(function (f) { return '<span>' + esc(f) + '</span>'; }).join('') + '</div>';
    }
    if (r.price.length) {
      h += '<h4 class="nsh-h4">사장님 등록 가격표<span>' + r.price.length + '개 · 최저 ' + nnum(r.pmin) + '원~</span></h4>' +
        '<div class="ptb">' + r.price.map(function (p) {
          return '<div class="ptr"><span>' + esc(p[0]) + '</span><b>' + nnum(p[1]) + '원</b></div>';
        }).join('') + '</div>';
    } else {
      h += '<p class="nsh-no">이 매장은 등록된 가격표가 없습니다. 전화로 문의하세요.</p>';
    }
    h += mapLk(r.name, r.addr, r.lat, r.lng);
    if (r.home) h += '<a class="nsh-home" href="' + esc(r.home) + '" target="_blank" rel="noopener nofollow">매장 홈페이지·SNS 열기 →</a>';
    h += '<p class="nsh-src">주소·전화·영업시간·가격표는 카카오·네이버 지도 공개 정보(2026-12-21 기준)입니다. 방문 전에 전화로 확인하세요.</p>';
    h += '<div class="nsh-share-row"><button class="shbtn" type="button" id="cwShareBtn" aria-label="이 세차장 공유">📤 공유</button></div>';
    sheetOpen(h);
    var csb = $('#cwShareBtn');
    if (csb) csb.onclick = function () {
      sharePage(location.origin + '/#near/carwash?sido=' + encodeURIComponent(CW.sido || '') +
        '&sggu=' + encodeURIComponent(CW.sggu || '') + '&q=' + encodeURIComponent(r.name),
        r.name + ' 세차장 — 파츠픽', '세차장 위치·전화·가격표 — 파츠픽');
    };
  }

  /* ── 세차장 SEO 페이지 → 파츠픽 내 주변 찾기 (시·도·시군구·상호명으로 걸러 열기) ── */
  function parseCWQuery(qs) {
    try {
      var p = new URLSearchParams(qs);
      var sd = p.get('sido') || '';
      if (!sd) return null;
      return { sido: sd, sggu: p.get('sggu') || '', q: (p.get('q') || '').trim() };
    } catch (e) { return null; }
  }
  function applyCWQuery(pq) {
    if (!pq || !pq.sido || NSUB !== 'carwash') return;
    CW.sido = pq.sido; CW.sggu = pq.sggu; CW.q = pq.q; CW.type = ''; CW.limit = 24;
    if (CW.loadedSido !== pq.sido) { CW.rows = null; CW.loadedSido = ''; }
    var sel = $('#cwSido'); if (sel) sel.value = pq.sido;
    var qEl = $('#cwQ'); if (qEl) qEl.value = pq.q;
    nearWash(pq.sido).then(function (rows) {
      if (NSUB !== 'carwash' || !rows) return;
      cwFillFilters(); cwRender();
    });
  }

  /* ── 데이터 출처 시트 ────────────────────────────────── */
  function nearInfoSheet() {
    sheetOpen('<div class="nsh-h"><div><h3>내 주변 찾기 데이터</h3><span class="nsh-k">2026-12-21 수집</span></div>' +
      '<button class="nsh-x" type="button" data-x="1" aria-label="닫기">✕</button></div>' +
      '<div class="nsh-info">' +
      '<h4>공식 서비스센터 3,489곳</h4><p>현대(블루핸즈·하이테크센터), 기아(오토큐) 공식 네트워크 검색과 네이버 지도 브랜드별 지역검색으로 모았습니다. 국산 6 + 수입 19 브랜드. 정비와 무관한 2건(열쇠콜·현대하이카손해사정)은 뺐습니다.</p>' +
      '<h4>자동차 검사소 2,039곳</h4><p>한국교통안전공단 오시는 길(직영 61곳)과 지정정비사업자 공개 데이터(민간 1,978곳), 전국자동차검사소표준데이터를 합쳤습니다.</p>' +
      '<h4>전국 세차장 19,383곳</h4><p>카카오 로컬·플레이스와 네이버 지도·플레이스 공개 정보(상호·주소·좌표·전화·영업시간·시설·가격표)를 모은 것입니다. 가격표는 사장님이 공개 등록한 4,277곳만 있습니다. 문의·안내용 더미 금액과 카페 음식·세차용품 소매·연료 단가 같은 세차 외 품목은 걸러 냈습니다.</p>' +
      '<h4>알아 둘 것</h4><ul>' +
      '<li>운영시간은 출처에 있는 값만 넣었고, 비어 있으면 표시하지 않습니다.</li>' +
      '<li>현대·기아 서비스센터의 운영시간은 제조사 네트워크 공통 안내(평일 08:30~17:30)로, 지점별로 다를 수 있습니다.</li>' +
      '<li>좌표가 없는 곳은 거리 계산에서 뒤로 밀립니다.</li>' +
      '<li>방문 전에 전화로 확인하세요. 이 사이트는 각 사 공식 자료가 아닙니다.</li>' +
      '</ul></div>');
  }

  /* ── 허브 카드 → 화면 ────────────────────────────────── */
  function bindNearHub() {
    var info = $('#nearInfoBtn');
    if (info) info.addEventListener('click', nearInfoSheet);
    $$('#nearHub [data-near]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-near');
        track('near-' + k);
        PPNavGo('#near/' + k);
      });
    });
  }
  window.AuxNear = { add: function (m) { if (m && m.open) m.open(); }, render: nearRender };

  /* ══ 2. 운전자 필수 도우미 ═══════════════════════════════ */
  var TOOLS = [
    { id: 'maint', ic: '🛣️', t: '주행거리 정비 알리미', d: '지금 km 넣으면 이번에 갈 소모품과 남은 거리' },
    { id: 'inspect', ic: '📅', t: '자동차 검사 기간 · 과태료', d: '최초등록일로 다음 만료일·검사 가능 기간·지연 과태료 계산' },
    { id: 'fuel', ic: '⛽', t: '유류비 · 출퇴근 기름값', d: '거리·연비로 한 달·1년 유류비와 유종별 비교' },
    { id: 'recall', ic: '📢', t: '리콜 · 무상수리 조회', d: '리콜 vs 무상수리 차이 + 공식 조회·브랜드 고객센터' },
    { id: 'lights', ic: '🚨', t: '계기판 경고등 도감', d: '빨강·노랑·초록·파랑 경고등 41종 원인과 대처법' },
    { id: 'emergency', ic: '🛟', t: '보험사 긴급출동 · 사고 대처', d: '보험사 전화 원터치 + 사고 5단계' },
    { id: 'fines', ic: '📋', t: '교통 과태료 · 범칙금표', d: '속도·신호·주정차 금액과 벌점 비교' },
    { id: 'tire', ic: '🛞', t: '타이어 DOT · 공기압 가이드', d: '제조년월 계산 + 차종별 적정 공기압' }
  ];

  function helperRender() {
    if (!$('#helperHome')) {
      HE.innerHTML =
        '<div class="backbar"><button class="back" id="helperBack" type="button">‹ 처음으로</button></div>' +
        '<div id="helperHome">' +
        '  <div class="hubhead"><span class="ic">🚨</span><div><h2>운전자 필수 도우미</h2>' +
        '  <p>차가 이상할 때, 사고가 났을 때, 벌금이 궁금할 때 바로 꺼내 쓰는 8가지.</p></div>' +
        '  <button type="button" class="shbtn hub-share" id="helperShareBtn" aria-label="운전자 도우미 공유">📤 공유</button></div>' +
        '  <div class="hgrid" id="helperGrid"></div>' +
        '</div>' +
        '<div id="toolMaint" hidden></div><div id="toolInspect" hidden></div><div id="toolFuel" hidden></div>' +
        '<div id="toolRecall" hidden></div><div id="toolLights" hidden></div>' +
        '<div id="toolEmergency" hidden></div><div id="toolFines" hidden></div><div id="toolTire" hidden></div>';
      $('#helperGrid').innerHTML = TOOLS.map(function (t) {
        return '<button class="tcard" type="button" data-tool="' + t.id + '">' +
          '<span class="ic">' + t.ic + '</span>' +
          '<span class="tx"><b>' + esc(t.t) + '</b><em>' + esc(t.d) + '</em></span>' +
          '<span class="arw">›</span></button>';
      }).join('');
      $('#helperGrid').addEventListener('click', function (e) {
        var b = e.target.closest('[data-tool]');
        if (b) PPNavGo('#helper/' + b.dataset.tool);
      });
      $('#helperBack').addEventListener('click', function () { PPNavBack(); });
      var hsb = $('#helperShareBtn');
      if (hsb) hsb.addEventListener('click', function () {
        sharePage(location.origin + '/#helper', '파츠픽 운전자 필수 도우미', '정비 알리미·경고등·과태료·긴급출동·타이어 가이드 — 파츠픽');
      });
    }
  }

  var toolMounted = {};
  function helperGo(sub) {
    var map = { maint: '#toolMaint', inspect: '#toolInspect', fuel: '#toolFuel', recall: '#toolRecall',
      lights: '#toolLights', emergency: '#toolEmergency', fines: '#toolFines', tire: '#toolTire' };
    var home = sub === 'home' || !map[sub];
    $('#helperHome').hidden = !home;
    Object.keys(map).forEach(function (k) { $(map[k]).hidden = true; });
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (home) { $('#helperBack').textContent = '‹ 처음으로'; return; }
    var box = $(map[sub]);
    box.hidden = false;
    $('#helperBack').textContent = '‹ 뒤로';
    if (!toolMounted[sub]) {
      var fn = { maint: mountMaint, inspect: mountInspect, fuel: mountFuel, recall: mountRecall,
        lights: mountLights, emergency: mountEmergency, fines: mountFines, tire: mountTire }[sub];
      if (fn) fn(box);
      toolMounted[sub] = true;
    }
    if (sub === 'maint' && maintPending) maintCalc();
  }

  /* ── 2-1. 주행거리 정비 알리미 ─────────────────────────── */
  var maintPending = false;
  var MAINT_ORDER = ['engineOil', 'oilFilter', 'airCleaner', 'cabinFilter', 'sparkPlug', 'brakePad', 'brakeDisc',
    'brakeFluid', 'transOil', 'coolant', 'driveBelt', 'fuelFilter', 'battery12v', 'wiperBlade'];
  var MAINT_Q = {
    engineOil: function (m, t) { return [m.name, (t.oil || {}).visc || '', '엔진오일'].join(' ').replace(/\s+/g, ' '); },
    oilFilter: function (m, t) { var p = (t.parts || {}).oil || {}; return (p.no || p.am || m.name + ' 오일필터'); },
    airCleaner: function (m, t) { var p = (t.parts || {}).air || {}; return (p.no || p.am || m.name + ' 에어크리너'); },
    cabinFilter: function (m, t) { var p = (t.parts || {}).cabin || {}; return (p.no || p.am || m.name + ' 에어컨필터'); },
    sparkPlug: function (m, t) { var p = (t.extra || {}).spark || {}; return (p.no || m.name + ' 점화플러그'); },
    brakePad: function (m, t) { var p = (t.extra || {}).pad_f || {}; return (p.no || m.name + ' 브레이크 패드'); },
    brakeDisc: function (m) { return m.name + ' 브레이크 디스크'; },
    brakeFluid: function (m) { return '브레이크액 DOT-4'; },
    transOil: function (m, t) { return m.name + ' 미션오일'; },
    coolant: function (m) { return m.name + ' 냉각수 부동액'; },
    driveBelt: function (m) { return m.name + ' 구동벨트'; },
    fuelFilter: function (m) { return m.name + ' 연료필터'; },
    battery12v: function (m, t) { return ((t.battery || '') + ' 자동차 배터리').trim(); },
    wiperBlade: function (m) { var w = m.wiper || {}; return [m.name, w.d, w.p].filter(function (x) { return x != null; }).join(' ') + 'mm 와이퍼'; }
  };

  /* 즐겨찾기에 기억해 둔 선택 트림(parts_fav_trim_v1: { model_id: trim_name }) */
  function favTrimNames() {
    try {
      var j = JSON.parse(localStorage.getItem('parts_fav_trim_v1') || '{}');
      return (j && typeof j === 'object' && !Array.isArray(j)) ? j : {};
    } catch (e) { return {}; }
  }
  function favTrimIndex(m, names) {
    if (!m || !m.trims || !m.trims.length) return 0;
    var v = (names || favTrimNames())[m.id];
    if (typeof v === 'number' && isFinite(v)) return Math.max(0, Math.min(m.trims.length - 1, Math.floor(v)));
    if (typeof v === 'string' && v) {
      for (var i = 0; i < m.trims.length; i++) if (m.trims[i].name === v) return i;
      for (var k = 0; k < m.trims.length; k++) {
        var nm = String(m.trims[k].name || '');
        if (nm.indexOf(v) >= 0 || v.indexOf(nm) >= 0) return k;
      }
    }
    return 0;
  }

  function mountMaint(box) {
    var D = window.CARPARTS;
    if (!D) { box.innerHTML = '<div class="panel">차종 데이터를 불러오지 못했습니다.</div>'; return; }
    var favIds = [];
    try { favIds = JSON.parse(localStorage.getItem('parts_fav_v1') || '[]'); } catch (e) {}
    if (!Array.isArray(favIds)) favIds = [];
    var favNames = favTrimNames();
    var byId = {};
    D.models.forEach(function (m) { byId[m.id] = m; });
    var favs = favIds.map(function (i) { return byId[i]; }).filter(Boolean);
    var opts = function (list) {
      return list.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.maker + ' ' + m.name + (m.code ? ' ' + m.code : '')) + '</option>'; }).join('');
    };
    var groups = {};
    D.models.forEach(function (m) { (groups[m.maker] = groups[m.maker] || []).push(m); });
    var allOpt = Object.keys(groups).map(function (mk) {
      return '<optgroup label="' + esc(mk) + '">' + opts(groups[mk]) + '</optgroup>';
    }).join('');
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem('parts_maint_v1') || '{}'); } catch (e) {}

    box.innerHTML =
      '<div class="toolhead"><span class="ic">🛣️</span><div><h2>주행거리 정비 알리미</h2>' +
      '<p>제조사 공식 교환주기와 지금 주행거리로 이번에 갈 것을 골라 줍니다.</p></div></div>' +
      '<div class="panel">' +
      '  <div class="frow">' +
      '    <div class="fld grow"><label for="mtModel">내 차</label>' +
      '      <select id="mtModel">' + (favs.length ? '<optgroup label="⭐ 내 차 즐겨찾기">' + opts(favs) + '</optgroup>' : '') + allOpt + '</select>' +
      '      <span class="hint">' + (favs.length ? '즐겨찾기에 담은 차가 먼저 나옵니다.' : '차종 상세에서 ☆를 누르면 즐겨찾기에 담깁니다.') + '</span></div>' +
      '    <div class="fld"><label for="mtTrim">엔진·트림</label><select id="mtTrim"></select></div>' +
      '    <div class="fld"><label for="mtKm">지금 주행거리 (km)</label><input id="mtKm" type="number" inputmode="numeric" min="0" step="1000" placeholder="예: 48000" value="' + (saved.km || '') + '"></div>' +
      '    <div class="fld"><label for="mtYear">1년 주행 (km)</label><input id="mtYear" type="number" inputmode="numeric" min="0" step="1000" value="' + (saved.year || 15000) + '"></div>' +
      '  </div>' +
      '  <p class="tip">남은 개월은 1년 주행거리로 나눈 값입니다. 실제 교환은 운행 조건(시내 단거리·적재·정체)에 따라 더 빨라질 수 있습니다.</p>' +
      '</div>' +
      '<div id="mtOut"></div>';

    var selM = $('#mtModel'), selT = $('#mtTrim'), inKm = $('#mtKm'), inY = $('#mtYear');
    if (favs.length) selM.value = saved.model && byId[saved.model] ? saved.model : favs[0].id;
    else if (saved.model && byId[saved.model]) selM.value = saved.model;

    function fillTrims() {
      var m = byId[selM.value];
      if (!m) { selT.innerHTML = ''; return; }
      selT.innerHTML = m.trims.map(function (t, i) {
        return '<option value="' + i + '">' + esc(t.name) + '</option>';
      }).join('');
      /* 같은 차종을 다시 골랐으면 이 도구에서 마지막에 고른 트림을 유지하고,
         아니면 즐겨찾기에 저장된 트림(예: 2.0 디젤)을 자동 선택한다. */
      var idx = -1;
      if (saved.model === m.id && saved.trim != null && m.trims[saved.trim]) idx = Number(saved.trim);
      else if (favIds.indexOf(m.id) >= 0) idx = favTrimIndex(m, favNames);
      if (idx >= 0 && m.trims[idx]) selT.value = String(idx);
      maintCalc();
    }
    function save() {
      try {
        localStorage.setItem('parts_maint_v1', JSON.stringify({
          model: selM.value, trim: Number(selT.value) || 0, km: inKm.value, year: inY.value
        }));
      } catch (e) {}
    }
    selM.addEventListener('change', function () { saved.model = selM.value; saved.trim = null; fillTrims(); save(); });
    selT.addEventListener('change', function () { maintCalc(); save(); });
    inKm.addEventListener('input', function () { maintCalc(); save(); });
    inY.addEventListener('input', function () { maintCalc(); save(); });
    fillTrims();
  }

  function maintCalc() {
    var out = $('#mtOut');
    if (!out) { maintPending = true; return; }
    maintPending = false;
    var D = window.CARPARTS, IV = window.CAR_INTERVALS;
    var m = D && D.models.filter(function (x) { return x.id === ($('#mtModel') || {}).value; })[0];
    if (!m) return;
    var ti = Number(($('#mtTrim') || {}).value) || 0;
    var t = m.trims[ti] || m.trims[0] || {};
    var km = num(($('#mtKm') || {}).value);
    var yearKm = num(($('#mtYear') || {}).value) || 15000;
    if (!km) {
      out.innerHTML = '<div class="panel"><p class="psub" style="margin:0">주행거리를 넣으면 이번에 교체할 소모품과 남은 거리를 계산합니다.</p></div>';
      return;
    }
    var prof = null;
    if (IV && IV.models) {
      for (var b in IV.models) {
        var mm = IV.models[b][m.id];
        if (!mm) continue;
        var key = (mm.trims || {})[t.name];
        if (key && IV.profiles[key]) { prof = IV.profiles[key]; break; }
      }
    }
    if (!prof) {
      out.innerHTML = '<div class="panel"><p class="psub" style="margin:0"><b>' + esc(m.maker + ' ' + m.name + ' ' + t.name) +
        '</b>은(는) 제조사 공식 교환주기 데이터가 아직 없습니다. 차종 상세 화면의 교환주기와 취급설명서를 확인하세요.</p></div>';
      return;
    }
    var items = prof.items || {};
    var rows = [];
    MAINT_ORDER.forEach(function (k) {
      var it = items[k];
      if (!it) return;
      if (!it.km) return;
      if (/해당 없음/.test(it.action || '')) return;
      var cycle = it.km;
      var rem = cycle - (km % cycle);
      if (km % cycle === 0) rem = 0;
      var next = km + rem;
      var months = yearKm > 0 ? rem / yearKm * 12 : null;
      rows.push({ k: k, it: it, name: (IV.items && IV.items[k]) || k, cycle: cycle, rem: rem, next: next, months: months });
    });
    rows.sort(function (a, b) { return a.rem - b.rem; });
    if (!rows.length) {
      out.innerHTML = '<div class="panel"><p class="psub" style="margin:0">이 트림은 거리 기준 교환주기가 등록된 소모품이 없습니다(점검 항목만 있음).</p></div>';
      return;
    }
    var soon = rows.filter(function (r) { return r.rem <= 1000; });

    var head = '<div class="panel"><div class="calcsec"><div class="sh"><h3>이번에 갈 것</h3>' +
      '<span class="bdg ' + (soon.length ? 'red' : 'green') + '">' + (soon.length ? soon.length + '건 교체 시기' : '아직 여유') + '</span></div>' +
      '<p class="psub" style="margin:0">' + esc(m.maker + ' ' + m.name + ' · ' + t.name) + ' · <b>' + won(km) + 'km</b> 기준 · ' +
      esc(prof.basis === 'manual' ? '제조사 취급설명서 주기' : '정비 주기표') + '</p></div>' +
      '<div class="mlist">' +
      rows.map(function (r) {
        var pct = Math.max(4, Math.min(100, 100 - (r.rem / r.cycle) * 100));
        var cls = r.rem === 0 ? 'now' : (r.rem <= 1000 ? 'warn' : '');
        var bdg = r.rem === 0 ? '<span class="bdg red">지금 교체</span>'
          : (r.rem <= 1000 ? '<span class="bdg amber">곧 교체</span>' : '<span class="bdg green">여유</span>');
        var monTxt = (r.months != null && r.rem > 0) ? (r.months >= 1.05 ? '약 ' + Math.round(r.months) + '개월 뒤' : '한 달 안') : '';
        var q = (MAINT_Q[r.k] ? MAINT_Q[r.k](m, t) : m.name + ' ' + r.it.name);
        return '<div class="mitem' + (r.rem === 0 ? ' done' : '') + '">' +
          '<div class="top"><span class="nm">' + esc(r.name) + '</span>' +
          '<span class="cyc">매 ' + won(r.cycle) + 'km</span><span class="stat">' + bdg + '</span></div>' +
          '<div class="bar ' + cls + '"><i style="width:' + pct.toFixed(0) + '%"></i></div>' +
          '<div class="foot"><span>다음 <b>' + won(r.next) + 'km</b> · ' + (r.rem === 0 ? '지금이 교체 시점' : won(r.rem) + 'km 남음') +
          (monTxt ? ' · ' + monTxt : '') + '</span>' + coupangLink(q, '쿠팡 보기 →') + '</div>' +
          (r.it.note ? '<div class="foot" style="margin-top:5px;color:var(--mute)">' + esc(r.it.note) + '</div>' : '') +
          '</div>';
      }).join('') + '</div>';

    /* 이번에 갈 것이 있으면 규격·품번 요약을 함께 */
    var extra = '';
    if (soon.length) {
      var picks = [];
      soon.forEach(function (r) {
        if (r.k === 'engineOil') picks.push(['엔진오일', (t.oil || {}).visc || '점도 확인', (t.oil || {}).l ? (t.oil || {}).l + 'L' : '']);
        if (r.k === 'oilFilter') { var p1 = (t.parts || {}).oil || {}; picks.push(['오일필터', p1.no || p1.am || '품번 확인', '']); }
        if (r.k === 'airCleaner') { var p2 = (t.parts || {}).air || {}; picks.push(['에어크리너', p2.no || p2.am || '품번 확인', '']); }
        if (r.k === 'cabinFilter') { var p3 = (t.parts || {}).cabin || {}; picks.push(['에어컨필터', p3.no || p3.am || '품번 확인', '']); }
        if (r.k === 'sparkPlug') { var p4 = (t.extra || {}).spark || {}; picks.push(['점화플러그', p4.no || '품번 확인', '']); }
        if (r.k === 'brakePad') { var p5 = (t.extra || {}).pad_f || {}; picks.push(['브레이크 패드(앞)', p5.no || '품번 확인', '']); }
      });
      if (picks.length) {
        extra = '<div class="panel"><div class="calcsec"><div class="sh"><h3>교체할 부품 규격</h3></div></div><div class="rows">' +
          picks.map(function (p) {
            return '<div class="rowi"><span class="k">' + esc(p[0]) + '</span><span class="v">' + esc(p[1]) +
              (p[2] ? ' <small>' + esc(p[2]) + '</small>' : '') + '</span></div>';
          }).join('') + '</div>' +
          '<p class="tip">품번은 이 트림 기준입니다. 차대번호(VIN)로 모비스 대리점에 한 번 더 확인하세요.</p></div>';
      }
    }
    out.innerHTML = head + extra +
      '<div class="panel"><p class="tip" style="margin:0">교환주기는 통상 운행 조건 기준입니다. 짧은 거리 위주·잦은 정체·적재 운행이면 더 짧게 잡으세요. 자세한 규격·품번은 차종 상세에서 확인할 수 있습니다.</p></div>';
  }

  /* ── 날짜 유틸 (검사 기간 계산용) ──────────────────────── */
  function ymdParse(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }
  function ymdToday() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function ymdAddDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function ymdAddMonths(d, n) { return new Date(d.getFullYear(), d.getMonth() + n, d.getDate()); }
  function ymdAddYears(d, n) { return new Date(d.getFullYear() + n, d.getMonth(), d.getDate()); }
  function ymdDiff(a, b) { return Math.round((b.getTime() - a.getTime()) / 86400000); }
  function ymdPad(n) { return (n < 10 ? '0' : '') + n; }
  var YMD_WD = ['일', '월', '화', '수', '목', '금', '토'];
  function fmtDate(d) { return d.getFullYear() + '.' + ymdPad(d.getMonth() + 1) + '.' + ymdPad(d.getDate()) + ' (' + YMD_WD[d.getDay()] + ')'; }
  function fmtShort(d) { return d.getFullYear() + '.' + ymdPad(d.getMonth() + 1) + '.' + ymdPad(d.getDate()); }

  /* ── 2-1b. 자동차 검사 기간 · 지연 과태료 계산기 ──────────
     근거: 자동차관리법 시행규칙 별표 15의2(검사 유효기간)·제77조(만료일 전 90일 ~ 후 31일),
     자동차관리법 시행령 별표 2(과태료). 2026-08-04 TS한국교통안전공단 안내 기준.
     만료일 = 유효기간이 되는 날의 전날(예: 2021-03-15 등록·4년 → 2025-03-14 만료). */
  var INSPECT_TYPES = {
    pp: {
      label: '비사업용 승용차',
      hint: '신조차 최초 5년(2025년 1월 1일 전 등록은 4년) → 이후 2년마다',
      first: function (R) { return R < new Date(2025, 0, 1) ? 4 : 5; },
      next: function () { return 2; }
    },
    pb: {
      label: '사업용 승용차',
      hint: '신조차 최초 2년 → 이후 1년마다',
      first: function () { return 2; },
      next: function () { return 1; }
    },
    vs: {
      label: '경·소형 승합·화물(비사업용)',
      hint: '차령 4년 이하 2년 → 4년 초과 1년마다',
      first: function () { return 2; },
      next: function (R, start) { return start <= ymdAddYears(R, 4) ? 2 : 1; }
    },
    vl: {
      label: '중·대형 승합(비사업용)',
      hint: '차령 8년 이하 1년(최초 2년) → 8년 초과 6개월마다',
      first: function () { return 2; },
      next: function (R, start) { return start > ymdAddYears(R, 8) ? 0.5 : 1; }
    },
    tl: {
      label: '중·대형 화물·특수',
      hint: '차령 5년 이하 1년 → 5년 초과 6개월마다',
      first: function () { return 1; },
      next: function (R, start) { return start <= ymdAddYears(R, 5) ? 1 : 0.5; }
    }
  };
  function inspectPeriodEnd(d, years) {
    return years === 0.5 ? ymdAddMonths(d, 6) : ymdAddYears(d, years);
  }
  function inspectSchedule(R, T) {
    var list = [];
    var e = ymdAddDays(ymdAddYears(R, T.first(R)), -1);
    for (var i = 0; i < 120; i++) {
      list.push(e);
      var start = ymdAddDays(e, 1);
      var ne = inspectPeriodEnd(e, T.next(R, start));
      if (ne.getTime() <= e.getTime()) break;
      e = ne;
      if (e.getFullYear() > R.getFullYear() + 70) break;
    }
    return list;
  }
  /* 자동차관리법 시행령 별표 2: 30일 이내 4만원 / 30일 초과 114일 이내 4만원 + 31일째부터 3일 초과 시마다 2만원 /
     115일 이상 60만원. 지연 일수는 검사 기간 마지막 날의 다음 날을 1일째로 센다. */
  function inspectFine(days) {
    if (days <= 0) return 0;
    if (days <= 30) return 40000;
    if (days <= 114) return 40000 + 20000 * Math.floor((days - 31) / 3);
    return 600000;
  }
  function inspectPeriodText(R, T, expiry, sched, how, L) {
    var months = null;
    if (how === 'last-late' && L) {
      months = Math.round(T.next(R, ymdAddDays(L, 1)) * 12);
    } else {
      var idx = -1;
      for (var i = 0; i < sched.length; i++) {
        if (sched[i].getTime() === expiry.getTime()) { idx = i; break; }
      }
      if (idx === 0) months = Math.round(T.first(R) * 12);
      else if (idx > 0) months = (expiry.getFullYear() - sched[idx - 1].getFullYear()) * 12 + (expiry.getMonth() - sched[idx - 1].getMonth());
    }
    if (months == null) return '';
    return months % 12 === 0 ? (months / 12) + '년' : months + '개월';
  }

  function mountInspect(box) {
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem('parts_inspect_v1') || '{}'); } catch (e) {}
    var typeKeys = Object.keys(INSPECT_TYPES);
    var typeSaved = saved.type && INSPECT_TYPES[saved.type] ? saved.type : 'pp';
    box.innerHTML =
      '<div class="toolhead"><span class="ic">📅</span><div><h2>자동차 검사 기간 · 과태료</h2>' +
      '<p>최초등록일만 넣으면 다음 검사 만료일, 검사 가능 기간, 지연 과태료를 계산합니다.</p></div></div>' +
      '<div class="panel">' +
      '  <div class="frow">' +
      '    <div class="fld full"><label for="ipType">차종</label><select id="ipType">' +
      typeKeys.map(function (k) {
        return '<option value="' + k + '"' + (k === typeSaved ? ' selected' : '') + '>' + esc(INSPECT_TYPES[k].label + ' · ' + INSPECT_TYPES[k].hint) + '</option>';
      }).join('') +
      '    </select><span class="hint" id="ipTypeHint">' + esc(INSPECT_TYPES[typeSaved].hint) + '</span></div>' +
      '    <div class="fld"><label for="ipReg">최초등록일</label><input id="ipReg" type="date" value="' + esc(saved.reg || '') + '"></div>' +
      '    <div class="fld"><label for="ipLast">최근 검사 완료일 (선택)</label><input id="ipLast" type="date" value="' + esc(saved.last || '') + '"><span class="hint">비우면 등록일로 자동 계산</span></div>' +
      '  </div>' +
      '  <p class="tip">비사업용 승용차는 2025년 1월 1일 이후 신규등록한 차부터 첫 검사 유효기간이 5년입니다(그 전 등록 차는 4년). 매번 기간 안에 검사했다고 보고 최초등록일로 이어 계산하며, 최근 검사 완료일을 넣으면 그 검사를 기준으로 다시 계산합니다.</p>' +
      '</div>' +
      '<div id="ipOut"></div>' +
      '<div class="panel"><h3>검사 갈 때 준비물</h3>' +
      '<ul class="ipul">' +
      '<li><b>자동차등록증</b> — 차량·소유자 정보 확인(필수)</li>' +
      '<li><b>의무보험(책임보험) 가입 확인</b> — 미가입이면 검사할 수 없습니다</li>' +
      '<li><b>신분증</b> — 대리인은 위임장과 신분증</li>' +
      '<li><b>검사 수수료</b> — 차종·검사소마다 다르고 카드 결제가 됩니다</li>' +
      '</ul></div>' +
      '<div class="ctarow">' +
      '<button class="ctabtn" id="ipNearBtn" type="button">📍 내 주변 검사소 2,039곳 찾기 →</button>' +
      '<a class="ctaghost" href="https://www.cyberts.kr" target="_blank" rel="noopener noreferrer">🖥️ 사이버검사소 바로가기 ↗</a>' +
      '</div>' +
      '<div class="panel"><p class="tip" style="margin:0">근거: 자동차관리법 시행규칙 별표 15의2(검사 유효기간)·제77조(만료일 전 90일 ~ 후 31일), 자동차관리법 시행령 별표 2(과태료). 2026-08-04 TS한국교통안전공단 안내 기준입니다. 실제 만료일은 자동차등록증·자동차365 조회가 우선입니다.</p></div>';

    var selT = $('#ipType'), inR = $('#ipReg'), inL = $('#ipLast');
    function save() {
      try { localStorage.setItem('parts_inspect_v1', JSON.stringify({ type: selT.value, reg: inR.value, last: inL.value })); } catch (e) {}
    }
    selT.addEventListener('change', function () {
      var T = INSPECT_TYPES[selT.value] || INSPECT_TYPES.pp;
      $('#ipTypeHint').textContent = T.hint;
      save(); inspectCalc();
    });
    [inR, inL].forEach(function (el) {
      el.addEventListener('input', function () { save(); inspectCalc(); });
      el.addEventListener('change', function () { save(); inspectCalc(); });
    });
    var nb = $('#ipNearBtn');
    if (nb) nb.addEventListener('click', function () { track('inspect-near'); PPNavGo('#near/inspection'); });
    inspectCalc();
  }

  function inspectCalc() {
    var out = $('#ipOut');
    if (!out) return;
    var sel = $('#ipType'), inR = $('#ipReg'), inL = $('#ipLast');
    var T = INSPECT_TYPES[sel && sel.value] || INSPECT_TYPES.pp;
    var R = ymdParse(inR && inR.value);
    if (!R) {
      out.innerHTML = '<div class="panel"><p class="psub" style="margin:0">최초등록일을 선택하면 다음 검사 유효기간 만료일과 검사 가능 기간(만료일 전 90일 ~ 후 31일)을 계산합니다.</p></div>';
      return;
    }
    var today = ymdToday();
    if (R.getTime() > today.getTime()) {
      out.innerHTML = '<div class="panel"><p class="psub" style="margin:0">최초등록일이 오늘보다 뒤입니다. 날짜를 다시 확인해 주세요.</p></div>';
      return;
    }
    var sched = inspectSchedule(R, T);
    var L = ymdParse(inL && inL.value);
    if (L && L.getTime() > today.getTime()) {
      out.innerHTML = '<div class="panel"><p class="psub" style="margin:0">최근 검사 완료일이 오늘보다 뒤입니다. 날짜를 다시 확인해 주세요.</p></div>';
      return;
    }
    var expiry = null, how = 'auto', k = -1, i;
    if (L) {
      for (i = 0; i < sched.length; i++) {
        if (L >= ymdAddDays(sched[i], -90) && L <= ymdAddDays(sched[i], 31)) { k = i; break; }
      }
      if (k >= 0) {
        expiry = sched[k + 1] || inspectPeriodEnd(sched[k], T.next(R, ymdAddDays(sched[k], 1)));
        how = 'last-ontime';
      } else if (L < ymdAddDays(sched[0], -90)) {
        out.innerHTML = '<div class="panel"><p class="psub" style="margin:0">최근 검사 완료일이 첫 검사 가능 기간(' + fmtShort(ymdAddDays(sched[0], -90)) + ')보다 이릅니다. 날짜를 확인해 주세요.</p></div>';
        return;
      } else {
        expiry = inspectPeriodEnd(L, T.next(R, ymdAddDays(L, 1)));
        how = 'last-late';
      }
    } else {
      for (i = 0; i < sched.length; i++) {
        if (ymdDiff(today, ymdAddDays(sched[i], 31)) >= 0) { expiry = sched[i]; k = i; break; }
      }
      if (!expiry) { expiry = sched[sched.length - 1]; k = sched.length - 1; }
    }

    var wStart = ymdAddDays(expiry, -90), wEnd = ymdAddDays(expiry, 31);
    var daysExp = ymdDiff(today, expiry);
    var tone, badge, msg, caution = '', fine = 0, fineDetail = '', lateDays = 0;
    if (today < wStart) {
      tone = 'blue'; badge = 'D-' + daysExp;
      msg = '아직 검사 기간 전입니다. ' + ymdDiff(today, wStart) + '일 뒤(' + fmtShort(wStart) + ')부터 검사할 수 있고, 만료일까지 ' + daysExp + '일 남았습니다.';
      if (how === 'auto' && k > 0) {
        var prevE = sched[k - 1];
        if (today > ymdAddDays(prevE, 31)) {
          caution = '이전 만료일 ' + fmtShort(prevE) + ' 검사분의 검사 기간(' + fmtShort(ymdAddDays(prevE, 31)) + '까지)이 이미 지났습니다. 그 검사를 제때 받았다면 지금은 다음 검사 전이지만, 아직 안 받았다면 바로 지연 과태료 대상입니다. 최근 검사 완료일에 검사일을 넣어 확인하세요.';
        }
      }
    } else if (today <= expiry) {
      tone = 'green'; badge = daysExp === 0 ? 'D-DAY' : 'D-' + daysExp;
      msg = daysExp === 0 ? '오늘 유효기간 만료일입니다. 오늘이나 기간 안(' + fmtShort(wEnd) + '까지)에 꼭 검사하세요.' : '지금 검사 가능 기간입니다. 만료일까지 ' + daysExp + '일 남았습니다.';
    } else if (today <= wEnd) {
      tone = 'amber'; badge = 'D+' + ymdDiff(expiry, today);
      msg = '만료일이 지났지만 검사 기간(' + fmtShort(wEnd) + '까지) 안입니다. ' + ymdDiff(today, wEnd) + '일 안에 받으면 과태료가 없습니다.';
    } else {
      lateDays = ymdDiff(wEnd, today);
      tone = 'red'; badge = '지연 ' + lateDays + '일';
      fine = inspectFine(lateDays);
      msg = '검사 기간(' + fmtShort(wEnd) + '까지)이 끝나 ' + lateDays + '일 지났습니다. 지금 검사하면 예상 과태료 ' + wonW(fine) + '입니다.';
      if (lateDays <= 30) fineDetail = '지연 30일 이내 — 기본 4만원';
      else if (lateDays <= 114) {
        var n = Math.floor((lateDays - 31) / 3);
        fineDetail = n > 0 ? '기본 4만원 + 3일 초과 ' + n + '회 × 2만원' : '기본 4만원 (31~33일째는 추가 없음)';
      } else fineDetail = '지연 115일 이상 — 최고 금액 60만원';
    }
    var periodTxt = inspectPeriodText(R, T, expiry, sched, how, L);
    var howNote = how === 'last-ontime'
      ? '최근 검사 완료일(' + fmtShort(L) + ')이 검사 기간 안에 있어, 종전 만료일 기준으로 다음 만료일을 계산했습니다.'
      : (how === 'last-late'
        ? '최근 검사 완료일(' + fmtShort(L) + ')이 검사 기간을 넘겨 받은 검사라서, 검사일 다음 날부터 새 유효기간을 계산했습니다.'
        : '매번 검사 기간 안에 검사했다고 보고 최초등록일로 계산했습니다. 이전 검사를 건너뛰었다면 최근 검사 완료일을 넣어 주세요.');

    out.innerHTML =
      '<div class="panel">' +
        '<div class="iphero"><span class="k">다음 검사 유효기간 만료일</span><b>' + fmtDate(expiry) + '</b>' +
        '<span class="bdg ' + tone + '">' + badge + '</span></div>' +
        '<div class="ipmsg ' + tone + '">' + esc(msg) + '</div>' +
        (caution ? '<div class="ipmsg amber">' + esc(caution) + '</div>' : '') +
        '<div class="rows">' +
          '<div class="rowi wrapv"><span class="k">차종 · 주기</span><span class="v">' + esc(T.label) + (periodTxt ? ' · ' + periodTxt : '') + '</span></div>' +
          '<div class="rowi wrapv"><span class="k">검사 가능 기간<small>만료일 전 90일 ~ 후 31일 (122일)</small></span><span class="v">' + fmtShort(wStart) + ' ~ ' + fmtShort(wEnd) + '</span></div>' +
          '<div class="rowi"><span class="k">예상 지연 과태료</span><span class="v"' + (fine ? ' style="color:#b91c1c"' : '') + '>' + (fine ? wonW(fine) : '없음') + '</span></div>' +
          (fine ? '<div class="rowi wrapv"><span class="k">과태료 계산<small>' + esc(fineDetail) + '</small></span><span class="v">' + wonW(fine) + '</span></div>' : '') +
        '</div>' +
        '<p class="tip">' + esc(howNote) + '</p>' +
        (fine ? '<p class="tip">실제 부과액은 관할 시·군·구 고지서가 기준입니다. 3일 경계일(33→34일째 등)에는 2만원 차이가 날 수 있고, 의견제출 기한 내 자진납부하면 20% 감경될 수 있습니다.</p>' : '') +
      '</div>';
  }

  /* ── 2-1c. 리콜 · 무상수리 조회 ──────────────────────────
     공식 URLs: 자동차리콜센터 리콜대상확인 https://www.car.go.kr/ri/recall/list.do,
     무상점검·수리 게시판 https://www.car.go.kr/ri/grts/list.do?menuId=0203020000,
     TS한국교통안전공단 https://main.kotsa.or.kr/portal/contents.do?menuCode=04030400.
     브랜드 번호 출처: 국토교통부 자동차안전·하자심의위원회 제조사 연락처(adr.katri.or.kr)와 각사 공식 안내. */
  var RECALL_BRANDS = [
    { n: '제네시스', g: 'dom', t: '080-700-6000', d: '제네시스 긴급출동·고객센터 (24시간)' },
    { n: '현대', g: 'dom', t: '080-600-6000', d: '현대자동차 고객센터' },
    { n: '기아', g: 'dom', t: '080-200-2000', d: '기아 고객센터' },
    { n: 'KGM', g: 'dom', t: '080-500-5582', d: 'KG모빌리티 고객센터 (ARS 1번 긴급출동)' },
    { n: '르노코리아', g: 'dom', t: '080-300-3000', d: '르노코리아 엔젤센터 (긴급출동 24시간)' },
    { n: '쉐보레', g: 'dom', t: '080-3000-5000', d: '쉐보레 고객상담' },
    { n: '벤츠', g: 'imp', t: '080-001-1886', d: '메르세데스-벤츠 고객 컨택 센터' },
    { n: 'BMW', g: 'imp', t: '080-269-2200', d: 'BMW 코리아 고객지원센터' },
    { n: 'MINI', g: 'imp', t: '080-700-8000', d: 'MINI 커뮤니케이션 센터' },
    { n: '아우디', g: 'imp', t: '080-767-2834', d: '아우디 고객센터' },
    { n: '폭스바겐', g: 'imp', t: '080-767-0089', d: '폭스바겐 고객센터' },
    { n: '볼보', g: 'imp', t: '1588-1777', d: '볼보 고객지원센터 (긴급출동 24시간)' },
    { n: '포르쉐', g: 'imp', t: '080-810-0911', d: '포르쉐코리아 고객센터' },
    { n: '렉서스', g: 'imp', t: '080-4300-4300', d: '렉서스 고객지원실' },
    { n: '토요타', g: 'imp', t: '080-525-8255', d: '토요타 고객지원실' },
    { n: '테슬라', g: 'imp', t: '080-617-1399', d: '테슬라코리아' },
    { n: '랜드로버', g: 'imp', t: '080-337-9696', d: '랜드로버 24시간 콜센터' },
    { n: '지프', g: 'imp', t: '080-365-2470', d: '스텔란티스 코리아 고객지원센터 (지프)' },
    { n: '푸조', g: 'imp', t: '080-365-1200', d: '스텔란티스 고객 지원 센터 (푸조·DS)' },
    { n: '캐딜락', g: 'imp', t: '080-3000-5000', d: '한국지엠 고객센터 (캐딜락)' },
    { n: '포드', g: 'imp', t: '1600-6003', d: '에프엘오토코리아 (포드·링컨)' },
    { n: '혼다', g: 'imp', t: '080-360-0505', d: '혼다코리아 고객센터' },
    { n: '폴스타', g: 'imp', t: '080-360-0100', d: '폴스타 고객 지원 센터' },
    { n: 'BYD', g: 'imp', t: '080-808-0008', d: 'BYD 코리아 고객센터' }
  ];
  function mountRecall(box) {
    var domN = RECALL_BRANDS.filter(function (b) { return b.g === 'dom'; }).length;
    var impN = RECALL_BRANDS.length - domN;
    box.innerHTML =
      '<div class="toolhead"><span class="ic">📢</span><div><h2>리콜 · 무상수리 조회</h2>' +
      '<p>내 차가 리콜·무상수리 대상인지 공식 창구에서 확인하고, 브랜드 고객센터로 바로 전화합니다.</p></div></div>' +
      '<div class="panel"><h3>리콜 vs 무상수리 — 뭐가 다른가요?</h3>' +
      '<div class="rcdiff">' +
      '<div class="rcdiff-c recall"><b>📢 리콜</b><p>안전 결함이 확인돼 제작사가 <b>법에 따라 의무적으로</b> 시정하는 것입니다. 국토교통부에 보고·공개되고 무상으로 수리합니다. 차량번호·차대번호로 <b>자동차리콜센터</b>에서 조회됩니다.</p></div>' +
      '<div class="rcdiff-c free"><b>🔧 무상수리</b><p>리콜은 아니지만 제작사가 <b>자발적으로</b> 해 주는 무상 점검·수리입니다. <b>자동차리콜센터 차량번호 조회에는 잡히지 않아요.</b> 무상점검·수리 게시판이나 제조사 고객센터에서 확인하세요.</p></div>' +
      '</div></div>' +
      '<div class="panel"><h3>공식 조회 바로가기</h3>' +
      '<p class="psub">모델명이 같아도 생산 시기·차대번호에 따라 대상이 달라집니다. 차량번호나 차대번호로 확인하세요.</p>' +
      '<div class="rclinks">' +
      '<a href="https://www.car.go.kr/ri/recall/list.do" target="_blank" rel="noopener noreferrer"><span class="ic">📢</span><span class="tx"><b>자동차리콜센터 · 리콜대상확인</b><em>차량번호·차대번호로 리콜 대상과 조치 여부 조회</em></span><span class="arw">↗</span></a>' +
      '<a href="https://www.car.go.kr/ri/grts/list.do?menuId=0203020000" target="_blank" rel="noopener noreferrer"><span class="ic">🔧</span><span class="tx"><b>자동차리콜센터 · 무상점검·수리 게시판</b><em>차량번호 조회에 잡히지 않는 무상수리 목록</em></span><span class="arw">↗</span></a>' +
      '<a href="https://main.kotsa.or.kr/portal/contents.do?menuCode=04030400" target="_blank" rel="noopener noreferrer"><span class="ic">🏛️</span><span class="tx"><b>TS한국교통안전공단 · 리콜/무상수리 정보</b><em>진행 중인 리콜과 무상점검 정비 안내</em></span><span class="arw">↗</span></a>' +
      '<a class="tel" href="tel:0803572500"><span class="ic">📞</span><span class="tx"><b>자동차리콜센터 080-357-2500</b><em>전화로 내 차 리콜·무상수리 확인</em></span><span class="arw">›</span></a>' +
      '</div></div>' +
      '<div class="ppstick rcstick" id="rcStick"><div class="gf">' +
      '<div class="fchips" id="rcChips" role="group" aria-label="국산·수입 필터">' +
      '<button type="button" data-g="all" aria-pressed="true">전체 ' + RECALL_BRANDS.length + '</button>' +
      '<button type="button" data-g="dom" aria-pressed="false">국산 ' + domN + '</button>' +
      '<button type="button" data-g="imp" aria-pressed="false">수입 ' + impN + '</button>' +
      '</div>' +
      '<div class="gkw"><input id="rcQ" type="search" autocomplete="off" aria-label="브랜드 검색" placeholder="브랜드 검색 — 예: 현대, BMW, 제네시스"></div>' +
      '</div></div>' +
      '<div class="insgrid rcgrid" id="rcGrid"></div>' +
      '<p class="tip rcnote">리콜·무상수리 해당 여부는 차량번호·차대번호로 각 브랜드 고객센터나 자동차리콜센터(080-357-2500)에 확인하세요. 수입차도 국내 공식 고객센터에서 조치 여부를 안내합니다. 리콜 조치 기록은 제작사가 분기별로 보고한 기준이라 최근 수리는 반영이 늦을 수 있습니다. 번호는 2026-12-19 확인 기준이며, 연결이 안 되면 브랜드 공식 홈페이지를 확인하세요.</p>';

    var st = { g: 'all', q: '' };
    function paint() {
      var q = st.q.toLowerCase();
      var list = RECALL_BRANDS.filter(function (b) {
        if (st.g !== 'all' && b.g !== st.g) return false;
        if (!q) return true;
        return (b.n + ' ' + b.d).toLowerCase().indexOf(q) >= 0;
      });
      var grid = $('#rcGrid');
      if (!grid) return;
      grid.innerHTML = list.length ? list.map(function (b) {
        return '<div class="inscard rcb">' +
          '<div class="rcb-h"><b>' + esc(b.n) + '</b><span class="rc-tag' + (b.g === 'imp' ? ' imp' : '') + '">' + (b.g === 'dom' ? '국산' : '수입') + '</span></div>' +
          '<em>' + esc(b.d) + '</em>' +
          '<a href="tel:' + b.t.replace(/-/g, '') + '" aria-label="' + esc(b.n + ' 고객센터 ' + b.t + ' 전화') + '">📞 ' + esc(b.t) + '</a>' +
          '</div>';
      }).join('') : '<div class="rc-empty">검색 결과가 없습니다. 브랜드 이름을 지우거나 국산·수입 필터를 바꿔 보세요.</div>';
    }
    var chips = $('#rcChips');
    if (chips) chips.addEventListener('click', function (e) {
      var b = e.target.closest('[data-g]');
      if (!b) return;
      st.g = b.dataset.g;
      $$('#rcChips button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      paint();
    });
    var q = $('#rcQ');
    if (q) q.addEventListener('input', function () { st.q = q.value.trim(); paint(); });
    paint();
  }

  /* ── 2-1d. 유류비 · 출퇴근 기름값 계산기 ─────────────────
     유가 기본값: 2026-12-19 오피넷 전국 평균(휘발유 1,817 · 고급휘발유 2,248 · 경유 1,809 · LPG 1,178원/L).
     전기 324원/kWh은 완속·급속 혼합 기준 기본값(직접 수정). */
  var FUEL_DEFS = [
    { id: 'gasoline', n: '휘발유', price: 1817, eff: 14.5, unit: 'L', effUnit: 'km/L' },
    { id: 'premium', n: '고급휘발유', price: 2248, eff: 13.5, unit: 'L', effUnit: 'km/L' },
    { id: 'diesel', n: '경유', price: 1809, eff: 17.0, unit: 'L', effUnit: 'km/L' },
    { id: 'lpg', n: 'LPG', price: 1178, eff: 10.5, unit: 'L', effUnit: 'km/L' },
    { id: 'ev', n: '전기', price: 324, eff: 5.5, unit: 'kWh', effUnit: 'km/kWh' }
  ];
  var FUEL_PRESETS = [
    { id: 'small', n: '경차', fuel: 'gasoline', eff: 17 },
    { id: 'semi', n: '준중형', fuel: 'gasoline', eff: 14 },
    { id: 'mid', n: '중형', fuel: 'gasoline', eff: 11.5 },
    { id: 'suv', n: '중형 SUV', fuel: 'gasoline', eff: 10.5 },
    { id: 'hybrid', n: '하이브리드', fuel: 'gasoline', eff: 18 },
    { id: 'ev', n: '전기차', fuel: 'ev', eff: 5.5 }
  ];
  var FUEL_ST = null;
  function mountFuel(box) {
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem('parts_fuel_v1') || '{}'); } catch (e) {}
    var st = {
      fuel: saved.fuel && FUEL_DEFS.some(function (f) { return f.id === saved.fuel; }) ? saved.fuel : 'gasoline',
      mode: saved.mode === 'round' ? 'round' : 'one',
      km: num(saved.km) > 0 ? num(saved.km) : 20,
      days: num(saved.days) > 0 ? num(saved.days) : 22,
      eff: {}, price: {}
    };
    FUEL_ST = st;
    FUEL_DEFS.forEach(function (f) {
      st.eff[f.id] = num(saved.eff && saved.eff[f.id]) > 0 ? num(saved.eff[f.id]) : f.eff;
      st.price[f.id] = num(saved.price && saved.price[f.id]) > 0 ? num(saved.price[f.id]) : f.price;
    });
    function def(id) { return FUEL_DEFS.filter(function (f) { return f.id === id; })[0] || FUEL_DEFS[0]; }

    box.innerHTML =
      '<div class="toolhead"><span class="ic">⛽</span><div><h2>유류비 · 출퇴근 기름값 계산기</h2>' +
      '<p>출퇴근 거리와 연비로 1회·한 달·1년 유류비를 계산하고 유종별로 비교합니다.</p></div></div>' +
      '<div class="panel">' +
      '<div class="fchips" id="fuFuel" role="group" aria-label="유종 선택">' +
      FUEL_DEFS.map(function (f) {
        return '<button type="button" data-f="' + f.id + '" aria-pressed="' + (f.id === st.fuel) + '">' + esc(f.n) + '</button>';
      }).join('') +
      '</div>' +
      '<div class="frow">' +
      '  <div class="fld full"><label for="fuKm">출퇴근 거리 (km)</label>' +
      '    <div class="frin"><div class="seg" id="fuMode" role="group" aria-label="편도·왕복">' +
      '      <button type="button" data-m="one" aria-pressed="' + (st.mode === 'one') + '">편도</button>' +
      '      <button type="button" data-m="round" aria-pressed="' + (st.mode === 'round') + '">왕복</button></div>' +
      '      <input id="fuKm" type="number" inputmode="decimal" min="0" step="0.5" value="' + esc(st.km) + '" aria-label="출퇴근 거리 km"></div>' +
      '    <span class="hint">편도를 고르면 왕복 기준으로 2배 계산합니다.</span></div>' +
      '  <div class="fld"><label for="fuDays">월 운행 일수</label><input id="fuDays" type="number" inputmode="numeric" min="1" max="31" step="1" value="' + esc(st.days) + '"><span class="hint">평일 출퇴근 기준 22일</span></div>' +
      '  <div class="fld"><label for="fuEff">연비 (<span id="fuEffUnit">km/L</span>)</label><input id="fuEff" type="number" inputmode="decimal" min="0" step="0.1" value="' + esc(st.eff[st.fuel]) + '"><span class="hint" id="fuEffHint">내 차 평균 연비</span></div>' +
      '  <div class="fld full"><label for="fuPrice">유가 (<span id="fuPriceUnit">원/L</span>)</label><input id="fuPrice" type="number" inputmode="numeric" min="0" step="1" value="' + esc(st.price[st.fuel]) + '"><span class="hint" id="fuPriceHint">기본값 2026-12-19 오피넷 전국 평균 · 직접 수정할 수 있습니다.</span></div>' +
      '</div>' +
      '<div class="fuh">흔한 차급으로 채우기</div>' +
      '<div class="fchips fupre" id="fuPre">' +
      FUEL_PRESETS.map(function (p) {
        return '<button type="button" data-f="' + p.id + '">' + esc(p.n) + ' ' + esc(p.eff) + (p.fuel === 'ev' ? ' km/kWh' : ' km/L') + '</button>';
      }).join('') +
      '<button type="button" class="my" id="fuMyCar">🚗 내 차 연비 채우기</button>' +
      '</div>' +
      '<p class="tip">유가 기본값: 2026-12-19 오피넷 전국 평균 — 휘발유 1,817원/L · 고급휘발유 2,248원/L · 경유 1,809원/L · LPG 1,178원/L. 전기 324원/kWh은 완속·급속 혼합 기준 기본값입니다(요금제에 따라 다름).</p>' +
      '</div>' +
      '<div id="fuOut"></div>';

    var inKm = $('#fuKm'), inDays = $('#fuDays'), inEff = $('#fuEff'), inPrice = $('#fuPrice');
    function save() {
      try {
        localStorage.setItem('parts_fuel_v1', JSON.stringify({ fuel: st.fuel, mode: st.mode, km: st.km, days: st.days, eff: st.eff, price: st.price }));
      } catch (e) {}
    }
    function syncUI() {
      var f = def(st.fuel);
      $$('#fuFuel button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.f === st.fuel ? 'true' : 'false'); });
      $$('#fuMode button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.m === st.mode ? 'true' : 'false'); });
      $('#fuEffUnit').textContent = f.effUnit;
      $('#fuPriceUnit').textContent = '원/' + f.unit;
      $('#fuEffHint').textContent = f.id === 'ev' ? '전비(km/kWh)' : '내 차 평균 연비';
      $('#fuPriceHint').textContent = f.id === 'ev'
        ? '기본값 324원/kWh (완속·급속 혼합 기준) · 직접 수정할 수 있습니다.'
        : '기본값 2026-12-19 오피넷 전국 평균 · 직접 수정할 수 있습니다.';
      inKm.value = st.km;
      inDays.value = st.days;
      inEff.value = st.eff[st.fuel];
      inPrice.value = st.price[st.fuel];
    }
    var fuelChips = $('#fuFuel');
    if (fuelChips) fuelChips.addEventListener('click', function (e) {
      var b = e.target.closest('[data-f]');
      if (!b) return;
      st.fuel = b.dataset.f;
      syncUI(); save(); fuelCalc();
    });
    var modeSeg = $('#fuMode');
    if (modeSeg) modeSeg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-m]');
      if (!b) return;
      st.mode = b.dataset.m;
      $$('#fuMode button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      save(); fuelCalc();
    });
    inKm.addEventListener('input', function () { st.km = num(inKm.value); save(); fuelCalc(); });
    inDays.addEventListener('input', function () { st.days = num(inDays.value); save(); fuelCalc(); });
    inEff.addEventListener('input', function () { st.eff[st.fuel] = num(inEff.value); save(); fuelCalc(); });
    inPrice.addEventListener('input', function () { st.price[st.fuel] = num(inPrice.value); save(); fuelCalc(); });
    var pre = $('#fuPre');
    if (pre) pre.addEventListener('click', function (e) {
      var b = e.target.closest('[data-f]');
      if (!b) return;
      var p = FUEL_PRESETS.filter(function (x) { return x.id === b.dataset.f; })[0];
      if (!p) return;
      st.fuel = p.fuel;
      st.eff[p.fuel] = p.eff;
      syncUI(); save(); fuelCalc();
    });
    var my = $('#fuMyCar');
    if (my) my.addEventListener('click', function () {
      var D = window.CARPARTS;
      var favIds = [];
      try { favIds = JSON.parse(localStorage.getItem('parts_fav_v1') || '[]'); } catch (e) {}
      var m = null;
      if (D && D.models && favIds.length) m = D.models.filter(function (x) { return x.id === favIds[0]; })[0];
      if (!m) { toast('차종 상세에서 ☆ 즐겨찾기에 담으면 내 차 기준으로 채웁니다'); return; }
      var mm = null;
      var tr = (m.trims && m.trims.length) ? m.trims[favTrimIndex(m, favTrimNames())] : null;
      if (tr) mm = /(\d+(?:\.\d+)?)\s*km\/L/.exec(JSON.stringify(tr));
      if (!mm) mm = /(\d+(?:\.\d+)?)\s*km\/L/.exec(JSON.stringify(m));
      if (!mm) { toast(m.maker + ' ' + m.name + ' 차종 데이터에는 공인연비가 없습니다 — 아래 기준 칩에서 골라 주세요'); return; }
      var tf = tr ? String(tr.fuel || '') : '';
      st.fuel = /디젤/.test(tf) ? 'diesel' : (/LPG/i.test(tf) ? 'lpg' : 'gasoline');
      st.eff[st.fuel] = Number(mm[1]);
      syncUI(); save(); fuelCalc();
      toast(m.maker + ' ' + m.name + (tr ? ' ' + tr.name : '') + ' 연비 ' + mm[1] + ' km/L로 채웠습니다');
    });
    syncUI();
    fuelCalc();
  }

  function fuelCalc() {
    var out = $('#fuOut');
    if (!out) return;
    var st = FUEL_ST;
    if (!st) return;
    var f = FUEL_DEFS.filter(function (x) { return x.id === st.fuel; })[0] || FUEL_DEFS[0];
    var km = num($('#fuKm').value), days = num($('#fuDays').value), eff = num($('#fuEff').value), price = num($('#fuPrice').value);
    if (km <= 0 || days <= 0 || eff <= 0 || price <= 0) {
      out.innerHTML = '<div class="panel"><p class="psub" style="margin:0">거리·운행 일수·연비·유가를 0보다 크게 입력하면 유류비를 계산합니다.</p></div>';
      return;
    }
    var modeRound = st.mode === 'round';
    var round = modeRound ? km : km * 2;
    var monthKm = round * days, yearKm = monthKm * 12;
    var tripFuel = round / eff, monthFuel = monthKm / eff, yearFuel = monthFuel * 12;
    var tripCost = tripFuel * price, monthCost = monthFuel * price, yearCost = monthCost * 12;
    function qty(v) {
      var s = v >= 100 ? Math.round(v) : Math.round(v * 10) / 10;
      return s.toLocaleString('ko-KR') + ' ' + f.unit;
    }
    var rows = FUEL_DEFS.map(function (x) {
      var cur = x.id === f.id;
      var e = cur ? eff : st.eff[x.id];
      var p = cur ? price : st.price[x.id];
      var mc = (monthKm / e) * p;
      return { x: x, cur: cur, mc: mc, yc: mc * 12, e: e, p: p };
    });
    var maxC = Math.max.apply(null, rows.map(function (r) { return r.mc; })) || 1;

    out.innerHTML =
      '<div class="panel">' +
        '<div class="calcsec"><div class="sh"><h3>' + esc(f.n) + ' 기준 예상 유류비</h3>' +
        '<span class="bdg blue">' + (modeRound ? '왕복' : '편도') + ' ' + won(km) + 'km · 월 ' + won(days) + '일</span></div>' +
        '<div class="fugrid">' +
          '<div class="fustat"><span>1회 (왕복)</span><b>' + wonW(tripCost) + '</b><em>' + won(round) + 'km</em></div>' +
          '<div class="fustat m"><span>한 달</span><b>' + wonW(monthCost) + '</b><em>' + won(monthKm) + 'km</em></div>' +
          '<div class="fustat"><span>1년</span><b>' + wonW(yearCost) + '</b><em>' + won(yearKm) + 'km</em></div>' +
        '</div>' +
        '<div class="rows">' +
          '<div class="rowi"><span class="k">1회 왕복 거리</span><span class="v">' + won(round) + ' km</span></div>' +
          '<div class="rowi wrapv"><span class="k">필요 연료량<small>1회 ' + qty(tripFuel) + ' · 1년 ' + qty(yearFuel) + '</small></span><span class="v">한 달 ' + qty(monthFuel) + '</span></div>' +
          '<div class="rowi"><span class="k">연간 주행거리</span><span class="v">' + won(yearKm) + ' km</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="panel"><h3>유종별 참고 비교</h3>' +
      '<p class="psub">같은 주행거리 기준 한 달 유류비입니다. 내 차 유종은 방금 입력한 연비·유가, 다른 유종은 평균 연비와 기본 유가로 계산했습니다.</p>' +
      '<div class="fucmp">' +
      rows.map(function (r) {
        return '<div class="cmpi' + (r.cur ? ' cur' : '') + '">' +
          '<div class="cmph"><b>' + esc(r.x.n) + '</b>' + (r.cur ? '<span class="me">내 입력</span>' : '') +
          '<span>' + wonW(Math.round(r.mc)) + '/월</span></div>' +
          '<div class="cmpbar"><i style="width:' + Math.max(4, Math.round(r.mc / maxC * 100)) + '%"></i></div>' +
          '<div class="cmpf">1년 ' + wonW(Math.round(r.yc)) + ' · ' + esc(String(r.e)) + ' ' + r.x.effUnit + ' · ' + won(r.p) + '원/' + r.x.unit + '</div>' +
          '</div>';
      }).join('') +
      '</div>' +
      '<p class="tip">평균 연비 기준: 휘발유 14.5 · 고급휘발유 13.5 · 경유 17.0 · LPG 10.5 km/L · 전기 5.5 km/kWh. 실제 유류비는 차종·운전 습관·계절·정체·유가 변동에 따라 달라집니다. 출처: 오피넷(2026-12-19 전국 평균).</p>' +
      '</div>';
  }

  /* ── 2-2. 계기판 경고등 도감 ───────────────────────────── */
  var LIGHTS = [
    {
      id: 'engine', name: '엔진(체크엔진)', color: 'amber',
      svg: '<rect x="11" y="21" width="22" height="14" rx="2"/><path d="M16 21v-5h9v5"/><path d="M33 25h4v6h-4"/><path d="M15 25v6M20 25v6"/>',
      why: '엔진·연료·점화·배기가스 센서(산소센서) 이상, 연료 주입구 캡 미체결, 촉매·인젝터 문제 등. 주행에는 큰 지장이 없어도 배출가스·연비에 영향을 줍니다.',
      drive: 'care', driveTxt: '계속 켜짐: 저속으로 가까운 정비소 / 깜빡임: 즉시 정차',
      how: '① 연료 캡이 제대로 잠겼는지 확인 ② 시동을 껐다 켜서 다시 켜지는지 확인 ③ 출력 저하·심한 떨림·매연이 있으면 더 운전하지 말고 견인 ④ 정비소에서 OBD 진단으로 코드 확인.'
    },
    {
      id: 'battery', name: '배터리 충전', color: 'red',
      svg: '<rect x="9" y="18" width="30" height="16" rx="2.4"/><path d="M15 18v-3h5v3M28 18v-3h5v3"/><path d="M15 24v7M11.5 27.5h7"/><path d="M31 24.5v6M28.5 27.5h5"/>',
      why: '발전기(제너레이터) 고장, 팬벨트 끊어짐, 배터리 단자 접촉 불량, 배터리 수명 종료. 시동을 걸 때 쓰는 전기를 만들지 못하는 상태입니다.',
      drive: 'stop', driveTxt: '주행 금지 — 곧 시동이 꺼질 수 있음',
      how: '① 안전한 곳에 정차하고 시동을 끕니다 ② 팬벨트가 끊어졌는지, 배터리 단자가 헐거운지 눈으로 확인 ③ 임의로 계속 주행하면 ECU·ABS까지 꺼져 위험합니다 ④ 보험사 긴급출동(배터리 충전·견인)을 부르세요.'
    },
    {
      id: 'brake', name: '브레이크', color: 'red',
      svg: '<circle cx="24" cy="24" r="11.5"/><path d="M24 17.5v7.5"/><circle cx="24" cy="29.5" r="1.6" fill="currentColor" stroke="none"/><path d="M8.5 18c-2.2 3.6-2.2 8.4 0 12M39.5 18c2.2 3.6 2.2 8.4 0 12"/>',
      why: '주차브레이크(EPB)가 걸린 채 주행, 브레이크액 부족, 패드·디스크 마모, 유압 계통 누유.',
      drive: 'stop', driveTxt: '페달이 밀리거나 이상 소리 → 즉시 정차 / 그 외 저속 정비',
      how: '① EPB를 풀었는지 확인 ② 브레이크액 저장통의 액면 확인(누유 흔적) ③ 페달이 바닥까지 들어가거나 한쪽으로 쏠리면 절대 더 운전하지 말고 견인 ④ 패드 두께는 정비소에서 확인.'
    },
    {
      id: 'abs', name: 'ABS', color: 'amber',
      svg: '<circle cx="24" cy="24" r="12"/><text x="24" y="28.5" text-anchor="middle" font-size="11.5" font-weight="800" fill="currentColor" stroke="none" font-family="Pretendard,sans-serif">ABS</text>',
      why: 'ABS 휠 속도센서 오염·단선, ABS 모듈 이상. 일반 브레이크는 그대로 작동하지만 급제동 시 바퀴가 잠길 수 있습니다.',
      drive: 'care', driveTxt: '주행 가능 — 빙판·빗길 급제동 주의',
      how: '① 평소보다 차간거리를 넓히고 급제동을 피합니다 ② 센서부에 흙·철가루가 끼면 생기기도 합니다 ③ 가까운 정비소에서 센서·배선 점검.'
    },
    {
      id: 'esc', name: '차체자세제어(ESC)', color: 'amber',
      svg: '<path d="M13 20h6l3-4h4l3 4h6l2 5H11z"/><path d="M11 25h26v5H11z"/><circle cx="16" cy="31" r="2.2"/><circle cx="32" cy="31" r="2.2"/><path d="M8 38c3 1.4 5-1.4 8 0s5-1.4 8 0" stroke-dasharray="2.5 2.5"/>',
      why: '차체자세제어가 개입했거나(눈길·빗길에서 정상 동작), 버튼을 껐거나 센서·모듈에 문제가 생긴 경우.',
      drive: 'care', driveTxt: '주행 가능 — 미끄러운 길 주의',
      how: '① 깜빡이며 잠깐 켜지는 것은 개입 표시로 정상입니다 ② 계속 켜져 있으면 ESC OFF 버튼 상태를 확인 ③ 계속되면 휠센서·요레이트 센서 점검.'
    },
    {
      id: 'tpms', name: '타이어 공기압', color: 'amber',
      svg: '<path d="M12 35V24c0-4.4 5.4-7 12-7s12 2.6 12 7v11"/><path d="M12 24h3M12 29h3M12 34h3M33 24h3M33 29h3M33 34h3"/><path d="M24 21v5.5"/><circle cx="24" cy="31" r="1.7" fill="currentColor" stroke="none"/>',
      why: '한쪽 타이어 공기압이 25% 이상 떨어졌거나, 센서 배터리·통신 이상. 겨울철 급감, 못·펑크가 흔한 원인입니다.',
      drive: 'care', driveTxt: '즉시 공기압 확인 — 급감하면 정차',
      how: '① 안전한 곳에 정차해 4바퀴 눈으로 확인(못·찌그러짐) ② 가까운 주유소에서 규정 공기압까지 넣습니다(운전석 B필러 라벨) ③ 넣은 뒤에도 계속 켜지면 펑크·센서 점검.'
    },
    {
      id: 'coolant', name: '냉각수 온도', color: 'red',
      svg: '<path d="M22.5 12a3 3 0 0 1 6 0v13.5a6 6 0 1 1-6 0z"/><path d="M7 36c2.6 0 2.6-2 5.2-2s2.6 2 5.2 2 2.6-2 5.2-2"/>',
      why: '냉각수 부족(누수), 라디에이터 팬·서모스탯 고장, 장시간 오르막·정체로 인한 과열.',
      drive: 'stop', driveTxt: '주행 금지 — 즉시 정차 후 냉각',
      how: '① 에어컨을 끄고 히터를 최대로 틀어 열을 빼며 안전한 곳에 정차 ② 엔진이 완전히 식기 전에 라디에이터 캡을 열지 마세요(화상 위험) ③ 식은 뒤 냉각수 액면 확인, 부족하면 보충 ④ 계속 오르면 견인.'
    },
    {
      id: 'oil', name: '엔진오일 압력', color: 'red',
      svg: '<path d="M14 30h18v-8h-5.5l-4-4H17l-3 4"/><path d="M14 30v4h18v-4"/><path d="M32 22l5-4v12l-5-3"/><circle cx="20" cy="34" r="0" />',
      why: '엔진오일 부족·누유, 오일펌프 이상, 오일 계통 막힘. 오일이 돌지 않으면 수십 초 만에 엔진이 손상됩니다.',
      drive: 'stop', driveTxt: '즉시 정차 — 시동 끄기',
      how: '① 즉시 안전한 곳에 정차하고 시동을 끕니다 ② 오일 게이지로 양을 확인(부족하면 보충) ③ 보충해도 경고가 사라지지 않으면 절대 운전하지 말고 견인 ④ 누유 흔적이 있는지 바닥을 확인.'
    },
    {
      id: 'airbag', name: '에어백(SRS)', color: 'red',
      svg: '<circle cx="24" cy="16" r="4.4"/><path d="M24 21v9M24 30l-5 6M24 30l5 6M15 25h8"/><path d="M34 15a8 8 0 0 1 0 12" stroke-dasharray="3 3"/>',
      why: '에어백·안전띠 프리텐셔너 회로 이상, 충돌센서 단선, 배터리를 분리했다 다시 연결한 직후.',
      drive: 'care', driveTxt: '주행 가능 — 충돌 시 보호되지 않을 수 있음',
      how: '① 주행은 가능하지만 사고 시 에어백이 터지지 않을 수 있습니다 ② 배터리 단자를 만졌다면 잠시 뒤 사라지는지 확인 ③ 계속 켜져 있으면 정비소에서 진단(에어백은 임의 정비 금지).'
    },
    {
      id: 'dpf', name: 'DPF(매연여과장치)', color: 'amber',
      svg: '<rect x="11" y="17" width="22" height="14" rx="2.6"/><path d="M15 21v6M19 21v6M23 21v6M27 21v6"/><path d="M33 21h4v8h-4"/><path d="M37 33c2 0 2-2 4-2"/>',
      why: '디젤 차량에서 DPF에 그을음이 쌓여 막힌 상태. 시내 단거리 주행이 잦으면 잘 생깁니다.',
      drive: 'care', driveTxt: '주행 가능 — 고속 주행으로 재생',
      how: '① 안전한 도로에서 80km/h 이상으로 20~30분 주행(자동 재생) ② 재생 중에는 정차하지 말고 계속 주행 ③ 그래도 켜지면 강제 재생(정비소) 필요 ④ DPF 클리너는 보조 수단일 뿐입니다.'
    },
    {
      id: 'def', name: '요소수(DEF)', color: 'amber',
      svg: '<path d="M24 10c5.5 7 8.5 11.6 8.5 15.6A8.5 8.5 0 0 1 24 34a8.5 8.5 0 0 1-8.5-8.4C15.5 21.6 18.5 17 24 10z"/><text x="24" y="30" text-anchor="middle" font-size="7.5" font-weight="800" fill="currentColor" stroke="none" font-family="Pretendard,sans-serif">DEF</text>',
      why: '요소수(AdBlue) 잔량 부족 또는 품질 이상. 디젤 SCR 차량에서 배출가스 규제용으로 씁니다.',
      drive: 'care', driveTxt: '주행 가능 — 잔량 0이면 시동 제한',
      how: '① 가까운 주유소에서 요소수 보충 ② 잔량이 0이 되면 시동이 걸리지 않거나 출력이 제한됩니다 ③ 겨울철에는 결빙 방지를 위해 주유소에서 바로 보충하세요.'
    },
    {
      id: 'glow', name: '예열플러그(디젤)', color: 'amber',
      svg: '<path d="M10 24h6l3-4 4 8 4-8 4 8 3-4h6"/>',
      why: '디젤 차량의 예열 중 표시. 시동 직후 잠깐 켜졌다 꺼지는 것이 정상입니다.',
      drive: 'care', driveTxt: '정상 표시 — 계속 켜지면 점검',
      how: '① 겨울철 시동 전 예열 표시이며 곧 꺼집니다 ② 시동 후에도 계속 켜져 있으면 예열플러그·제어모듈 점검 ③ 추울 때 시동이 늦게 걸리면 함께 점검하세요.'
    },
    {
      id: 'key', name: '이모빌라이저/스마트키', color: 'amber',
      svg: '<circle cx="15.5" cy="19.5" r="4.6"/><path d="M18.8 22.8L34 38"/><path d="M29 33l4.4 4.4M32.4 30l4.2 4.2"/><path d="M13.4 17.4l3 3"/>',
      why: '키(스마트키) 인식 실패, 스마트키 배터리 방전, 전자파 간섭, 이모빌라이저 통신 이상.',
      drive: 'care', driveTxt: '시동이 걸리면 주행 가능',
      how: '① 스마트키를 버튼에 직접 대고 시동 ② 스마트키 배터리(CR2032) 교체 ③ 휴대폰·카드·충전기 등 전자파 원인을 멀리 ④ 계속되면 키 등록·모듈 점검.'
    },
    {
      id: 'steering', name: '파워스티어링', color: 'red',
      svg: '<circle cx="24" cy="24" r="12"/><circle cx="24" cy="24" r="3.2"/><path d="M24 27v9M21 24h-9M27 24h9"/>',
      why: '전동 파워스티어링(EPS) 모터·센서·배선 이상. 핸들이 갑자기 무거워집니다.',
      drive: 'stop', driveTxt: '핸들이 무거우면 즉시 정차',
      how: '① 핸들이 무거워지면 비상등을 켜고 안전한 곳에 정차 ② 시동을 껐다 켜서 복구되는지 확인 ③ 복구되지 않으면 견인 ④ 배터리 전압이 낮아도 함께 켜질 수 있습니다.'
    },
    {
      id: 'gearbox', name: '변속기', color: 'red',
      svg: '<circle cx="24" cy="24" r="12"/><path d="M20 16v16M28 16v16M20 20h8M20 28h8"/><path d="M17 13h6M25 13h6"/>',
      why: '변속기 오일 과열, 유압·전자제어 이상, 클러치(DCT) 과열. 오르막·정체에서 자주 나타납니다.',
      drive: 'care', driveTxt: '주행 가능 — 저속으로 정비소',
      how: '① 저속으로 안전한 곳까지 이동해 식힙니다 ② 변속 충격·미끄러짐이 있으면 더 운전하지 마세요 ③ 변속기 오일 온도·레벨 점검 ④ DCT는 정체 구간에서 크리핑을 줄이세요.'
    },
    {
      id: 'fuel', name: '연료 부족', color: 'amber',
      svg: '<path d="M14 34V15a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v19"/><path d="M11 34h18"/><path d="M26 20h4v11a3 3 0 0 0 6 0V19l-3-3"/>',
      why: '연료 탱크 잔량이 경고 수준(보통 6~9L)까지 줄었습니다.',
      drive: 'care', driveTxt: '가까운 주유소로 이동',
      how: '① 남은 주행가능거리를 확인하고 가장 가까운 주유소로 ② 연료가 바닥나면 연료펌프에 무리가 갑니다 ③ 디젤 차량은 연료 계통에 공기가 차 시동이 걸리지 않을 수 있습니다.'
    },
    {
      id: 'washer', name: '워셔액', color: 'amber',
      svg: '<path d="M11 30l6-12h20l6 12"/><path d="M17 18h20"/><path d="M31 24l4-4M33 27l5-2"/>',
      why: '워셔액 탱크 잔량 부족.',
      drive: 'care', driveTxt: '주행 가능',
      how: '① 보닛을 열고 워셔액 캡(파란 뚜껑)에 보충 ② 겨울철에는 -25℃용 부동 워셔액을 쓰세요 ③ 냉각수 캡과 혼동하지 마세요(빨간 뚜껑은 냉각수).'
    },
    {
      id: 'headlamp', name: '등화장치', color: 'green',
      svg: '<path d="M13 24h10l4-7h6l-2 14h-4l-4-7H13z"/><path d="M34 18l5-4M34 24h6M34 30l5 4"/>',
      why: '전조등·후미등·번호판등 전구(또는 LED 모듈) 단선, 퓨즈 끊김.',
      drive: 'care', driveTxt: '야간·터널 주행 전 점검',
      how: '① 하차해 실제로 꺼진 등이 어디인지 확인 ② 같은 퓨즈·전구가 함께 나갔으면 퓨즈함 점검 ③ LED 일체형은 어셈블리 교체가 필요할 수 있습니다.'
    },
    {
      id: 'door', name: '도어·트렁크 열림', color: 'red',
      svg: '<path d="M14 32V16h9v16"/><path d="M27 14l11 4v14H27z"/><path d="M30 20h4"/>',
      why: '도어·트렁크·보닛이 완전히 닫히지 않았거나, 도어 스위치 고장.',
      drive: 'care', driveTxt: '닫고 출발 — 주행 중이면 안전한 곳에 정차',
      how: '① 모든 도어와 트렁크를 다시 닫습니다 ② 짐이나 안전벨트가 끼어 있는지 확인 ③ 닫아도 계속 켜지면 도어 스위치 점검.'
    },
    {
      id: 'seatbelt', name: '안전벨트', color: 'red',
      svg: '<circle cx="20" cy="14" r="3.6"/><path d="M20 18v9"/><path d="M14 35l6-8 6 8"/><path d="M12 20l16 12" stroke-dasharray="3 2"/>',
      why: '운전자·동승자 안전벨트 미착용, 뒷좌석 승객 감지.',
      drive: 'care', driveTxt: '착용 후 출발',
      how: '① 모든 좌석의 안전벨트를 착용 ② 뒷좌석 벨트 미착용도 경고가 뜹니다 ③ 짐을 시트 위에 올려두면 승객으로 인식하기도 합니다.'
    },
    {
      id: 'master', name: '마스터 경고', color: 'amber',
      svg: '<path d="M24 9L42 38H6z" stroke-linejoin="round"/><path d="M24 19v10"/><circle cx="24" cy="33.4" r="1.7" fill="currentColor" stroke="none"/>',
      why: '차량이 스스로 점검이 필요하다고 알리는 종합 경고. 보통 다른 경고등·문자 안내가 함께 뜹니다.',
      drive: 'care', driveTxt: '함께 켜진 경고등·안내문 확인',
      how: '① 계기판의 다른 경고등과 센터 디스플레이 안내문을 먼저 확인 ② "타이어 공기압을 확인하세요" 같은 문구가 나오면 그 항목부터 ③ 계속 켜져 있으면 정비소 진단.'
    },
    {
      id: 'evbatt', name: 'EV 배터리', color: 'amber',
      svg: '<rect x="10" y="17" width="26" height="16" rx="2.4"/><path d="M38 22v6"/><path d="M24 19l-5 8h6l-3 6 8-9h-6z" fill="currentColor" stroke="none"/>',
      why: '고전압 배터리 잔량 부족, 배터리 온도 이상, 충전 계통 이상(전기·플러그인 하이브리드).',
      drive: 'care', driveTxt: '충전 상태·온도 확인',
      how: '① 남은 주행가능거리를 확인해 충전소로 이동 ② 한파·폭염에는 배터리 온도 보호로 출력이 제한됩니다 ③ 충전이 되지 않으면 충전기·케이블을 먼저 확인.'
    },
    {
      id: 'powerlimit', name: '출력 제한', color: 'amber',
      svg: '<circle cx="24" cy="26" r="11"/><path d="M24 26l6-6"/><path d="M13 12l-3-3M35 12l3-3"/><path d="M9 25H4M44 25h-5"/>',
      why: '전기·수소차에서 배터리 온도가 너무 높거나 낮아, 또는 잔량이 적어 모터 출력을 스스로 줄인 상태.',
      drive: 'care', driveTxt: '주행 가능 — 출력이 줄어듦',
      how: '① 가속을 줄이고 천천히 주행하면 곧 회복됩니다 ② 한파에는 배터리 예열 후 정상화 ③ 계속 제한되면 서비스센터 점검.'
    },
    {
      id: 'brakepad', name: '브레이크 패드 마모', color: 'amber',
      svg: '<circle cx="24" cy="24" r="10.5"/><path d="M34 16l6-4v12l-6-2"/><circle cx="24" cy="24" r="3" stroke-dasharray="2 2"/>',
      why: '브레이크 패드 마모 센서가 한계에 닿았습니다(일부 차종).',
      drive: 'care', driveTxt: '주행 가능 — 가까운 정비소',
      how: '① 급제동을 피하고 가까운 정비소에서 패드 교체 ② 패드가 다 닳으면 디스크(로터)까지 교체해야 합니다 ③ 한쪽만 마모되면 캘리퍼 고착 여부를 함께 점검.'
    },
    {
      id: 'epb', name: '전자식 주차 브레이크(EPB)', color: 'amber',
      svg: '<circle cx="24" cy="24" r="10"/><text x="24" y="28.5" text-anchor="middle" font-size="12" font-weight="800" fill="currentColor" stroke="none" font-family="Pretendard,sans-serif">P</text><path d="M9.5 17c-2 3.6-2 10.4 0 14M38.5 17c2 3.6 2 10.4 0 14"/>',
      why: '전자식 주차 브레이크가 걸려 있거나, 스위치·모터·케이블 계통에 이상이 생긴 경우. 차를 세워 두면 자동으로 거는 오토 홀드와 달리 EPB는 버튼으로 직접 조작합니다.',
      drive: 'care', driveTxt: '주차브레이크를 풀었는지 먼저 확인',
      how: '① 시동을 걸고 브레이크 페달을 밟은 채 EPB 버튼을 눌러 표시가 꺼지는지 확인 ② 깜빡이거나 풀리지 않으면 억지로 주행하지 말고 정비소 점검 ③ 배터리 전압이 낮으면 EPB가 해제되지 않을 수 있습니다.'
    },
    {
      id: 'escoff', name: 'ESC OFF (차체자세제어 해제)', color: 'amber',
      svg: '<path d="M10 22h5l3-4h12l3 4h5"/><path d="M10 22v7h28v-7"/><circle cx="17" cy="30.5" r="2.2"/><circle cx="31" cy="30.5" r="2.2"/><text x="24" y="42" text-anchor="middle" font-size="9" font-weight="800" fill="currentColor" stroke="none" font-family="Pretendard,sans-serif">OFF</text>',
      why: '차체자세제어(ESC) 버튼을 껐거나, ESC가 고장 나 자동으로 해제된 상태. 평소에는 켜 두는 것이 안전합니다.',
      drive: 'care', driveTxt: '주행 가능 — ESC 버튼을 다시 눌러 켜기',
      how: '① ESC OFF 버튼을 한 번 눌러 표시가 꺼지는지 확인 ② 눈·빙판에서 미끄러짐 방지 기능이 꺼진 상태이니 천천히 주행 ③ 버튼을 눌러도 계속 켜져 있으면 휠센서·ESC 모듈 점검.'
    },
    {
      id: 'water', name: '디젤 연료필터 수분 감지', color: 'amber',
      svg: '<path d="M24 8c6 7.6 9.4 12.4 9.4 17a9.4 9.4 0 0 1-18.8 0C14.6 20.4 18 15.6 24 8z"/><path d="M17 27c2.4 0 2.4-2 4.8-2s2.4 2 4.8 2 2.4-2 4.8-2"/>',
      why: '디젤 차량의 연료필터에 물이 쌓였다는 경고. 연료 계통에 물이 들어가면 연료펌프·인젝터가 손상될 수 있습니다.',
      drive: 'care', driveTxt: '가까운 정비소에서 연료필터 물 빼기',
      how: '① 가까운 정비소에서 연료필터의 물을 빼고 필터를 점검 ② 물을 뺀 뒤에도 계속 켜지면 연료필터 교체 ③ 품질이 의심스러운 주유소는 피하세요.'
    },
    {
      id: 'bulb', name: '전구 단선 / 램프 이상', color: 'amber',
      svg: '<path d="M24 12a8.5 8.5 0 0 0-5 15.4c1 .8 1.6 1.8 1.8 3h6.4c.2-1.2.8-2.2 1.8-3A8.5 8.5 0 0 0 24 12z"/><path d="M19.5 34.5h9M21 38.5h6"/><path d="M8.5 18l3.5 1.6M39.5 18l-3.5 1.6M7 26h3.8M41 26h-3.8"/>',
      why: '전조등·후미등·제동등·번호판등 등 외부 전구(LED 모듈)가 끊어졌거나 배선·퓨즈에 이상이 있는 상태.',
      drive: 'care', driveTxt: '야간·터널 주행 전에 꺼진 등 확인',
      how: '① 하차해 전조등·미등·제동등·방향지시등 중 어디가 꺼졌는지 확인 ② 같은 퓨즈가 함께 나갔으면 퓨즈함 점검 ③ LED 일체형은 어셈블리 교체가 필요할 수 있습니다.'
    },
    {
      id: 'fca', name: '전방 충돌방지 보조(FCA) 이상', color: 'amber',
      svg: '<path d="M14 36v-7l3-5h14l3 5v7"/><path d="M14 29h20"/><circle cx="18.5" cy="31.5" r="1.5" fill="currentColor" stroke="none"/><circle cx="29.5" cy="31.5" r="1.5" fill="currentColor" stroke="none"/><path d="M10 40h28"/><path d="M24 8v5M15 10l3 4M33 10l-3 4"/>',
      why: '전방 충돌방지 보조(FCA)의 레이더·카메라 센서가 가려졌거나(눈·비·먼지·김서림), 고장으로 기능이 꺼진 상태.',
      drive: 'care', driveTxt: '주행 가능 — 자동 급제동이 작동하지 않음',
      how: '① 앞 범퍼 레이더와 앞 유리 카메라(룸미러 뒤) 주변의 눈·먼지를 닦아냅니다 ② 그래도 계속 켜지면 시동을 껐다 켜서 다시 확인 ③ 비상 자동제동은 보조 기능일 뿐이니 평소처럼 브레이크를 직접 밟아야 합니다.'
    },
    {
      id: 'lka', name: '차선 유지·이탈 방지(LKA) 이상', color: 'amber',
      svg: '<path d="M13 10c2 9 2 19 0 28M35 10c-2 9-2 19 0 28"/><path d="M24 15l4.4 6.4h-2.6v7.6h-3.6v-7.6H19.6z"/>',
      why: '차선 유지 보조(LKA/LFA)의 앞 유리 카메라가 가려졌거나, 차선을 인식하지 못하거나, 기능을 꺼 둔 상태.',
      drive: 'care', driveTxt: '주행 가능 — 차선 유지 보조가 작동하지 않음',
      how: '① 앞 유리 카메라(룸미러 뒤) 주변의 김서림·먼지를 닦고 에어컨 제습을 켜세요 ② 차선이 흐린 구간이나 공사 구간에서는 기능이 일시 중지될 수 있습니다 ③ 핸들을 놓지 말고 직접 조향하세요.'
    },
    {
      id: 'bcw', name: '후측방 충돌 경고(BCW) 이상', color: 'amber',
      svg: '<path d="M8 21h10l2-3h6l2 3v5H8z"/><circle cx="12" cy="27" r="1.8"/><circle cx="24" cy="27" r="1.8"/><path d="M31 18a7 7 0 0 1 0 10M35.5 14.5a12 12 0 0 1 0 17"/>',
      why: '후측방 충돌 경고(사각지대 경고)의 후면 레이더가 범퍼에 붙은 먼지·눈·빗물에 가려졌거나, 센서·모듈에 이상이 있는 상태.',
      drive: 'care', driveTxt: '주행 가능 — 사각지대 경고가 작동하지 않음',
      how: '① 뒤 범퍼 양쪽 모서리의 먼지·눈을 닦아냅니다 ② 그래도 계속 켜지면 시동을 껐다 켜서 확인 ③ 경고가 없더라도 차선 변경 전에는 반드시 목과 거울로 사각지대를 직접 확인하세요.'
    },
    {
      id: 'awd', name: '사륜구동(AWD / 4WD) 이상', color: 'amber',
      svg: '<circle cx="24" cy="24" r="4"/><path d="M24 20v-6M24 28v5M20.5 21.5l-6-4M27.5 21.5l6-4M20.5 26.5l-6 4M27.5 26.5l6 4"/><rect x="11" y="7" width="5" height="5" rx="1"/><rect x="32" y="7" width="5" height="5" rx="1"/><rect x="11" y="36" width="5" height="5" rx="1"/><rect x="32" y="36" width="5" height="5" rx="1"/>',
      why: '사륜구동(AWD/4WD) 시스템의 과열·고장, 또는 구동력 배분 장치에 이상이 생긴 상태. 오프로드·눈길에서 오래 주행하면 과열로 켜질 수 있습니다.',
      drive: 'care', driveTxt: '주행 가능 — 험로·고속 장기 주행은 피하세요',
      how: '① 안전한 곳에 정차해 몇 분간 엔진을 끄면 과열 경고는 식으면서 꺼질 수 있습니다 ② 타이어 4개 공기압·마모가 비슷한지 확인(편차가 크면 AWD에 무리가 갑니다) ③ 계속 켜져 있으면 구동계 점검.'
    },
    {
      id: 'dbc', name: '경사로 저속주행(DBC)', color: 'green',
      svg: '<path d="M7 17l34 17"/><path d="M14 22l1.5-3.2 5.5 2.8-1.1 3z"/><circle cx="16.5" cy="24.5" r="1.5"/><circle cx="24" cy="28" r="1.5"/><path d="M29 16l3 3M35 22l2.4 2.4"/>',
      why: '경사로 저속주행 제어(DBC)가 켜졌거나 작동 중이라는 안내. 내리막에서 브레이크를 잡지 않아도 저속으로 내려가게 도와줍니다.',
      drive: 'care', driveTxt: '안내 표시 — 내리막에서 저절로 감속',
      how: '① 내리막에서 버튼을 누르면 켜지는 기능 표시입니다 ② 보통 5~25km/h 저속 내리막에서 작동하며, 그 이상 속도에서는 켜지지 않습니다 ③ 깜빡이거나 계속 켜져 있으면 브레이크 계통 점검.'
    },
    {
      id: 'isg', name: '오토 스탑(ISG) 이상/해제', color: 'amber',
      svg: '<path d="M35 17A13 13 0 1 0 37 28"/><path d="M35 12v5h-5"/><text x="24" y="29" text-anchor="middle" font-size="12" font-weight="800" fill="currentColor" stroke="none" font-family="Pretendard,sans-serif">A</text>',
      why: '오토 스탑(ISG, 정차 시 시동 자동 정지)이 해제됐거나, 배터리 상태·에어컨 부하 때문에 작동하지 않는 상태.',
      drive: 'care', driveTxt: '주행 가능 — 연료 절감 기능만 꺼진 상태',
      how: '① ISG OFF 버튼이 눌렸는지 확인 ② 배터리 충전량이 낮거나 에어컨·히터를 세게 켜면 자동으로 멈춥니다 ③ 계속 점등되면 배터리 상태와 ISG 제어모듈 점검.'
    },
    {
      id: 'charge', name: 'EV 충전 연결됨', color: 'amber',
      svg: '<path d="M17 10v7M31 10v7"/><path d="M13 17h22v7a11 11 0 0 1-22 0z"/><path d="M24 21l-3.2 5.4h4.4L23 31l6-6.4h-4.4z" fill="currentColor" stroke="none"/><path d="M24 35v5"/>',
      why: '전기차·플러그인 하이브리드에 충전 케이블이 연결되어 있는 상태. 충전 중이거나 충전기가 연결됐다는 안내입니다.',
      drive: 'care', driveTxt: '출발 전 충전 케이블 분리 필수',
      how: '① 시동을 걸기 전에 충전 케이블을 반드시 뽑으세요 ② 케이블을 꽂은 채 출발하면 차가 움직이지 않게 막히거나 충전구가 손상될 수 있습니다 ③ 충전 중에는 사람이 차에 타지 않는 것이 안전합니다.'
    },
    {
      id: 'highbeam', name: '상향등(하이빔)', color: 'blue',
      svg: '<path d="M10 18h6c5 0 9 2.7 9 6s-4 6-9 6h-6z"/><path d="M28 20h12M28 24h14M28 28h12"/>',
      why: '상향등(하이빔)이 켜져 있다는 파란 안내등. 고장이 아니라 조명 상태 표시입니다.',
      drive: 'care', driveTxt: '마주 오거나 앞차가 있으면 하향등으로 전환',
      how: '① 마주 오는 차나 앞차가 있으면 즉시 하향등으로 바꾸세요 ② 상대 운전자의 시야를 가려 사고 위험이 커집니다 ③ 레버를 앞으로 밀면 상향등 고정, 당기면 짧게 번쩍입니다.'
    },
    {
      id: 'coolant_cold', name: '냉각수 저온 표시등', color: 'blue',
      svg: '<path d="M22.5 12a3 3 0 0 1 6 0v13.5a6 6 0 1 1-6 0z"/><path d="M8 36c2.6 0 2.6-2 5.2-2s2.6 2 5.2 2 2.6-2 5.2-2 2.6 2 5.2 2 2.6-2 5.2-2 2.6 2 5.2 2"/>',
      why: '냉각수 온도가 아직 충분히 데워지지 않았다는 파란 안내등. 겨울철 아침 시동 직후에 흔히 켜지며, 고장이 아닙니다.',
      drive: 'care', driveTxt: '서서히 주행하며 엔진 예열',
      how: '① 시동 직후에는 제자리 공회전보다 천천히 주행하며 예열하세요 ② 파란 등이 꺼질 때까지는 급가속·고회전을 피하세요 ③ 시동 후 오래 지나도 꺼지지 않거나 물결 표시가 빨갛게 바뀌면 냉각수·서모스탯 점검.'
    },
    {
      id: 'autohold', name: '오토 홀드(AUTO HOLD)', color: 'green',
      svg: '<circle cx="24" cy="19" r="10"/><text x="24" y="23.5" text-anchor="middle" font-size="12" font-weight="800" fill="currentColor" stroke="none" font-family="Pretendard,sans-serif">A</text><text x="24" y="43" text-anchor="middle" font-size="8" font-weight="800" fill="currentColor" stroke="none" font-family="Pretendard,sans-serif">HOLD</text>',
      why: '오토 홀드가 켜져 있어 정차하면 브레이크를 밟지 않아도 차가 멈춰 있는 상태. 고장이 아니라 기능 안내 표시입니다.',
      drive: 'care', driveTxt: '안내 표시 — 정차 중 자동으로 브레이크 유지',
      how: '① 정차 후 가속페달을 밟으면 저절로 풀립니다 ② 후진·주차 시에는 페달을 천천히 밟아 풀림을 확인하세요 ③ 표시가 흰색·주황색으로 바뀌거나 깜빡이면 버튼 상태나 브레이크 계통 점검.'
    },
    {
      id: 'cruise', name: '크루즈 컨트롤 / 스마트 크루즈(SCC)', color: 'green',
      svg: '<path d="M10 31a14 14 0 0 1 28 0"/><path d="M24 31l7-8"/><circle cx="24" cy="31" r="2" fill="currentColor" stroke="none"/><path d="M9 31h4M35 31h4"/>',
      why: '크루즈 컨트롤(정속주행) 또는 스마트 크루즈(SCC)가 켜져 있다는 초록 안내등.',
      drive: 'care', driveTxt: '안내 표시 — 브레이크를 밟으면 해제',
      how: '① 브레이크를 밟거나 취소 버튼을 누르면 해제됩니다 ② 비·눈·안개로 앞차 인식이 어려우면 SCC가 자동으로 꺼질 수 있습니다 ③ 스마트 크루즈도 앞차 감속을 보조할 뿐이므로 항상 직접 제동할 준비를 하세요.'
    },
    {
      id: 'hevcheck', name: '하이브리드 시스템 점검', color: 'amber',
      svg: '<rect x="8" y="17" width="32" height="16" rx="3"/><path d="M40 21v8"/><text x="24" y="28.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="currentColor" stroke="none" font-family="Pretendard,sans-serif">HEV</text>',
      why: '하이브리드 시스템(구동모터·인버터·고전압 배터리·제어기)에 점검이 필요하다는 경고. 시동이 걸리지 않거나 출력이 제한될 수 있습니다.',
      drive: 'care', driveTxt: '출력 저하·이상 소리 없으면 저속으로 정비소',
      how: '① 시동을 껐다 켜서 경고가 사라지는지 확인 ② 빨간색으로 바뀌거나 주행 중 멈추면 안전한 곳에 정차해 긴급출동을 부르세요 ③ 고전압 계통은 임의로 만지지 말고 반드시 서비스센터에서 진단하세요.'
    },
    {
      id: 'fog', name: '앞·뒤 안개등', color: 'green',
      svg: '<path d="M9 19h9a6.5 6.5 0 0 1 0 13H9z"/><path d="M23 22.5l10-4M24 26h12M23 29.5l10 4"/><path d="M31 12c-3 2.5 3 5 0 7.5s3 5 0 7.5 3 5 0 7.5"/>',
      why: '앞안개등·뒤안개등이 켜져 있다는 초록색 안내등. 안개·폭우·폭설로 시야가 나쁠 때 켜며 고장이 아닙니다. 차종에 따라 앞·뒤 표시가 따로 있기도 합니다.',
      drive: 'care', driveTxt: '안내 표시 — 안개·폭우 때 사용, 맑을 땐 끄기',
      how: '① 안개·폭우·폭설로 시야가 나쁠 때 켜세요 ② 뒤안개등은 뒤차에 눈부심을 줄 수 있어 안개가 걷히면 바로 끄세요 ③ 표시가 켜지지 않거나 깜빡이면 전구·스위치를 점검하세요 ④ 맑은 날에는 앞·뒤 안개등을 끄고 주행하세요.'
    }
  ];

  function mountLights(box) {
    var colors = { red: '즉시 정차·점검', amber: '확인 후 주행', green: '안내 표시', blue: '참고 안내 표시' };
    box.innerHTML =
      '<div class="toolhead"><span class="ic">🚨</span><div><h2>계기판 경고등 도감</h2>' +
      '<p>켜진 등과 같은 것을 누르면 원인·주행 가능 여부·대처 순서가 나옵니다.</p></div></div>' +
      '<div class="panel"><div class="fchips" id="lgFilter">' +
      '<button data-c="all" aria-pressed="true">전체 ' + LIGHTS.length + '</button>' +
      '<button data-c="red" aria-pressed="false">🔴 빨강</button>' +
      '<button data-c="amber" aria-pressed="false">🟡 노랑</button>' +
      '<button data-c="green" aria-pressed="false">🟢 초록</button>' +
      '<button data-c="blue" aria-pressed="false">🔵 파랑</button>' +
      '</div><div class="lgrid" id="lgrid"></div></div>' +
      '<div id="lgDetail"></div>' +
      '<div class="panel"><p class="tip" style="margin:0"><b>빨강</b>은 안전에 직결됩니다. 안전한 곳에 정차한 뒤 대처하세요. ' +
      '<b>노랑</b>은 확인·점검이 필요하다는 뜻이고, <b>초록</b>·<b>파랑</b>은 기능이 켜졌거나 참고하라는 안내입니다. 차종마다 모양이 조금 다르니 취급설명서의 경고등 표도 함께 보세요.</p></div>';
    var cur = 'all';
    function paint() {
      var list = LIGHTS.filter(function (l) { return cur === 'all' || l.color === cur; });
      $('#lgrid').innerHTML = list.map(function (l) {
        return '<button class="lcard lamp-card-' + l.color + '" type="button" data-l="' + l.id + '" aria-pressed="false">' +
          '<svg viewBox="0 0 48 48" class="lamp-' + l.color + '" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round">' +
          l.svg + '</svg><span>' + esc(l.name) + '</span></button>';
      }).join('');
    }
    function detail(id) {
      var l = LIGHTS.filter(function (x) { return x.id === id; })[0];
      if (!l) return;
      $$('#lgrid .lcard').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.l === id ? 'true' : 'false'); });
      $('#lgDetail').innerHTML =
        '<div class="ldetail ' + l.color + '"><div class="hd">' +
        '<svg viewBox="0 0 48 48" class="lamp-' + l.color + '" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">' + l.svg + '</svg>' +
        '<div><h3>' + esc(l.name) + '</h3><p>' + esc(colors[l.color]) + '</p></div></div>' +
        '<dl><dt>왜 켜지나요</dt><dd>' + esc(l.why) + '</dd>' +
        '<dt>주행 가능 여부</dt><dd><span class="drive ' + (l.drive === 'stop' ? 'stop' : l.drive === 'care' ? 'care' : 'ok') + '">' +
        (l.drive === 'stop' ? '⛔ ' : l.drive === 'care' ? '⚠️ ' : '✅ ') + esc(l.driveTxt) + '</span></dd>' +
        '<dt>이렇게 하세요</dt><dd>' + esc(l.how) + '</dd></dl>' +
        '<p class="tip">경고등이 여러 개 함께 켜지거나, 주행 중 떨림·출력 저하·이상 소리가 있으면 운전을 멈추고 보험사 긴급출동(도우미 › 긴급출동)을 부르세요.</p>' +
        '</div>';
      $('#lgDetail').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    $('#lgrid').addEventListener('click', function (e) {
      var b = e.target.closest('[data-l]');
      if (b) { detail(b.dataset.l); track('light-open'); }
    });
    $('#lgFilter').addEventListener('click', function (e) {
      var b = e.target.closest('[data-c]');
      if (!b) return;
      cur = b.dataset.c;
      $$('#lgFilter button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      paint();
    });
    paint();
  }

  /* ── 2-3. 보험사 긴급출동 · 사고 대처 ─────────────────── */
  var INSURERS = [
    { n: '삼성화재', t: '1588-5114', d: '사고 1번 · 고장출동 2번' },
    { n: '현대해상', t: '1588-5656', d: '고장출동 1번 · 사고 2번' },
    { n: 'DB손해보험', t: '1588-0100', d: '고장출동 1번 · 사고 2번' },
    { n: 'KB손해보험', t: '1544-0114', d: '사고·출동 메뉴 선택' },
    { n: '메리츠화재', t: '1566-7711', d: '사고 1번 · 고장출동 2번' },
    { n: '한화손해보험', t: '1566-8000', d: '사고·출동 접수' },
    { n: '롯데손해보험', t: '1588-3344', d: '고장출동 1번 · 사고 2→1번' },
    { n: '흥국화재', t: '1688-1688', d: '24시간 접수' },
    { n: '하나손해보험', t: '1566-3000', d: 'ARS 1번 긴급출동' },
    { n: 'AXA손해보험', t: '1566-1566', d: '2번 고장출동 · 3번 사고' },
    { n: '캐롯손해보험', t: '1566-0300', d: '앱 접수 병행' },
    { n: '카카오페이손해보험', t: '1600-9494', d: '앱 접수 병행' },
    { n: 'NH농협손해보험', t: '1644-9000', d: '24시간 접수' }
  ];
  function mountEmergency(box) {
    box.innerHTML =
      '<div class="toolhead"><span class="ic">🛟</span><div><h2>보험사 긴급출동 · 사고 대처</h2>' +
      '<p>가입한 보험사 버튼을 누르면 바로 연결됩니다(24시간).</p></div></div>' +
      '<div class="panel"><h3>🚨 지금 바로</h3><p class="psub">인명 피해가 있으면 보험사보다 119가 먼저입니다.</p>' +
      '<div class="insgrid">' +
      '<div class="inscard hot"><b>119 구급·구조</b><em>부상자·화재</em><a href="tel:119">📞 119</a></div>' +
      '<div class="inscard hot"><b>112 경찰</b><em>사고 신고·2차 사고</em><a href="tel:112">📞 112</a></div>' +
      '<div class="inscard"><b>한국도로공사</b><em>고속도로 고장·사고</em><a href="tel:15882504">📞 1588-2504</a></div>' +
      '</div></div>' +
      '<div class="panel"><h3>보험사 긴급출동·사고접수</h3>' +
      '<p class="psub">ARS 번호는 바뀔 수 있습니다. 연결 후 안내에 따라 사고접수 / 고장출동을 고르세요.</p>' +
      '<div class="insgrid">' +
      INSURERS.map(function (i) {
        return '<div class="inscard"><b>' + esc(i.n) + '</b><em>' + esc(i.d) + '</em>' +
          '<a href="tel:' + i.t.replace(/-/g, '') + '">📞 ' + esc(i.t) + '</a></div>';
      }).join('') + '</div>' +
      '<p class="tip">가입하지 않은 보험사는 보험증권·앱에 적힌 번호를 쓰세요. 긴급출동은 특약이라 무료 횟수·견인 거리(보통 10km)가 정해져 있습니다.</p></div>' +
      '<div class="panel"><h3>교통사고 5단계</h3><p class="psub">당황할 때 순서대로 하면 됩니다.</p>' +
      '<ol class="steps">' +
      '<li><b>비상등 켜고 2차 사고 막기</b>비상등을 켜고, 고속도로·터널이면 가드레일 밖 안전한 곳으로 몸을 피합니다. 삼각대는 뒤쪽 100m(일반도로 30m)에 설치합니다.</li>' +
      '<li><b>인명 확인 · 119</b>본인·동승자·상대방 부상 여부를 확인합니다. 다친 사람이 있으면 즉시 119에 신고하고 함부로 옮기지 않습니다.</li>' +
      '<li><b>112 신고 · 보험사 접수</b>인적 피해가 있으면 반드시 경찰에 신고해야 합니다. 보험사에는 사고접수(대인·대물)로 연결하고 차량번호·위치·상대 차량을 알립니다.</li>' +
      '<li><b>현장 증거 남기기</b>차량 위치·파손 부위·번호판·도로 상황을 여러 각도로 사진·영상으로 남깁니다. 블랙박스 영상은 덮어쓰기 전에 보관하세요.</li>' +
      '<li><b>상대와 연락처 교환 · 함부로 합의하지 않기</b>이름·전화번호·보험사·차량번호를 교환합니다. 현장에서 현금 합의를 하면 나중에 보험 처리가 어려울 수 있습니다.</li>' +
      '</ol></div>' +
      '<div class="panel"><h3>사설 렉카 피하는 법</h3>' +
      '<div class="warnbox"><b>견인차가 먼저 와서 "보험사 부르면 더 비싸다"고 하면 거절하세요.</b>' +
      '<ul>' +
      '<li>견인은 보험사 긴급출동(무료 거리 안)이나 한국도로공사(고속도로)를 통해 부릅니다. 사설 견인은 수십만 원을 요구하는 경우가 있습니다.</li>' +
      '<li>부득이 사설 견인을 써야 하면 <b>요금표와 견적서</b>를 먼저 받고, 차량 상태(파손·주행거리)를 사진으로 남깁니다.</li>' +
      '<li>현금만 요구하거나 계좌 이체를 재촉하면 거절하고 112 또는 한국도로공사에 확인하세요.</li>' +
      '<li>견인 후 차를 맡긴 정비소 이름·연락처를 반드시 받아 두세요.</li>' +
      '</ul></div></div>';
  }

  /* ── 2-4. 교통 과태료 · 범칙금표 ───────────────────────── */
  var FINES = [
    { c: 'speed', g: '속도위반', n: '20km/h 이하 초과', f: 40000, p: 30000, pt: 0 },
    { c: 'speed', g: '속도위반', n: '20km/h 초과 ~ 40km/h 이하', f: 70000, p: 60000, pt: 15 },
    { c: 'speed', g: '속도위반', n: '40km/h 초과 ~ 60km/h 이하', f: 100000, p: 90000, pt: 30 },
    { c: 'speed', g: '속도위반', n: '60km/h 초과', f: 130000, p: 120000, pt: 60 },
    { c: 'school', g: '어린이보호구역 (08~20시)', n: '20km/h 이하 초과', f: 70000, p: 60000, pt: 15 },
    { c: 'school', g: '어린이보호구역 (08~20시)', n: '20km/h 초과 ~ 40km/h 이하', f: 100000, p: 90000, pt: 30 },
    { c: 'school', g: '어린이보호구역 (08~20시)', n: '40km/h 초과 ~ 60km/h 이하', f: 130000, p: 120000, pt: 60 },
    { c: 'school', g: '어린이보호구역 (08~20시)', n: '60km/h 초과', f: 160000, p: 150000, pt: 120 },
    { c: 'school', g: '어린이보호구역 (08~20시)', n: '신호·지시 위반', f: 130000, p: 120000, pt: 30 },
    { c: 'signal', g: '신호·통행', n: '신호·지시 위반', f: 70000, p: 60000, pt: 15 },
    { c: 'signal', g: '신호·통행', n: '중앙선 침범', f: 90000, p: 60000, pt: 30 },
    { c: 'signal', g: '신호·통행', n: '통행구분 위반(중앙 우측 통행)', f: 0, p: 60000, pt: 10 },
    { c: 'signal', g: '신호·통행', n: '고속도로·자동차전용도로 갓길 통행', f: 90000, p: 60000, pt: 30 },
    { c: 'signal', g: '신호·통행', n: '지정차로 통행 위반', f: 0, p: 30000, pt: 10 },
    { c: 'signal', g: '신호·통행', n: '앞지르기 금지(시기·장소) 위반', f: 0, p: 60000, pt: 15 },
    { c: 'signal', g: '신호·통행', n: '횡단보도 보행자 보호 불이행', f: 70000, p: 60000, pt: 10 },
    { c: 'etc', g: '운전 중', n: '휴대전화 사용', f: 70000, p: 60000, pt: 15 },
    { c: 'etc', g: '운전 중', n: '좌석안전띠 미착용(운전자)', f: 0, p: 30000, pt: 0, note: '동승자는 운전자에게 과태료' },
    { c: 'etc', g: '운전 중', n: '동승자 안전띠 미착용(13세 미만)', f: 60000, p: 0, pt: 0, note: '13세 이상은 3만원' },
    { c: 'etc', g: '운전 중', n: '안전거리 미확보', f: 0, p: 20000, pt: 10 },
    { c: 'etc', g: '운전 중', n: '안전운전 의무 위반', f: 0, p: 40000, pt: 10 },
    { c: 'parking', g: '주정차', n: '주차·정차 금지 위반', f: 40000, p: 40000, pt: 0, note: '같은 곳 2시간 이상이면 과태료 5만원' },
    { c: 'parking', g: '주정차', n: '안전표지 설치장소(어린이보호구역 등) 주정차', f: 80000, p: 80000, pt: 0 },
    { c: 'parking', g: '주정차', n: '어린이보호구역 주정차', f: 120000, p: 120000, pt: 0 },
    { c: 'parking', g: '주정차', n: '노인·장애인보호구역 주정차', f: 80000, p: 80000, pt: 0 }
  ];
  function mountFines(box) {
    var cur = 'all';
    box.innerHTML =
      '<div class="toolhead"><span class="ic">📋</span><div><h2>교통 과태료 · 범칙금표</h2>' +
      '<p>승용차 기준 · 2026년 현행 도로교통법 시행령 별표 6(과태료)·별표 8(범칙금)·시행규칙 별표 28(벌점)</p></div></div>' +
      '<div class="panel">' +
      '<div class="fchips" id="fnChips">' +
      '<button data-c="all" aria-pressed="true">전체</button>' +
      '<button data-c="speed" aria-pressed="false">속도</button>' +
      '<button data-c="school" aria-pressed="false">어린이보호구역</button>' +
      '<button data-c="signal" aria-pressed="false">신호·통행</button>' +
      '<button data-c="etc" aria-pressed="false">운전 중</button>' +
      '<button data-c="parking" aria-pressed="false">주정차</button>' +
      '</div>' +
      '<div class="ftablewrap"><table class="ftable"><thead><tr>' +
      '<th>위반</th><th style="text-align:right">과태료<br><span class="sm">무인단속</span></th>' +
      '<th style="text-align:right">범칙금<br><span class="sm">현장단속</span></th><th style="text-align:center">벌점</th>' +
      '</tr></thead><tbody id="fnBody"></tbody></table></div>' +
      '<p class="tip"><b>과태료</b>는 카메라·영상으로 적발해 운전자를 특정할 수 없을 때 차 소유자에게, <b>범칙금</b>은 경찰이 현장에서 운전자에게 부과합니다(벌점은 범칙금에만). ' +
      '보호구역 가중은 오전 8시~오후 8시 위반에 적용되며, 차종(승합·화물)에 따라 금액이 1만원 더 높습니다.</p>' +
      '</div>' +
      '<div class="panel"><h3>음주운전 · 무면허</h3><p class="psub">과태료가 아니라 형사처벌입니다. 벌금·징역과 별개로 면허 정지·취소가 따릅니다.</p>' +
      '<div class="ftablewrap" style="max-height:none"><table class="ftable"><thead><tr><th>혈중알코올농도</th><th>형사처벌</th><th>면허</th></tr></thead><tbody>' +
      '<tr><td>0.03% 이상 ~ 0.08% 미만</td><td>1년 이하 징역 또는 500만원 이하 벌금</td><td>정지(벌점 100점)</td></tr>' +
      '<tr><td>0.08% 이상 ~ 0.2% 미만</td><td>1년~2년 징역 또는 500만~1,000만원 벌금</td><td>취소</td></tr>' +
      '<tr><td>0.2% 이상</td><td>2년~5년 징역 또는 1,000만~2,000만원 벌금</td><td>취소</td></tr>' +
      '<tr><td>측정 거부</td><td>1년~5년 징역 또는 500만~2,000만원 벌금</td><td>취소</td></tr>' +
      '<tr><td>무면허 운전</td><td>1년 이하 징역 또는 300만원 이하 벌금</td><td>—</td></tr>' +
      '</tbody></table></div>' +
      '<p class="tip">10년 안에 다시 음주운전을 하면 가중처벌됩니다. 음주운전 중 사람을 다치게 하면 특정범죄가중처벌법(위험운전치상)이 적용돼 형량이 크게 높아집니다.</p></div>';
    function paint() {
      var list = FINES.filter(function (r) { return cur === 'all' || r.c === cur; });
      var last = '';
      var html = '';
      list.forEach(function (r) {
        if (r.g !== last) { html += '<tr class="grp"><td colspan="4">' + esc(r.g) + '</td></tr>'; last = r.g; }
        html += '<tr><td>' + esc(r.n) + (r.note ? '<span class="sm">' + esc(r.note) + '</span>' : '') + '</td>' +
          '<td class="num">' + (r.f ? wonW(r.f) : '<span class="none">—</span>') + '</td>' +
          '<td class="num">' + (r.p ? wonW(r.p) : '<span class="none">—</span>') + '</td>' +
          '<td class="pt">' + (r.pt ? r.pt + '점' : '<span class="none">—</span>') + '</td></tr>';
      });
      $('#fnBody').innerHTML = html;
    }
    $('#fnChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-c]');
      if (!b) return;
      cur = b.dataset.c;
      $$('#fnChips button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      paint();
    });
    paint();
  }

  /* ── 2-5. 타이어 DOT · 공기압 가이드 ───────────────────── */
  var SPEED_RATING = [
    ['Q', 160], ['R', 170], ['S', 180], ['T', 190], ['H', 210], ['V', 240], ['W', 270], ['Y', 300]
  ];
  var LOAD_INDEX = [
    [75, 387], [80, 450], [85, 515], [88, 560], [91, 615], [94, 670], [95, 690], [97, 730],
    [100, 800], [103, 875], [105, 925], [110, 1060]
  ];
  function mountTire(box) {
    var D = window.CARPARTS;
    var groups = {};
    if (D) D.models.forEach(function (m) { (groups[m.maker] = groups[m.maker] || []).push(m); });
    var allOpt = D ? Object.keys(groups).map(function (mk) {
      return '<optgroup label="' + esc(mk) + '">' + groups[mk].map(function (m) {
        return '<option value="' + esc(m.id) + '">' + esc(m.maker + ' ' + m.name + (m.code ? ' ' + m.code : '')) + '</option>';
      }).join('') + '</optgroup>';
    }).join('') : '';

    box.innerHTML =
      '<div class="toolhead"><span class="ic">🛞</span><div><h2>타이어 DOT · 공기압 가이드</h2>' +
      '<p>옆면 숫자 읽는 법, 제조년월 계산, 내 차 적정 공기압.</p></div></div>' +
      '<div class="panel"><h3>타이어 옆면 읽기</h3><p class="psub">예: <b>245/45R18 100W</b></p>' +
      '<div class="sizeviz">' +
      '<div class="sz"><b>245</b><span>단면폭</span><em>타이어 폭 245mm. 넓을수록 접지력↑ 연비↓</em></div>' +
      '<div class="sz"><b>45</b><span>편평비</span><em>단면폭의 45% 높이(약 110mm). 낮을수록 승차감은 단단</em></div>' +
      '<div class="sz"><b>R</b><span>구조</span><em>R = 래디얼(방사형). 승용차는 거의 전부 R</em></div>' +
      '<div class="sz"><b>18</b><span>휠 지름</span><em>18인치 휠에 장착</em></div>' +
      '<div class="sz"><b>100</b><span>하중지수</span><em>바퀴 1개가 견디는 무게. 100 = 800kg</em></div>' +
      '<div class="sz"><b>W</b><span>속도기호</span><em>최고 허용속도 W = 270km/h</em></div>' +
      '</div>' +
      '<p class="tip">규격을 바꾸려면 지름(외경)이 비슷해야 합니다. 휠을 키우면 편평비를 낮춰 외경을 맞추는 방식(예: 225/50R17 → 235/45R18)을 씁니다.</p></div>' +
      '<div class="panel"><h3>DOT 제조년월 계산</h3><p class="psub">타이어 옆면 <b>DOT</b> 뒤 4자리(예: <b>3225</b>)를 넣으세요. 앞 2자리는 주차(01~53), 뒤 2자리는 연도입니다.</p>' +
      '<div class="dotbox"><input id="dotIn" inputmode="numeric" maxlength="4" placeholder="3225"><div class="dotres" id="dotOut"></div></div>' +
      '<p class="tip">권장: 제조 후 <b>5년</b>부터는 매년 상태를 점검하고, <b>6년</b>이 지나면 트레드가 남아 있어도 교체를 권합니다. 여름철·고속 주행이 많거나 갈라짐(크랙)이 보이면 더 이릅니다.</p></div>' +
      '<div class="panel"><h3>내 차 적정 공기압</h3><p class="psub">제조사 제원표 기준입니다. 최종 기준은 운전석 B필러(문 기둥) 라벨입니다.</p>' +
      '<div class="frow"><div class="fld grow"><label for="trModel">차종</label><select id="trModel">' + allOpt + '</select></div>' +
      '<div class="fld"><label for="trTrim">엔진·트림</label><select id="trTrim"></select></div></div>' +
      '<div id="trOut" style="margin-top:12px"></div></div>' +
      '<div class="panel"><h3>하중지수 · 속도기호 표</h3>' +
      '<div class="ftablewrap" style="max-height:none"><table class="ftable"><thead><tr><th>하중지수</th><th>1개당 하중</th><th>속도기호</th><th>최고 속도</th></tr></thead><tbody id="trTable"></tbody></table></div></div>' +
      '<div class="panel"><h3>계절·상황별 공기압</h3>' +
      '<div class="warnbox"><b>기온이 10℃ 떨어지면 공기압은 약 1psi 내려갑니다.</b>' +
      '<ul><li>겨울: 규정보다 2~3psi 높게 넣으면(최대 규정 +10% 이내) 급감을 줄일 수 있습니다.</li>' +
      '<li>여름·장거리 고속: 규정대로. 부족하면 발열이 커져 파열 위험이 큽니다.</li>' +
      '<li>짐을 많이 싣거나 뒷좌석이 꽉 차면 뒤 타이어를 규정 상한 쪽으로 올립니다.</li>' +
      '<li>월 1회, 출발 전 냉간 상태에서 점검하세요. 트레드 마모 한계는 법정 <b>1.6mm</b>(겨울·빗길은 3~4mm 권장).</li></ul></div></div>';

    /* 하중·속도 표 */
    var maxLen = Math.max(SPEED_RATING.length, LOAD_INDEX.length);
    var trows = '';
    for (var i = 0; i < maxLen; i++) {
      var li = LOAD_INDEX[i], sr = SPEED_RATING[i];
      trows += '<tr><td>' + (li ? li[0] : '') + '</td><td>' + (li ? li[1] + 'kg' : '') + '</td>' +
        '<td>' + (sr ? sr[0] : '') + '</td><td>' + (sr ? sr[1] + 'km/h' : '') + '</td></tr>';
    }
    $('#trTable').innerHTML = trows;

    /* DOT 계산 */
    var dotIn = $('#dotIn');
    function dotCalc() {
      var v = String(dotIn.value || '').replace(/[^0-9]/g, '');
      dotIn.value = v.slice(0, 4);
      if (v.length < 4) {
        $('#dotOut').innerHTML = '<p style="margin:0;color:var(--sub);font-size:12.5px">4자리를 넣으면 제조년월이 나옵니다.</p>';
        return;
      }
      var wk = parseInt(v.slice(0, 2), 10), yr = 2000 + parseInt(v.slice(2), 10);
      if (!(wk >= 1 && wk <= 53)) {
        $('#dotOut').innerHTML = '<p style="margin:0;color:#b91c1c;font-size:12.5px">앞 2자리(주차)는 01~53 사이여야 합니다.</p>';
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
      $('#dotOut').innerHTML = '<b>' + w1.getFullYear() + '년 ' + (w1.getMonth() + 1) + '월 ' + w1.getDate() + '일경 제조</b>' +
        '<p>' + wk + '주차 · ' + yr + '년 생산 · 지금 약 <b>' + ageD.toFixed(1) + '년</b> 경과</p>' +
        '<p><span class="bdg ' + cls + '">' + st + '</span></p>';
    }
    dotIn.addEventListener('input', dotCalc);

    /* 공기압 */
    if (D) {
      var byId = {}; D.models.forEach(function (m) { byId[m.id] = m; });
      var selM = $('#trModel'), selT = $('#trTrim');
      var savedM = '';
      try { savedM = localStorage.getItem('parts_maint_v1') ? (JSON.parse(localStorage.getItem('parts_maint_v1')).model || '') : ''; } catch (e) {}
      var preset = window.AuxTirePreset || savedM;
      if (preset && byId[preset]) selM.value = preset;
      window.AuxTirePreset = null;
      function paintPsi() {
        var m = byId[selM.value];
        if (!m) return;
        var t = m.trims[Number(selT.value) || 0] || m.trims[0] || {};
        var psi = t.psi || '';
        var tires = (t.tires || []).join(' · ');
        $('#trOut').innerHTML = (psi
          ? '<div class="psibig"><b>' + esc(psi) + '</b><span>psi (앞 / 뒤)</span></div>'
          : '<div class="psibig"><b style="font-size:16px">제원 없음</b><span>B필러 라벨을 확인하세요</span></div>') +
          '<div class="rows">' +
          '<div class="rowi"><span class="k">차종</span><span class="v">' + esc(m.maker + ' ' + m.name + ' ' + (m.code || '')) + '</span></div>' +
          '<div class="rowi"><span class="k">트림</span><span class="v">' + esc(t.name || '') + '</span></div>' +
          (tires ? '<div class="rowi wrapv"><span class="k">순정 타이어 규격<small>휠 인치별</small></span><span class="v" style="font-size:12.5px">' + esc(tires).replace(/ · /g, '<br>') + '</span></div>' : '') +
          '</div>' +
          '<p class="tip">공기압은 타이어가 식은 상태(냉간) 기준입니다. 규정은 B필러 라벨과 취급설명서가 최종입니다.</p>';
      }
      function fillT() {
        var m = byId[selM.value];
        if (!m) return;
        selT.innerHTML = m.trims.map(function (t, i) { return '<option value="' + i + '">' + esc(t.name) + '</option>'; }).join('');
        paintPsi();
      }
      selM.addEventListener('change', fillT);
      selT.addEventListener('change', paintPsi);
      fillT();
    }
  }

  /* ══ 3. 취등록세 · 자동차세 · 할부 계산기 ════════════════ */
  function calcRender() {
    if ($('#calcBody')) return;
    CA.innerHTML =
      '<div class="backbar"><button class="back" id="calcBack" type="button">‹ 뒤로</button></div>' +
      '<div class="toolhead"><span class="ic">💰</span><div><h2>취등록세 · 자동차세 · 할부</h2>' +
      '<p>차량 가격과 배기량을 넣으면 등록비용·연 세금·월 납입액을 한 번에 계산합니다.</p></div></div>' +
      '<div id="calcBody" class="calcgrid">' +
      '  <div>' +
      '    <div class="panel calcsec">' +
      '      <div class="sh"><h3>차량 정보</h3><span class="bdg gray" id="calcSrc" hidden></span></div>' +
      '      <div class="frow">' +
      '        <div class="fld grow"><label for="ccPrice">차량 가격 (부가세 포함)</label>' +
      '          <input id="ccPrice" type="number" inputmode="numeric" step="10000" placeholder="예: 32000000">' +
      '          <span class="hint">견적서의 총 차량 가격(부가세 포함). 취득세는 부가세를 뺀 금액에 매깁니다.</span></div>' +
      '        <div class="fld"><label for="ccKind">차종</label><select id="ccKind">' +
      '          <option value="pass">비영업용 승용</option><option value="small">경차(1,000cc 미만)</option>' +
      '          <option value="van">승합·화물(비영업용)</option></select></div>' +
      '      </div>' +
      '      <div class="frow" style="margin-top:10px">' +
      '        <div class="fld"><label for="ccFuel">연료</label><select id="ccFuel">' +
      '          <option value="gas">가솔린·디젤·LPG</option><option value="hybrid">하이브리드</option>' +
      '          <option value="ev">전기</option><option value="fcev">수소</option></select></div>' +
      '        <div class="fld"><label for="ccCc">배기량 (cc)</label><input id="ccCc" type="number" inputmode="numeric" step="1" placeholder="예: 1598"><span class="hint" id="ccCcHint">자동차세·공채 계산에 씁니다.</span></div>' +
      '        <div class="fld"><label for="ccAge">차령 (년)</label><input id="ccAge" type="number" inputmode="numeric" min="0" step="1" value="0"><span class="hint">신차는 0. 3년차부터 자동차세 5%씩 경감</span></div>' +
      '        <div class="fld"><label for="ccBond">등록지 공채</label><select id="ccBond">' +
      '          <option value="none">계산 안 함</option><option value="seoul">서울</option><option value="gyeonggi">경기</option></select><span class="hint">지역마다 매입률이 다릅니다</span></div>' +
      '      </div>' +
      '    </div>' +
      '    <div class="panel calcsec">' +
      '      <div class="sh"><h3>할부 조건</h3><span class="bdg blue">원리금균등</span></div>' +
      '      <div class="frow">' +
      '        <div class="fld"><label for="ccDown">선수금 (원)</label><input id="ccDown" type="number" inputmode="numeric" step="100000" value="0"></div>' +
      '        <div class="fld"><label for="ccMonths">기간</label><select id="ccMonths">' +
      '          <option value="12">12개월</option><option value="24">24개월</option><option value="36" selected>36개월</option>' +
      '          <option value="48">48개월</option><option value="60">60개월</option><option value="72">72개월</option></select></div>' +
      '        <div class="fld"><label for="ccRate">연 금리 (%)</label><input id="ccRate" type="number" inputmode="decimal" step="0.1" value="5.5"></div>' +
      '      </div>' +
      '      <p class="tip">선수금을 넣으면 그만큼 빌리는 금액이 줄어 월 납입이 내려갑니다. 실제 할부는 취급수수료·인지대가 붙습니다.</p>' +
      '    </div>' +
      '  </div>' +
      '  <div class="rescard" id="ccResult"></div>' +
      '</div>' +
      '<p class="est-note" style="margin:4px 2px 0">세율·감면은 2026년 현행 지방세법·지방세특례제한법 기준입니다. 전기차 취득세 감면은 2026-12-31 취득분까지, 경차 75만원 감면은 2027-12-31까지입니다. 번호판·인지대·등록대행료는 별도입니다. 실제 고지액은 관할 구청·등록대행사에서 확인하세요.</p>';

    $('#calcBack').addEventListener('click', function () { PPNavBack(); });
    ['ccPrice', 'ccKind', 'ccFuel', 'ccCc', 'ccAge', 'ccBond', 'ccDown', 'ccMonths', 'ccRate'].forEach(function (id) {
      $('#' + id).addEventListener('input', calcUpdate);
      $('#' + id).addEventListener('change', calcUpdate);
    });
    calcUpdate();
  }

  function pct(r) { return String(Math.round(r * 1000) / 10); }
  function calcUpdate() {
    var price = num($('#ccPrice').value);
    var kind = $('#ccKind').value;
    var fuel = $('#ccFuel').value;
    var cc = num($('#ccCc').value);
    var age = num($('#ccAge').value);
    var bond = $('#ccBond').value;
    var down = num($('#ccDown').value) || 0;
    var months = num($('#ccMonths').value) || 36;
    var rate = num($('#ccRate').value) || 0;

    var out = $('#ccResult');
    if (!price) {
      out.innerHTML = '<h3>계산 결과</h3><p class="psub">차량 가격을 넣으면 바로 계산됩니다.</p>' +
        '<p class="note">취득세 7%(경차 4%) · 자동차세 cc당 80/140/200원 + 지방교육세 30% · 할부 원리금균등.</p>';
      return;
    }
    var base = price / 1.1;                      /* 취득세 과세표준(부가세 제외) */
    var rateTax = kind === 'van' ? 0.05 : (kind === 'small' ? 0.04 : 0.07);
    var taxRaw = base * rateTax;
    var discounts = [];
    if (fuel === 'ev') discounts.push(['전기차 취득세 감면', Math.min(taxRaw, 1400000)]);
    if (fuel === 'fcev') discounts.push(['수소차 취득세 감면', Math.min(taxRaw, 1400000)]);
    if (kind === 'small') discounts.push(['경차 취득세 감면', Math.min(taxRaw, 750000)]);
    discounts.sort(function (a, b) { return b[1] - a[1]; });
    var used = discounts[0] || null;             /* 감면은 여러 개면 가장 큰 하나만 */
    var taxPay = Math.max(0, taxRaw - (used ? used[1] : 0));

    /* 공채(도시철도채권·지역개발채권) */
    var bondRate = 0, bondBase = '과세표준';
    if (bond === 'seoul') {
      if (fuel === 'ev' || fuel === 'fcev') bondRate = 0.12;          /* 크기 미입력 → 중형 가정 */
      else if (kind === 'small' || cc < 1600) bondRate = 0;
      else if (cc < 2000) bondRate = 0.12;
      else bondRate = 0.20;
    } else if (bond === 'gyeonggi') {
      if (cc <= 1600) bondRate = 0;
      else if (cc <= 2000) bondRate = 0.08;
      else bondRate = 0.12;
    }
    var bondAmt = bondRate ? base * bondRate : 0;
    var bondBurden = bondAmt * 0.035;            /* 즉시 할인 매도 시 부담(참고) */

    /* 자동차세 */
    var yearly;
    if (fuel === 'ev' || fuel === 'fcev') yearly = 100000;
    else if (!cc) yearly = 0;
    else yearly = cc <= 1000 ? cc * 80 : (cc <= 1600 ? cc * 140 : cc * 200);
    var ageCut = 0;
    if (fuel !== 'ev' && fuel !== 'fcev' && age >= 3) ageCut = Math.min(0.5, (Math.floor(age) - 2) * 0.05);
    var yearlyAfter = yearly * (1 - ageCut);
    var edu = yearlyAfter * 0.3;
    var yearlyTotal = yearlyAfter + edu;

    /* 할부 */
    var loan = Math.max(0, price - down);
    var mr = rate / 100 / 12;
    var monthly = loan === 0 ? 0 : (mr === 0 ? loan / months : loan * mr * Math.pow(1 + mr, months) / (Math.pow(1 + mr, months) - 1));
    var totalPay = monthly * months;
    var interest = totalPay - loan;

    var rows = [];
    rows.push('<div class="rowi"><span class="k">취득세 과세표준<small>차량가 ÷ 1.1 (부가세 제외)</small></span><span class="v">' + wonW(base) + '</span></div>');
    rows.push('<div class="rowi"><span class="k">취득세 ' + pct(rateTax) + '%</span><span class="v">' + wonW(taxRaw) + '</span></div>');
    if (used) rows.push('<div class="rowi neg"><span class="k">' + esc(used[0]) + '<small>여러 감면은 가장 큰 하나만 적용</small></span><span class="v">−' + wonW(used[1]) + '</span></div>');
    rows.push('<div class="rowi tot"><span class="k">낼 취득세</span><span class="v">' + wonW(taxPay) + '</span></div>');
    if (bond !== 'none') {
      rows.push('<div class="rowi"><span class="k">공채 매입' + (bondRate ? ' (' + pct(bondRate) + '%)' : ' (면제)') +
        '<small>' + (bond === 'seoul' ? '서울 도시철도채권' : '경기 지역개발채권') + (fuel === 'ev' || fuel === 'fcev' ? ' · 전기차는 크기 기준(중형 가정)' : '') + '</small></span>' +
        '<span class="v">' + (bondRate ? wonW(bondAmt) : '면제') + '</span></div>');
      if (bondRate) rows.push('<div class="rowi"><span class="k">공채 즉시 매도 시 실제 부담<small>할인율 3.5% 가정(은행별 상이)</small></span><span class="v">약 ' + wonW(bondBurden) + '</span></div>');
    }

    var taxRows = [];
    if (yearly) {
      taxRows.push('<div class="rowi"><span class="k">' + (fuel === 'ev' || fuel === 'fcev' ? '자동차세 정액' : '자동차세 ' + cc + 'cc × ' + (cc <= 1000 ? 80 : cc <= 1600 ? 140 : 200) + '원') + '</span><span class="v">' + wonW(yearly) + '</span></div>');
      if (ageCut) taxRows.push('<div class="rowi neg"><span class="k">차령 ' + Math.floor(age) + '년 경감 ' + Math.round(ageCut * 100) + '%</span><span class="v">−' + wonW(yearly - yearlyAfter) + '</span></div>');
      taxRows.push('<div class="rowi"><span class="k">지방교육세 30%</span><span class="v">' + wonW(edu) + '</span></div>');
      taxRows.push('<div class="rowi tot"><span class="k">연간 자동차세<small>6월·12월 절반씩</small></span><span class="v">' + wonW(yearlyTotal) + '</span></div>');
      taxRows.push('<div class="rowi"><span class="k">1월 연납 시<small>연세액의 약 4.58% 공제</small></span><span class="v">' + wonW(yearlyTotal * 0.9542) + '</span></div>');
    } else {
      taxRows.push('<div class="rowi"><span class="k">배기량을 넣으면 자동차세가 계산됩니다<small>전기·수소차는 배기량 없이 연 10만원(+교육세 3만원)</small></span><span class="v">—</span></div>');
    }

    var loanRows = [];
    if (loan > 0) {
      loanRows.push('<div class="rowi"><span class="k">빌리는 금액<small>차량가 − 선수금</small></span><span class="v">' + wonW(loan) + '</span></div>');
      loanRows.push('<div class="rowi"><span class="k">총 이자<small>' + months + '개월 · 연 ' + rate + '%</small></span><span class="v">' + wonW(interest) + '</span></div>');
      loanRows.push('<div class="rowi tot"><span class="k">월 납입액</span><span class="v">' + wonW(monthly) + '</span></div>');
    } else {
      loanRows.push('<div class="rowi"><span class="k">선수금이 차량가와 같습니다</span><span class="v">0원</span></div>');
    }

    var regTotal = taxPay + bondBurden;
    out.innerHTML =
      '<h3>계산 결과</h3><p class="psub">' + wonW(price) + (fuel === 'ev' ? ' · 전기' : fuel === 'fcev' ? ' · 수소' : fuel === 'hybrid' ? ' · 하이브리드' : '') + '</p>' +
      '<div class="rows" id="ccR1">' + rows.join('') + '</div>' +
      '<div class="bigtotal"><span>등록비용 합계<small style="display:block;font-weight:400">취득세 + 공채 부담</small></span><b>' + wonW(regTotal) + '</b></div>' +
      '<div class="rows" style="margin-top:14px">' + loanRows.join('') + '</div>' +
      '<div class="rows">' + taxRows.join('') + '</div>' +
      '<div class="rowi tot" style="margin-top:10px"><span class="k">첫해 총 지출<small>차량가 + 등록비용</small></span><span class="v">' + wonW(price + regTotal) + '</span></div>' +
      '<div class="rowi"><span class="k">월 유지비 참고<small>할부 + 자동차세 1/12</small></span><span class="v">' + wonW(monthly + yearlyTotal / 12) + '</span></div>' +
      '<p class="note">' + (fuel === 'hybrid' ? '하이브리드 취득세 감면(40만원)은 2023년 12월 31일 신청분까지로 종료되었습니다. ' : '') +
      '취득세에는 지방교육세가 붙지 않습니다. 감면은 한도까지만 적용되고 초과분은 그대로 냅니다.</p>';
  }

  function calcFromQuery(qs) {
    if (!qs) return;
    var p = {};
    qs.split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i < 0) return;
      p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
    });
    if (p.car) $('#ccPrice').value = Math.round(num(p.car));
    var f = String(p.fuel || '');
    if (/전기/.test(f)) $('#ccFuel').value = 'ev';
    else if (/수소/.test(f)) $('#ccFuel').value = 'fcev';
    else if (/하이브리드/.test(f)) $('#ccFuel').value = 'hybrid';
    else $('#ccFuel').value = 'gas';
    var cc = guessCc(p.t || p.name || '', f);
    if (cc) $('#ccCc').value = cc;
    var tag = $('#calcSrc');
    if (tag && p.name) {
      tag.hidden = false;
      tag.textContent = p.name.length > 16 ? p.name.slice(0, 16) + '…' : p.name;
      tag.title = p.name + ' 견적에서 차량 가격·연료를 가져왔습니다';
    }
    calcUpdate();
  }
  /* 트림 이름의 배기량(예: '1.6 터보')을 참고값으로 옮긴다. 정확한 값은 등록증·제원표 기준. */
  function guessCc(text, fuel) {
    if (/전기|수소/.test(fuel || '')) return 0;
    var m = String(text).match(/(\d\.\d)\s*(T|터보|가솔린|디젤|LPG|HEV|하이브리드)?/);
    if (!m) return 0;
    var table = { '1.0': 998, '1.1': 1080, '1.2': 1199, '1.3': 1248, '1.4': 1353, '1.5': 1498, '1.6': 1598,
      '1.7': 1685, '1.8': 1797, '2.0': 1999, '2.2': 2151, '2.4': 2359, '2.5': 2497, '2.7': 2696,
      '3.0': 2999, '3.3': 3342, '3.5': 3470, '3.8': 3778, '4.0': 3998, '5.0': 5038 };
    return table[m[1]] || 0;
  }

  /* ══ 4. 차종 상세 — 50차종 순정 정비부품 ══════════════════ */
  var rpData = null, rpState = { code: '', group: '', q: '' }, rpLast = '';
  /* 품번 비교용 정규화 — 공백·하이픈을 빼고 대문자로 (81310-S1000 == 81310S1000) */
  function rpNormPn(no) { return String(no == null ? '' : no).replace(/[\s\-]/g, '').toUpperCase(); }
  function loadRp(cb) {
    if (rpData) { cb(); return; }
    fetch('data/repair-parts.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('rp ' + r.status); return r.json(); })
      .then(function (j) { rpData = j; cb(); })
      .catch(function () { cb(true); });
  }
  function rpRender(model, trim, force) {
    var box = $('#rpBlock');
    if (!box) return;
    var code = String(model.code || '').replace(/\s+/g, '');
    if (!code) { box.hidden = true; return; }
    var sig = code + '|' + rpState.group + '|' + rpState.q + '|' + ((model.trims || []).indexOf(trim));
    if (!force && sig === rpLast && box.innerHTML) return;
    rpLast = sig;
    loadRp(function (err) {
      if (err || !rpData || !rpData.models[code]) { box.hidden = true; return; }
      var d = rpData.models[code];
      /* cars.js 에 한 모델로 묶여 있는 같은 세대 페이스리프트 선등록분을 함께 보여준다.
         (그랜저 IG 2016~2022 = IG 그랜저 17 + IG PE 그랜저 20 / 싼타페 TM 2018~2023(더 뉴 TM 포함) = TM 싼타페 18 + TM PE 싼타페 20
          / 쏘렌토 MQ4 2020~ = MQ4 쏘렌토 23 + MQ420 쏘렌토 20 / K5 DL3 2019~ = DL3 K5 23 + DL320 K5 20
          / 모닝 JA 2017~ = JA 모닝 22 + JA20 모닝 20 / G80 RG3 2020~ = RG3 G80 23 + RG320 G80 20
          / GV80 JX1 2020~ = JX1 GV80 24 + JX120 GV80 20
          / 아반떼 AD 2015~2020(더 뉴 아반떼 포함) = AD 아반떼 16 + AD PE 아반떼 19
          / G70 은 g70-2017·g70-2020 모델이 따로 있어 제외) */
      var RP_SIBLING = { IG: 'IGPE', TM: 'TMPE', MQ4: 'MQ420', DL3: 'DL320', JA: 'JA20', RG3: 'RG320', JX1: 'JX120', AD: 'ADPE' };
      var sib = RP_SIBLING[code] && rpData.models[RP_SIBLING[code]];
      if (sib) {
        var merged = d.parts.map(function (p) { return { key: p.key, label: p.label, group: p.group, items: p.items.slice() }; });
        sib.parts.forEach(function (p) {
          var hit = merged.filter(function (x) { return x.key === p.key; })[0];
          if (hit) hit.items = hit.items.concat(p.items);
          else merged.push({ key: p.key, label: p.label, group: p.group, items: p.items.slice() });
        });
        /* 같은 품번이 모비스 가격 있는 줄과 '가격 예정' 줄로 두 번 나오면 가격 있는 1줄만 남긴다 (2026-12-25).
           예: 그랜저 IG+IGPE 51750C1000·392103L110·81310G8000 / 싼타페 TM+TMPE 81310S1000·81320S1000 */
        var rpPriced = {};
        merged.forEach(function (p) { p.items.forEach(function (i) { if (i.price) rpPriced[rpNormPn(i.partno)] = 1; }); });
        merged.forEach(function (p) {
          p.items = p.items.filter(function (i) { return !!i.price || !rpPriced[rpNormPn(i.partno)]; });
        });
        merged = merged.filter(function (p) { return p.items.length > 0; });
        d = { maker: d.maker, name: d.name, label: d.label + ' · ' + sib.label, parts: merged };
      }
      if (rpState.code !== code) { rpState.group = ''; rpState.q = ''; rpState.code = code; }
      /* SoloCatalog 품번 선등록 항목(price null)은 '가격 예정'으로 표시한다 */
      var rpAllItems = d.parts.reduce(function (n, p) { return n + p.items.length; }, 0);
      var rpPending = d.parts.reduce(function (n, p) { return n + p.items.filter(function (i) { return !i.price; }).length; }, 0);
      var rpAllPending = rpAllItems > 0 && rpPending === rpAllItems;
      var rpHasPending = rpPending > 0;
      var rpSub = rpAllPending
        ? '해외 카탈로그(SoloCatalog) 품번 선등록 · 원화 가격 추후 반영(VIN 확인 권장)'
        : '현대모비스 직영점 판매가(부가세 포함)' + (rpHasPending ? ' · 일부 품번은 해외 카탈로그(SoloCatalog) 선등록 · 원화 가격 추후 반영(VIN 확인 권장)' : '');
      var groups = [{ id: '', label: '전체 ' + rpAllItems }].concat(
        rpData.groups.filter(function (g) { return d.parts.some(function (p) { return p.group === g.id; }); })
          .map(function (g) {
            var n = d.parts.filter(function (p) { return p.group === g.id; }).reduce(function (k, p) { return k + p.items.length; }, 0);
            return { id: g.id, label: g.label + ' ' + n };
          }));
      var list = d.parts.filter(function (p) {
        if (rpState.group && p.group !== rpState.group) return false;
        if (!rpState.q) return true;
        var q = rpState.q.toLowerCase();
        return (p.label + ' ' + p.items.map(function (i) { return i.partno + ' ' + i.name; }).join(' ')).toLowerCase().indexOf(q) >= 0;
      });
      box.hidden = false;
      box.innerHTML =
        '<div class="rp"><div class="hd"><span class="ic">🔩</span><div>' +
        '<h3>' + (rpAllPending ? '순정 정비부품 · 품번 선등록' : '순정 정비부품 · 모비스 공식가') + '</h3>' +
        '<p>' + esc(d.maker + ' ' + d.label) + ' 기준 · ' + rpSub + '</p></div>' +
        '<span class="cnt">' + rpAllItems + '개 품번' + (rpHasPending ? ' (가격 예정 ' + rpPending + ')' : '') + '</span>' +
        '<button class="shbtn rp-share" type="button" data-rp-share="1" aria-label="순정 정비부품 공유">📤 공유</button></div>' +
        '<div class="fchips">' + groups.map(function (g) {
          return '<button type="button" data-g="' + esc(g.id) + '" aria-pressed="' + (rpState.group === g.id ? 'true' : 'false') + '">' + esc(g.label) + '</button>';
        }).join('') + '</div>' +
        '<div class="search"><input type="search" id="rpQ" placeholder="부품명·품번 검색 — 예: 디스크, 58180" value="' + esc(rpState.q) + '"></div>' +
        '<div class="glist">' + (list.length ? list.map(function (p) {
          return '<div class="gitem"><div class="gh"><b>' + esc(p.label) + '</b>' +
            '<span class="bdg gray">' + esc((rpData.groups.filter(function (g) { return g.id === p.group; })[0] || {}).label || '') + '</span>' +
            '<span class="bdg blue">' + p.items.length + '건</span></div>' +
            p.items.map(function (i) {
              var side = (rpData.sides || {})[i.side] || '';
              var sideShow = side && i.name.indexOf(side) < 0 ? side : '';
              var q = model.name + ' ' + p.label + (side ? ' ' + side : '');
              return '<div class="prow"><span class="nm">' + esc(i.name) + (sideShow ? ' · ' + esc(sideShow) : '') + '</span>' +
                '<code>' + esc(i.partno) + '</code>' +
                '<span class="pr">' + (i.price ? wonW(i.price) : '<span class="pr-pending">가격 예정</span>') + '</span>' +
                '<button class="cp" type="button" data-no="' + esc(i.partno) + '">복사</button>' +
                '<a class="cg" href="' + esc(coupang(q)) + '" target="_blank" rel="noopener noreferrer nofollow sponsored" referrerpolicy="no-referrer">쿠팡</a>' +
                '</div>';
            }).join('') + '</div>';
        }).join('') : '<div class="empty">조건에 맞는 부품이 없습니다. 검색어를 지우거나 다른 분류를 골라 보세요.</div>') + '</div>' +
        '<p class="note">' +
        (rpHasPending ? '일부 품번은 해외 카탈로그(SoloCatalog) 선등록 · 원화 가격 추후 반영(VIN 확인 권장). ' : '') +
        '품번·가격은 2026-12-17 현대모비스 A/S부품 간단검색(직영점 기준)에서 확인한 값입니다. ' + esc(rpData.note || '') +
        ' 같은 부품이라도 연식·사양(EPB, 캘리퍼 타입)에 따라 품번이 다를 수 있으니 차대번호(VIN)로 한 번 더 확인하세요.</p></div>';

      $$('#rpBlock .fchips button').forEach(function (b) {
        b.onclick = function () { rpState.group = b.dataset.g; rpRender(model, trim); };
      });
      var q = $('#rpQ');
      q.addEventListener('input', function () {
        rpState.q = q.value.trim();
        rpRender(model, trim);
        var q2 = $('#rpQ'); if (q2) { q2.focus(); q2.setSelectionRange(q2.value.length, q2.value.length); }
      });
      var rpsb = box.querySelector('[data-rp-share]');
      if (rpsb) rpsb.onclick = function () {
        sharePage(location.origin + '/repair-parts/' + encodeURIComponent(model.id) + '.html',
          model.maker + ' ' + model.name + ' 순정 정비부품 — 파츠픽', '순정 정비부품 품번·가격 — 파츠픽');
      };
      $$('#rpBlock .prow .cp').forEach(function (b) {
        b.onclick = function () { copyText(b.dataset.no, b.dataset.no + ' 복사 완료'); };
      });
      $$('#rpBlock .prow .cg').forEach(function (a) {
        a.addEventListener('click', function () { track('coupang-click'); });
      });
    });
  }

  /* 차종 상세의 타이어 카드에 'DOT·공기압 가이드' 진입 버튼을 붙인다 */
  function tireGuideLink(model) {
    var card = document.querySelector('#cardGrid .card.tire');
    if (!card || card.querySelector('.tire-guide')) return;
    var body = card.querySelector('.body') || card;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'tire-guide';
    b.textContent = '규격 읽기 · DOT 제조년월 · 공기압 가이드 →';
    b.onclick = function () {
      window.AuxTirePreset = model.id;
      PPNavGo('#helper/tire');
    };
    body.appendChild(b);
  }

  window.PPRepair = { render: rpRender };
  window.AuxSheet = { closeQuiet: function () { sheetClose(true); } };
  window.Aux = { handles: auxId, route: route, hideAll: hideAll,
    near: function () { PPNavGo('#near'); },
    helper: function () { PPNavGo('#helper'); },
    calc: function () { PPNavGo('#calc'); } };

  /* ══ 5. 시작 ═════════════════════════════════════════════ */
  function bindHome() {
    var near = $('#nearBtn'), help = $('#helpBtn'), calc = $('#calcBtn'), est = $('#estBtn');
    if (near) near.addEventListener('click', function () { PPNavGo('#near'); });
    if (help) help.addEventListener('click', function () { PPNavGo('#helper'); });
    if (calc) calc.addEventListener('click', function () { track('taxcalc-open'); PPNavGo('#calc'); });
    if (est) est.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); PPNavGo('#estimate'); }
    });
    var back = $('#nearBack');
    if (back) back.addEventListener('click', function () { PPNavBack(); });
  }

  function init() {
    if (!NEAR && !HE && !CA) return;
    bindHome();
    bindNearHub();
    helperRender();
    var h = location.hash.slice(1);
    if (auxId(h)) route(h);
    /* 상세 화면을 새로고침으로 바로 연 경우(aux.js가 늦게 실림) 정비부품 블록을 한 번 그린다 */
    setTimeout(function () {
      if (!window.PP || !window.PP.current) return;
      var cur = window.PP.current();
      var ds = $('#detailSec');
      var box = $('#rpBlock');
      if (cur && cur.model && ds && !ds.hidden) {
        if (box && !box.innerHTML) rpRender(cur.model, cur.trim, true);
        tireGuideLink(cur.model);
      }
    }, 300);
    document.addEventListener('detail-rendered', function (e) {
      if (e && e.detail) {
        rpLast = '';
        rpRender(e.detail.model, e.detail.trim);
        tireGuideLink(e.detail.model);
      }
    });
  }
  init();
})();
