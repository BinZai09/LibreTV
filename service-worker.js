// 不使用缓存，直接通过网络获取资源（版本 20270102emby1）
self.addEventListener('install', event => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
