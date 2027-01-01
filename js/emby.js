// Emby 入口：服务器/账号由用户在页面填写，仅存本机 localStorage；密码不保存、不写入仓库。
(function () {
  'use strict';
  var KEY = 'libretv_emby_v1';
  var cfg = null;
  try { cfg = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { cfg = null; }
  var modal = null, bodyEl = null, msgEl = null;
  var curType = 'Movie,Series', curQuery = '';

  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function base() {
    var port = cfg.port ? ':' + cfg.port : '';
    return cfg.protocol + '://' + cfg.host + port + (cfg.prefix || '');
  }
  function corsMsg() {
    return '连接失败：浏览器直连被拦截（多为 CORS 跨域限制，或服务器不可达/证书问题）。' +
      '请确认服务器已开启 HTTPS 且允许本站跨域访问；若服务器不允许跨域，网页版无法直连，请改用 Emby 软件版客户端。';
  }
  function api(path, opts) {
    opts = opts || {};
    var headers = { 'X-Emby-Authorization': 'MediaBrowser Client="LibreTV", Device="Web", DeviceId="libretv-web", Version="1.0"' };
    if (cfg && cfg.token) headers['X-Emby-Token'] = cfg.token;
    if (opts.body) headers['Content-Type'] = 'application/json';
    return fetch(base() + path, { method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) {
        if (r.status === 401 || r.status === 403) throw new Error('登录已失效或账号无权限（HTTP ' + r.status + '），请重新登录。');
        if (!r.ok) throw new Error('服务器返回 HTTP ' + r.status + '，请检查服务器地址/端口。');
        return r.json();
      }, function () { throw new Error(corsMsg()); });
  }

  function injectStyle() {
    if (document.getElementById('embyStyle')) return;
    var st = document.createElement('style'); st.id = 'embyStyle';
    st.textContent =
      '#embyBtn{flex:none;display:inline-flex;align-items:center;gap:.35rem;padding:.42rem 1rem;border-radius:9999px;border:1px solid #52b54b;background:#52b54b !important;color:#fff !important;font-size:.95rem;font-weight:700;cursor:pointer;white-space:nowrap}' +
      '#embyBtn:hover{background:#439a3e}' +
      '#embyModal{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.78);display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;padding:1rem .6rem 5rem}' +
      '.emby-panel{width:100%;max-width:980px;background:#141414;color:#fff;border:1px solid #333;border-radius:1rem;padding:1.1rem}' +
      '.emby-head{display:flex;align-items:center;justify-content:space-between;gap:.6rem;margin-bottom:.8rem}' +
      '.emby-title{font-size:1.3rem;font-weight:800}.emby-title span{color:#52b54b}' +
      '.emby-x,.emby-chip,.emby-act{border:1px solid #444;background:#222;color:#fff;border-radius:.6rem;padding:.45rem .9rem;cursor:pointer;font-size:.92rem}' +
      '.emby-chip.on{background:#52b54b;border-color:#52b54b;font-weight:700}' +
      '.emby-act{background:#52b54b !important;color:#fff !important;border-color:#52b54b;font-weight:700;width:100%;padding:.7rem}' +
      '.emby-form{display:grid;grid-template-columns:7rem 1fr 6.5rem;gap:.6rem;margin-bottom:.6rem}' +
      '.emby-form input,.emby-form select,.emby-search{width:100%;box-sizing:border-box;background:#1d1d1d;border:1px solid #444;color:#fff;border-radius:.6rem;padding:.65rem .8rem;font-size:1rem}' +
      '.emby-row{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;margin-bottom:.7rem}' +
      '.emby-note{font-size:.85rem;opacity:.75;line-height:1.6;margin:.6rem 0}' +
      '.emby-msg{display:none;background:#3a1414;border:1px solid #7f2d2d;color:#ffd7d7;border-radius:.6rem;padding:.7rem .9rem;line-height:1.6;margin:.7rem 0;font-size:.92rem}' +
      '.emby-tools{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin-bottom:.8rem}' +
      '.emby-search{flex:1 1 12rem;width:auto}' +
      '.emby-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(7.5rem,1fr));gap:.9rem}' +
      '.emby-card{cursor:pointer;background:none;border:0;color:#fff;text-align:left;padding:0}' +
      '.emby-poster{aspect-ratio:2/3;background:#262626;border-radius:.7rem;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:2rem}' +
      '.emby-poster img{width:100%;height:100%;object-fit:cover;display:block}' +
      '.emby-name{margin-top:.45rem;font-size:.92rem;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
      '.emby-meta{font-size:.8rem;opacity:.65;margin-top:.15rem}' +
      '.emby-eps{display:flex;flex-wrap:wrap;gap:.5rem;margin:.7rem 0}' +
      '@media(max-width:560px){.emby-form{grid-template-columns:6rem 1fr}.emby-form .emby-port{grid-column:1/-1}.emby-row{grid-template-columns:1fr}.emby-grid{grid-template-columns:repeat(auto-fill,minmax(6.2rem,1fr))}}';
    document.head.appendChild(st);
  }

  function showMsg(t) { if (msgEl) { msgEl.textContent = t || ''; msgEl.style.display = t ? 'block' : 'none'; } }
  function closeModal() { if (modal) { modal.remove(); modal = null; } }

  function openModal() {
    injectStyle(); closeModal();
    modal = document.createElement('div'); modal.id = 'embyModal';
    modal.innerHTML = '<div class="emby-panel"><div class="emby-head"><div class="emby-title"><span>Emby</span> 我的媒体库</div>' +
      '<button type="button" class="emby-x" id="embyClose">关闭 ✕</button></div>' +
      '<div class="emby-msg" id="embyMsg"></div><div id="embyBody"></div></div>';
    document.body.appendChild(modal);
    bodyEl = modal.querySelector('#embyBody'); msgEl = modal.querySelector('#embyMsg');
    modal.querySelector('#embyClose').addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
    if (cfg && cfg.token && cfg.userId) renderLibrary(); else renderLogin();
  }

  function renderLogin() {
    var c = cfg || { protocol: 'https', host: '', port: '443', username: '' };
    bodyEl.innerHTML =
      '<form id="embyForm">' +
      '<div class="emby-form">' +
      '<select id="embyProto" aria-label="协议"><option value="https">HTTPS</option><option value="http">HTTP</option></select>' +
      '<input id="embyHost" placeholder="服务器域名或 IP（可带路径）" autocomplete="off" value="' + esc(c.host) + '">' +
      '<input id="embyPort" class="emby-port" type="number" min="1" max="65535" placeholder="端口" value="' + esc(c.port || '443') + '">' +
      '</div><div class="emby-row">' +
      '<input id="embyUser" placeholder="用户名" autocomplete="username" value="' + esc(c.username) + '">' +
      '<input id="embyPass" type="password" placeholder="密码" autocomplete="current-password">' +
      '</div>' +
      '<button type="submit" class="emby-act" id="embyLoginBtn">登录 Emby</button></form>' +
      '<p class="emby-note">服务器、用户名和登录令牌只保存在你这台设备的浏览器 localStorage，密码不保存，也不会上传到本站。若浏览器直连被 CORS 跨域拦截，这里会如实提示，届时请用 Emby 软件版客户端。</p>';
    bodyEl.querySelector('#embyProto').value = c.protocol || 'https';
    bodyEl.querySelector('#embyProto').addEventListener('change', function () {
      var p = bodyEl.querySelector('#embyPort');
      if (this.value === 'https' && (!p.value || p.value === '8096' || p.value === '80')) p.value = '443';
      if (this.value === 'http' && (!p.value || p.value === '443')) p.value = '8096';
    });
    bodyEl.querySelector('#embyForm').addEventListener('submit', function (e) {
      e.preventDefault(); doLogin();
    });
  }

  function normalizeHost(raw) {
    var h = String(raw || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    return h;
  }

  function doLogin() {
    var protocol = bodyEl.querySelector('#embyProto').value;
    var host = normalizeHost(bodyEl.querySelector('#embyHost').value);
    var port = bodyEl.querySelector('#embyPort').value.trim();
    var username = bodyEl.querySelector('#embyUser').value.trim();
    var password = bodyEl.querySelector('#embyPass').value;
    if (!host || !username) { showMsg('请填写服务器和用户名。'); return; }
    if (location.protocol === 'https:' && protocol === 'http') {
      showMsg('本站是 HTTPS 页面，浏览器会拦截 HTTP 服务器（混合内容）。请改用服务器的 HTTPS 地址（端口通常 443）。'); return;
    }
    // 主机里若已带端口且端口框为默认值，避免重复拼端口
    var hostOnly = host.split('/')[0];
    if (/:\d+$/.test(hostOnly)) port = '';
    cfg = { protocol: protocol, host: host, port: port, username: username, prefix: '', token: '', userId: '' };
    var btn = bodyEl.querySelector('#embyLoginBtn'); btn.disabled = true; btn.textContent = '登录中…'; showMsg('');
    var payload = { Username: username, Pw: password };
    api('/Users/AuthenticateByName', { method: 'POST', body: payload })
      .catch(function (err) {
        if (/HTTP 404/.test(err.message)) { cfg.prefix = '/emby'; return api('/Users/AuthenticateByName', { method: 'POST', body: payload }); }
        throw err;
      })
      .then(function (data) {
        if (!data || !data.AccessToken || !data.User || !data.User.Id) throw new Error('服务器未返回登录令牌，请确认这是 Emby 服务器。');
        cfg.token = data.AccessToken; cfg.userId = data.User.Id; save();
        showMsg(''); renderLibrary();
      })
      .catch(function (err) {
        cfg.token = ''; cfg.userId = ''; save();
        showMsg(err.message || corsMsg());
        btn.disabled = false; btn.textContent = '登录 Emby';
      });
  }

  function renderLibrary() {
    bodyEl.innerHTML =
      '<div class="emby-tools">' +
      '<button type="button" class="emby-chip" data-type="Movie,Series">最新</button>' +
      '<button type="button" class="emby-chip" data-type="Movie">电影</button>' +
      '<button type="button" class="emby-chip" data-type="Series">电视剧</button>' +
      '<input class="emby-search" id="embySearch" placeholder="搜索电影 / 电视剧，回车搜索">' +
      '<button type="button" class="emby-chip" id="embyLogout">退出 / 换账号</button></div>' +
      '<div id="embyList"><p class="emby-note">加载中…</p></div>';
    var chips = bodyEl.querySelectorAll('[data-type]');
    chips.forEach(function (ch) {
      if (ch.getAttribute('data-type') === curType) ch.classList.add('on');
      ch.addEventListener('click', function () { curType = ch.getAttribute('data-type'); renderLibrary(); });
    });
    var search = bodyEl.querySelector('#embySearch'); search.value = curQuery;
    search.addEventListener('keydown', function (e) { if (e.key === 'Enter') { curQuery = search.value.trim(); loadItems(); } });
    bodyEl.querySelector('#embyLogout').addEventListener('click', function () {
      cfg.token = ''; cfg.userId = ''; save(); showMsg(''); renderLogin();
    });
    loadItems();
  }

  function loadItems() {
    var list = bodyEl.querySelector('#embyList'); if (!list) return;
    list.innerHTML = '<p class="emby-note">加载中…</p>'; showMsg('');
    var q = '/Users/' + encodeURIComponent(cfg.userId) + '/Items?Recursive=true' +
      '&IncludeItemTypes=' + encodeURIComponent(curType) +
      '&SortBy=DateCreated&SortOrder=Descending&Limit=60' +
      '&Fields=ProductionYear,Overview&ImageTypeLimit=1&EnableImageTypes=Primary';
    if (curQuery) q += '&SearchTerm=' + encodeURIComponent(curQuery);
    api(q).then(function (data) {
      var items = (data && data.Items) || [];
      if (!items.length) { list.innerHTML = '<p class="emby-note">没有找到内容。</p>'; return; }
      list.innerHTML = '<div class="emby-grid"></div>';
      var grid = list.querySelector('.emby-grid');
      items.forEach(function (it) {
        var card = document.createElement('button'); card.type = 'button'; card.className = 'emby-card';
        var poster = base() + '/Items/' + encodeURIComponent(it.Id) + '/Images/Primary?maxWidth=400&quality=90&api_key=' + encodeURIComponent(cfg.token);
        card.innerHTML = '<div class="emby-poster"><img loading="lazy" alt="" src="' + esc(poster) + '"></div>' +
          '<div class="emby-name">' + esc(it.Name) + '</div>' +
          '<div class="emby-meta">' + esc(it.ProductionYear || '') + (it.Type === 'Series' ? ' · 电视剧' : ' · 电影') + '</div>';
        var img = card.querySelector('img');
        img.addEventListener('error', function () { img.parentNode.textContent = '🎬'; });
        card.addEventListener('click', function () {
          if (it.Type === 'Series') renderSeries(it); else play(it.Id, it.Name);
        });
        grid.appendChild(card);
      });
    }).catch(function (err) { list.innerHTML = ''; showMsg(err.message || corsMsg()); });
  }

  function renderSeries(series) {
    showMsg('');
    bodyEl.innerHTML = '<div class="emby-tools"><button type="button" class="emby-chip" id="embyBack">← 返回列表</button>' +
      '<strong>' + esc(series.Name) + '</strong></div><div id="embySeasons"><p class="emby-note">加载季…</p></div>' +
      '<div id="embyEpisodes"></div>';
    bodyEl.querySelector('#embyBack').addEventListener('click', renderLibrary);
    api('/Shows/' + encodeURIComponent(series.Id) + '/Seasons?UserId=' + encodeURIComponent(cfg.userId))
      .then(function (data) {
        var seasons = (data && data.Items) || [];
        var box = bodyEl.querySelector('#embySeasons');
        if (!seasons.length) { box.innerHTML = '<p class="emby-note">没有季信息。</p>'; return; }
        box.innerHTML = '<div class="emby-eps"></div>';
        var wrap = box.querySelector('.emby-eps');
        seasons.forEach(function (s, i) {
          var b = document.createElement('button'); b.type = 'button'; b.className = 'emby-chip' + (i === 0 ? ' on' : '');
          b.textContent = s.Name || ('第 ' + (s.IndexNumber || i + 1) + ' 季');
          b.addEventListener('click', function () {
            wrap.querySelectorAll('.emby-chip').forEach(function (x) { x.classList.remove('on'); });
            b.classList.add('on'); loadEpisodes(series, s);
          });
          wrap.appendChild(b);
        });
        loadEpisodes(series, seasons[0]);
      }).catch(function (err) { showMsg(err.message || corsMsg()); });
  }

  function loadEpisodes(series, season) {
    var box = bodyEl.querySelector('#embyEpisodes'); if (!box) return;
    box.innerHTML = '<p class="emby-note">加载剧集…</p>';
    api('/Shows/' + encodeURIComponent(series.Id) + '/Episodes?UserId=' + encodeURIComponent(cfg.userId) +
        '&SeasonId=' + encodeURIComponent(season.Id) + '&Fields=Overview')
      .then(function (data) {
        var eps = (data && data.Items) || [];
        if (!eps.length) { box.innerHTML = '<p class="emby-note">这一季没有剧集。</p>'; return; }
        box.innerHTML = '<div class="emby-eps"></div>';
        var wrap = box.querySelector('.emby-eps');
        eps.forEach(function (ep) {
          var b = document.createElement('button'); b.type = 'button'; b.className = 'emby-chip';
          b.textContent = '第' + (ep.IndexNumber || '?') + '集' + (ep.Name ? ' ' + ep.Name : '');
          b.addEventListener('click', function () {
            play(ep.Id, series.Name + ' ' + (season.Name || '') + ' 第' + (ep.IndexNumber || '') + '集');
          });
          wrap.appendChild(b);
        });
      }).catch(function (err) { box.innerHTML = ''; showMsg(err.message || corsMsg()); });
  }

  function play(itemId, title) {
    var stream = base() + '/Videos/' + encodeURIComponent(itemId) +
      '/stream?Static=true&api_key=' + encodeURIComponent(cfg.token);
    // 走现有播放页，投屏按钮在播放页可用
    location.href = 'player.html?url=' + encodeURIComponent(stream) +
      '&title=' + encodeURIComponent(title || 'Emby') + '&index=0' +
      '&returnUrl=' + encodeURIComponent(location.href);
  }

  function mountBtn() {
    if (document.getElementById('embyBtn')) return true;
    var tags = document.getElementById('douban-tags');
    if (!tags) return false;
    injectStyle();
    var btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'embyBtn'; btn.textContent = '▶ Emby 我的媒体库';
    btn.addEventListener('click', openModal);
    tags.insertBefore(btn, tags.firstChild);
    return true;
  }

  function init() {
    mountBtn();
    // 豆瓣标签会动态重渲染，按钮被清掉时补回（仍在标签行首位，不挤顶部、不挡底部导航）
    var tags = document.getElementById('douban-tags');
    if (tags && window.MutationObserver) {
      new MutationObserver(function () { mountBtn(); }).observe(tags, { childList: true });
    }
    var tries = 0;
    var timer = setInterval(function () { if (mountBtn() || ++tries > 20) clearInterval(timer); }, 500);
  }
  window.openEmby = openModal;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
