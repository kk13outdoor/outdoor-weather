/* 圏外でも開けるようにする部品（Service Worker）。
   - 版の文字（index.html の NV）が、この部品の住所 sw.js?v=… に入っている。版ごとに別の置き場（nature-版）を使い、
     新しい版が動き出したら、古い版の置き場は消す。だから古い JS や CSS は残らない
   - index.html …… 通信できるときは必ず最新。圏外のときだけ、保存したもの
   - JS・CSS・山やゲレンデのデータ …… 版つきの住所（?v=）なので、保存したものをそのまま使う
   - data/forecast/（前もって作った予報）と data/verify/（予報の答え合わせ）…… 通信できるときは最新、圏外では最後のもの（新しさは js/api.js が時刻で判断する）
   - 予報サービス・気象庁・地図の画像は、ここでは保存しない（予報は js/api.js が IndexedDB に保存する） */
const V=new URL(self.location).searchParams.get('v')||'dev',C='nature-'+V,F='nature-forecast';
const q='?v='+V;
const CORE=['css/common.css','css/shell.css','css/weather.css','css/pages.css','css/forecast.css','css/scope.css','css/ski.css','css/season.css','css/blend.css','css/motion.css',
  'js/fset.js','js/ridge.js','js/api.js','js/store.js','js/skiwx.js','js/skiart.js','js/band.js','js/detail.js','js/blend.js','js/shell.js','js/motion.js','js/pwa.js','js/weather.js','js/forecast.js','js/fcore.js','js/mtdata.js','js/scope.js','js/ski.js','js/season.js','js/seasonfx.js','js/fctown.js',
  'data/mountains.json','data/ski.json','data/ski-map.json','data/ski-about.json','data/ski-cam.json','data/ski-cmap.json','data/ski-course.json','data/ski-ops.json','data/ski-spot.json','data/season.json','data/season-more.json','data/towns.json','data/season-map.png','data/season-relief.webp','data/sky-story.json',
  'data/icon/sun.webp','data/icon/partly.webp','data/icon/cloud.webp','data/icon/fog.webp','data/icon/rain.webp','data/icon/snow.webp','data/icon/star.webp','data/icon/nightc.webp','data/icon/thunder.webp','data/icon/scope-sat.webp','data/icon/scope-cloud.webp','data/icon/scope-ground.webp','data/icon/scope-earth.webp','data/icon/scope-view.webp',
  'manifest.webmanifest','icon.svg'].map(f=>f+q);
const LIB=['https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css','https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'];
const HOME=new URL('./',self.registration.scope).href;

self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(C);
  /* 版の合わない index.html を保存しない（配信の切り替わりの途中では、やめて次の機会に入れ直す） */
  const r=await fetch(HOME,{cache:'reload'}),t=await r.clone().text();
  if(!r.ok||!t.includes(`NV='${V}'`))throw new Error('版が合いません');
  await c.put(HOME,r);
  await c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})));
  await Promise.allSettled(LIB.map(u=>c.add(u)));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('nature-')&&k!==C&&k!==F)await caches.delete(k);
  await self.clients.claim();
})()));

const wait=(p,ms)=>new Promise((ok,ng)=>{const t=setTimeout(()=>ng(new Error('時間切れ')),ms);p.then(r=>{clearTimeout(t);ok(r);},x=>{clearTimeout(t);ng(x);});});
async function page(req){
  try{return await wait(fetch(req),8000);}
  catch(x){const m=await caches.match(HOME);if(m)return m;throw x;}
}
/* 保存があればそれを、なければ通信して保存 */
async function keep(req){
  const c=await caches.open(C),m=await c.match(req);if(m)return m;
  const r=await fetch(req);if(r.ok&&r.type!=='opaque')c.put(req,r.clone());return r;
}
async function forecast(req,url){
  const c=await caches.open(F),k=url.origin+url.pathname;
  try{const r=await wait(fetch(req),8000);if(r.ok)c.put(k,r.clone());return r;}
  catch(x){const m=await c.match(k);if(m)return m;throw x;}
}
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url),mine=url.href.startsWith(HOME);
  if(req.mode==='navigate'&&mine)return e.respondWith(page(req));
  if(mine&&/\/data\/(forecast|verify)\//.test(url.pathname))return e.respondWith(forecast(req,url));
  if(mine&&url.searchParams.get('v')===V)return e.respondWith(keep(req));
  if(LIB.includes(url.href))return e.respondWith(keep(req));
});
