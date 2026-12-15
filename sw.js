/* 파츠픽 서비스워커 — 설치형 앱 조건 충족용.
   캐시는 하지 않는다(항상 네트워크에서 최신 데이터). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
