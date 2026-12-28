const prefix='academy:'+self.registration.scope+':'
const version=prefix+'8'
const urls=['./','index.html','atelier.js','laboratory.js','research.js','cloud.js','dual.js','lessons.js','icon-192.png','icon-512.png','mark.svg','manifest.webmanifest'].map(path=>new URL(path,self.registration.scope).href)
self.oninstall=e=>e.waitUntil(caches.open(version).then(cache=>cache.addAll(urls)))
self.onactivate=e=>e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k.startsWith(prefix)&&k!==version) await caches.delete(k)
  await clients.claim()
})())
self.onfetch=e=>{
  if(e.request.method==='GET'&&urls.includes(e.request.url))
    e.respondWith(caches.open(version).then(async cache=>await cache.match(e.request)||fetch(e.request)))
}
