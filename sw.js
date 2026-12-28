const prefix='academy:'+self.registration.scope+':'
const version=prefix+'12'
const urls=['./','index.html','atlas.js','atelier.js','laboratory.js','research.js','cloud.js','dual.js','lessons.js','icon-192.png?v=book1','icon-512.png?v=book1','mark.svg?v=book1','manifest.webmanifest'].map(path=>new URL(path,self.registration.scope).href)
self.oninstall=e=>e.waitUntil(caches.open(version).then(cache=>cache.addAll(urls)).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k.startsWith(prefix)&&k!==version) await caches.delete(k)
  await clients.claim()
})())
self.onfetch=e=>{
  if(e.request.method==='GET'&&urls.includes(e.request.url))
    e.respondWith(caches.open(version).then(async cache=>await cache.match(e.request)||fetch(e.request)))
}
