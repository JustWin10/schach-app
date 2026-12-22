/* App frisch vom Server, ohne Netz aus dem Speicher. /api und /mcp nie speichern. */
const C="training-v1",KERN=["./","manifest.webmanifest","icons/icon.svg","icons/icon-192.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(KERN)).catch(()=>{}));self.skipWaiting()});
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin||/^\/(api|mcp)\//.test(u.pathname)) return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request.mode==="navigate"?"./":e.request,k)))}return r}).catch(()=>caches.match(e.request.mode==="navigate"?"./":e.request)))});
