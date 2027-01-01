// 动漫分区：复用现有苹果CMS源的分类接口（实测暴风为主、如意兜底）
// 暴风 bfzy：动漫片39 国产40 日韩41 欧美42 港台43 海外44
// 如意 ruyi：动漫4 国产29 日韩30 欧美31 港台32 海外33 动画电影47
// 黄色过滤强制开启、无开关：只允许动漫 type_id，并按分类/标题关键词再过滤。
(function () {
  'use strict';
  var CATS = [
    { key: 'all', label: '全部', bfzy: [40, 41], ruyi: [29, 30] },
    { key: 'guochan', label: '国产动漫', bfzy: [40], ruyi: [29] },
    { key: 'rihan', label: '日韩动漫', bfzy: [41], ruyi: [30] },
    { key: 'oumei', label: '欧美动漫', bfzy: [42], ruyi: [31] },
    { key: 'gangtai', label: '港台动漫', bfzy: [43], ruyi: [32] },
    { key: 'haiwai', label: '海外动漫', bfzy: [44], ruyi: [33] },
    { key: 'movie', label: '动漫电影', bfzy: [39], ruyi: [47] }
  ];
  var SOURCES = [
    { code: 'bfzy', name: '暴风资源', fallback: 'https://bfzyapi.com/api.php/provide/vod/', allowed: [39, 40, 41, 42, 43, 44] },
    { code: 'ruyi', name: '如意资源', fallback: 'https://cj.rycjapi.com/api.php/provide/vod/', allowed: [4, 29, 30, 31, 32, 33, 47] }
  ];
  var BANNED = /理论|伦理|福利|写真|成人|情色|色情|黄色|三级|18禁|R18|里番|无修正|有码|无码|AV|女优|熟女|人妻|巨乳|淫|欲望|偷拍|自拍|裸|性爱|做爱|调教|凌辱|痴汉|援交|一夜情|夜店|按摩|足浴|会所/i;
  var state = { cat: CATS[0], page: 0, loading: false, done: false, seen: {} };
  var section, grid, statusEl, moreBtn, tabsEl;

  function apiBase(src) {
    try {
      var s = window.API_SITES && window.API_SITES[src.code];
      if (s && s.api) return s.api.replace(/\/?$/, '/');
    } catch (e) {}
    return src.fallback;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clean(item, src) {
    if (!item || !item.vod_id || !item.vod_name) return false;
    var tid = parseInt(item.type_id, 10);
    if (src.allowed.indexOf(tid) === -1) return false;
    var hay = [item.vod_name, item.type_name, item.vod_class, item.vod_remarks].join(' ');
    if (BANNED.test(hay)) return false;
    return true;
  }
  function fetchJson(url) {
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 15000) : null;
    return fetch(url, ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
      if (timer) clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).catch(function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  function fetchList(src, typeId, page) {
    var target = apiBase(src) + '?ac=detail&t=' + typeId + '&pg=' + page;
    var proxy = (typeof PROXY_URL !== 'undefined' ? PROXY_URL : '/proxy/') + encodeURIComponent(target);
    if (window.ProxyAuth && ProxyAuth.addAuthToProxyUrl) {
      return Promise.resolve(ProxyAuth.addAuthToProxyUrl(proxy)).then(function (u) { return fetchJson(u); }).catch(function () { return fetchJson(target); });
    }
    return fetchJson(proxy).catch(function () { return fetchJson(target); });
  }
  function card(item, src) {
    var el = document.createElement('div');
    el.className = 'anime-card';
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    var pic = item.vod_pic || '';
    var meta = [item.vod_year, item.vod_remarks].filter(Boolean).join(' · ');
    el.innerHTML =
      '<div class="anime-poster">' +
      (pic ? '<img loading="lazy" referrerpolicy="no-referrer" alt="' + esc(item.vod_name) + '" src="' + esc(pic) + '">' : '<div class="anime-nopic">暂无海报</div>') +
      '</div>' +
      '<div class="anime-title">' + esc(item.vod_name) + '</div>' +
      (meta ? '<div class="anime-meta">' + esc(meta) + '</div>' : '');
    var img = el.querySelector('img');
    if (img) img.onerror = function () { img.outerHTML = '<div class="anime-nopic">暂无海报</div>'; };
    function open() {
      if (typeof window.showDetails === 'function') window.showDetails(item.vod_id, item.vod_name, src.code);
    }
    el.addEventListener('click', open);
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    return el;
  }
  function setStatus(t) { if (statusEl) statusEl.textContent = t || ''; }
  function renderTabs() {
    tabsEl.innerHTML = '';
    CATS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = c.label;
      b.className = 'anime-tab' + (c.key === state.cat.key ? ' active' : '');
      b.addEventListener('click', function () { load(c, true); });
      tabsEl.appendChild(b);
    });
  }
  function load(cat, reset) {
    if (state.loading) return;
    if (reset) { state.cat = cat; state.page = 0; state.done = false; state.seen = {}; grid.innerHTML = ''; renderTabs(); }
    if (state.done) return;
    state.loading = true;
    var nextPage = state.page + 1;
    setStatus('正在加载动漫…');
    moreBtn.disabled = true;
    var srcIndex = 0;
    function trySource() {
      var src = SOURCES[srcIndex];
      var typeIds = state.cat[src.code] || [];
      return Promise.all(typeIds.map(function (tid) {
        return fetchList(src, tid, nextPage).catch(function () { return null; });
      })).then(function (results) {
        var items = [];
        var pageCount = 0;
        results.forEach(function (r) {
          if (r && Array.isArray(r.list)) {
            pageCount = Math.max(pageCount, parseInt(r.pagecount, 10) || 0);
            r.list.forEach(function (it) { if (clean(it, src)) items.push(it); });
          }
        });
        if (!items.length && srcIndex < SOURCES.length - 1) { srcIndex++; return trySource(); }
        return { src: src, items: items, pageCount: pageCount };
      });
    }
    trySource().then(function (res) {
      var added = 0;
      res.items.forEach(function (it) {
        var k = res.src.code + ':' + it.vod_id;
        if (state.seen[k]) return;
        state.seen[k] = 1;
        grid.appendChild(card(it, res.src));
        added++;
      });
      state.page = nextPage;
      if (!res.items.length || (res.pageCount && nextPage >= res.pageCount)) state.done = true;
      if (!grid.children.length) setStatus('动漫列表暂时加载失败，请稍后重试。');
      else setStatus(state.cat.label + ' · ' + res.src.name + (state.done ? ' · 已加载全部' : ''));
      moreBtn.style.display = state.done ? 'none' : '';
    }).catch(function () {
      if (!grid.children.length) setStatus('动漫列表暂时加载失败，请稍后重试。');
      moreBtn.style.display = '';
    }).then(function () { state.loading = false; moreBtn.disabled = false; });
  }
  function showAnime() {
    section.style.display = ''; document.body.classList.add('anime-on');
    ['resultsArea'].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.style.display = 'none';
    });
    try { history.replaceState(null, '', '#anime'); } catch (e) {}
    var dr=document.getElementById('douban-results'); if(dr&&dr.parentElement){var ch=dr.parentElement.children; for(var i=0;i<ch.length;i++){if(ch[i]!==section&&i!==0)ch[i].style.display='none';}} var tb=document.getElementById('animeTabBtn'); if(tb){tb.classList.add('anime-tab-active'); var sib=tb.parentElement?tb.parentElement.children:[]; for(var k=0;k<sib.length;k++){if(sib[k]!==tb)sib[k].classList.remove('bg-pink-600','text-white');}} section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!grid.children.length) load(state.cat, true);
  }
  function hideAnime() {
    if (section) section.style.display = 'none'; document.body.classList.remove('anime-on'); var dr2=document.getElementById('douban-results'); if(dr2&&dr2.parentElement){var ch2=dr2.parentElement.children; for(var j=0;j<ch2.length;j++){if(ch2[j]!==section)ch2[j].style.display='';}} var tb2=document.getElementById('animeTabBtn'); if(tb2)tb2.classList.remove('anime-tab-active');
    if (location.hash === '#anime') { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
  }
  function init() {
    if (document.getElementById('animeArea')) return;
    var style = document.createElement('style');
    style.textContent =
      '#animeArea{width:100%;padding:.25rem 0 2rem}.anime-tab-active{background:#db2777!important;color:#fff!important}body.anime-on #douban-results,body.anime-on #douban-tags{display:none!important}' +
      '.anime-head{display:flex;align-items:center;gap:.75rem;flex-wrap:wrap;margin:.5rem 0 1rem}' +
      '.anime-head h2{font-size:1.25rem;font-weight:700;margin:0}' +
      '.anime-tabs{display:flex;gap:.5rem;flex-wrap:wrap}' +
      '.anime-tab{padding:.4rem .9rem;border-radius:9999px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.06);color:inherit;cursor:pointer;font-size:.9rem}' +
      '.anime-tab.active{background:#e50914;border-color:#e50914;color:#fff}' +
      '.anime-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:1rem}' +
      '@media(min-width:640px){.anime-grid{grid-template-columns:repeat(3,1fr)}}' +
      '@media(min-width:768px){.anime-grid{grid-template-columns:repeat(4,1fr)}}' +
      '@media(min-width:1024px){.anime-grid{grid-template-columns:repeat(6,1fr)}}' +
      '.anime-card{cursor:pointer}' +
      '.anime-poster{aspect-ratio:2/3;border-radius:.5rem;overflow:hidden;background:rgba(255,255,255,.08)}' +
      '.anime-poster img{width:100%;height:100%;object-fit:cover;display:block}' +
      '.anime-nopic{width:100%;height:100%;display:flex;align-items:center;justify-content:center;opacity:.6;font-size:.85rem}' +
      '.anime-title{margin-top:.5rem;font-size:.9rem;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
      '.anime-meta{margin-top:.15rem;font-size:.78rem;opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.anime-status{opacity:.75;font-size:.88rem;margin:.75rem 0}' +
      '.anime-more{display:block;margin:1.25rem auto 0;padding:.6rem 2rem;border-radius:9999px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.06);color:inherit;cursor:pointer}';
    document.head.appendChild(style);

    section = document.createElement('section');
    section.id = 'animeArea';
    section.style.display = 'none';
    section.innerHTML =
      '<div class="anime-head"><div class="anime-tabs" id="animeTabs"></div></div>' +
      '<div class="anime-status" id="animeStatus"></div>' +
      '<div class="anime-grid" id="animeGrid"></div>' +
      '<button type="button" class="anime-more" id="animeMore">加载更多</button>';
    var drEl = document.getElementById('douban-results'); var douban = drEl ? drEl.parentElement : null;
    if (douban && douban.children.length) douban.insertBefore(section, douban.children[1] || null);
    else document.body.appendChild(section);
    grid = section.querySelector('#animeGrid');
    statusEl = section.querySelector('#animeStatus');
    moreBtn = section.querySelector('#animeMore');
    tabsEl = section.querySelector('#animeTabs');
    moreBtn.addEventListener('click', function () { load(state.cat, false); });
    renderTabs();

    // 顶部导航入口：紧跟“首页”按钮，复用其样式类，保持等大等高
    var homeBtn = null;
    var btns = document.querySelectorAll('button, a');
    for (var i = 0; i < btns.length; i++) {
      if ((btns[i].textContent || '').trim() === '电视剧') { homeBtn = btns[i]; break; }
    }
    var nav = document.createElement('button');
    nav.type = 'button';
    nav.id = 'animeTabBtn';
    nav.textContent = '动漫';
    if (homeBtn) {
      nav.className = homeBtn.className;
      nav.style.flex = 'none';
      homeBtn.parentNode.insertBefore(nav, homeBtn.nextSibling);
    } else {
      var input = document.getElementById('searchInput');
      nav.className = 'anime-tab';
      if (section) section.insertBefore(nav, section.firstChild);
      else document.body.insertBefore(nav, document.body.firstChild);
    }
    nav.addEventListener('click', showAnime);
    window.openAnime = showAnime;

    // 点首页/搜索时收起动漫区，恢复原有流程（继续观看/豆瓣/结果由原逻辑控制）
    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('button, a') : null;
      if (!t || t.id === 'animeTabBtn' || section.contains(t)) return;
      var txt = (t.textContent || '').trim();
      if (txt === '首页' || txt === '搜索' || txt === '电影' || txt === '电视剧' || t.id === 'searchButton') hideAnime();
    }, true);

    if (location.hash === '#anime') showAnime();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
