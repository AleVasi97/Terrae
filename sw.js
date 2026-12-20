const CACHE="atlante-v70-static";
const FLAG_CACHE="atlante-flag-images-v1";
const STATIC_FILES=["./","./index.html","./style.css?v=70","./countries.js?v=40","./world-map.js?v=38","./app.js?v=70","./manifest.webmanifest","./icon.svg","./apple-touch-icon.png","./icon-192.png","./icon-512.png","./assets/globe.gl.min.js?v=70","./assets/globe-data.js?v=70","./assets/globe-countries.js?v=70"];
const FLAG_HOSTS=new Set(["flagcdn.com","cdn.jsdelivr.net","commons.wikimedia.org","upload.wikimedia.org","thumb.wikimedia.org"]);

self.addEventListener("install",event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await Promise.all(STATIC_FILES.map(async url=>{
   try{await cache.add(url);}
   catch(error){console.warn("Impossibile precacheare una risorsa dell'app.",url,error);}
  }));
  await self.skipWaiting();
 })());
});
self.addEventListener("activate",event=>event.waitUntil(Promise.all([
 self.clients.claim(),
 caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("atlante-v")&&key!==CACHE).map(key=>caches.delete(key))))
])));

function allowedFlagUrl(value){
 try{
  const url=new URL(value);
  return url.protocol==="https:"&&FLAG_HOSTS.has(url.hostname)?url:null;
 }catch(error){
  return null;
 }
}

async function updateFlagCache(action,url){
 const cache=await caches.open(FLAG_CACHE);
 if(action==="REMOVE_FLAG_IMAGE"){
  await cache.delete(url.href);
  return;
 }
 const cached=await cache.match(url.href);
 if(cached&&cached.type!=="opaque") return;
 let response;
 try{
  response=await fetch(new Request(url.href,{mode:"cors"}));
 }catch(error){
  if(cached) return;
  response=await fetch(new Request(url.href,{mode:"no-cors"}));
 }
 if(response.ok||response.type==="opaque"){
  await cache.put(url.href,response.clone());
 }else{
  console.warn("La bandiera caricata non è stata salvata nella cache offline.",url.href,response.status);
 }
}

self.addEventListener("message",event=>{
 const data=event.data;
 if(!data||!["CACHE_FLAG_IMAGE","REMOVE_FLAG_IMAGE"].includes(data.action)) return;
 const url=allowedFlagUrl(data.url);
 if(!url) return;
 event.waitUntil(updateFlagCache(data.action,url).catch(error=>{
  console.warn("Impossibile aggiornare la cache offline della bandiera.",url.href,error);
 }));
});

async function getFlagImage(request){
 let cache;
 try{
  cache=await caches.open(FLAG_CACHE);
 }catch(error){
  console.warn("Impossibile aprire la cache delle bandiere; provo a scaricare l’immagine.",error);
  return fetch(request);
 }
 const cached=await cache.match(request);
 if(cached&&!(request.mode==="cors"&&cached.type==="opaque")) return cached;
 const response=await fetch(request);
 if(response.ok||response.type==="opaque"){
  try{
   await cache.put(request,response.clone());
  }catch(error){
   console.warn("Impossibile salvare la bandiera nella cache offline.",error);
  }
 }
 return response;
}

self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET") return;
 const url=new URL(request.url);
 if(url.origin===location.origin){
  event.respondWith((async()=>{
   const cached=await caches.match(request);
   if(cached) return cached;
   const response=await fetch(request);
   if(response.ok){
    const cache=await caches.open(CACHE);
    await cache.put(request,response.clone());
   }
   return response;
  })());
  return;
 }
 if(FLAG_HOSTS.has(url.hostname)){
  event.respondWith(getFlagImage(request));
 }
});