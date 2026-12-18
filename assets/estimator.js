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

  function renderList() {
    if (!idx) {
      ensureIndex(renderList);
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

    var q = String(estQ || '').trim().toLowerCase();
    var list = idx.models.filter(function (m) {
      if (m.group !== grp || (brandId && m.brand !== brandId)) return false;
      if (!q) return true;
      var hay = [m.name, m.brand_name, m.code, m.key, m.model_id].join(' ').toLowerCase();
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
      var badge = m.config === 'bto' ? '<span class="emc-badge bto">자유 조합</span>' : '';
      var range = m.price_from
        ? (m.price_to && m.price_to > m.price_from
            ? won(m.price_from) + ' ~ ' + won(m.price_to) + '원'
            : won(m.price_from) + '원~')
        : '견적 준비 중';
      var meta = [];
      if (m.trims) meta.push('트림 ' + m.trims);
      meta.push(m.options ? '옵션 ' + m.options : '옵션 비공개');
      var cd = shownCode(m);
      var on = inCmp(m.key);
      return '<div class="emcard' + (on ? ' in-cmp' : '') + '" data-key="' + esc(m.key) + '" role="button" tabindex="0">' +
        '<span class="emc-ph">' + badge + img + '</span>' +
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

  /* ── 모델 열기 ─────────────────────────────── */
  function openModel(key) {
    ensureIndex(function () {
      var entry = (idx.models || []).filter(function (m) { return m.key === key; })[0];
      if (!entry) { PPNavReplace('#estimate'); return; }
      $('#estList').hidden = true;
      $('#estModel').hidden = false;
      $('#estBar').hidden = true;
      if ($('#estCmpBar')) $('#estCmpBar').hidden = true;
      window.scrollTo({ top: 0, behavior: 'instant' });   /* 목록 아래에서 차를 눌러도 새 화면은 맨 위부터 */
      showModelHead(entry);
      var steps = $('#emSteps');
      if (cache[key]) {
        cur = cache[key]; sel = freshState(cur); renderModel(); return;
      }
      steps.innerHTML = '<div class="est-skel" style="margin-top:12px"></div>' +
        '<div class="est-skel" style="margin-top:10px;height:90px"></div>';
      fetch('data/estimator/models/' + encodeURIComponent(key) + '.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('model ' + r.status); return r.json(); })
        .then(function (j) {
          cache[key] = j;
          var curHash = '';
          try { curHash = decodeURIComponent(location.hash); } catch (e) { curHash = location.hash; }
          if (curHash.indexOf('#estimate/' + key) !== 0) return;   /* 그새 다른 차로 이동 */
          cur = j; sel = freshState(cur); renderModel();
        })
        .catch(function () {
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
    $('#emPhoto').innerHTML = entry.image
      ? '<img src="' + esc(entry.image) + '" alt="' + esc(entry.name) + '" referrerpolicy="no-referrer">'
      : '<span class="em-ph">' + esc(entry.brand_name || '') + ' ' + esc(entry.name) + '</span>';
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
        if (it) ax += num(it.price);
      });
    }
    var col = colorPrice(colorOf(mod, 'ext', sel.ext)) + colorPrice(colorOf(mod, 'int', sel.int));
    var opts = selectedOptions(mod).reduce(function (n, o) { return n + num(o.price); }, 0);
    return { base: base, ax: ax, color: col, opt: opts, total: base + ax + col + opts };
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
  function stepAxes(mod) {
    var h = '<div class="em-step"><div class="em-step-h done"><span class="no">1</span><h3>파워트레인 · 구동 · 사양 구성</h3>' +
      '<span class="cnt">자유 조합</span></div>';
    AX.forEach(function (p) {
      var arr = (mod.axes || {})[p[0]] || [];
      if (!arr.length) return;
      var usable = arr.filter(function (it) { return condOk(it.cond, sel); });
      if (!usable.length) return;
      var label = ((mod.axes.labels || {})[p[0]]) || p[1];
      h += '<div class="axis"><div class="axis-h"><b>' + esc(label) + '</b><span>' + usable.length + '가지</span></div>' +
        '<div class="axis-grid">' + usable.map(function (it) {
          var ph = it.img ? '<span class="ph"><img src="' + esc(it.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></span>'
            : '<span class="ph">' + (p[0] === 'dt' ? '🛞' : p[0] === 'ps' ? '💺' : '⚙️') + '</span>';
          return '<button class="axcard" data-axis="' + esc(p[0]) + '" data-code="' + esc(it.code) + '" aria-pressed="' +
            (sel[p[0]] === it.code) + '">' + ph + '<span class="tx"><span class="nm">' + esc(it.name) + '</span>' +
            (num(it.price) ? '<span class="pp">+' + won(it.price) + '원</span>' : '') + '</span></button>';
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
    prune();
    renderModel();
    track('est-trim');
  }
  function pickAxis(key, code) {
    sel[key] = code;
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
    track('est-axis');
  }
  function pickColor(kind, id) {
    var c = colorOf(cur, kind, id);
    if (c && c.img) {
      /* 사진이 있는 색상: 고르고 바로 큰 사진 팝업을 띄운다. 이미 고른 색상도 다시 누르면 팝업이 열린다. */
      sel[kind] = id;
      renderModel();
      openColorPhoto(kind, id);
    } else {
      sel[kind] = (sel[kind] === id) ? null : id;
      renderModel();
    }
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
    $('#estColorBody').innerHTML =
      '<div class="colph"><img src="' + esc(c.img) + '" alt="' + esc(veh + ' ' + label + ' ' + c.name) + '" referrerpolicy="no-referrer"></div>' +
      '<div class="body">' +
        '<span class="k">' + esc(label) + '</span>' +
        '<h3 id="ecTitle">' + esc(c.name) + '</h3>' +
        '<p class="est-veh">' + esc(mod.brand_name || '') + ' ' + esc(mod.name) +
          (shownCode(mod) ? ' <span class="em-cd">' + esc(shownCode(mod)) + '</span>' : '') + '</p>' +
        '<p class="pr">' + (p ? '+' + won(p) + '원' : '추가금 없음') + '</p>' +
        '<div class="act"><button class="primary" id="estColorClose" type="button">닫기</button></div>' +
        '</div>';
    var cb = $('#estColorClose');
    if (cb) cb.onclick = function () { closeModal('estColorModal'); };
    showModal('estColorModal');
    track('est-color-photo');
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
        if (!it || !num(it.price)) return;
        rows.push('<div class="row"><span class="n">' + esc(((mod.axes.labels || {})[p[0]]) || p[1]) + ' · ' + esc(it.name) +
          '</span><span class="v">+' + won(it.price) + '원</span></div>');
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
        if (it) L.push('- ' + (((mod.axes.labels || {})[p[0]]) || p[1]) + ': ' + it.name + (num(it.price) ? ' (+' + won(it.price) + '원)' : ''));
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
  function trimInfo(mod) {
    var ts = (mod.trims || []).slice().sort(function (a, b) { return num(a.price) - num(b.price); });
    if (mod.config === 'bto' || !ts.length) {
      var ax = mod.axes || {}, parts = [];
      if ((ax.pt || []).length) parts.push('파워트레인 ' + ax.pt.length);
      if ((ax.dt || []).length) parts.push('구동 ' + ax.dt.length);
      if ((ax.wh || []).length) parts.push('휠 ' + ax.wh.length);
      if ((ax.ps || []).length) parts.push('인승 ' + ax.ps.length);
      return { count: '자유 조합', sub: parts.length ? [parts.join(' · ')] : ['기본가부터 구성'] };
    }
    var lo = ts[0], hi = ts[ts.length - 1];
    var sub = ts.length > 1 ? ['최저 ' + lo.name, '최고 ' + hi.name] : [lo.name];
    return { count: ts.length + '개', sub: sub };
  }
  function cmpRow(label, val) {
    return '<div class="cmp-r"><span class="ck">' + label + '</span><div class="cv">' + val + '</div></div>';
  }
  function renderCompare(entries, mods) {
    var cards = mods.map(function (mod, i) {
      var e = entries[i] || mod;
      var rf = num(e.price_from || mod.price_from), rt = num(e.price_to || mod.price_to);
      var priceTxt = rf ? (rt && rt > rf ? wonShort(rf) + ' ~ ' + wonShort(rt) : wonShort(rf) + '부터') : '견적 준비 중';
      var ti = trimInfo(mod);
      var optN = (mod.options || []).length;
      var extN = ((mod.colors || {}).ext || []).length;
      var intN = ((mod.colors || {}).int || []).length;
      var tax = rf ? (rf / 1.1) * 0.07 : 0;
      var mon = rf ? monthly60(rf) : 0;
      var img = e.image || mod.image;
      var code = shownCode(mod) || shownCode(e);
      var name = e.name || mod.name || '';
      var brand = e.brand_name || mod.brand_name || '';
      return '<div class="cmp-card" data-key="' + esc(e.key) + '">' +
        '<div class="cmp-ph">' + (img
          ? '<img src="' + esc(img) + '" alt="' + esc(name) + '" loading="lazy" referrerpolicy="no-referrer">'
          : '<span class="cmp-noimg">' + esc(brand) + '</span>') + '</div>' +
        '<div class="cmp-head"><span class="cmp-mk">' + esc(brand) + '</span>' +
          '<b class="cmp-nm">' + esc(name) + '</b>' + (code ? '<span class="em-cd">' + esc(code) + '</span>' : '') + '</div>' +
        '<div class="cmp-rows">' +
          cmpRow('가격대', '<b>' + esc(priceTxt) + '</b>') +
          cmpRow('트림', '<b>' + esc(ti.count) + '</b>' + ti.sub.map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('')) +
          cmpRow('옵션', optN ? '<b>' + optN + '개</b>' : '<b class="mute">비공개</b>') +
          cmpRow('색상', (extN || intN) ? '<b>외장 ' + extN + ' · 내장 ' + intN + '</b>' : '<b class="mute">비공개</b>') +
          cmpRow('예상 취득세 <em>7% 참고</em>', tax ? '<b>약 ' + wonShort(tax) + '</b><span>차량가÷1.1 · 감면 전</span>' : '<b class="mute">-</b>') +
          cmpRow('60개월 할부', mon ? '<b>월 약 ' + wonShort(mon) + '</b><span>선수금 0 · 연 5.5% 가정</span>' : '<b class="mute">-</b>') +
        '</div>' +
        '<button class="cmp-go" type="button" data-cmp-go="' + esc(e.key) + '">견적 상세 →</button>' +
      '</div>';
    }).join('');
    $('#estCmpBody').innerHTML = '<div class="body cmp-body">' +
      '<span class="k">나란히 비교</span>' +
      '<h3 id="cmpTitle">신차 견적 비교 <em>' + mods.length + '대</em></h3>' +
      '<p class="cmp-lead">가격·트림·옵션·색상과 예상 비용을 한눈에 나란히 비교합니다.</p>' +
      '<div class="cmp-grid" style="--cols:' + mods.length + '">' + cards + '</div>' +
      '<p class="summsg cmp-note">가격은 제조사 공식 견적의 차량 가격 기준입니다. 취득세는 부가세를 뺀 차량가의 7%(전기·수소차 감면 전), 할부는 선수금 없이 연 5.5%·60개월 원리금균등으로 계산한 참고값입니다.</p>' +
      '</div>';
  }
  function openCompare() {
    if (cmp.length < 2) { toast('2대 이상 담으면 나란히 비교할 수 있습니다.'); return; }
    hideToast();
    var keys = cmp.slice();
    var entries = keys.map(cmpEntry);
    if (entries.filter(Boolean).length < 2) { toast('비교할 모델 정보를 찾지 못했습니다.'); return; }
    $('#estCmpBody').innerHTML = '<div class="body"><div class="est-skel" style="height:220px"></div></div>';
    showModal('estCmpModal');
    track('est-cmp-open');
    var waits = keys.map(function (k) {
      if (cache[k] && cache[k].key === k) return Promise.resolve(cache[k]);
      return fetch('data/estimator/models/' + encodeURIComponent(k) + '.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('model ' + r.status); return r.json(); })
        .then(function (j) { cache[k] = j; return j; });
    });
    Promise.all(waits).then(function (mods) {
      var modal = document.getElementById('estCmpModal');
      if (modal && modal.hidden) return;
      renderCompare(entries, mods);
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
    if (window.PPNav) window.PPNav.overlay('estmodal');
  }
  function closeModal(id) {
    var m = document.getElementById(id);
    if (m) m.hidden = true;
    document.body.style.overflow = '';
    if (window.PPNav && window.PPNav.closeOverlay('estmodal')) return;
  }
  function closeAllModals() {
    $$('.est-modal').forEach(function (m) { m.hidden = true; });
    document.body.style.overflow = '';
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
      var cb = e.target.closest('[data-cmp]');
      if (cb) { e.stopPropagation(); toggleCompare(cb.dataset.cmp); return; }
      var c = e.target.closest('.emcard');
      if (!c) return;
      PPNavGo('#estimate/' + c.dataset.key);
      track('est-model');
    });
    if (models) models.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest('[data-cmp]')) return;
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
    if (cmpModal) cmpModal.addEventListener('click', function (e) {
      var go = e.target.closest('[data-cmp-go]');
      if (go) goCompareDetail(go.dataset.cmpGo);
    });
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
          var list = (cur.trims || []).filter(function (x) { return !x.pt || x.pt === sel.pt; });
          if (list.length && !list.some(function (x) { return x.id === sel.trim; })) sel.trim = list[0].id;
          prune(); renderModel(); return;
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

  window.Est = { route: route, open: function () { PPNavGo('#estimate'); }, hide: hideEstimate, state: function () { return { idx: idx, cur: cur, sel: sel }; } };
  init();
})();
