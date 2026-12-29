// 自定义 API 源配置
// 在此文件中添加自定义的 API 源，默认源保留在 config.js 中

const CUSTOMER_SITES = {
    qiqi: {
        api: 'https://www.qiqidys.com/api.php/provide/vod/',
        name: '七七资源'
    },
    bfzy: {
        api: 'https://bfzyapi.com/api.php/provide/vod/',
        name: '暴风资源'
    },
    ruyi: {
        api: 'https://cj.rycjapi.com/api.php/provide/vod/',
        name: '如意资源'
    }
};

if (typeof window !== 'undefined' && window.extendAPISites) {
    window.extendAPISites(CUSTOMER_SITES);
} else if (typeof API_SITES !== 'undefined') {
    Object.assign(API_SITES, CUSTOMER_SITES);
}

// 精简自建订阅源：此前把订阅里约 80 个源全部加入默认选中，搜索要等大量慢源/坏源。
// 现在只保留暴风、如意（已在上方内置）和几个较快的源（量子、非凡、光速、极速），
// 每类只取订阅中的第一个，其余不好用的源直接关掉（不再出现在源列表里）。
// 默认只选中 4 个：暴风、如意、量子、非凡；光速、极速、七七保留但需手动勾选，以提速。
(function () {
    const SUBSCRIPTION_URL = 'https://raw.githubusercontent.com/Inliang/tvbox/main/zijian.json';
    const PRUNE_FLAG = 'prunedSourcesV1';
    const KEEP_KEYWORDS = ['暴风', '如意', '量子', '非凡', '光速', '极速'];
    const DEFAULT_KEYWORDS = ['量子', '非凡'];
    const DEFAULT_BASE = ['bfzy', 'ruyi'];
    const ADULT_NAME_RE = /黄色|伦理|情色|成人|里番|福利|激情|色情|淫|av\b|无码|有码|国产主播|主播|私密|杏吧|69|麻豆|香蕉|蜜桃|丝袜|美腿|玉足|国产精品|国产福利|国产自拍|韩国主播|日本主播|直播|偷拍|自拍|三级|肉番|番车|萝莉|熟女|人妻|制服|调教|露出|91/i;
    const ADULT_HOST_RE = /(?:^|[^a-z])(?:av|91|sex|porn|xxx|hsex|sehu|fuli|xiaohuang|huangse)(?:[^a-z]|$)|apivod|apilyzy|lyzyapi|okzyw|bdzy|lezy|sbzy|jinyingzy|huyaapi|hsckzy|ckzy|mdzy|jkun|shayu|haiwaikan|dadi|wujin|mao|laohu|jinchan|tiantang|jisuzy|mahu|91jp|91md|91porn|sex8|porn/i;

    function normalizeApi(api) {
        let value = String(api || '').trim();
        if (!/^https?:\/\//i.test(value)) return '';
        const marker = '/api.php/provide/vod';
        const index = value.indexOf(marker);
        if (index !== -1) value = value.slice(0, index + marker.length) + '/';
        if (!value.endsWith('/')) value += '/';
        return value;
    }

    function cleanName(name, key) {
        const cleaned = String(name || '')
            .replace(/<[^>]*>/g, '')
            .replace(/[\u2600-\u27BF\uFE0F]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
        return cleaned || String(key || '订阅源');
    }

    async function load() {
        try {
            localStorage.setItem('yellowFilterEnabled', 'true');
            const res = await fetch(SUBSCRIPTION_URL, { cache: 'no-cache' });
            if (!res.ok) throw new Error('订阅拉取失败: HTTP ' + res.status);
            const data = await res.json();
            const sites = Array.isArray(data && data.sites) ? data.sites : [];
            const seen = new Set();
            const seenKeyword = new Set();
            if (typeof API_SITES !== 'undefined') {
                Object.values(API_SITES).forEach(function (s) {
                    const n = s && normalizeApi(s.api);
                    if (n) seen.add(n);
                });
            }
            const added = {};
            const defaultKeys = [];
            let filteredAdult = 0;
            let skipped = 0;
            sites.forEach(function (site) {
                if (!site || Number(site.type) !== 1 || Number(site.searchable) === 0) { skipped++; return; }
                const name = cleanName(site.name, site.key);
                const keyword = KEEP_KEYWORDS.find(function (k) { return name.includes(k); });
                // 不在保留名单（或同类已取到一个）的源直接关掉
                if (!keyword || seenKeyword.has(keyword)) { skipped++; return; }
                if (/切|广告/.test(name)) { skipped++; return; }
                const api = normalizeApi(site.api);
                if (!api) { skipped++; return; }
                const label = String(site.name || '') + ' ' + String(site.key || '');
                if (ADULT_NAME_RE.test(label) || ADULT_HOST_RE.test(api)) { filteredAdult++; return; }
                seenKeyword.add(keyword);
                if (seen.has(api)) { skipped++; return; } // 暴风/如意已内置，不重复添加
                seen.add(api);
                const slug = api.replace(/^https?:\/\//, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase();
                const key = 'zj_' + slug;
                if (added[key]) { skipped++; return; }
                added[key] = { api: api, name: name, adult: false };
                if (DEFAULT_KEYWORDS.includes(keyword)) defaultKeys.push(key);
            });
            const keys = Object.keys(added);
            if (keys.length && window.extendAPISites) window.extendAPISites(added);

            // 首次升级时把旧的（约 80 个）已选列表重置为 4 个快源；之后尊重用户勾选，
            // 但清掉已关掉的旧订阅源 key，避免它们残留在已选列表里拖慢搜索。
            let stored = [];
            try { stored = JSON.parse(localStorage.getItem('selectedAPIs') || '[]'); } catch (e) { stored = []; }
            if (!Array.isArray(stored)) stored = [];
            let effective;
            if (!localStorage.getItem(PRUNE_FLAG)) {
                effective = DEFAULT_BASE.concat(defaultKeys);
                localStorage.setItem(PRUNE_FLAG, 'true');
            } else {
                effective = stored.filter(function (k) {
                    return !String(k).startsWith('zj_') || keys.includes(k);
                });
                if (!effective.length) effective = DEFAULT_BASE.concat(defaultKeys);
            }
            effective = Array.from(new Set(effective)).filter(function (k) {
                return typeof API_SITES === 'undefined' || (API_SITES[k] && !API_SITES[k].adult);
            });
            if (!effective.length) effective = DEFAULT_BASE.slice();
            localStorage.setItem('selectedAPIs', JSON.stringify(effective));
            try { if (typeof selectedAPIs !== 'undefined') selectedAPIs = effective; } catch (e) {}

            window.__ZIJIAN_SITES__ = { url: SUBSCRIPTION_URL, total: sites.length, added: keys.length, keys: keys, filteredAdult: filteredAdult, skipped: skipped, selected: effective.length };
            try { if (typeof initAPICheckboxes === 'function') initAPICheckboxes(); } catch (e) {}
            try { if (typeof updateSelectedApiCount === 'function') updateSelectedApiCount(); } catch (e) {}
            window.dispatchEvent(new CustomEvent('zijian-sites-loaded', { detail: window.__ZIJIAN_SITES__ }));
            console.log('[zijian] 精简数据源已加载，默认选中暴风/如意/量子/非凡:', window.__ZIJIAN_SITES__);
        } catch (err) {
            console.warn('[zijian] 订阅数据源加载失败，保留暴风/如意等内置源:', err);
            window.__ZIJIAN_SITES__ = { url: SUBSCRIPTION_URL, added: 0, error: String(err && err.message || err) };
        }
    }

    window.zijianSitesReady = load();
})();
