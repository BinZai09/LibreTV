const CUSTOMER_SITES = {
    qiqi: {
        api: 'https://www.qiqidys.com/api.php/provide/vod',
        name: '七七资源'
    },
    bfzy: { api: 'https://bfzyapi.com/api.php/provide/vod', name: '暴风资源' },
    ruyi: { api: 'https://cj.rycjapi.com/api.php/provide/vod', name: '如意资源' }
};

// 调用全局方法合并
if (window.extendAPISites) {
    window.extendAPISites(CUSTOMER_SITES);
} else {
    console.error('错误：请先加载 config.js！');
}

// 自建订阅数据源：解析 TVBox 订阅中的站点，加入默认数据源。
// 仅 type=1 的苹果 CMS 采集接口可被 LibreTV 直接搜索；type=3 为 csp_* 爬虫，跳过。
// 黄色过滤：成人站点按名称/域名剔除，且强制开启 yellowFilterEnabled。
(function loadZijianSubscription() {
    const SUBSCRIPTION_URL = 'https://raw.githubusercontent.com/Inliang/tvbox/main/zijian.json';
    const MERGED_FLAG = 'zijianDefaultsMergedV1';
    const ADULT_NAME_RE = /成人|老色|色逼|精品下|福利|伦理|三级片|18禁|情色|黄色|porn|hentai/i;
    const ADULT_HOST_RE = /(shayuapi\.com|lbapi9\.com|apilsbzy1\.com|laosebizy\.com|jingpinx\.com)/i;

    function normalizeApi(raw) {
        try {
            const u = new URL(String(raw || '').trim());
            if (!/^https?:$/.test(u.protocol)) return null;
            if (/^\d{1,3}(\.\d{1,3}){3}$/.test(u.hostname)) return null;
            let path = u.pathname.replace(/\/+$/, '');
            path = path.replace(/\/from\/[^/]+$/i, '');
            path = path.replace(/\/at\/(json|m3u8)$/i, '');
            path = path.replace(/\/seaxml\//i, '/provide/');
            return u.protocol + '//' + u.host + path;
        } catch (e) { return null; }
    }

    function cleanName(name, key) {
        const cleaned = String(name || key || '')
            .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '')
            .replace(/[┃｜|♥❤★]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        return cleaned || String(key || '订阅资源');
    }

    async function load() {
        try {
            localStorage.setItem('yellowFilterEnabled', 'true');
            const res = await fetch(SUBSCRIPTION_URL, { cache: 'no-cache' });
            if (!res.ok) throw new Error('订阅拉取失败: HTTP ' + res.status);
            const data = await res.json();
            const sites = Array.isArray(data && data.sites) ? data.sites : [];
            const seen = new Set();
            if (typeof API_SITES !== 'undefined') {
                Object.values(API_SITES).forEach(function (s) {
                    const n = s && normalizeApi(s.api);
                    if (n) seen.add(n);
                });
            }
            const added = {};
            let filteredAdult = 0;
            let skipped = 0;
            sites.forEach(function (site) {
                if (!site || Number(site.type) !== 1 || Number(site.searchable) === 0) { skipped++; return; }
                const api = normalizeApi(site.api);
                if (!api) { skipped++; return; }
                const label = String(site.name || '') + ' ' + String(site.key || '');
                if (ADULT_NAME_RE.test(label) || ADULT_HOST_RE.test(api)) { filteredAdult++; return; }
                if (seen.has(api)) { skipped++; return; }
                seen.add(api);
                const slug = api.replace(/^https?:\/\//, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase();
                const key = 'zj_' + slug;
                if (added[key]) { skipped++; return; }
                added[key] = { api: api, name: cleanName(site.name, site.key), adult: false };
            });
            const keys = Object.keys(added);
            if (keys.length && window.extendAPISites) window.extendAPISites(added);

            // 首次把订阅站点并入默认选中；之后恢复用户已保存的勾选
            // (app 初始化时订阅尚未加载，会把 zj_* 从内存选中列表过滤掉)。
            let stored = [];
            try { stored = JSON.parse(localStorage.getItem('selectedAPIs') || '[]'); } catch (e) { stored = []; }
            if (!Array.isArray(stored)) stored = [];
            let effective;
            if (!localStorage.getItem(MERGED_FLAG)) {
                const base = stored.length ? stored : ['bfzy', 'ruyi', 'qiqi'];
                effective = Array.from(new Set(base.concat(keys)));
                localStorage.setItem(MERGED_FLAG, 'true');
            } else {
                effective = stored.length ? stored : ['bfzy', 'ruyi', 'qiqi'].concat(keys);
            }
            effective = effective.filter(function (k) {
                return typeof API_SITES === 'undefined' || (API_SITES[k] && !API_SITES[k].adult);
            });
            if (!effective.length) effective = ['qiqi'];
            localStorage.setItem('selectedAPIs', JSON.stringify(effective));
            try { if (typeof selectedAPIs !== 'undefined') selectedAPIs = effective; } catch (e) {}

            window.__ZIJIAN_SITES__ = { url: SUBSCRIPTION_URL, total: sites.length, added: keys.length, keys: keys, filteredAdult: filteredAdult, skipped: skipped, selected: effective.length };
            try { if (typeof initAPICheckboxes === 'function') initAPICheckboxes(); } catch (e) {}
            try { if (typeof updateSelectedApiCount === 'function') updateSelectedApiCount(); } catch (e) {}
            window.dispatchEvent(new CustomEvent('zijian-sites-loaded', { detail: window.__ZIJIAN_SITES__ }));
            console.log('[zijian] 订阅数据源已加入默认源:', window.__ZIJIAN_SITES__);
        } catch (err) {
            console.warn('[zijian] 订阅数据源加载失败，保留原默认源:', err);
            window.__ZIJIAN_SITES__ = { url: SUBSCRIPTION_URL, added: 0, error: String(err && err.message || err) };
        }
    }
    window.zijianSitesReady = load();
})();
