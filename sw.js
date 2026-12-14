// 설치 안내를 위한 최소 서비스 워커. 응답을 저장하지 않아서 캐시 갱신을 막지 않는다.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  event.respondWith(fetch(event.request));
});
