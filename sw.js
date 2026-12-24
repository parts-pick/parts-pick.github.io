/* 파츠픽 서비스워커 — 배포 시 SW_VERSION만 올리면 구버전 캐시가 정리된다 */
const SW_VERSION = '20261224-seo2';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

/* 동일 오리진의 HTML 네비게이션만 처리한다.
   - 항상 네트워크에서 최신 HTML을 받는다(cache: 'reload' → HTTP 디스크 캐시 무시).
   - 성공 응답은 오프라인 폴백용으로만 캐시에 저장하고, 네트워크 실패 시에만 캐시를 반환한다.
   - 외부 CDN·이미지·data/*.json·POST 요청은 가로채지 않는다. */
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  const isNavigation = request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname.endsWith('/index.html');
  if (!isNavigation) return;

  event.respondWith(
    fetch(new Request(request.url, { cache: 'reload', credentials: 'same-origin' }))
      .then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          event.waitUntil(
            caches.open(SW_VERSION)
              .then(cache => cache.put(request, copy))
              .catch(() => {})
          );
        }
        return response;
      })
      .catch(() =>
        caches.match(request, { ignoreSearch: true })
          .then(cached =>
            cached ||
            caches.match('/', { ignoreSearch: true }) ||
            caches.match('/index.html', { ignoreSearch: true })
          )
      )
  );
});
