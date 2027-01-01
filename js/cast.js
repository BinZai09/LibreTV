// LibreTV 投屏：优先 Remote Playback / Presentation API，不支持时复制当前集链接降级。
// 说明：网页无法直接 DLNA 投所有电视；降级方式需在电视/投屏软件打开链接，或用系统镜像。
(function () {
  'use strict';

  function currentUrl() {
    try {
      if (typeof currentEpisodes !== 'undefined' && Array.isArray(currentEpisodes) &&
          typeof currentEpisodeIndex !== 'undefined' && currentEpisodes[currentEpisodeIndex]) {
        return String(currentEpisodes[currentEpisodeIndex]);
      }
    } catch (e) {}
    try {
      if (typeof currentVideoUrl !== 'undefined' && currentVideoUrl) return String(currentVideoUrl);
    } catch (e) {}
    var p = new URLSearchParams(location.search);
    var u = p.get('url') || p.get('videoUrl') || p.get('episode');
    if (u) { try { return decodeURIComponent(u); } catch (e) { return u; } }
    var v = document.querySelector('video');
    if (v && v.currentSrc && v.currentSrc.indexOf('blob:') !== 0) return v.currentSrc;
    return '';
  }

  function episodeLabel() {
    try {
      if (typeof currentEpisodeIndex !== 'undefined' && currentEpisodeIndex >= 0) {
        return '第 ' + (currentEpisodeIndex + 1) + ' 集';
      }
    } catch (e) {}
    return '当前集';
  }

  function showFallback(reason) {
    var old = document.getElementById('castFallbackModal');
    if (old) old.remove();
    var url = currentUrl();
    var wrap = document.createElement('div');
    wrap.id = 'castFallbackModal';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', '投屏');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;';
    wrap.innerHTML =
      '<div style="background:#1a1a1a;color:#fff;border:1px solid #444;border-radius:14px;max-width:560px;width:100%;max-height:90vh;overflow:auto;padding:20px;box-sizing:border-box;font-size:15px;line-height:1.6;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;"><strong style="font-size:19px;">📺 投屏（' + episodeLabel() + '）</strong>' +
      '<button type="button" id="castCloseBtn" aria-label="关闭" style="min-width:44px;min-height:44px;font-size:20px;background:#333;color:#fff;border:0;border-radius:10px;cursor:pointer;">×</button></div>' +
      '<p style="color:#ccc;margin:10px 0;">' + (reason || '当前浏览器/设备未发现可直接投屏的设备。') + '</p>' +
      '<p style="margin:10px 0;">复制下面的播放链接，到电视或投屏软件里打开即可播放；手机与电视连同一 WiFi 时，也可用手机系统投屏/屏幕镜像。</p>' +
      '<p style="color:#999;font-size:13px;margin:8px 0;">注：网页不能直接 DLNA 投所有电视，不同电视支持情况不同，以上为通用降级方式。</p>' +
      '<textarea id="castUrlText" readonly rows="3" style="width:100%;box-sizing:border-box;background:#111;color:#7dd3fc;border:1px solid #444;border-radius:10px;padding:10px;font-size:13px;word-break:break-all;"></textarea>' +
      '<button type="button" id="castCopyBtn" style="width:100%;min-height:52px;margin-top:14px;background:#0284c7;color:#fff;border:0;border-radius:12px;font-size:17px;font-weight:700;cursor:pointer;">一键复制播放链接</button>' +
      '<p id="castCopyTip" style="min-height:22px;text-align:center;color:#4ade80;margin:8px 0 0;"></p></div>';
    document.body.appendChild(wrap);
    var ta = wrap.querySelector('#castUrlText');
    ta.value = url || '未获取到当前集播放链接，请先开始播放后再点投屏。';
    wrap.querySelector('#castCloseBtn').addEventListener('click', function () { wrap.remove(); });
    wrap.addEventListener('click', function (e) { if (e.target === wrap) wrap.remove(); });
    wrap.querySelector('#castCopyBtn').addEventListener('click', async function () {
      var tip = wrap.querySelector('#castCopyTip');
      if (!url) { tip.textContent = '暂无可复制的链接'; return; }
      try {
        await navigator.clipboard.writeText(url);
        tip.textContent = '已复制，去电视/投屏软件打开吧 ✓';
      } catch (e) {
        ta.focus(); ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (err) {}
        tip.textContent = ok ? '已复制，去电视/投屏软件打开吧 ✓' : '复制失败，请长按上方链接手动复制';
      }
    });
  }

  async function cast() {
    var video = document.querySelector('video');
    // 1) Remote Playback API（Chromecast 等）
    if (video && video.remote && typeof video.remote.prompt === 'function') {
      try {
        if (typeof video.remote.watchAvailability === 'function') {
          var available = await video.remote.watchAvailability(function () {});
          // watchAvailability 仅作提示；无设备时 prompt 会拒绝，再走降级。
          void available;
        }
        await video.remote.prompt();
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return; // 用户主动取消选择设备
        showFallback('未发现可直接投屏的设备，或浏览器不支持直接投屏。');
        return;
      }
    }
    // 2) Safari AirPlay 入口
    if (video && typeof video.webkitShowPlaybackTargetPicker === 'function') {
      try { video.webkitShowPlaybackTargetPicker(); return; } catch (e) {}
    }
    // 3) Presentation API（以当前集链接为投放目标，失败即降级）
    var url = currentUrl();
    if (url && typeof window.PresentationRequest === 'function') {
      try {
        var req = new window.PresentationRequest([url]);
        await req.start();
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    showFallback('当前浏览器不支持直接投屏，或未发现投屏设备。');
  }

  function addButton() {
    if (document.getElementById('castButton')) return true;
    var anchor = document.getElementById('nextEpisode') || Array.prototype.find.call(document.querySelectorAll('button'), function (b) { return (b.textContent || '').indexOf('下一集') !== -1; });
    if (!anchor || !anchor.parentNode) return false;
    var btn = document.createElement('button');
    btn.id = 'castButton';
    btn.type = 'button';
    btn.textContent = '📺 投屏';
    btn.title = '投屏到电视';
    btn.setAttribute('aria-label', '投屏');
    btn.style.cssText = 'min-height:48px;min-width:96px;padding:12px 20px;margin-left:8px;background:#0284c7;color:#fff;border:0;border-radius:12px;font-size:16px;font-weight:700;cursor:pointer;touch-action:manipulation;flex:none;';
    btn.addEventListener('click', cast);
    btn.style.width = '100%'; btn.style.margin = '10px 0 0'; (anchor.parentNode.parentNode || anchor.parentNode).insertBefore(btn, anchor.parentNode.nextSibling);
    return true;
  }

  addButton(); if (true) { // 播放器重绘控制区后自动补回按钮
    document.addEventListener('DOMContentLoaded', addButton);
    var tries = 0;
    var timer = setInterval(function () {
      if (addButton() || ++tries > 100000) clearInterval(timer);
    }, 500);
  }
})();
