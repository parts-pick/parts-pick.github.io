/* ── 파츠픽 신차 견적내기 ────────────────────────────────────────
   현대차 '내 차 만들기' 스타일 견적 화면.
   데이터: data/estimator/index.json (경량 색인) + data/estimator/models/{key}.json (모델 하나)
   주소: #estimate (모델 고르기) · #estimate/{key} (견적 만들기)
   기존 화면(차종 도감·공임나라)과 해시 라우팅을 나눠 쓴다. */
(function () {
  'use strict';
  if (document.getElementById('estimateSec') == null) return;

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function won(n) { return Math.round(n || 0).toLocaleString('ko-KR'); }
  var CAR_SVG = '<svg viewBox="0 0 64 26" width="86" height="35" aria-hidden="true" fill="none">' +
    '<path d="M6 19.6v-3.4c0-1.1.8-2 1.8-2.3l6.4-1.6 5.2-5.1c.8-.8 1.9-1.3 3-1.3h9.4c1.2 0 2.3.5 3.1 1.4l4 4.5 7.1 1.6c1.1.3 1.9 1.2 1.9 2.3v4.4h-3.6a3.6 3.6 0 0 0-7.2 0H24.4a3.6 3.6 0 0 0-7.2 0z" fill="#b9c8db"/>' +
    '<circle cx="20.8" cy="19.9" r="2.4" fill="#8ea3bd"/><circle cx="37.6" cy="19.9" r="2.4" fill="#8ea3bd"/></svg>';
  function track(ev) { try { if (window.trackCar) window.trackCar(ev); } catch (e) {} }
  /* 라우터(window.PPNav)를 같이 쓴다 — 없으면 해시 대입으로 되돌아간다 */
  function PPNavGo(h) { if (window.PPNav) window.PPNav.go(h); else location.hash = h; }
  function PPNavReplace(h) { if (window.PPNav) window.PPNav.replace(h); else location.hash = h; }
  function PPNavBack() { if (window.PPNav) window.PPNav.back(); else location.hash = '#'; }
  function num(v) { return typeof v === 'number' ? v : 0; }
  function man(v) { return Math.round(num(v) / 10000).toLocaleString('ko-KR'); }   /* 목록 카드 가격 표기용 만원 단위 */
  function shownCode(m) {
    var c = m && m.code;
    if (!c) return '';
    var n = String(m.name || '').toLowerCase().replace(/\s+/g, '');
    var cl = String(c).toLowerCase().replace(/\s+/g, '');
    if (!cl || cl.length < 2 || n.indexOf(cl) >= 0) return '';
    return c;
  }
  function setCode(m) {
    var el = $('#emCode');
    if (!el) return;
    var c = shownCode(m);
    if (c) { el.textContent = c; el.hidden = false; }
    else { el.textContent = ''; el.hidden = true; }
  }

  var SITE = 'https://parts-pick.github.io/';
  var idx = null, idxState = 0, idxWait = [];
  var cache = {}, cur = null, sel = null;
  var grp = '국산', brandId = '', estQ = '';
  var cmp = [];                       /* 나란히 비교에 담은 모델 key (최대 3대) */
  var CMP_KEY = 'parts_est_cmp';
  try {
    var savedCmp = JSON.parse(localStorage.getItem(CMP_KEY) || '[]');
    if (Array.isArray(savedCmp)) cmp = savedCmp.filter(function (k) { return typeof k === 'string'; }).slice(0, 3);
  } catch (e) { cmp = []; }

  /* ── ⭐ 찜한 신차 견적 (localStorage parts_est_fav_v1) ─────────
     차량 key → { key, name, brand_name, code, image, trim, trim_name, pt, dt, wh, ps, it,
                 ext, int, opts:[], total, at } — 소모품 도감의 parts_fav_v1과는 별도 키다.
     이미 찜한 차에서 트림·색상·옵션을 바꾸면 저장본도 그대로 갱신한다. */
  var EST_FAV_KEY = 'parts_est_fav_v1';
  var EST_FAV_MAX = 24;
  var estFavs = {};
  try {
    var jf = JSON.parse(localStorage.getItem(EST_FAV_KEY) || '{}');
    if (jf && typeof jf === 'object' && !Array.isArray(jf)) {
      Object.keys(jf).forEach(function (k) {
        var e = jf[k];
        if (e && typeof e === 'object' && typeof e.key === 'string') estFavs[k] = e;
      });
    }
  } catch (e) { estFavs = {}; }
  function estFavSave() { try { localStorage.setItem(EST_FAV_KEY, JSON.stringify(estFavs)); } catch (e) {} }
  function estFavOf(key) { return key && estFavs[key] ? estFavs[key] : null; }
  function estFavList() {
    return Object.keys(estFavs).map(function (k) { return estFavs[k]; })
      .sort(function (a, b) { return num(b.at) - num(a.at); });
  }
  function estFavPut(snap) {
    estFavs[snap.key] = snap;
    var keys = Object.keys(estFavs);
    if (keys.length > EST_FAV_MAX) {
      keys.sort(function (a, b) { return num(estFavs[a].at) - num(estFavs[b].at); });
      keys.slice(0, keys.length - EST_FAV_MAX).forEach(function (k) { delete estFavs[k]; });
    }
    estFavSave();
  }

  /* ── 제원(specs.json) 불러오기 ──────────────── */
  var specsCache = null, specsState = 0, specsWait = [];
  function ensureSpecs(cb) {
    if (specsCache) { if (cb) cb(specsCache); return; }
    if (cb) specsWait.push(cb);
    if (specsState) return;
    specsState = 1;
    fetch('data/estimator/specs.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('specs ' + r.status); return r.json(); })
      .then(function (j) {
        specsCache = j; specsState = 2;
        var w = specsWait; specsWait = [];
        w.forEach(function (f) { try { f(j); } catch (e) {} });
      })
      .catch(function () {
        specsState = 0;
        var w = specsWait; specsWait = [];
        w.forEach(function (f) { try { f(null); } catch (e) {} });
      });
  }

  /* ── 색인 불러오기 ───────────────────────────── */
  function ensureIndex(cb) {
    if (idx) { if (cb) cb(); return; }
    if (cb) idxWait.push(cb);
    if (idxState) return;
    idxState = 1;
    fetch('data/estimator/index.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('index ' + r.status); return r.json(); })
      .then(function (j) {
        idx = j; idxState = 2;
        /* 저장해 둔 비교 목록 중 지금 데이터에 없는 모델은 정리한다 */
        var valid = {};
        (idx.models || []).forEach(function (m) { valid[m.key] = 1; });
        var kept = cmp.filter(function (k) { return valid[k]; });
        if (kept.length !== cmp.length) { cmp = kept; cmpSave(); }
        ensureSpecs();                    /* 비교 모달이 열리기 전에 247종 제원을 미리 받아 둔다 */
        paintEntry(); paintKpi();
        paintCmpBar(); updateCmpCards();
        var w = idxWait; idxWait = [];
        w.forEach(function (f) { try { f(); } catch (e) {} });
        document.dispatchEvent(new Event('est-ready'));
      })
      .catch(function () {
        idxState = 3; idxWait = [];
        var box = $('#estModels');
        if (box) box.innerHTML = '<div class="est-empty">견적 데이터를 불러오지 못했습니다.<br>잠시 뒤 다시 열어 주세요.</div>';
      });
  }

  function paintEntry() {
    if (!idx) return;
    var tag = $('#estEntryTag'), sub = $('#estEntrySub');
    if (tag) tag.textContent = idx.counts.models + '모델';
    if (sub) sub.textContent = '브랜드·트림·옵션 차량 가격';
  }

  function paintKpi() {
    var k = $('#estKpi');
    if (!k || !idx) return;
    k.innerHTML =
      '<span><b>' + idx.counts.models + '</b> 모델</span>' +
      '<span><b>' + won(idx.counts.trims) + '</b> 트림</span>' +
      '<span><b>' + won(idx.counts.options) + '</b> 옵션</span>' +
      '<span>제조사 공식 견적 기준</span>';
  }

  /* ── 모델 나란히 비교 ─────────────────────── */
  function cmpEntry(key) {
    return ((idx && idx.models) || []).filter(function (m) { return m.key === key; })[0] || null;
  }
  function cmpIndex(key) { return cmp.indexOf(key); }
  function inCmp(key) { return cmpIndex(key) >= 0; }
  function cmpSave() {
    try { localStorage.setItem(CMP_KEY, JSON.stringify(cmp)); } catch (e) {}
  }
  function toggleCompare(key) {
    if (!key) return;
    var i = cmpIndex(key);
    if (i >= 0) {
      cmp.splice(i, 1);
      toast('비교에서 뺐습니다.');
    } else {
      if (cmp.length >= 3) { toast('비교는 최대 3대까지 담을 수 있습니다.'); return; }
      cmp.push(key);
      toast('비교에 담았습니다. (' + cmp.length + '/3대)');
      track('est-cmp-add');
    }
    cmpSave();
    updateCmpCards();
    paintCmpBar();
  }
  function clearCompare() {
    if (!cmp.length) return;
    cmp = []; cmpSave(); updateCmpCards(); paintCmpBar();
    toast('비교 목록을 비웠습니다.');
  }
  function updateCmpCards() {
    $$('#estModels .emcard').forEach(function (c) {
      var on = inCmp(c.dataset.key);
      c.classList.toggle('in-cmp', on);
      var b = c.querySelector('[data-cmp]');
      if (b) {
        b.setAttribute('aria-pressed', String(on));
        b.textContent = on ? '✓ 담김' : '+ 비교';
      }
    });
    $$('#estFavGrid .estfavc').forEach(function (c) {
      var on = inCmp(c.dataset.key);
      c.classList.toggle('in-cmp', on);
      var b = c.querySelector('[data-cmp]');
      if (b) {
        b.setAttribute('aria-pressed', String(on));
        b.textContent = on ? '✓ 담김' : '+ 비교';
      }
    });
  }

  /* ── ⭐ 찜한 견적 UI: 상세 버튼 · 목록 카드 별 · 모아보기 ───── */
  var favSyncFlag = false;
  function updateEstFavBtn() {
    var b = $('#estFavBtn');
    if (!b) return;
    var on = !!(cur && estFavOf(cur.key));
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? '★ 찜됨' : '☆ 찜하기';
  }
  function updateEstFavCards() {
    $$('#estModels .emcard').forEach(function (c) {
      var on = !!estFavOf(c.dataset.key);
      c.classList.toggle('is-fav', on);
      var b = c.querySelector('[data-fav]');
      if (b) {
        b.setAttribute('aria-pressed', String(on));
        b.textContent = on ? '★' : '☆';
      }
    });
  }
  function estFavAria(f) {
    return [f.brand_name, f.name, f.trim_name].filter(Boolean).join(' ');
  }
  /* 찜한 견적 컴팩트 카드 한 장 — 견적 탭(withCmp=true)과 메인 홈(withCmp=false)이 같은 모양을 쓴다.
     메인 홈 카드는 비교 버튼만 뺀다(사진 · 브랜드/차명+코드 · 저장 트림 칩 · 총액 · ★ 해제). */
  function estFavCardHTML(f, withCmp) {
    var img = f.image
      ? '<img src="' + esc(f.image) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">'
      : '<span class="ph">' + CAR_SVG + '</span>';
    var on = inCmp(f.key);
    var price = num(f.total) > 0 ? '<i>총</i> ' + man(f.total) + '만원' : '가격 미공개';
    return '<div class="estfavc' + (withCmp && on ? ' in-cmp' : '') + '" data-key="' + esc(f.key) + '">' +
      '<button class="efo" type="button" data-open="' + esc(f.key) + '">' +
        '<span class="ef-top"><span class="ef-ph">' + img + '</span>' +
        '<span class="ef-tx"><span class="ef-mk">' + esc(f.brand_name || '') + '</span>' +
        '<b class="ef-nm"><span class="ef-nm-t">' + esc(f.name || '') + '</span>' + (f.code ? '<span class="ef-cd">' + esc(f.code) + '</span>' : '') + '</b>' +
        '</span></span>' +
        (f.trim_name ? '<span class="ef-tr">' + esc(f.trim_name) + '</span>' : '') +
        '<span class="ef-pr">' + price + '</span>' +
      '</button>' +
      '<button class="efx" type="button" data-rm="' + esc(f.key) + '" aria-label="' + esc(estFavAria(f)) + ' 찜 해제">★</button>' +
      (withCmp ? '<button class="efc" type="button" data-cmp="' + esc(f.key) + '" aria-pressed="' + on + '">' + (on ? '✓ 담김' : '+ 비교') + '</button>' : '') +
      '</div>';
  }
  function renderEstFav() {
    var list = estFavList();
    var sec = $('#estFavSec');
    if (sec) {
      var q = String(estQ || '').trim();
      var show = list.length > 0 && !q;      /* 검색 중이 아니고 찜한 차가 1대 이상일 때만 */
      sec.hidden = !show;
      var grid = $('#estFavGrid');
      if (grid) {
        if (!show) grid.innerHTML = '';
        else {
          var cnt = $('#estFavCount');
          if (cnt) cnt.textContent = list.length + '대';
          grid.innerHTML = list.map(function (f) { return estFavCardHTML(f, true); }).join('');
        }
      }
    }
    renderEstFavHome(list);
  }
  /* 메인 홈(#)의 ⭐ 찜한 신차 견적 — 찜한 차가 1대 이상이고 첫 화면 검색어가 비어 있을 때만 보인다.
     카드를 누르면 #estimate/{key} 로 이동하고 openModel→applyFavState 가 저장한 선택을 되살린다. */
  function renderEstFavHome(list) {
    var sec = $('#estFavHomeSec');
    if (!sec) return;
    if (!list) list = estFavList();
    var qEl = document.getElementById('q');
    var hq = String(qEl && qEl.value || '').trim();
    var show = list.length > 0 && !hq;
    sec.hidden = !show;
    var grid = $('#estFavHomeGrid');
    if (!grid) return;
    if (!show) { grid.innerHTML = ''; return; }
    var cnt = $('#estFavHomeCount');
    if (cnt) cnt.textContent = list.length + '대';
    grid.innerHTML = list.map(function (f) { return estFavCardHTML(f, false); }).join('');
  }
  function estFavRefreshUI() {
    updateEstFavBtn();
    updateEstFavCards();
    renderEstFav();
  }
  /* 찜한 차에서 트림·색상·옵션을 바꾸면 저장본도 그대로 갱신한다. 바뀐 게 있으면 true */
  function syncEstFav() {
    if (!cur || !sel) { updateEstFavBtn(); return false; }
    var f = estFavOf(cur.key);
    if (!f) { updateEstFavBtn(); return false; }
    var snap = favSnapshot(cur);
    if (favSame(f, snap)) { updateEstFavBtn(); return false; }
    estFavPut(snap);
    estFavRefreshUI();
    return true;
  }
  function estFavAdd(mod, quiet) {
    var snap = favSnapshot(mod);
    estFavPut(snap);
    estFavRefreshUI();
    track('est-fav-add');
    if (!quiet) toast('⭐ 찜한 견적에 담았습니다' + (snap.trim_name ? ' · ' + snap.trim_name : ''));
    return snap;
  }
  function estFavRemove(key) {
    if (!estFavOf(key)) return false;
    delete estFavs[key];
    estFavSave();
    estFavRefreshUI();
    track('est-fav-remove');
    toast('찜한 견적에서 뺐습니다.');
    return true;
  }
  /* 상세 화면 ☆ 찜하기 / ★ 찜됨 버튼 */
  function toggleEstFav() {
    if (!cur) return;
    if (estFavOf(cur.key)) { estFavRemove(cur.key); return; }
    estFavAdd(cur, false);
  }
  /* 목록 카드의 ☆ — 상세를 열지 않고 이 차의 기본 선택(첫 트림)으로 찜한다 */
  function toggleEstFavFromList(key) {
    if (!key) return;
    if (estFavOf(key)) { estFavRemove(key); return; }
    if (!cmpEntry(key)) return;
    if (cache[key]) { estFavAdd(cache[key], false); return; }
    loadModelData(key, function (mod) {
      if (estFavOf(key)) return;              /* 응답 사이에 이미 담겼으면 그대로 둔다 */
      var keep = sel;
      sel = freshState(mod);                  /* 목록에서는 sel이 비어 있어 잠시 빌려 계산한다 */
      var snap = favSnapshot(mod);
      sel = keep;
      estFavPut(snap);
      estFavRefreshUI();
      track('est-fav-add');
      toast('⭐ 찜한 견적에 담았습니다' + (snap.trim_name ? ' · ' + snap.trim_name : ''));
    }, function () {
      toast('찜할 차량 정보를 불러오지 못했습니다.');
    });
  }
  function paintCmpBar() {
    var bar = $('#estCmpBar');
    if (!bar) return;
    var sec = $('#estimateSec'), list = $('#estList');
    var show = cmp.length > 0 && sec && !sec.hidden && list && !list.hidden;
    bar.hidden = !show;
    if (!show) return;
    var cnt = $('#estCmpCount'); if (cnt) cnt.textContent = String(cmp.length);
    var chips = $('#estCmpChips');
    if (chips) {
      chips.innerHTML = cmp.map(function (k) {
        var m = cmpEntry(k); if (!m) return '';
        return '<button class="ecb-chip" type="button" data-cmp-rm="' + esc(k) + '" aria-label="' + esc(m.name) + ' 비교에서 빼기">' +
          '<span class="ecb-nm">' + esc(m.name) + '</span> <i aria-hidden="true">×</i></button>';
      }).join('');
    }
    var open = $('#estCmpOpen'); if (open) open.disabled = cmp.length < 2;
  }

  /* ── 목록 ──────────────────────────────────── */
  function brandsOf(g) {
    return (idx.brands || []).filter(function (b) { return b.group === g && b.models > 0; });
  }

  var FUEL_ALIAS = {
    '가솔린': 'gasoline',
    '디젤': 'diesel',
    'LPG': 'lpi',
    '하이브리드': 'hev hybrid 하이브리드차',
    '플러그인 하이브리드': 'phev plug-in hybrid 플러그인하이브리드',
    '전기': 'ev electric 일렉트릭 전기차',
    '수소': 'hydrogen'
  };
  function fuelTerms(fs) {
    return (fs || []).map(function (f) { return f + ' ' + (FUEL_ALIAS[f] || ''); }).join(' ');
  }
  function fuelBadges(m) {
    var fs = m.fuels || [];
    var out = [];
    if (fs.indexOf('하이브리드') >= 0) out.push('<span class="emc-badge hev" title="하이브리드">HEV</span>');
    if (fs.indexOf('플러그인 하이브리드') >= 0) out.push('<span class="emc-badge phev" title="플러그인 하이브리드">PHEV</span>');
    if (fs.indexOf('전기') >= 0) out.push('<span class="emc-badge ev" title="전기차">EV</span>');
    return out.join('');
  }

  function renderList() {
    if (!idx) {
      ensureIndex(renderList);
      renderEstFav();
      var box0 = $('#estModels');
      if (box0) box0.innerHTML = '<div class="est-skel"></div><div class="est-skel" style="margin-top:9px"></div>';
      return;
    }
    paintKpi();
    $$('#estGTabs button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.g === grp ? 'true' : 'false');
    });
    var brands = brandsOf(grp);
    if (brandId && !brands.some(function (b) { return b.id === brandId; })) brandId = '';
    var chips = ['<button data-brand="" aria-pressed="' + (brandId === '' ? 'true' : 'false') + '">전체 <em>' +
      brands.reduce(function (n, b) { return n + b.models; }, 0) + '</em></button>'];
    brands.forEach(function (b) {
      chips.push('<button data-brand="' + esc(b.id) + '" aria-pressed="' + (brandId === b.id ? 'true' : 'false') + '">' +
        esc(b.name) + ' <em>' + b.models + '</em></button>');
    });
    $('#estBrands').innerHTML = chips.join('');
    renderEstFav();      /* 검색어가 비어 있으면 목록 맨 위에 ⭐ 찜한 견적 */

    var q = String(estQ || '').trim().toLowerCase();
    var list = idx.models.filter(function (m) {
      if (m.group !== grp || (brandId && m.brand !== brandId)) return false;
      if (!q) return true;
      var hay = [m.name, m.brand_name, m.code, m.key, m.model_id, fuelTerms(m.fuels)].join(' ').toLowerCase();
      return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
    });
    $('#estListTitle').textContent = brandId
      ? (brands.filter(function (b) { return b.id === brandId; })[0] || {}).name + ' 시판 모델'
      : (grp === '국산' ? '국산차 시판 모델' : '수입차 시판 모델');
    $('#estListCount').textContent = list.length + '개';

    if (!list.length) {
      $('#estModels').innerHTML = '<div class="est-empty">' + (q ? '검색 결과가 없습니다. 모델명이나 차종 코드를 바꿔 보세요.' : '해당 브랜드의 견적 데이터가 없습니다.') + '</div>';
      paintCmpBar();
      return;
    }
    $('#estModels').innerHTML = list.map(function (m) {
      var img = m.image
        ? '<img src="' + esc(m.image) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">'
        : '<span class="ph">' + CAR_SVG + '<br>' + esc(m.brand_name || '') + '</span>';
      var badges = (m.config === 'bto' ? '<span class="emc-badge bto">자유 조합</span>' : '') + fuelBadges(m);
      var range = m.price_from
        ? (m.price_to && m.price_to > m.price_from
            ? man(m.price_from) + ' ~ ' + man(m.price_to) + '만원'
            : man(m.price_from) + '만원')
        : '견적 준비 중';
      var meta = [];
      if (m.trims) meta.push('트림 ' + m.trims);
      meta.push(m.options ? '옵션 ' + m.options : '옵션 비공개');
      var cd = shownCode(m);
      var on = inCmp(m.key);
      var onF = !!estFavOf(m.key);
      return '<div class="emcard' + (on ? ' in-cmp' : '') + (onF ? ' is-fav' : '') + '" data-key="' + esc(m.key) + '" role="button" tabindex="0">' +
        '<span class="emc-ph">' + (badges ? '<span class="emc-bds">' + badges + '</span>' : '') + img +
        '<button class="emc-fav" type="button" data-fav="' + esc(m.key) + '" aria-pressed="' + onF + '" aria-label="' + esc((m.name || '') + ' 찜하기')
          + '">' + (onF ? '★' : '☆') + '</button></span>' +
        '<span class="emc-body">' +
        '<span class="emc-mk">' + esc(m.brand_name || '') + '</span>' +
        '<b class="emc-nm">' + esc(m.name) + (cd ? '<span class="emc-cd">' + esc(cd) + '</span>' : '') + '</b>' +
        '<span class="emc-pr">' + range + '</span>' +
        '<span class="emc-foot"><span class="emc-meta">' + meta.join(' · ') + '</span>' +
        '<button class="emc-cmp" type="button" data-cmp="' + esc(m.key) + '" aria-pressed="' + on + '\">' + (on ? '✓ 담김' : '+ 비교') + '</button></span>' +
        '</span></div>';
    }).join('');
    paintCmpBar();
  }

  /* 모델 하나의 JSON — 캐시에 있으면 그대로, 없으면 받아서 돌려준다 */
  function loadModelData(key, ok, fail) {
    if (cache[key]) { ok(cache[key]); return; }
    fetch('data/estimator/models/' + encodeURIComponent(key) + '.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('model ' + r.status); return r.json(); })
      .then(function (j) { cache[key] = j; ok(j); })
      .catch(function () { if (fail) fail(); });
  }

  /* ── 모델 열기 ─────────────────────────────── */
  function openModel(key) {
    ensureIndex(function () {
      var entry = (idx.models || []).filter(function (m) { return m.key === key; })[0];
      if (!entry) { PPNavReplace('#estimate'); return; }
      $('#estList').hidden = true;
      $('#estModel').hidden = false;
      $('#estBar').hidden = true;
      if ($('#estCmpBar')) $('#estCmpBar').hidden = true;
      var fb = $('#estFavBtn'); if (fb) fb.hidden = false;
      var esb = $('#estShareBtn'); if (esb) esb.hidden = false;
      window.scrollTo({ top: 0, behavior: 'instant' });   /* 목록 아래에서 차를 눌러도 새 화면은 맨 위부터 */
      vTouched = false;
      showModelHead(entry);
      ensureVR(function () { if (cur && cur.key === key) updateViewer(); });
      var steps = $('#emSteps');
      if (cache[key]) {
        cur = cache[key]; sel = freshState(cur); applyFavState(cur); renderModel(); return;
      }
      steps.innerHTML = '<div class="est-skel" style="margin-top:12px"></div>' +
        '<div class="est-skel" style="margin-top:10px;height:90px"></div>';
      loadModelData(key, function (j) {
        var curHash = '';
        try { curHash = decodeURIComponent(location.hash); } catch (e) { curHash = location.hash; }
        if (curHash.indexOf('#estimate/' + key) !== 0) return;   /* 그새 다른 차로 이동 */
        cur = j; sel = freshState(cur); applyFavState(cur); renderModel();
      }, function () {
        steps.innerHTML = '<div class="est-empty">이 차의 견적 데이터를 불러오지 못했습니다.</div>';
      });
    });
  }

  function showModelHead(entry) {
    hideToast();
    $('#emBrand').textContent = entry.brand_name || '';
    $('#emName').textContent = entry.name;
    setCode(entry);
    var to = entry.price_to && entry.price_to > entry.price_from ? ' ~ ' + won(entry.price_to) + '원' : '원~';
    $('#emPriceFrom').textContent = entry.price_from ? won(entry.price_from) + '원' : '견적 준비 중';
    $('#emPriceTo').textContent = entry.price_from ? to : '';
    if (!heroViewer || !$('#emPhoto').contains(heroViewer.el)) {
      if (heroViewer) heroViewer.destroy();
      heroViewer = createViewer($('#emPhoto'), { onChange: onViewerChange });
    }
    heroViewer.showStatic(entry.image || '', (entry.brand_name || '') + ' ' + (entry.name || ''));
    var miniImg = $('#emMiniImg');
    if (miniImg) miniImg.setAttribute('src', entry.image || '');
    var miniNm = $('#emMiniNm');
    if (miniNm) miniNm.textContent = entry.name || '';
    $('#emNote').textContent = '';
    $('#emNote').hidden = true;
  }

  /* ── 선택 상태 ─────────────────────────────── */
  var AX = [['pt', '파워트레인'], ['dt', '구동 방식'], ['wh', '휠'], ['ps', '인승·패키지'], ['it', '내장 디자인']];
  var CONDMAP = { powertrains: 'pt', drivetrains: 'dt', wheels: 'wh', passengers: 'ps', interiors: 'it' };

  function condOk(conds, st) {
    if (!conds || !conds.length) return true;
    var objs = conds.filter(function (c) { return c && typeof c === 'object' && !Array.isArray(c); });
    if (!objs.length) return true;
    return objs.some(function (c) {
      return Object.keys(c).every(function (k) {
        var key = CONDMAP[k];
        if (!key) return true;            /* 화면에서 고르지 않는 축(내장 색상 코드 등)은 통과 */
        var want = c[k] || [];
        return want.indexOf(st[key]) >= 0;
      });
    });
  }

  /* 축 항목의 추가 금액 — 고른 파워트레인 등 조건에 따라 가격이 다른 항목(GV70 스포츠·그래파이트 패키지)은
     price_by[{cond, price}] 에서 지금 선택에 맞는 가격을 고른다. */
  function axisPrice(it) {
    if (!it) return 0;
    if (it.price_by && it.price_by.length) {
      for (var i = 0; i < it.price_by.length; i++) {
        var pb = it.price_by[i];
        if (pb && pb.cond && condOk([pb.cond], sel)) return num(pb.price);
      }
    }
    return num(it.price);
  }
  /* 카드를 누르면 큰 사진·설명 팝업이 열리는 항목인지 (사진·설명·바뀌는 구성·안내 중 하나라도 있으면) */
  function axisHasInfo(it) {
    return !!(it && (it.img || it.desc || (it.inc && it.inc.length) || it.note));
  }
  function freshState(mod) {
    var st = { trim: null, pt: null, dt: null, wh: null, ps: null, it: null, ext: null, int: null, opts: {} };
    if (mod.powertrains && mod.powertrains.length) st.pt = mod.powertrains[0].id;
    if (mod.trims && mod.trims.length) st.trim = mod.trims[0].id;
    if (mod.axes) {
      AX.forEach(function (p) {
        var arr = mod.axes[p[0]] || [];
        if (!arr.length) return;
        var first = arr.filter(function (it) { return condOk(it.cond, st); })[0] || arr[0];
        st[p[0]] = first.code;
      });
    }
    return st;
  }

  function axisItem(mod, key, code) {
    return ((mod.axes || {})[key] || []).filter(function (i) { return i.code === code; })[0];
  }
  function trimOf(mod, id) {
    return (mod.trims || []).filter(function (t) { return t.id === id; })[0];
  }
  function colorList(mod, kind) {
    var arr = ((mod.colors || {})[kind]) || [];
    if (mod.config === 'bto') return arr;
    return arr.filter(function (c) { return !c.trims || c.trims.indexOf(sel.trim) >= 0; });
  }
  function colorOf(mod, kind, id) {
    return colorList(mod, kind).filter(function (c) { return c.id === id; })[0];
  }
  function colorPrice(c) {
    if (!c) return 0;
    if (c.prices && sel.trim && c.prices[sel.trim] != null) return num(c.prices[sel.trim]);
    return num(c.price);
  }
  function optionsFor(mod) {
    var all = mod.options || [];
    if (mod.config === 'bto') return all.filter(function (o) { return condOk(o.cond, sel); });
    return all.filter(function (o) { return !o.trims || o.trims.indexOf(sel.trim) >= 0; });
  }
  function selectedOptions(mod) {
    var av = optionsFor(mod);
    return av.filter(function (o) { return sel.opts[o.id]; });
  }

  function totals(mod) {
    var base = 0;
    if (mod.config === 'bto') base = num(mod.base_price);
    else { var t = trimOf(mod, sel.trim); base = t ? num(t.price) : 0; }
    var ax = 0;
    if (mod.axes) {
      AX.forEach(function (p) {
        var it = axisItem(mod, p[0], sel[p[0]]);
        if (it) ax += axisPrice(it);
      });
    }
    var col = colorPrice(colorOf(mod, 'ext', sel.ext)) + colorPrice(colorOf(mod, 'int', sel.int));
    var opts = selectedOptions(mod).reduce(function (n, o) { return n + num(o.price); }, 0);
    return { base: base, ax: ax, color: col, opt: opts, total: base + ax + col + opts };
  }

  /* ── 찜한 견적: 현재 선택(트림·색상·옵션)을 한 묶음으로 ───── */
  function favAxisNames(mod) {
    var out = [];
    AX.forEach(function (p) {
      var it = axisItem(mod, p[0], sel[p[0]]);
      if (it) out.push(it.name);
    });
    return out.join(' · ');
  }
  function favSnapshot(mod) {
    var t = totals(mod);
    var isBto = mod.config === 'bto';
    var tr = isBto ? null : trimOf(mod, sel.trim);
    return {
      key: mod.key,
      name: mod.name || '',
      brand_name: mod.brand_name || '',
      code: shownCode(mod) || '',
      image: mod.image || '',
      trim: isBto ? null : (sel.trim || null),
      trim_name: isBto ? favAxisNames(mod) : (tr ? (tr.name || '') : ''),
      pt: sel.pt || null, dt: sel.dt || null, wh: sel.wh || null, ps: sel.ps || null, it: sel.it || null,
      ext: sel.ext || null, int: sel.int || null,
      opts: selectedOptions(mod).map(function (o) { return o.id; }),
      total: t.total,
      at: Date.now()
    };
  }
  function favSig(f) {
    return [f.trim || '', f.pt || '', f.dt || '', f.wh || '', f.ps || '', f.it || '',
      f.ext || '', f.int || '', (f.opts || []).join(','), String(num(f.total))].join('|');
  }
  function favSame(a, b) { return !!a && !!b && favSig(a) === favSig(b); }
  /* 저장해 둔 선택을 방금 불러온 모델에 되살린다(없어진 트림·색상·옵션은 건너뛴다) */
  function applyFavState(mod) {
    var f = estFavOf(mod.key);
    if (!f) return false;
    if (mod.config === 'bto') {
      AX.forEach(function (p) {
        var arr = (mod.axes || {})[p[0]] || [];
        if (!arr.length) return;
        var hit = f[p[0]]
          ? arr.filter(function (it) { return it.code === f[p[0]] && condOk(it.cond, sel); })[0]
          : null;
        if (hit) { sel[p[0]] = hit.code; return; }
        if (!arr.some(function (it) { return it.code === sel[p[0]] && condOk(it.cond, sel); })) {
          var first = arr.filter(function (it) { return condOk(it.cond, sel); })[0] || arr[0];
          sel[p[0]] = first ? first.code : null;
        }
      });
    } else if (mod.trims && mod.trims.length) {
      var tr = f.trim ? trimOf(mod, f.trim) : null;
      if (!tr && f.trim_name) tr = mod.trims.filter(function (t) { return t.name === f.trim_name; })[0];
      if (!tr && f.trim_name) tr = mod.trims.filter(function (t) { return String(t.name || '').indexOf(f.trim_name) >= 0; })[0];
      if (tr) {
        sel.trim = tr.id;
        if (tr.pt && (mod.powertrains || []).some(function (p) { return p.id === tr.pt; })) sel.pt = tr.pt;
      }
    }
    if (f.ext && colorList(mod, 'ext').some(function (c) { return c.id === f.ext; })) sel.ext = f.ext;
    if (f.int && colorList(mod, 'int').some(function (c) { return c.id === f.int; })) sel.int = f.int;
    prune();
    var avail = {};
    optionsFor(mod).forEach(function (o) { avail[o.id] = 1; });
    sel.opts = {};
    (f.opts || []).forEach(function (id) { if (avail[id]) sel.opts[id] = 1; });
    prune();
    if (sel.ext || sel.int) vTouched = true;
    return true;
  }

  /* ── 모델 화면 그리기 ───────────────────────── */
  function renderModel() {
    if (!cur) return;
    var y = window.scrollY;
    var mod = cur, tt = totals(mod);
    $('#emBrand').textContent = mod.brand_name || '';
    $('#emName').textContent = mod.name;
    setCode(mod);
    var lo = mod.config === 'bto' ? num(mod.base_price) : (trimOf(mod, sel.trim) || {}).price;
    $('#emPriceFrom').textContent = lo ? won(lo) + '원' : (mod.price_from ? won(mod.price_from) + '원' : '가격 미공개');
    var hi = mod.price_to && mod.price_to > lo ? ' ~ ' + won(mod.price_to) + '원' : '';
    $('#emPriceTo').textContent = hi;
    var noteEl = $('#emNote');
    var note = mod.price_note || '';
    if (note) { noteEl.textContent = note; noteEl.hidden = false; noteEl.className = 'em-note'; }
    else noteEl.hidden = true;

    var html = '';
    html += mod.config === 'bto' ? stepAxes(mod) : stepTrim(mod);
    html += stepColors(mod);
    html += stepOptions(mod);
    if (mod.notice && (mod.options || []).length) {
      html += '<p class="est-note" style="margin-top:10px">' + esc(mod.notice) + '</p>';
    }
    var src = mod.source_url ? '<p class="est-note" style="margin-top:10px">가격·사양 출처: ' +
      '<a href="' + esc(mod.source_url) + '" target="_blank" rel="noopener noreferrer nofollow">' +
      esc(mod.brand_name || '') + ' 공식 견적</a> · ' + esc(mod.price_note || '제조사 표시 차량가격') + '</p>' : '';
    $('#emSteps').innerHTML = html + src;

    renderSpecs(mod);
    updateBar();
    updateViewer();
    favSyncFlag = syncEstFav();      /* 찜한 차면 바뀐 선택으로 저장본도 갱신 */
    window.scrollTo(0, y);
  }

  function renderSpecs(mod) {
    var host = $('#emSpecHost');
    if (!host) return;
    host.innerHTML = '';
    if (mod.config === 'bto' || !mod.trims || !mod.trims.length) return;
    var t = trimOf(mod, sel.trim);
    if (!t || !t.specs || !t.specs.length) return;
    var rows = t.specs.map(function (g) {
      return '<div class="spg"><b>' + esc(g.g) + '</b><p>' + esc((g.items || []).join(', ')) + '</p></div>';
    }).join('');
    host.innerHTML = '<details class="specbox"><summary>' + esc(t.name) + ' 기본 사양 보기</summary>' + rows + '</details>';
  }

  /* 1단계 — 트림 */
  function stepTrim(mod) {
    if (!mod.trims || !mod.trims.length) {
      return '<div class="em-step"><div class="em-step-h"><span class="no">1</span><h3>파워트레인 · 트림</h3></div>' +
        '<div class="optmsg">' + esc(mod.notice || '제조사가 이 차의 트림·가격을 공개하지 않았습니다.') + '</div></div>';
    }
    var pts = mod.powertrains || [];
    var h = '<div class="em-step"><div class="em-step-h' + (sel.trim ? ' done' : '') + '">' +
      '<span class="no">1</span><h3>파워트레인 · 트림</h3>' +
      '<span class="cnt">' + mod.trims.length + '트림</span></div>';
    if (pts.length > 1) {
      h += '<div class="ptchips">' + pts.map(function (p) {
        var n = mod.trims.filter(function (t) { return t.pt === p.id; }).length;
        return '<button data-pt="' + esc(p.id) + '" aria-pressed="' + (sel.pt === p.id) + '">' +
          esc(p.name) + (n ? ' <b style="font-weight:800;opacity:.6">' + n + '</b>' : '') + '</button>';
      }).join('') + '</div>';
    } else if (pts.length === 1) {
      sel.pt = pts[0].id;
    }
    var list = mod.trims.filter(function (t) { return !pts.length || !t.pt || t.pt === sel.pt; });
    h += '<div class="trlist">' + list.map(function (t) {
      var chips = [];
      var nm = t.name || '';
      if (t.fuel && nm.indexOf(t.fuel) < 0) chips.push('<span class="chipx ' + (/전기/.test(t.fuel) ? 'ev' : 'fuel') + '">' + esc(t.fuel) + '</span>');
      if (t.engine && nm.indexOf(t.engine) < 0) chips.push('<span class="chipx">' + esc(t.engine) + '</span>');
      if (t.trans && nm.indexOf(t.trans) < 0) chips.push('<span class="chipx">' + esc(t.trans) + '</span>');
      if (t.drive && nm.indexOf(t.drive) < 0) chips.push('<span class="chipx">' + esc(t.drive) + '</span>');
      if (t.seats && typeof t.seats === 'number') chips.push('<span class="chipx">' + t.seats + '인승</span>');
      var disc = t.discount && t.discount.after
        ? '<small>구매조건부 ' + won(t.discount.after) + '</small>' : '';
      return '<button class="trcard" data-trim="' + esc(t.id) + '" aria-pressed="' + (sel.trim === t.id) + '">' +
        '<span class="rd"></span><span class="tx"><span class="nm">' + esc(t.name) + '</span>' +
        (chips.length ? '<span class="sub">' + chips.join('') + '</span>' : '') + '</span>' +
        '<span class="pr">' + won(t.price) + disc + '</span></button>';
    }).join('') + '</div>';
    h += '<div id="emSpecHost"></div>';
    h += '</div>';
    return h;
  }

  /* 1단계 — 제네시스 자유 조합(파워트레인·구동·사양) 축 */
  var AXIS_EMOJI = { pt: '⚙️', dt: '🛞', wh: '🔘', ps: '💺', it: '🎨' };
  function stepAxes(mod) {
    var anyInfo = false;
    AX.forEach(function (p) {
      ((mod.axes || {})[p[0]] || []).forEach(function (it) { if (axisHasInfo(it)) anyInfo = true; });
    });
    var h = '<div class="em-step"><div class="em-step-h done"><span class="no">1</span><h3>파워트레인 · 구동 · 사양 구성</h3>' +
      '<span class="cnt">자유 조합</span></div>';
    if (anyInfo) {
      h += '<p class="coltip">📷 <b>사진</b>·<b>설명</b> 표시가 있는 구성은 누르면 선택과 함께 큰 사진과 바뀌는 구성을 볼 수 있습니다. 이미 고른 구성도 다시 누르면 다시 열립니다.</p>';
    }
    AX.forEach(function (p) {
      var arr = (mod.axes || {})[p[0]] || [];
      if (!arr.length) return;
      var usable = arr.filter(function (it) { return condOk(it.cond, sel); });
      if (!usable.length) return;
      var label = ((mod.axes.labels || {})[p[0]]) || p[1];
      h += '<div class="axis"><div class="axis-h"><b>' + esc(label) + '</b><span>' + usable.length + '가지</span></div>' +
        '<div class="axis-grid">' + usable.map(function (it) {
          var hasImg = !!it.img;
          var hasDesc = !!(it.desc || (it.inc && it.inc.length) || it.note);
          var hasInfo = hasImg || hasDesc;
          var ph = hasImg
            ? '<span class="ph"><img src="' + esc(it.img) + '" alt="' + esc(it.name) + '" loading="lazy" referrerpolicy="no-referrer"></span>'
            : '<span class="ph">' + (AXIS_EMOJI[p[0]] || '⚙️') + '</span>';
          var pr = axisPrice(it);
          var tag = hasImg ? '<span class="coltag">사진</span> ' : (hasDesc ? '<span class="coltag inf">설명</span> ' : '');
          var cls = 'axcard' + (hasImg ? ' has-photo' : '') + (hasInfo ? ' has-pop' : '') +
            (p[0] === 'wh' ? ' is-wh' : '') + (p[0] === 'pt' ? ' is-pt' : '') +
            (p[0] === 'dt' ? ' is-dt' : '') + (p[0] === 'ps' ? ' is-ps' : '');
          return '<button class="' + cls + '" data-axis="' + esc(p[0]) + '" data-code="' + esc(it.code) + '" aria-pressed="' +
            (sel[p[0]] === it.code) + '"' + (hasInfo ? ' title="누르면 큰 ' + (hasImg ? '사진' : '설명') + '과 구성을 봅니다"' : '') + '>' +
            ph + (hasImg ? '<span class="axzoom" aria-hidden="true">⤢</span>' : '') +
            '<span class="tx"><span class="nm">' + tag + esc(it.name) + '</span>' +
            (pr ? '<span class="pp">+' + won(pr) + '원</span>' : '') + '</span></button>';
        }).join('') + '</div></div>';
    });
    h += '<p class="colmsg" style="margin-top:4px">제네시스는 트림 대신 파워트레인·구동·휠·인승을 조합해 가격을 계산합니다. 아래에서 옵션 패키지를 더하면 총액이 바로 바뀝니다.</p>';
    h += '</div>';
    return h;
  }

  /* 2단계 — 색상 */
  var PALETTE = [['화이트', '#f0f1f3'], ['블랙', '#16191e'], ['그레이', '#6b7280'], ['실버', '#c6ccd3'],
    ['레드', '#b3261e'], ['블루', '#1e4fa3'], ['네이비', '#1b2a52'], ['그린', '#2f6b4f'],
    ['브라운', '#6b4a34'], ['베이지', '#d8c8a8'], ['옐로', '#e0b32a'], ['오렌지', '#d9661f'],
    ['퍼플', '#5b3f8c'], ['코냑', '#a9713f'], ['카키', '#7b7a55'], ['카퍼', '#a9663b'], ['브론즈', '#8a6134'], ['버건디', '#6b1f2e'], ['와인', '#6b1f2e'], ['샌드', '#cbb68f'], ['그린', '#2f6b4f'], ['민트', '#8ec9b5']];
  function colorHex(c) {
    if (c.hex) return c.hex;
    var n = c.name || '';
    for (var i = 0; i < PALETTE.length; i++) { if (n.indexOf(PALETTE[i][0]) >= 0) return PALETTE[i][1]; }
    return '#dde3ea';
  }
  function colorCard(c, kind) {
    var sw;
    if (c.chip) sw = '<span class="colsw"><img src="' + esc(c.chip) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></span>';
    else sw = '<span class="colsw" style="background:' + colorHex(c) + '"></span>';
    var p = colorPrice(c);
    return '<button class="colcard' + (c.img ? ' has-photo' : '') + '" data-color="' + esc(kind) + '" data-id="' + esc(c.id) + '" aria-pressed="' +
      (sel[kind] === c.id) + '"' + (c.img ? ' title="색상 사진 크게 보기"' : '') + '>' + sw +
      '<span class="tx"><span class="nm">' + (c.img ? '<span class="coltag">사진</span> ' : '') + esc(c.name) + '</span>' +
      (p ? '<span class="pp">+' + won(p) + '원</span>' : '') + '</span></button>';
  }
  function stepColors(mod) {
    var ext = colorList(mod, 'ext'), it = colorList(mod, 'int');
    var h = '<div class="em-step"><div class="em-step-h' + (sel.ext || sel.int ? ' done' : '') + '">' +
      '<span class="no">2</span><h3>외장 · 내장 색상</h3>' +
      '<span class="cnt">' + (ext.length + it.length) + '색</span></div>';
    if (!ext.length && !it.length) {
      h += '<div class="colmsg">제조사가 이 차의 색상 정보를 견적 데이터로 공개하지 않아 색상 선택 없이 견적합니다.</div></div>';
      return h;
    }
    var photoN = ext.concat(it).filter(function (c) { return !!c.img; }).length;
    if (photoN) {
      h += '<p class="coltip">📷 <b>사진</b> 표시가 있는 색상은 누르면 실제 차량 사진을 크게 볼 수 있습니다. 이미 고른 색상도 다시 누르면 사진이 열립니다.</p>';
    }
    h += '<div class="colwrap">';
    if (ext.length) {
      h += '<div class="colgrp"><div class="ch"><b>외장 색상</b><em>' + ext.length + '색' +
        (mod.color_note ? ' · ' + esc(mod.color_note) : '') + '</em></div><div class="colgrid">' +
        ext.map(function (c) { return colorCard(c, 'ext'); }).join('') + '</div></div>';
    }
    if (it.length) {
      h += '<div class="colgrp"><div class="ch"><b>내장 색상</b><em>' + it.length + '색</em></div><div class="colgrid">' +
        it.map(function (c) { return colorCard(c, 'int'); }).join('') + '</div></div>';
    }
    h += '</div></div>';
    return h;
  }

  /* 3단계 — 옵션 */
  function groupOptions(list) {
    var map = {}, order = [];
    list.forEach(function (o) {
      var k = (o.group || '') + '|' + o.name;
      var g = map[k];
      if (!g) {
        g = { key: k, id: o.id, ids: [o.id], name: o.name, group: o.group,
              price: o.price, min: o.price, max: o.price, desc: o.desc, img: o.img,
              inc: o.inc, note: o.note, ex: o.ex, rq: o.rq };
        map[k] = g; order.push(g);
      } else {
        g.ids.push(o.id);
        g.min = Math.min(g.min, o.price);
        g.max = Math.max(g.max, o.price);
        if (o.price < g.price) { g.price = o.price; g.id = o.id; }
        if (!g.img && o.img) g.img = o.img;
        if (!g.desc && o.desc) g.desc = o.desc;
      }
    });
    return order;
  }

  function optionCard(o) {
    var ph = o.img ? '<span class="oc-ph"><img src="' + esc(o.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></span>'
      : '<span class="oc-ph">🧩</span>';
    var incN = (o.inc || []).length;
    var on = o.ids.some(function (id) { return sel.opts[id]; });
    var priceTxt = o.min === o.max ? '+' + won(o.price) + '원'
      : '+' + won(o.min) + '~' + won(o.max) + '원';
    return '<div class="optcard" role="button" tabindex="0" data-opt="' + esc(o.id) + '" data-ids="' + esc(o.ids.join(',')) + '" aria-pressed="' +
      (on ? 'true' : 'false') + '">' +
      '<span class="oc-chk">' + (on ? '✓' : '') + '</span>' + ph +
      '<span class="oc-body">' +
      (o.group ? '<span class="oc-gr">' + esc(o.group) + '</span>' : '') +
      '<b class="oc-nm">' + esc(o.name) + '</b>' +
      '<span class="oc-pr">' + priceTxt + '</span>' +
      (o.desc ? '<span class="oc-ds">' + esc(o.desc) + '</span>' : '') +
      (o.note ? '<span class="oc-inc">' + esc(o.note) + '</span>' : '') +
      (incN ? '<span class="oc-inc">구성 ' + incN + '가지</span>' : '') +
      '</span>' +
      '<button class="oc-more" data-info="' + esc(o.id) + '" aria-label="옵션 사진과 설명 보기">사진·설명</button>' +
      '</div>';
  }
  function stepOptions(mod) {
    var av = optionsFor(mod);
    var groups = groupOptions(av);
    var chosen = av.filter(function (o) { return sel.opts[o.id]; });
    var chosenGroups = groups.filter(function (g) {
      return g.ids.some(function (id) { return sel.opts[id]; });
    });
    var h = '<div class="em-step"><div class="em-step-h' + (chosenGroups.length ? ' done' : '') + '">' +
      '<span class="no">3</span><h3>선택 옵션</h3><span class="cnt">' +
      (groups.length ? groups.length + '개 · ' + chosenGroups.length + '개 선택' : '') + '</span></div>';
    if (!av.length) {
      if (mod.config === 'bto' && (mod.options || []).length) {
        h += '<div class="optmsg">지금 고른 구성(파워트레인·인승)에서는 선택할 수 있는 옵션이 없습니다. 위 구성를 바꾸면 옵션이 나타납니다.</div></div>';
        return h;
      }
      h += '<div class="optmsg">이 모델은 트림·기본사양 견적만 제공됩니다. ' +
        (mod.notice && mod.notice.indexOf('트림·기본사양') < 0 ? esc(mod.notice) : '제조사가 개별 옵션 가격을 공개하지 않습니다.') + '</div></div>';
      return h;
    }
    h += '<div class="optgrid">' + groups.map(optionCard).join('') + '</div>';
    h += '</div>';
    return h;
  }

  /* ── 하단 바 ───────────────────────────────── */
  function updateBar() {
    if (!cur) { $('#estBar').hidden = true; return; }
    var t = totals(cur);
    $('#estBar').hidden = false;
    $('#ebTotal').textContent = won(t.total) + '원';
    var parts = [];
    if (t.color) parts.push('색상 +' + won(t.color));
    if (t.opt) parts.push('옵션 +' + won(t.opt));
    if (t.ax) parts.push('구성 +' + won(t.ax));
    $('#ebBreak').textContent = '기본 ' + won(t.base) + (parts.length ? ' · ' + parts.join(' · ') : '');
  }

  /* ── 선택 동작 ─────────────────────────────── */
  /* 지금 견적(차량 가격)을 취등록세·자동차세·할부 계산기로 넘긴다 */
  function openTaxCalc() {
    if (!cur) return;
    var t = totals(cur);
    var tr = trimOf(cur, sel.trim) || {};
    var q = ['car=' + Math.round(t.total)];
    var fuel = tr.fuel || cur.fuel || guessFuel(cur, tr);
    if (fuel) q.push('fuel=' + encodeURIComponent(fuel));
    if (tr.name) q.push('t=' + encodeURIComponent(tr.name));
    q.push('name=' + encodeURIComponent((cur.brand_name || '') + ' ' + cur.name));
    track('estimate-tax');
    PPNavGo('#calc?' + q.join('&'));
  }
  /* 연료 정보가 비어 있는 모델(제네시스 전기차 등)은 이름으로 알아본다 — 계산기 전기차 감면용 */
  function guessFuel(mod, tr) {
    var s = ((tr && tr.name) || '') + ' ' + (mod.name || '') + ' ' + (mod.brand_name || '');
    if (/수소|넥쏘|FCEV/i.test(s)) return '수소';
    if (/전기|일렉트릭|Electrified|EV[0-9\s]|e-트론|아이오닉|타이칸|리릭|eq[acqrs]/i.test(s)) return '전기';
    if (/하이브리드|HEV|PHEV/i.test(s)) return '하이브리드';
    return '';
  }
  function prune() {
    var mod = cur;
    var ext = colorList(mod, 'ext'), it = colorList(mod, 'int');
    if (sel.ext && !ext.some(function (c) { return c.id === sel.ext; })) sel.ext = null;
    if (sel.int && !it.some(function (c) { return c.id === sel.int; })) sel.int = null;
    var ids = {};
    optionsFor(mod).forEach(function (o) { ids[o.id] = 1; });
    Object.keys(sel.opts).forEach(function (k) { if (!ids[k]) delete sel.opts[k]; });
  }

  function pickTrim(id) {
    sel.trim = id;
    vTouched = true;
    prune();
    renderModel();
    if (favSyncFlag) toast('★ 찜한 견적을 바꾼 트림으로 갱신했습니다.');
    track('est-trim');
  }
  function pickAxis(key, code) {
    sel[key] = code;
    vTouched = true;
    /* 조건이 걸린 다른 축이 사라지면 첫 항목으로 되돌린다 */
    AX.forEach(function (p) {
      if (p[0] === key) return;
      var arr = (cur.axes || {})[p[0]] || [];
      if (!arr.length) return;
      var ok = arr.some(function (it) { return it.code === sel[p[0]] && condOk(it.cond, sel); });
      if (!ok) {
        var first = arr.filter(function (it) { return condOk(it.cond, sel); })[0];
        sel[p[0]] = first ? first.code : null;
      }
    });
    prune();
    renderModel();
    /* 사진·설명이 있는 구성 카드는 고르면서 바로 큰 사진·설명 팝업을 띄운다. 이미 고른 카드도 다시 누르면 다시 열린다. */
    var pick = axisItem(cur, key, code);
    if (pick && axisHasInfo(pick)) openAxisPhoto(key, code);
    if (favSyncFlag) toast('★ 찜한 견적을 바꾼 구성으로 갱신했습니다.');
    track('est-axis');
  }
  function pickColor(kind, id) {
    var c = colorOf(cur, kind, id);
    vTouched = true;
    if (c && c.img) {
      /* 사진이 있는 색상: 고르고 바로 큰 사진 팝업을 띄운다. 이미 고른 색상도 다시 누르면 팝업이 열린다. */
      sel[kind] = id;
      renderModel();
      openColorPhoto(kind, id);
    } else {
      sel[kind] = (sel[kind] === id) ? null : id;
      renderModel();
    }
    if (favSyncFlag) toast('★ 찜한 견적을 바꾼 색상으로 갱신했습니다.');
    track('est-color');
  }
  function toggleOption(id) {
    var mod = cur;
    var o = optionsFor(mod).filter(function (x) { return x.id === id; })[0];
    if (!o) return;
    if (sel.opts[id]) { delete sel.opts[id]; renderModel(); return; }
    /* 같은 이름·분류로 갈라진 구성(제네시스 패키지 등)은 하나만 선택되게 */
    optionsFor(mod).forEach(function (x) {
      if (x.id !== id && x.name === o.name && (x.group || '') === (o.group || '')) delete sel.opts[x.id];
    });
    var drop = [];
    (o.ex || []).forEach(function (x) { if (sel.opts[x]) drop.push(x); });
    optionsFor(mod).forEach(function (x) {
      if (sel.opts[x.id] && (x.ex || []).indexOf(id) >= 0 && drop.indexOf(x.id) < 0) drop.push(x.id);
    });
    drop.forEach(function (x) { delete sel.opts[x]; });
    sel.opts[id] = 1;
    /* 이 옵션이 다른 옵션을 전제로 하면(requires) 그 옵션도 함께 켠다 */
    var need = [];
    (o.rq || []).forEach(function (rid) {
      if (sel.opts[rid]) return;
      var r = optionsFor(mod).filter(function (y) { return y.id === rid; })[0];
      if (r) { sel.opts[rid] = 1; need.push(r.name); }
    });
    if (need.length) {
      toast('‘' + o.name + '’을(를) 고르면 함께 선택되는 옵션: ' + need.join(', '));
    }
    if (drop.length) {
      var names = drop.map(function (x) {
        var t = optionsFor(mod).filter(function (y) { return y.id === x; })[0];
        return t ? t.name : x;
      });
      toast('‘' + o.name + '’와(과) 함께 고를 수 없는 ' + names.length + '개 옵션(' + names.slice(0, 2).join(', ') +
        (names.length > 2 ? ' 외' : '') + ')을 해제했습니다.');
    }
    renderModel();
    track('est-option');
  }

  /* ── 옵션 상세 모달 ────────────────────────── */
  function openOpt(id) {
    var mod = cur;
    var o = (mod.options || []).filter(function (x) { return x.id === id; })[0];
    if (!o) return;
    var host = $('#estOptBody');
    var hero = o.img
      ? '<div class="hero"><img src="' + esc(o.img) + '" alt="' + esc(o.name) + '" referrerpolicy="no-referrer"></div>'
      : '<div class="hero"><span class="ph">사진 없음 — 제조사가 이미지를 제공하지 않는 옵션입니다</span></div>';
    var inc = (o.inc || []).map(function (i) {
      return '<div class="row">' + (i.i ? '<img src="' + esc(i.i) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') +
        '<div><b>' + esc(i.t || '') + '</b>' + (i.d ? '<p>' + esc(i.d) + '</p>' : '') + '</div></div>';
    }).join('');
    var on = !!sel.opts[o.id];
    host.innerHTML = hero + '<div class="body">' +
      (o.group ? '<span class="k">' + esc(o.group) + '</span>' : '') +
      '<h3>' + esc(o.name) + '</h3>' +
      '<p class="pr">+' + won(o.price) + '원</p>' +
      (o.desc ? '<p class="ds">' + esc(o.desc) + '</p>' : '<p class="ds">제조사 설명문이 없는 옵션입니다. 이름과 가격, 적용 사양을 확인하세요.</p>') +
      (o.note ? '<p class="ds" style="color:#8a4b00">' + esc(o.note) + '</p>' : '') +
      (inc ? '<div class="inc">' + inc + '</div>' : '') +
      '<div class="act"><button class="' + (on ? 'on' : 'primary') + '" id="estOptPick">' +
      (on ? '선택 해제' : '이 옵션 선택 (+' + won(o.price) + '원)') + '</button></div>' +
      '</div>';
    $('#estOptPick').onclick = function () { toggleOption(o.id); closeModal('estOptModal'); };
    showModal('estOptModal');
    track('est-opt-modal');
  }

  /* ── 상세 차량 이미지 뷰어 ─────────────────────
     360° 드래그(프레임 지연 로딩) · 다각도 갤러리(앞 3/4·측면·뒤 3/4) · 단일 대표 컷.
     데이터: data/estimator/vr360.json — 제조사 공식 CDN URL을 직접 참조한다. */
  var vrData = null, vrState = 0, vrWait = [];
  function ensureVR(cb) {
    if (vrData) { if (cb) cb(vrData); return; }
    if (cb) vrWait.push(cb);
    if (vrState) return;
    vrState = 1;
    fetch('data/estimator/vr360.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('vr ' + r.status); return r.json(); })
      .then(function (j) {
        vrData = (j && j.models) || {};
        vrState = 2;
        var w = vrWait; vrWait = [];
        w.forEach(function (f) { try { f(vrData); } catch (e) {} });
      })
      .catch(function () {
        vrData = {}; vrState = 3;   /* 매핑이 없어도 단일 대표 컷으로 그대로 동작 */
        var w = vrWait; vrWait = [];
        w.forEach(function (f) { try { f(vrData); } catch (e) {} });
      });
  }
  function padNum(n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s; }
  function extColorId(mod, want) {
    var list = colorList(mod, 'ext');
    if (want && list.some(function (c) { return c.id === want; })) return want;
    return list.length ? list[0].id : null;
  }
  function extColorImg(mod, cid) {
    var c = colorOf(mod, 'ext', cid);
    if (c && c.img && !/_chip\.jpg(\?|$)/.test(c.img)) return c.img;
    return '';
  }
  /* 견적 트림 id(t1…) 대신 제조사 트림 코드(SALE CODE)를 뷰 매핑 키로 쓴다 */
  function trimCodeOf(mod, trimId) {
    if (!mod || !mod.trims || !trimId) return trimId || '';
    for (var i = 0; i < mod.trims.length; i++) {
      if (mod.trims[i].id === trimId) return mod.trims[i].code || trimId;
    }
    return trimId;
  }
  /* 현재 트림·색상에 맞는 뷰 설정을 고른다. 없으면 null(단일 대표 컷 폴백) */
  function resolveVR(mod, cfg, colorId, trimId) {
    if (!mod || !cfg) return null;
    if (cfg.mode === '360') {
      if (cfg.kind === 'seq') {
        var base = cfg.colors && cfg.colors[colorId];
        if (!base) return null;
        var prev = extColorImg(mod, colorId) || (base + padNum(1, cfg.pad) + (cfg.ext || '.png'));
        return { mode: '360', kind: 'seq', base: base, frames: cfg.frames, pad: cfg.pad, ext: cfg.ext || '.png',
                 colorId: colorId, preview: prev };
      }
      if (cfg.kind === 'kia') {
        var ent = (cfg.trims && trimId && cfg.trims[trimId] && cfg.trims[trimId][colorId]) || (cfg.colors && cfg.colors[colorId]);
        if (!ent) return null;
        var vrPath = ent[0] || '';
        var still = ent[1] ? (cfg.host + ent[1]) : '';
        if (!vrPath) return { mode: 'single', preview: still || extColorImg(mod, colorId) || (mod && mod.image) || '' };
        return { mode: '360', kind: 'kia', base: cfg.host + vrPath, colorId: colorId, frames: cfg.frames,
                 pad: cfg.pad, ext: cfg.ext || '.png', preview: still || extColorImg(mod, colorId) || '' };
      }
      if (cfg.kind === 'list') {
        var ent2 = (cfg.trims && trimId && cfg.trims[trimId] && cfg.trims[trimId][colorId]) || (cfg.colors && cfg.colors[colorId]);
        if (!ent2) return null;
        var vi = ent2[0];
        var still2 = ent2[1] || '';
        if (vi == null || vi < 0) return { mode: 'single', preview: still2 || extColorImg(mod, colorId) || (mod && mod.image) || '' };
        var v = cfg.variants[vi];
        return { mode: '360', kind: 'list', base: v.base, files: v.files, colorId: colorId, frames: v.files.length,
                 preview: still2 || extColorImg(mod, colorId) || '' };
      }
      return null;
    }
    if (cfg.mode === 'multi') {
      if (cfg.views && cfg.views.length && cfg.views[0].url) {
        return { mode: 'multi', base: '', views: cfg.views, colorId: colorId, preview: extColorImg(mod, colorId) || '' };
      }
      var b = (cfg.trims && trimId && cfg.trims[trimId] && cfg.trims[trimId][colorId]) || (cfg.colors && cfg.colors[colorId]);
      if (!b) return null;
      return { mode: 'multi', base: b, views: cfg.views || [], colorId: colorId, preview: extColorImg(mod, colorId) || '' };
    }
    return null;
  }

  function createViewer(host, opt) {
    opt = opt || {};
    var el = document.createElement('div');
    el.className = 'emv' + (opt.modal ? ' emv-modal' : '');
    el.setAttribute('data-mode', 'single');
    el.setAttribute('tabindex', '0');
    el.innerHTML =
      '<img class="emv-img" alt="" decoding="async" referrerpolicy="no-referrer">' +
      '<div class="emv-prog" aria-hidden="true"><i></i></div>' +
      '<button class="emv-badge" type="button" hidden></button>' +
      '<div class="emv-hint" hidden></div>' +
      '<div class="emv-chips" role="group" aria-label="사진 각도" hidden></div>' +
      '<button class="emv-nav prev" type="button" aria-label="이전 사진" hidden>‹</button>' +
      '<button class="emv-nav next" type="button" aria-label="다음 사진" hidden>›</button>';
    host.innerHTML = '';
    host.appendChild(el);
    var img = el.querySelector('.emv-img');
    var prog = el.querySelector('.emv-prog');
    var progBar = prog.querySelector('i');
    var badge = el.querySelector('.emv-badge');
    var hint = el.querySelector('.emv-hint');
    var chips = el.querySelector('.emv-chips');
    var prevBtn = el.querySelector('.emv-nav.prev');
    var nextBtn = el.querySelector('.emv-nav.next');

    var st = {
      mod: null, cfg: null, res: null, touched: false,
      baseKey: '', mode: 'single',
      active: false, loaded: 0, total: 0, frames: null, urls: null, idx: 0, token: 0, shown: false,
      mIdx: 0, mShown: false, hintDone: false,
      drag: null
    };
    function emit() { if (opt.onChange) { try { opt.onChange(st.mode, img.getAttribute('src') || '', st); } catch (e) {} } }
    function setSrc(src) {
      if (!src) return;
      if (img.getAttribute('src') !== src) img.setAttribute('src', src);
      emit();
    }
    function url360(res, i) {
      if (res.kind === 'seq') return res.base + padNum(i + 1, res.pad) + res.ext;
      if (res.kind === 'kia') return res.base + '/' + String(res.colorId).toLowerCase() + '_' + padNum(i + 1, res.pad) + res.ext;
      if (res.kind === 'list') return res.base + res.files[i];
      return '';
    }
    function paintChrome() {
      var m = st.mode, res = st.res;
      el.setAttribute('data-mode', m);
      var is360 = m === '360', isMulti = m === 'multi';
      badge.hidden = !is360;
      hint.hidden = !is360;
      chips.hidden = !isMulti;
      prevBtn.hidden = !isMulti;
      nextBtn.hidden = !isMulti;
      if (is360) {
        var loading = st.active && st.loaded < st.total;
        badge.textContent = st.active ? (loading ? '360° ' + st.loaded + '/' + st.total : '360°') : '360° 돌려보기';
        badge.classList.toggle('is-on', st.active);
        if (loading) { hint.textContent = '360° 불러오는 중… ' + st.loaded + '/' + st.total; hint.hidden = false; }
        else if (st.hintDone) hint.hidden = true;
        else hint.textContent = '↔ 좌우로 드래그하세요';
        prog.style.display = loading ? 'block' : 'none';
        progBar.style.width = st.total ? Math.round(st.loaded / st.total * 100) + '%' : '0%';
      } else {
        prog.style.display = 'none';
      }
      if (isMulti && res) {
        var vs = res.views || [];
        var sig = vs.map(function (v) { return v.label; }).join('|');
        if (chips.getAttribute('data-sig') !== sig) {
          chips.setAttribute('data-sig', sig);
          chips.innerHTML = vs.map(function (v, i) {
            return '<button type="button" data-mi="' + i + '">' + esc(v.label) + '</button>';
          }).join('');
        }
        Array.prototype.forEach.call(chips.querySelectorAll('button'), function (b) {
          b.setAttribute('aria-pressed', String(parseInt(b.getAttribute('data-mi'), 10) === st.mIdx));
        });
      }
    }
    function showIndex() {
      if (!st.frames) return;
      var n = st.total || 0; if (!n) return;
      for (var d = 0; d < n; d++) {
        var a = ((st.idx - d) % n + n) % n, b = (st.idx + d) % n;
        if (st.frames[a]) { st.shown = true; setSrc(st.frames[a].src); return; }
        if (st.frames[b]) { st.shown = true; setSrc(st.frames[b].src); return; }
      }
    }
    function loadFrames() {
      var res = st.res;
      if (!res || res.mode !== '360') return;
      var token = ++st.token;
      st.total = res.frames || 0;
      st.loaded = 0; st.frames = new Array(st.total); st.urls = [];
      for (var i = 0; i < st.total; i++) st.urls.push(url360(res, i));
      st.any = false;
      paintChrome();
      var CONC = 4, next = 0, inflight = 0, done = 0;
      function pump() {
        if (token !== st.token) return;
        while (inflight < CONC && next < st.total) {
          (function (ix) {
            inflight++;
            var im = new Image();
            im.referrerPolicy = 'no-referrer';
            im.onload = function () {
              if (token !== st.token) return;
              inflight--; done++; st.loaded = done; st.frames[ix] = im;
              if (!st.any || ix === st.idx) { st.any = true; showIndex(); }
              paintChrome();
              pump();
            };
            im.onerror = function () {
              if (token !== st.token) return;
              inflight--; done++; st.loaded = done; pump(); paintChrome();
            };
            im.src = st.urls[ix];
          })(next++);
        }
      }
      pump();
    }
    function start360() {
      var res = st.res;
      if (!res || res.mode !== '360') return;
      if (!st.active) { st.active = true; st.idx = 0; loadFrames(); }
      paintChrome();
    }
    function multiShow(i) {
      var res = st.res;
      if (!res || res.mode !== 'multi' || !res.views.length) return;
      var n = res.views.length;
      st.mIdx = ((i % n) + n) % n;
      st.mShown = true;
      var v = res.views[st.mIdx];
      setSrc(v.url || (res.base + '_' + v.suffix + '.png'));
      paintChrome();
      res.views.forEach(function (v, k) {
        if (k === st.mIdx) return;
        var im = new Image(); im.referrerPolicy = 'no-referrer';
        im.src = v.url || (res.base + '_' + v.suffix + '.png');
      });
    }
    function set(mod, cfg, sel, o) {
      o = o || {};
      st.mod = mod; st.cfg = cfg; st.touched = !!o.touched;
      var cid = extColorId(mod, sel && sel.ext);
      var res = resolveVR(mod, cfg, cid, trimCodeOf(mod, sel && sel.trim));
      var key = res ? [res.mode, res.kind || '', res.base || (res.views && res.views[0] && res.views[0].url) || '', res.colorId || ''].join('|') : '';
      var changed = key !== st.baseKey;
      st.res = res; st.baseKey = key;
      if (!res || res.mode === 'single') {
        st.mode = 'single'; st.active = false; st.token++; st.frames = null; st.total = 0; st.loaded = 0;
        st.idx = 0; st.mShown = false; st.hintDone = false;
        var pv = res && res.preview ? res.preview : '';
        if (!pv) pv = o.touched ? (extColorImg(mod, cid) || (mod && mod.image) || '') : ((mod && mod.image) || '');
        if (!pv) pv = (mod && mod.image) || '';
        setSrc(pv);
        paintChrome();
        return;
      }
      if (res.mode === '360') {
        st.mode = '360';
        if (changed) {
          st.token++;
          st.frames = null; st.total = 0; st.loaded = 0; st.idx = 0; st.hintDone = false; st.active = false;
        }
        if (o.auto) {
          if (!st.active) { st.active = true; loadFrames(); }
          else if (changed) loadFrames();
        } else if (!st.active) {
          var pv2 = o.touched ? (res.preview || extColorImg(mod, cid) || (mod && mod.image) || '') : ((mod && mod.image) || res.preview || '');
          setSrc(pv2);
        } else if (changed) {
          loadFrames();
        }
        paintChrome();
        return;
      }
      if (res.mode === 'multi') {
        st.mode = 'multi';
        if (changed) st.mIdx = 0;
        if (o.touched && res.views.length) {
          st.mShown = true;
          var v0 = res.views[st.mIdx];
          setSrc(v0.url || (res.base + '_' + v0.suffix + '.png'));
        } else {
          st.mShown = false;
          setSrc((mod && mod.image) || '');
        }
        paintChrome();
        return;
      }
    }
    function showStatic(src, alt) {
      st.mode = 'single'; st.cfg = null; st.res = null; st.baseKey = ''; st.active = false; st.token++;
      st.frames = null; st.total = 0; st.loaded = 0; st.mShown = false; st.hintDone = false;
      img.alt = alt || '';
      setSrc(src || '');
      paintChrome();
    }
    function destroy() { st.token++; host.innerHTML = ''; }

    /* 포인터 드래그: 360° 회전 · 다각도 좌우 스와이프 (세로 스크롤은 touch-action: pan-y로 양보) */
    el.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('button')) return;
      if (st.mode === 'single') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      st.drag = { x: e.clientX, y: e.clientY, idx: st.idx, mIdx: st.mIdx, id: e.pointerId, horiz: false };
    });
    el.addEventListener('pointermove', function (e) {
      var d = st.drag;
      if (!d || d.id !== e.pointerId) return;
      var dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.horiz) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (Math.abs(dy) > Math.abs(dx) * 1.15) { st.drag = null; return; }
        d.horiz = true;
        if (st.mode === '360') { if (!st.active) start360(); d.idx = st.idx; }
      }
      if (st.mode === '360') {
        var res = st.res; if (!res || !res.frames) return;
        var n = res.frames;
        var px = Math.max(4, Math.round(360 / n));
        st.idx = ((d.idx + Math.round(dx / px)) % n + n) % n;
        st.hintDone = true;
        showIndex();
        paintChrome();
      }
    });
    function endDrag(e) {
      var d = st.drag;
      if (!d || (e && d.id !== e.pointerId)) return;
      st.drag = null;
      if (st.mode === 'multi' && d.horiz && e) {
        var dx = e.clientX - d.x;
        if (Math.abs(dx) >= 36) multiShow(d.mIdx + (dx < 0 ? 1 : -1));
      }
    }
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', function () { st.drag = null; });
    el.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button');
      if (!b) return;
      if (b === badge) { start360(); return; }
      var mi = b.getAttribute('data-mi');
      if (mi != null) { multiShow(parseInt(mi, 10)); track('est-view-angle'); return; }
      if (b === prevBtn) { multiShow(st.mIdx - 1); track('est-view-angle'); return; }
      if (b === nextBtn) { multiShow(st.mIdx + 1); track('est-view-angle'); return; }
    });
    el.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      var dir = e.key === 'ArrowRight' ? 1 : -1;
      if (st.mode === '360') {
        if (!st.active) start360();
        var n = (st.res && st.res.frames) || 0; if (!n) return;
        st.idx = ((st.idx + dir) % n + n) % n; st.hintDone = true; showIndex(); paintChrome();
      } else if (st.mode === 'multi') multiShow(st.mIdx + dir);
    });

    return { el: el, set: set, showStatic: showStatic, destroy: destroy, state: function () { return st; } };
  }

  var vTouched = false;
  var heroViewer = null, modalViewer = null;
  var miniRaf = 0;

  function selLineText() {
    if (!cur) return '';
    var parts = [];
    if (cur.config === 'bto') {
      var pt = axisItem(cur, 'pt', sel.pt); if (pt) parts.push(pt.name);
      var wh = axisItem(cur, 'wh', sel.wh); if (wh) parts.push(wh.name);
    } else {
      var tr = trimOf(cur, sel.trim); if (tr) parts.push(tr.name);
    }
    var ex = colorOf(cur, 'ext', sel.ext); if (ex) parts.push(ex.name);
    return parts.join(' · ');
  }
  function updateSelLine() {
    var txt = selLineText();
    var el = $('#emSel');
    if (el) { el.textContent = txt; el.hidden = !txt; }
    var ms = $('#emMiniSel');
    if (ms) ms.textContent = txt;
  }
  function onViewerChange(mode, src) {
    var mimg = $('#emMiniImg');
    if (mimg && src && mimg.getAttribute('src') !== src) mimg.setAttribute('src', src);
    var tag = $('#emMiniTag');
    if (tag) {
      tag.hidden = mode === 'single';
      tag.textContent = mode === '360' ? '360°' : '다각도';
    }
  }
  /* 스크롤로 히어로가 화면 위로 지나가면 상단에 컴팩트 미니 뷰를 붙인다 */
  function updateMini() {
    var mini = $('#emMini'), modelEl = $('#estModel');
    if (!mini || !modelEl) return;
    var hero = modelEl.querySelector('.em-hero');
    var show = !!(cur && !modelEl.hidden && hero && hero.getBoundingClientRect().bottom <= 8);
    mini.hidden = !show;
    if (!show || !cur) return;
    var mk = $('#emMiniMk'), nm = $('#emMiniNm');
    if (mk) mk.textContent = cur.brand_name || '';
    if (nm) nm.textContent = cur.name || '';
    updateSelLine();
  }
  function updateViewer() {
    if (!cur) return;
    var host = $('#emPhoto');
    if (!host) return;
    if (!heroViewer || !host.contains(heroViewer.el)) {
      if (heroViewer) heroViewer.destroy();
      heroViewer = createViewer(host, { onChange: onViewerChange });
    }
    var cfg = (vrData && vrData[cur.key]) || null;
    heroViewer.set(cur, cfg, sel, { touched: vTouched });
    var im = $('#emMiniImg');
    if (im && !im.getAttribute('src') && cur.image) im.setAttribute('src', cur.image);
    updateSelLine();
    updateMini();
  }

  /* ── 색상 사진 팝업 ───────────────────────── */
  var COLOR_KIND = { ext: '외장 색상', int: '내장 색상' };
  function openColorPhoto(kind, id) {
    var mod = cur;
    if (!mod) return;
    var c = colorOf(mod, kind, id);
    if (!c || !c.img) return;
    var p = colorPrice(c);
    var label = COLOR_KIND[kind] || '색상';
    var veh = (mod.brand_name || '') + ' ' + mod.name;
    if (modalViewer) { modalViewer.destroy(); modalViewer = null; }
    var cfg = (vrData && vrData[mod.key]) || null;
    var vres = (kind === 'ext' && cfg) ? resolveVR(mod, cfg, id, trimCodeOf(mod, sel.trim)) : null;
    var useViewer = !!(vres && (vres.mode === '360' || vres.mode === 'multi'));
    $('#estColorBody').innerHTML =
      '<div class="colph" id="ecPhotoHost"></div>' +
      '<div class="body">' +
        '<span class="k">' + esc(label) + '</span>' +
        '<h3 id="ecTitle">' + esc(c.name) + '</h3>' +
        '<p class="est-veh">' + esc(mod.brand_name || '') + ' ' + esc(mod.name) +
          (shownCode(mod) ? ' <span class="em-cd">' + esc(shownCode(mod)) + '</span>' : '') + '</p>' +
        '<p class="pr">' + (p ? '+' + won(p) + '원' : '추가금 없음') + '</p>' +
        axisDescHtml(c.desc) +
        '<div class="act"><button class="primary" id="estColorClose" type="button">닫기</button></div>' +
        '</div>';
    var host = document.getElementById('ecPhotoHost');
    if (useViewer && host) {
      modalViewer = createViewer(host, { modal: true });
      modalViewer.set(mod, cfg, sel, { touched: true });
    } else if (host) {
      host.innerHTML = '<img src="' + esc(c.img) + '" alt="' + esc(veh + ' ' + label + ' ' + c.name) + '" referrerpolicy="no-referrer">';
    }
    var cb = $('#estColorClose');
    if (cb) cb.onclick = function () { closeModal('estColorModal'); };
    showModal('estColorModal');
    track('est-color-photo');
  }

  /* ── 자유 조합 축 사진·설명 팝업 ───────────────
     휠·파워트레인·구동·인승 패키지 카드를 누르면 열린다.
     큰 원본 사진(1024×576) · 축 라벨 · 항목명 · 차량명 · 추가 금액 · 설명 · 바뀌는 구성 · 안내문. */
  var AXIS_KIND = { pt: '파워트레인', dt: '구동 방식', wh: '휠', ps: '인승·패키지', it: '내장 디자인' };
  function axisDescHtml(desc) {
    if (!desc) return '';
    var out = '';
    String(desc).split(/\n+/).forEach(function (raw) {
      var ln = raw.replace(/^\s+|\s+$/g, '');
      if (!ln) return;
      if (/^※/.test(ln)) { out += '<p class="axsub">' + esc(ln) + '</p>'; return; }
      if (/^\[/.test(ln)) {
        var m = ln.match(/^\[([^\]]+)\]\s*(.*)$/);
        if (m) { out += '<p class="axline"><span class="axpill">' + esc(m[1]) + '</span>' + esc(m[2]) + '</p>'; return; }
      }
      if (ln.indexOf('·') >= 0) {
        var parts = ln.replace(/^·\s*/, '').split(/\s+·\s+/).map(function (s) { return s.replace(/^\s+|\s+$/g, ''); }).filter(Boolean);
        if (parts.length) {
          out += '<ul class="axul">' + parts.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
          return;
        }
      }
      out += '<p class="axline">' + esc(ln) + '</p>';
    });
    return out ? '<div class="ds axds">' + out + '</div>' : '';
  }
  function axisIncHtml(inc) {
    if (!inc || !inc.length) return '';
    return '<div class="inc axinc"><div class="axinc-h">바뀌는 구성</div>' + inc.map(function (x) {
      var t = '', d = '';
      if (typeof x === 'string') d = x;
      else { t = x.t || ''; d = x.d || ''; }
      return '<div class="row"><span class="axchk" aria-hidden="true">✓</span><div>' +
        (t ? '<b>' + esc(t) + '</b>' : '') + (d ? '<p>' + esc(d) + '</p>' : '') + '</div></div>';
    }).join('') + '</div>';
  }
  function openAxisPhoto(key, code) {
    var mod = cur;
    if (!mod) return;
    var it = axisItem(mod, key, code);
    if (!it || !axisHasInfo(it)) return;
    var body = $('#estColorBody');
    if (!body) return;
    var label = ((mod.axes && mod.axes.labels) || {})[key] || AXIS_KIND[key] || '구성';
    var pr = axisPrice(it);
    var veh = (mod.brand_name || '') + ' ' + mod.name;
    if (modalViewer) { modalViewer.destroy(); modalViewer = null; }
    body.innerHTML =
      (it.img
        ? '<div class="colph axph" id="ecPhotoHost"><img src="' + esc(it.img) + '" alt="' + esc(veh + ' ' + label + ' ' + it.name) + '" referrerpolicy="no-referrer"></div>'
        : '') +
      '<div class="body">' +
        '<span class="k">' + esc(label) + '</span>' +
        '<h3 id="ecTitle">' + esc(it.name) + '</h3>' +
        '<p class="est-veh">' + esc(mod.brand_name || '') + ' ' + esc(mod.name) +
          (shownCode(mod) ? ' <span class="em-cd">' + esc(shownCode(mod)) + '</span>' : '') + '</p>' +
        '<p class="pr">' + (pr ? '+' + won(pr) + '원' : '추가금 없음') + '</p>' +
        axisDescHtml(it.desc) +
        axisIncHtml(it.inc) +
        (it.note ? '<p class="ds axnote">' + esc(it.note) + '</p>' : '') +
        '<div class="act"><button class="primary" id="estColorClose" type="button">닫기</button></div>' +
      '</div>';
    var cb = $('#estColorClose');
    if (cb) cb.onclick = function () { closeModal('estColorModal'); };
    showModal('estColorModal');
    track('est-axis-photo');
  }


  /* ── 요약 모달 ─────────────────────────────── */
  function openSummary() {
    if (!cur) return;
    var mod = cur;
    var t = totals(mod);
    var rows = [];
    rows.push('<div class="row head"><span class="n">구성</span><span class="v">가격</span></div>');
    if (mod.config === 'bto') {
      rows.push('<div class="row"><span class="n">기본 차량 가격</span><span class="v">' + won(t.base) + '원</span></div>');
      AX.forEach(function (p) {
        var it = axisItem(mod, p[0], sel[p[0]]);
        if (!it || !axisPrice(it)) return;
        rows.push('<div class="row"><span class="n">' + esc(((mod.axes.labels || {})[p[0]]) || p[1]) + ' · ' + esc(it.name) +
          '</span><span class="v">+' + won(axisPrice(it)) + '원</span></div>');
      });
    } else {
      var tr = trimOf(mod, sel.trim);
      rows.push('<div class="row"><span class="n">트림 · ' + esc(tr ? tr.name : '-') + '</span><span class="v">' +
        won(t.base) + '원</span></div>');
      if (tr && tr.discount && tr.discount.after) {
        rows.push('<div class="row"><span class="n">구매조건부 할인가(참고)</span><span class="v">' + won(tr.discount.after) + '원</span></div>');
      }
    }
    var ex = colorOf(mod, 'ext', sel.ext), it = colorOf(mod, 'int', sel.int);
    if (ex) rows.push('<div class="row"><span class="n">외장 색상 · ' + esc(ex.name) + '</span><span class="v">' +
      (colorPrice(ex) ? '+' + won(colorPrice(ex)) + '원' : '0원') + '</span></div>');
    if (it) rows.push('<div class="row"><span class="n">내장 색상 · ' + esc(it.name) + '</span><span class="v">' +
      (colorPrice(it) ? '+' + won(colorPrice(it)) + '원' : '0원') + '</span></div>');
    selectedOptions(mod).forEach(function (o) {
      rows.push('<div class="row"><span class="n">옵션 · ' + esc(o.name) + '</span><span class="v">+' + won(o.price) + '원</span></div>');
    });
    if (!selectedOptions(mod).length && (mod.options || []).length) {
      rows.push('<div class="row"><span class="n">선택 옵션 없음</span><span class="v">0원</span></div>');
    }
    rows.push('<div class="row total"><span class="n">총 차량 가격</span><span class="v">' + won(t.total) + '원</span></div>');
    $('#estSumBody').innerHTML = '<div class="body" style="padding:16px">' +
      '<span class="k">' + esc(mod.brand_name || '') + '</span>' +
      '<h3>' + esc(mod.name) + '</h3>' +
      '<div class="sum">' + rows.join('') + '</div>' +
      '<p class="summsg">' + esc(mod.price_note || '제조사 표시 차량가격 기준') +
      ' · 탁송료·등록비·개인소모품(용품)은 별도입니다.</p>' +
      '<div class="act"><button id="estSumCopy" class="primary">견적 복사</button>' +
      '<button id="estSumClose">닫기</button></div></div>';
    $('#estSumCopy').onclick = copyQuote;
    $('#estSumClose').onclick = function () { closeModal('estSumModal'); };
    showModal('estSumModal');
  }

  function quoteText() {
    var mod = cur, t = totals(mod);
    var L = ['[파츠픽 신차 견적]', mod.brand_name + ' ' + mod.name];
    if (mod.config === 'bto') {
      AX.forEach(function (p) {
        var it = axisItem(mod, p[0], sel[p[0]]);
        if (it) L.push('- ' + (((mod.axes.labels || {})[p[0]]) || p[1]) + ': ' + it.name + (axisPrice(it) ? ' (+' + won(axisPrice(it)) + '원)' : ''));
      });
      L.push('- 기본 차량 가격: ' + won(t.base) + '원');
    } else {
      var tr = trimOf(mod, sel.trim);
      L.push('- 트림: ' + (tr ? tr.name : '-') + ' — ' + won(t.base) + '원');
    }
    var ex = colorOf(mod, 'ext', sel.ext), it2 = colorOf(mod, 'int', sel.int);
    if (ex) L.push('- 외장 색상: ' + ex.name + (colorPrice(ex) ? ' (+' + won(colorPrice(ex)) + '원)' : ''));
    if (it2) L.push('- 내장 색상: ' + it2.name + (colorPrice(it2) ? ' (+' + won(colorPrice(it2)) + '원)' : ''));
    var os = selectedOptions(mod);
    if (os.length) L.push('- 옵션: ' + os.map(function (o) { return o.name + ' (+' + won(o.price) + '원)'; }).join(', '));
    L.push('총 차량 가격: ' + won(t.total) + '원');
    L.push('* ' + (mod.price_note || '제조사 표시 차량가격 기준') + ', 탁송료·등록비 별도');
    L.push(SITE + '#estimate/' + mod.key);
    return L.join('\n');
  }

  function copyQuote() {
    var text = quoteText();
    var done = function () { toast('견적을 복사했습니다. 카톡·문자에 붙여 넣으세요.'); track('est-copy'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text, done); });
    } else legacyCopy(text, done);
  }
  function legacyCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy');
      document.body.removeChild(ta); done();
    } catch (e) { toast('복사가 막혔습니다. 견적 내역을 길게 눌러 복사해 주세요.'); }
  }

  function resetAll() {
    if (!cur) return;
    sel = freshState(cur);
    vTouched = false;
    renderModel();
    toast('선택을 처음 상태로 되돌렸습니다.');
  }

  /* ── 나란히 비교 모달 ─────────────────────── */
  function wonShort(n) {
    n = Math.round(n || 0);
    if (!n) return '-';
    var eok = Math.floor(n / 100000000);
    var man = Math.round((n % 100000000) / 10000);
    if (eok && man) return eok.toLocaleString('ko-KR') + '억 ' + man.toLocaleString('ko-KR') + '만원';
    if (eok) return eok.toLocaleString('ko-KR') + '억원';
    return Math.round(n / 10000).toLocaleString('ko-KR') + '만원';
  }
  function monthly60(price) {
    var months = 60, mr = 5.5 / 100 / 12;
    return price * mr * Math.pow(1 + mr, months) / (Math.pow(1 + mr, months) - 1);
  }
  /* ── 비교 모달: 트림 선택·제원·세금·할부 풀스펙 비교 ── */
  function cmpTrimList(mod) {
    if (!mod || !mod.trims || !mod.trims.length) return [];
    return mod.trims.filter(function (t) { return t && num(t.price) > 0; })
      .slice().sort(function (a, b) { return num(a.price) - num(b.price); });
  }
  function cmpDefaultTrim(mod) {
    var list = cmpTrimList(mod);
    return list.length ? list[0].id : null;
  }
  function cmpSelectedTrim(mod, trimId) {
    var list = cmpTrimList(mod);
    for (var i = 0; i < list.length; i++) if (list[i].id === trimId) return list[i];
    return list.length ? list[0] : null;
  }
  function numFromText(s) {
    if (s == null) return null;
    var m = String(s).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    return m ? parseFloat(m[0]) : null;
  }
  function unitFromText(s) {
    var m = String(s || '').match(/km\/(?:kWh|kg|L)|kWh|kg·m|마력|mm|cc|km|인승/);
    return m ? m[0] : '';
  }
  function cmpFuel(mod, tr, spec) {
    var f = tr && typeof tr.fuel === 'string' ? tr.fuel.trim() : '';
    if (!f && tr) {
      var n = String(tr.name || '');
      if (/플러그인\s*하이브리드|PHEV/i.test(n)) f = '플러그인 하이브리드';
      else if (/하이브리드|HEV/i.test(n)) f = '하이브리드';
      else if (/LPi|LPG/i.test(n)) f = 'LPG';
      else if (/디젤/i.test(n)) f = '디젤';
      else if (/수소/i.test(n)) f = '수소';
      else if (/전기|일렉트릭/.test(n)) f = '전기';
      else if (/가솔린/.test(n)) f = '가솔린';
    }
    return f || (spec && spec.fuel) || '-';
  }
  var CMP_NA = { html: '<b class="mute">-</b>', sig: 'na', num: null, unit: '', muted: true };
  function cmpSpecCell(val) {
    if (val == null || val === '' || val === '-') return CMP_NA;
    var n = numFromText(val);
    var u = unitFromText(val);
    return {
      html: '<b>' + esc(val) + '</b>',
      sig: (n == null ? String(val) : 'n' + n) + (u ? ':' + u : ''),
      num: n, unit: u
    };
  }
  function cmpCountCell(n, unitTxt) {
    if (!n) return { html: '<b class="mute">비공개</b>', sig: 'na', num: null, unit: '', muted: true };
    return { html: '<b>' + n.toLocaleString('ko-KR') + unitTxt + '</b>', sig: 'n' + n, num: n, unit: '' };
  }
  var CMP_SECTIONS = [
    { t: '💰 비용', rows: [
      { id: 'price', label: '선택 트림 가격', hint: '부가세 포함', dir: 'low', best: '최저가' },
      { id: 'acq', label: '예상 취득세', hint: '7% 참고', dir: 'low', best: '최저' },
      { id: 'vtax', label: '연간 자동차세', hint: '참고', dir: 'low', best: '최저' },
      { id: 'monthly', label: '60개월 할부', hint: '월 납입', dir: 'low', best: '최저' }
    ] },
    { t: '⚙️ 파워트레인·성능', rows: [
      { id: 'segment', label: '차급' },
      { id: 'fuel', label: '연료' },
      { id: 'cc', label: '배기량' },
      { id: 'power', label: '최고출력', dir: 'high', best: '최고' },
      { id: 'torque', label: '최대토크', dir: 'high', best: '최대' },
      { id: 'efficiency', label: '복합연비·전비', dir: 'high', best: '최고' },
      { id: 'drive', label: '구동방식' },
      { id: 'trans', label: '변속기' },
      { id: 'battery', label: '배터리 용량', cond: function (ss) { return ss.some(function (s) { return s && s.battery; }); } },
      { id: 'range', label: '1회 주행거리', dir: 'high', best: '최장', cond: function (ss) { return ss.some(function (s) { return s && s.range; }); } }
    ] },
    { t: '📐 차체 크기·실내', rows: [
      { id: 'length', label: '전장', dir: 'high', best: '최장' },
      { id: 'width', label: '전폭' },
      { id: 'height', label: '전고' },
      { id: 'wheelbase', label: '축거', dir: 'high', best: '최장' },
      { id: 'seats', label: '승차정원', dir: 'high', best: '최다' },
      { id: 'extcolors', label: '외장 색상', dir: 'high', best: '최다' },
      { id: 'intcolors', label: '내장 색상', dir: 'high', best: '최다' },
      { id: 'options', label: '선택 옵션', dir: 'high', best: '최다' }
    ] }
  ];
  function computeCmpColumn(entry, mod, spec, trimId) {
    spec = spec || {};
    var tr = cmpSelectedTrim(mod, trimId);
    var isBto = mod.config === 'bto' || !(mod.trims && mod.trims.length);
    var pf = num(entry.price_from || mod.price_from || mod.base_price);
    var price = tr ? num(tr.price) : pf;
    var fuel = cmpFuel(mod, tr, spec);
    var ccTxt = spec.cc || '-';
    var ccN = (ccTxt && ccTxt !== '-') ? numFromText(ccTxt) : null;
    var out = {};

    /* 비용 */
    var priceSub = tr ? tr.name : (isBto ? '자유 조합 시작가' : '');
    var openRange = isBto && num(entry.price_to || mod.price_to) > price;
    out.price = price ? {
      html: '<b>' + won(price) + '원' + (openRange ? '~' : '') + '</b>' +
        (priceSub ? '<span>' + esc(priceSub) + '</span>' : ''),
      sig: 'n' + price, num: price, unit: '원'
    } : { html: '<b class="mute">견적 준비 중</b>', sig: 'na', num: null, unit: '', muted: true };
    if (price) {
      var rawTax = (price / 1.1) * 0.07;
      var cut = 0, taxNote = '차량가÷1.1 × 7%';
      if (/전기/.test(fuel)) { cut = Math.min(rawTax, 1400000); taxNote = '7% · 전기차 감면 최대 140만원 반영'; }
      else if (/수소/.test(fuel)) { cut = Math.min(rawTax, 1400000); taxNote = '7% · 수소차 감면 최대 140만원 반영'; }
      else if (/하이브리드/.test(fuel)) { taxNote = '7% · 하이브리드 감면 종료'; }
      var pay = Math.round(Math.max(0, rawTax - cut));
      out.acq = { html: '<b>약 ' + won(pay) + '원</b><span>' + esc(taxNote) + '</span>', sig: 'n' + pay, num: pay, unit: '원' };
      var mon = Math.round(monthly60(price));
      out.monthly = { html: '<b>월 ' + won(mon) + '원</b><span>선수금 0 · 연 5.5% · 원리금균등</span>', sig: 'n' + mon, num: mon, unit: '원' };
    } else {
      out.acq = CMP_NA;
      out.monthly = CMP_NA;
    }
    if (/전기|수소/.test(fuel)) {
      out.vtax = { html: '<b>' + won(130000) + '원</b><span>전기·수소 정액 10만 + 지방교육세 30%</span>', sig: 'n130000', num: 130000, unit: '원' };
    } else if (ccN) {
      var rate = ccN <= 1000 ? 80 : (ccN <= 1600 ? 140 : 200);
      var vt = Math.round(ccN * rate * 1.3);
      out.vtax = { html: '<b>' + won(vt) + '원</b><span>' + esc(ccTxt.replace(/cc$/i, '') + 'cc×' + rate + '원 + 교육세 30%') + '</span>', sig: 'n' + vt, num: vt, unit: '원' };
    } else out.vtax = CMP_NA;

    /* 파워트레인·성능 */
    out.segment = (spec.segment && spec.segment !== '-') ? { html: '<b>' + esc(spec.segment) + '</b>', sig: 't' + spec.segment } : CMP_NA;
    out.fuel = { html: '<b>' + esc(fuel) + '</b>', sig: 't' + fuel };
    out.cc = ccN ? { html: '<b>' + esc(ccTxt) + '</b>', sig: 'n' + ccN, num: ccN, unit: 'cc' }
      : { html: '<b class="mute">해당 없음</b>', sig: 'na', num: null, unit: '', muted: true };
    out.power = cmpSpecCell(spec.power);
    out.torque = cmpSpecCell(spec.torque);
    out.efficiency = cmpSpecCell(spec.efficiency);
    out.drive = (spec.drive && spec.drive !== '-') ? { html: '<b>' + esc(spec.drive) + '</b>', sig: 't' + spec.drive } : CMP_NA;
    out.trans = (spec.trans && spec.trans !== '-') ? { html: '<b>' + esc(spec.trans) + '</b>', sig: 't' + spec.trans } : CMP_NA;
    out.battery = spec.battery ? cmpSpecCell(spec.battery) : { html: '<b class="mute">해당 없음</b>', sig: 'na', num: null, unit: '', muted: true };
    out.range = spec.range ? cmpSpecCell(spec.range) : { html: '<b class="mute">해당 없음</b>', sig: 'na', num: null, unit: '', muted: true };

    /* 차체 크기·실내 */
    ['length', 'width', 'height', 'wheelbase'].forEach(function (k) {
      var v = spec[k];
      if (v == null || v === '' || v === '-') { out[k] = CMP_NA; return; }
      var n = numFromText(v);
      out[k] = { html: '<b>' + esc(String(v) + 'mm') + '</b>', sig: 'n' + n, num: n, unit: 'mm' };
    });
    var seatN = null;
    if (tr && tr.seats != null && (typeof tr.seats === 'number' || /^\d+$/.test(String(tr.seats)))) seatN = Number(tr.seats);
    if (seatN) {
      out.seats = { html: '<b>' + seatN + '인승</b>', sig: 'n' + seatN, num: seatN, unit: '인승' };
    } else if (spec.seats && spec.seats !== '-') {
      var sm = String(spec.seats).match(/\d+/g) || [];
      var sn = sm.length ? Math.max.apply(null, sm.map(Number)) : null;
      out.seats = { html: '<b>' + esc(spec.seats) + '</b>', sig: sn != null ? 'n' + sn : 't' + spec.seats, num: sn, unit: '인승' };
    } else out.seats = CMP_NA;
    out.extcolors = cmpCountCell(((mod.colors || {}).ext || []).length, '가지');
    out.intcolors = cmpCountCell(((mod.colors || {}).int || []).length, '가지');
    out.options = cmpCountCell((mod.options || []).length, '개');
    return out;
  }

  var cmpState = null;
  function updateCompareValues() {
    if (!cmpState) return;
    var st = cmpState;
    var grid = document.querySelector('#estCmpBody .cmp-grid');
    if (!grid) return;
    var cols = st.mods.map(function (mod, i) {
      return computeCmpColumn(st.entries[i] || mod, mod, st.specs[mod.key] || {}, st.sel[i]);
    });
    st.rowsFlat.forEach(function (row) {
      var vals = cols.map(function (c) { return c[row.id] || CMP_NA; });
      var sigs = vals.map(function (v) { return v.sig == null ? 'na' : v.sig; });
      var diff = false;
      for (var i = 1; i < sigs.length; i++) { if (sigs[i] !== sigs[0]) { diff = true; break; } }
      var best = {};
      if (diff && row.dir) {
        var units = vals.map(function (v) { return v.unit || ''; });
        var sameUnit = true;
        for (var u = 1; u < units.length; u++) if (units[u] !== units[0]) { sameUnit = false; break; }
        if (sameUnit) {
          var nums = vals.map(function (v) { return (v.num == null || isNaN(v.num)) ? null : v.num; });
          var valid = nums.filter(function (n) { return n != null; });
          if (valid.length >= 2) {
            var edge = row.dir === 'low' ? Math.min.apply(null, valid) : Math.max.apply(null, valid);
            var edgeCount = valid.filter(function (n) { return n === edge; }).length;
            if (edgeCount < valid.length) {
              for (var j = 0; j < nums.length; j++) if (nums[j] === edge) best[j] = true;
            }
          }
        }
      }
      var lab = grid.querySelector('.cmp-lab[data-lab="' + row.id + '"]');
      if (lab) {
        var tag = lab.querySelector('.cmp-difftag');
        if (tag) tag.hidden = !diff;
        lab.classList.toggle('is-diff', diff);
      }
      for (var k = 0; k < st.mods.length; k++) {
        var cell = grid.querySelector('.cmp-v[data-row="' + row.id + '"][data-col="' + k + '"]');
        if (!cell) continue;
        var v = vals[k] || CMP_NA;
        cell.innerHTML = (v.html || '') + (best[k] ? '<i class="cmp-besttag">▲ ' + esc(row.best || '유리') + '</i>' : '');
        cell.classList.toggle('is-best', !!best[k]);
        cell.setAttribute('data-sig', v.sig || '');
      }
    });
  }

  function renderCompare(entries, mods, specs) {
    specs = specs || {};
    var specsArr = mods.map(function (m) { return specs[m.key] || null; });
    var groups = [], rowsFlat = [];
    CMP_SECTIONS.forEach(function (sec) {
      var rr = sec.rows.filter(function (r) { return !r.cond || r.cond(specsArr); });
      if (!rr.length) return;
      groups.push({ t: sec.t, rows: rr });
      rr.forEach(function (r) { rowsFlat.push(r); });
    });
    cmpState = {
      entries: entries, mods: mods, specs: specs, rowsFlat: rowsFlat,
      sel: mods.map(function (mod) { return cmpDefaultTrim(mod); })
    };
    var n = mods.length, h = [];
    h.push('<div class="cmp-corner" aria-hidden="true"></div>');
    mods.forEach(function (mod, i) {
      var e = entries[i] || mod;
      var img = e.image || mod.image;
      var name = e.name || mod.name || '';
      var brand = e.brand_name || mod.brand_name || '';
      h.push('<div class="cmp-ph" data-col="' + i + '">' + (img
        ? '<img src="' + esc(img) + '" alt="' + esc(name) + '" loading="lazy" referrerpolicy="no-referrer">'
        : '<span class="cmp-noimg">' + esc(brand) + '</span>') + '</div>');
    });
    h.push('<div class="cmp-corner" aria-hidden="true"></div>');
    mods.forEach(function (mod, i) {
      var e = entries[i] || mod;
      var code = shownCode(mod) || shownCode(e);
      var name = e.name || mod.name || '';
      var brand = e.brand_name || mod.brand_name || '';
      h.push('<div class="cmp-head" data-col="' + i + '"><span class="cmp-mk">' + esc(brand) + '</span>' +
        '<b class="cmp-nm">' + esc(name) + '</b>' + (code ? '<span class="em-cd">' + esc(code) + '</span>' : '') + '</div>');
    });
    h.push('<div class="cmp-corner cmp-corner-lab" aria-hidden="true">트림</div>');
    mods.forEach(function (mod, i) {
      var e = entries[i] || mod;
      var name = e.name || mod.name || '';
      var list = cmpTrimList(mod);
      if (list.length) {
        var def = cmpState.sel[i];
        h.push('<div class="cmp-trimcell" data-col="' + i + '"><select class="cmp-trimsel" data-cmp-trim="' + i + '" aria-label="' + esc(name) + ' 트림 선택">' +
          list.map(function (t) {
            return '<option value="' + esc(t.id) + '"' + (t.id === def ? ' selected' : '') + '>' +
              esc(t.name) + ' · ' + wonShort(t.price) + '</option>';
          }).join('') + '</select></div>');
      } else {
        var ax = mod.axes || {};
        var ptName = (ax.pt && ax.pt[0] && ax.pt[0].name) ? ax.pt[0].name : '';
        h.push('<div class="cmp-trimcell" data-col="' + i + '"><div class="cmp-trimfixed"><b>자유 조합</b><span>' +
          esc((ptName ? ptName + ' ' : '') + '기본 구성 · 시작가 기준') + '</span></div></div>');
      }
    });
    groups.forEach(function (sec) {
      h.push('<div class="cmp-sec">' + esc(sec.t) + '</div>');
      sec.rows.forEach(function (row) {
        h.push('<div class="cmp-lab" data-lab="' + row.id + '"><span class="ck">' + esc(row.label) +
          (row.hint ? '<em>' + esc(row.hint) + '</em>' : '') + '</span><i class="cmp-difftag" hidden>다름</i></div>');
        for (var i = 0; i < mods.length; i++) {
          h.push('<div class="cmp-v" data-row="' + row.id + '" data-col="' + i + '"></div>');
        }
      });
    });
    h.push('<div class="cmp-corner" aria-hidden="true"></div>');
    mods.forEach(function (mod, i) {
      var e = entries[i] || mod;
      h.push('<button class="cmp-go" type="button" data-cmp-go="' + esc(e.key) + '">견적 상세 →</button>');
    });
    $('#estCmpBody').innerHTML = '<div class="body cmp-body">' +
      '<span class="k">나란히 비교</span>' +
      '<h3 id="cmpTitle">신차 견적 비교 <em>' + mods.length + '대</em></h3>' +
      '<p class="cmp-lead">트림을 바꾸면 가격·취득세·자동차세·할부가 바로 바뀝니다. 모델별 제원을 나란히 비교해 보세요.</p>' +
      '<p class="cmp-legend"><span class="lg lg-best">▲ 최저·최고</span> 비교 모델 중 더 유리한 값 <span class="lg lg-diff">다름</span> 값이 다른 항목</p>' +
      '<div class="cmp-grid" style="--cols:' + n + '">' + h.join('') + '</div>' +
      '<p class="summsg cmp-note">가격은 제조사 공식 견적의 차량 가격(부가세 포함) 기준입니다. 취득세는 부가세를 뺀 차량가의 7%에 전기·수소차 감면(최대 140만원, 2026-12-31 취득분까지)을 반영했고 하이브리드 감면은 2023년 말 종료되어 적용하지 않았습니다. 자동차세는 배기량 기준(전기·수소차 연 13만 원, 지방교육세 포함)으로 계산한 신차 기준 참고값이고, 할부는 선수금 없이 연 5.5%·60개월 원리금균등 가정입니다. 제원(배기량·출력·연비·크기·자동차세)은 각 모델의 대표(최저가) 트림 기준이라 선택한 트림에 따라 달라질 수 있습니다. 실제 세금은 관할 지자체·등록 상황에 따라 다릅니다.</p>' +
      '</div>';
    updateCompareValues();
  }
  function openCompare() {
    if (cmp.length < 2) { toast('2대 이상 담으면 나란히 비교할 수 있습니다.'); return; }
    hideToast();
    var items = cmp.map(function (k) { return { key: k, entry: cmpEntry(k) }; })
      .filter(function (x) { return !!x.entry; });
    if (items.length < 2) { toast('비교할 모델 정보를 찾지 못했습니다.'); return; }
    var entries = items.map(function (x) { return x.entry; });
    $('#estCmpBody').innerHTML = '<div class="body"><div class="est-skel" style="height:220px"></div></div>';
    showModal('estCmpModal');
    track('est-cmp-open');
    var waits = items.map(function (x) {
      var k = x.key;
      if (cache[k] && cache[k].key === k) return Promise.resolve(cache[k]);
      return fetch('data/estimator/models/' + encodeURIComponent(k) + '.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('model ' + r.status); return r.json(); })
        .then(function (j) { cache[k] = j; return j; });
    });
    var specWait = new Promise(function (res) { ensureSpecs(function (j) { res(j); }); });
    Promise.all([Promise.all(waits), specWait]).then(function (all) {
      var modal = document.getElementById('estCmpModal');
      if (modal && modal.hidden) return;
      renderCompare(entries, all[0], all[1] || {});
    }).catch(function () {
      $('#estCmpBody').innerHTML = '<div class="body"><div class="est-empty">비교할 모델 데이터를 불러오지 못했습니다.<br>잠시 뒤 다시 시도해 주세요.</div></div>';
    });
  }
  function goCompareDetail(key) {
    closeAllModals();
    track('est-cmp-detail');
    var h = '#estimate/' + key;
    if (window.PPNav) window.PPNav.replace(h); else location.hash = h;
  }

  /* ── 모달/토스트 ───────────────────────────── */
  /* 모달도 한 칸 기록을 남긴다 — 폰 뒤로가기하면 견적 화면은 그대로 두고 모달만 닫힌다 */
  function showModal(id) {
    var m = document.getElementById(id);
    if (!m) return;
    m.hidden = false;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('est-modal-open');
    if (window.PPNav) window.PPNav.overlay('estmodal');
  }
  function closeModal(id) {
    if (id === 'estColorModal' && modalViewer) { modalViewer.destroy(); modalViewer = null; }
    var m = document.getElementById(id);
    if (m) m.hidden = true;
    document.body.style.overflow = '';
    if (!$$('.est-modal').some(function (x) { return !x.hidden; })) document.body.classList.remove('est-modal-open');
    if (window.PPNav && window.PPNav.closeOverlay('estmodal')) return;
  }
  function closeAllModals() {
    if (modalViewer) { modalViewer.destroy(); modalViewer = null; }
    $$('.est-modal').forEach(function (m) { m.hidden = true; });
    document.body.style.overflow = '';
    document.body.classList.remove('est-modal-open');
  }
  window.EstOverlay = { closeQuiet: closeAllModals };
  var toastT = null;
  function hideToast() {
    var el = $('#estToast');
    if (el) el.classList.remove('on');
  }
  function toast(msg) {
    var el = $('#estToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.classList.remove('on'); }, 3200);
  }

  /* ── 화면 전환 ─────────────────────────────── */
  function showEstimate() {
    document.body.classList.add('est-open');
    $('#estimateSec').hidden = false;
    $('#listSec').hidden = true;
    $('#detailSec').hidden = true;
    if ($('#gongimSec')) $('#gongimSec').hidden = true;
  }
  function hideEstimate() {
    var sec = $('#estimateSec');
    if (!sec || sec.hidden) return;
    document.body.classList.remove('est-open');
    sec.hidden = true;
    $('#estBar').hidden = true;
    if ($('#estCmpBar')) $('#estCmpBar').hidden = true;
    /* 차종 상세·공임나라로 넘어간 경우 그 화면을 건드리지 않는다 */
    var others = !$('#detailSec').hidden || ($('#gongimSec') && !$('#gongimSec').hidden);
    if (!others) $('#listSec').hidden = false;
  }
  function showList() {
    hideToast();
    var mini = $('#emMini');
    if (mini) mini.hidden = true;
    var fb = $('#estFavBtn'); if (fb) fb.hidden = true;
    var esb = $('#estShareBtn'); if (esb) esb.hidden = true;
    $('#estList').hidden = false;
    $('#estModel').hidden = true;
    $('#estBar').hidden = true;
    cur = null;
    renderList();
    paintCmpBar();
  }

  function route(id) {
    id = String(id || '');
    if (id.indexOf('estimate') !== 0) return false;
    showEstimate();
    var parts = id.split('/');
    if (parts[1]) {
      var key = decodeURIComponent(parts[1]);
      if (!cur || cur.key !== key) openModel(key);
      else updateBar();          /* 계산기·도우미 갔다 돌아와도 하단 견적 바가 남아 있게 */
    } else {
      showList();
      window.scrollTo(0, 0);
    }
    return true;
  }

  /* ── 이벤트 ───────────────────────────────── */
  function bind() {
    var entry = $('#estBtn');
    if (entry) entry.addEventListener('click', function () {
      track('estimate-open');
      PPNavGo('#estimate');
    });
    var back = $('#estBack');
    if (back) back.addEventListener('click', function () { PPNavBack(); });
    var favBtn = $('#estFavBtn');
    if (favBtn) favBtn.addEventListener('click', function () { toggleEstFav(); });
    var shareBtn = $('#estShareBtn');
    if (shareBtn) shareBtn.addEventListener('click', function () {
      if (!cur) return;
      var url = location.origin + '/#estimate/' + encodeURIComponent(cur.key);
      var title = (cur.brand_name || '') + ' ' + (cur.name || '') + ' 신차 견적 — 파츠픽';
      if (window.PPShare) window.PPShare({ url: url, title: title, text: '트림·색상·옵션별 신차 가격 — 파츠픽' });
    });
    var favSec = $('#estFavSec');
    if (favSec) favSec.addEventListener('click', function (e) {
      var rm = e.target.closest('[data-rm]');
      if (rm) { e.stopPropagation(); estFavRemove(rm.dataset.rm); return; }
      var cb = e.target.closest('[data-cmp]');
      if (cb) { e.stopPropagation(); toggleCompare(cb.dataset.cmp); return; }
      var op = e.target.closest('[data-open]');
      if (op) { PPNavGo('#estimate/' + op.dataset.open); track('est-model'); }
    });
    /* 메인 홈 ⭐ 찜한 신차 견적 — 카드 열기 · ★ 해제(견적 탭과 같은 저장본을 즉시 갱신) */
    var favHome = $('#estFavHomeSec');
    if (favHome) favHome.addEventListener('click', function (e) {
      var rm = e.target.closest('[data-rm]');
      if (rm) { e.stopPropagation(); estFavRemove(rm.dataset.rm); return; }
      var op = e.target.closest('[data-open]');
      if (op) { PPNavGo('#estimate/' + op.dataset.open); track('est-model'); }
    });
    var tabs = $('#estGTabs');
    if (tabs) tabs.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-g]');
      if (!b) return;
      grp = b.dataset.g; brandId = '';
      renderList();
      track('est-group');
    });
    var estQEl = $('#estQ');
    if (estQEl) estQEl.addEventListener('input', function () {
      estQ = estQEl.value.trim();
      renderList();
    });
    var mini = $('#emMini');
    if (mini) {
      var toTop = function () { window.scrollTo({ top: 0, behavior: 'smooth' }); };
      mini.addEventListener('click', toTop);
      mini.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toTop(); }
      });
    }
    window.addEventListener('scroll', function () {
      if (miniRaf) return;
      miniRaf = window.requestAnimationFrame(function () { miniRaf = 0; updateMini(); });
    }, { passive: true });
    window.addEventListener('resize', function () { updateMini(); });
    var brands = $('#estBrands');
    if (brands) brands.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-brand]');
      if (!b) return;
      brandId = b.dataset.brand || '';
      renderList();
      track('est-brand');
    });
    var models = $('#estModels');
    if (models) models.addEventListener('click', function (e) {
      var fv = e.target.closest('[data-fav]');
      if (fv) { e.stopPropagation(); toggleEstFavFromList(fv.dataset.fav); return; }
      var cb = e.target.closest('[data-cmp]');
      if (cb) { e.stopPropagation(); toggleCompare(cb.dataset.cmp); return; }
      var c = e.target.closest('.emcard');
      if (!c) return;
      PPNavGo('#estimate/' + c.dataset.key);
      track('est-model');
    });
    if (models) models.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest('[data-cmp],[data-fav]')) return;
      var c = e.target.closest('.emcard');
      if (!c) return;
      e.preventDefault();
      PPNavGo('#estimate/' + c.dataset.key);
      track('est-model');
    });
    var cbar = $('#estCmpBar');
    if (cbar) cbar.addEventListener('click', function (e) {
      var rm = e.target.closest('[data-cmp-rm]');
      if (rm) { toggleCompare(rm.dataset.cmpRm); return; }
      if (e.target.closest('#estCmpOpen')) { openCompare(); return; }
      if (e.target.closest('#estCmpClear')) { clearCompare(); return; }
    });
    var cmpModal = $('#estCmpModal');
    if (cmpModal) {
      cmpModal.addEventListener('click', function (e) {
        var go = e.target.closest('[data-cmp-go]');
        if (go) goCompareDetail(go.dataset.cmpGo);
      });
      cmpModal.addEventListener('change', function (e) {
        var sl = e.target.closest('select[data-cmp-trim]');
        if (!sl || !cmpState) return;
        var ci = parseInt(sl.getAttribute('data-cmp-trim'), 10);
        if (isNaN(ci) || ci < 0 || ci >= cmpState.sel.length) return;
        cmpState.sel[ci] = sl.value;
        updateCompareValues();
        track('est-cmp-trim');
      });
    }
    var steps = $('#emSteps');
    if (steps) {
      steps.addEventListener('click', function (e) {
        var t = e.target.closest('[data-trim]');
        if (t) { pickTrim(t.dataset.trim); return; }
        var a = e.target.closest('[data-axis]');
        if (a) { pickAxis(a.dataset.axis, a.dataset.code); return; }
        var pt = e.target.closest('[data-pt]');
        if (pt) {
          sel.pt = pt.dataset.pt;
          vTouched = true;
          var list = (cur.trims || []).filter(function (x) { return !x.pt || x.pt === sel.pt; });
          if (list.length && !list.some(function (x) { return x.id === sel.trim; })) sel.trim = list[0].id;
          prune(); renderModel();
          if (favSyncFlag) toast('★ 찜한 견적을 바꾼 트림으로 갱신했습니다.');
          return;
        }
        var c = e.target.closest('[data-color]');
        if (c) { pickColor(c.dataset.color, c.dataset.id); return; }
        var info = e.target.closest('[data-info]');
        if (info) { e.stopPropagation(); openOpt(info.dataset.info); return; }
        var o = e.target.closest('[data-opt]');
        if (o) { toggleOption(o.dataset.opt); return; }
      });
      steps.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var o = e.target.closest('[data-opt]');
        if (o) { e.preventDefault(); toggleOption(o.dataset.opt); }
      });
    }
    $$('#estBar [data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.dataset.act;
        if (act === 'summary') openSummary();
        else if (act === 'copy') copyQuote();
        else if (act === 'reset') resetAll();
        else if (act === 'tax') openTaxCalc();
      });
    });
    document.addEventListener('click', function (e) {
      if (e.target.classList && e.target.classList.contains('est-bd') && e.target.closest('.est-modal')) {
        closeModal(e.target.closest('.est-modal').id);
      }
      var x = e.target.closest && e.target.closest('.est-modal .x');
      if (x) {
        var m = x.closest('.est-modal');
        if (m) closeModal(m.id);
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var open = $$('.est-modal').filter(function (m) { return !m.hidden; })[0];
      if (open) closeModal(open.id);
      else closeAllModals();
    });
    window.addEventListener('hashchange', function () {
      var h = location.hash.replace(/^#/, '');
      if (h.indexOf('estimate') !== 0) hideEstimate();
    });
  }

  /* 상세 화면(차종 도감)에서 '이 차 신차 견적내기' 버튼 */
  window.estLinkHook = function (m) {
    var wrap = document.getElementById('estLinkWrap');
    if (!wrap) return;
    var entry = null;
    if (idx && idx.models && m && m.id) {
      entry = idx.models.filter(function (x) { return x.model_id && x.model_id === m.id; })[0] || null;
    }
    if (!entry) { wrap.hidden = true; return; }
    wrap.hidden = false;
    var pr = document.getElementById('estLinkPrice');
    if (pr) pr.textContent = entry.price_from ? won(entry.price_from) + '원부터' : '';
    var btn = document.getElementById('estLinkBtn');
    if (btn) btn.onclick = function () {
      track('estimate-from-detail');
      PPNavGo('#estimate/' + entry.key);
    };
  };

  /* ── 시작 ─────────────────────────────────── */
  function init() {
    bind();
    renderEstFavHome();                /* 첫 화면에 찜해 둔 신차 견적이 있으면 바로 보여 준다 */
    var h = location.hash.replace(/^#/, '');
    if (h.indexOf('estimate') === 0) {
      ensureIndex(function () { route(h); });
    } else {
      /* 첫 화면을 그린 뒤 색인만 미리 받아 둔다(진입이 빨라진다) */
      var go = function () { ensureIndex(); };
      if (window.requestIdleCallback) setTimeout(function () { window.requestIdleCallback(go, { timeout: 4000 }); }, 1200);
      else setTimeout(go, 2500);
    }
    document.addEventListener('est-ready', function () {
      if (typeof window.__estDetailModel === 'function') window.__estDetailModel();
    });
  }

  window.Est = { route: route, open: function () { PPNavGo('#estimate'); }, hide: hideEstimate, refreshFav: renderEstFav, state: function () { return { idx: idx, cur: cur, sel: sel }; } };
  init();
})();
