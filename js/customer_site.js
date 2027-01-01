// 自定义 API 源配置（写死，不再运行时拉取订阅）
const CUSTOMER_SITES = {
    bfzy: { api: 'https://bfzyapi.com/api.php/provide/vod/', name: '暴风资源' },
    ruyi: { api: 'https://cj.rycjapi.com/api.php/provide/vod/', name: '如意资源' },
    liangzi: { api: 'https://cj.lziapi.com/api.php/provide/vod/', name: '量子资源' },
    feifan: { api: 'https://cj.ffzyapi.com/api.php/provide/vod/', name: '非凡资源' },
    guangsu: { api: 'https://api.guangsuapi.com/api.php/provide/vod/', name: '光速资源' },
    jisu: { api: 'https://jszyapi.com/api.php/provide/vod/', name: '极速资源' },
    qiqi: { api: 'https://www.qiqidys.com/api.php/provide/vod/', name: '七七资源' }
};
const DEFAULT_SELECTED_SOURCES = ['bfzy', 'ruyi', 'liangzi', 'feifan'];
if (typeof window !== 'undefined' && typeof window.extendAPISites === 'function') {
    window.extendAPISites(CUSTOMER_SITES);
} else if (typeof API_SITES !== 'undefined') {
    Object.assign(API_SITES, CUSTOMER_SITES);
}
window.zijianSitesReady = Promise.resolve();
(function () {
    try { localStorage.setItem('yellowFilterEnabled', 'true'); } catch (e) {}
    if (typeof yellowFilterEnabled !== 'undefined') yellowFilterEnabled = true;
    try {
        const FLAG = 'hardcodedSources20270101';
        let selected;
        if (!localStorage.getItem(FLAG)) {
            selected = DEFAULT_SELECTED_SOURCES.slice();
            localStorage.setItem(FLAG, '1');
        } else {
            selected = JSON.parse(localStorage.getItem('selectedAPIs') || '[]').filter(k => Object.prototype.hasOwnProperty.call(CUSTOMER_SITES, k));
            if (!selected.length) selected = DEFAULT_SELECTED_SOURCES.slice();
        }
        localStorage.setItem('selectedAPIs', JSON.stringify(selected));
        if (typeof selectedAPIs !== 'undefined') selectedAPIs = selected;
    } catch (e) {}
    function hideYellowToggle() {
        const toggle = document.getElementById('yellowFilterToggle');
        if (!toggle) return;
        toggle.checked = true;
        let el = toggle;
        for (let i = 0; i < 6 && el.parentElement; i++) {
            el = el.parentElement;
            if ((el.textContent || '').includes('黄色内容过滤')) { el.style.display = 'none'; break; }
        }
    }
    function escapeHtml(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }
    function renderContinueWatching() {
        const section = document.getElementById('continueWatching');
        const grid = document.getElementById('continueWatchingGrid');
        if (!section || !grid) return;
        let history = [];
        try { history = JSON.parse(localStorage.getItem('viewingHistory') || '[]'); } catch (e) {}
        if (!Array.isArray(history) || !history.length) { section.classList.add('hidden'); return; }
        grid.innerHTML = '';
        history.slice(0, 6).forEach(item => {
            const card = document.createElement('div');
            card.className = 'cursor-pointer bg-[#222] hover:bg-[#333] rounded-lg overflow-hidden transition-colors';
            const ep = item.episodeIndex != null ? '第 ' + (Number(item.episodeIndex) + 1) + ' 集' : '';
            const cover = item.cover ? '<img src="' + escapeHtml(item.cover) + '" alt="" class="w-full aspect-[3/4] object-cover" loading="lazy" onerror="this.style.display=\'none\'">' : '';
            card.innerHTML = cover + '<div class="p-2"><div class="text-sm text-white truncate">' + escapeHtml(item.title || '未知标题') + '</div><div class="text-xs text-gray-400 truncate">' + escapeHtml([ep, item.sourceName || ''].filter(Boolean).join(' · ')) + '</div></div>';
            card.addEventListener('click', () => {
                if (typeof window.playFromHistory === 'function') window.playFromHistory(item.url, item.title, item.episodeIndex || 0, item.playbackPosition || 0);
            });
            grid.appendChild(card);
        });
        section.classList.remove('hidden');
    }
    document.addEventListener('DOMContentLoaded', () => {
        hideYellowToggle();
        renderContinueWatching();
        if (typeof initAPICheckboxes === 'function') initAPICheckboxes();
        if (typeof updateSelectedCount === 'function') updateSelectedCount();
    });
})();
