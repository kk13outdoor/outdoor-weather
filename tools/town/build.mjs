/* 道内の市区町村の一覧 data/towns.json を作る：node tools/town/build.mjs
   名前と番号＝国土地理院の市区町村コード表（muni.js）、よみ＝気象庁の地域コード表、位置＝国土地理院の住所検索（市区町村名で引いた代表の位置）、標高＝国土地理院の標高API */
import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
const OUT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','..','data','towns.json'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const get=async(u,t)=>{for(let n=0;;n++)try{const r=await fetch(u,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error('HTTP '+r.status);return t?await r.text():await r.json();}catch(e){if(n>2)throw e;await sleep(1500);}};
const muni=await get('https://maps.gsi.go.jp/js/muni.js',1),area=(await get('https://www.jma.go.jp/bosai/common/const/area.json')).class20s;
/* 北方領土の6村（1695〜1700）は、代表の位置が引けないため除く。札幌市は区ごと */
const L=[...muni.matchAll(/MUNI_ARRAY\["(\d+)"\] = '1,北海道,\d+,([^']+)'/g)].map(m=>[m[1].padStart(5,'0'),m[2].replace(/　/g,'')]).filter(([c])=>c!=='01100'&&!(+c>=1695&&+c<=1700));
const WARD={中央区:'ちゅうおう',北区:'きた',東区:'ひがし',白石区:'しろいし',豊平区:'とよひら',南区:'みなみ',西区:'にし',厚別区:'あつべつ',手稲区:'ていね',清田区:'きよた'};
/* 気象庁の表で、市や町が2つに分かれているもの */
const Y2={釧路市:'くしろし',北見市:'きたみし',伊達市:'だてし',八雲町:'やくもちょう',羽幌町:'はぼろちょう',日高町:'ひだかちょう'};
const list=[],bad=[];let i=0;
await Promise.all([0,1,2,3].map(async()=>{while(i<L.length){const [c,n]=L[i++],full='北海道'+n;try{
  const r=await get('https://msearch.gsi.go.jp/address-search/AddressSearch?q='+encodeURIComponent(full)),h=r.find(x=>x.properties.title===full)||r.find(x=>x.properties.title.endsWith(n)&&x.properties.title.startsWith('北海道'));
  if(!h){bad.push(n+'：'+r.slice(0,2).map(x=>x.properties.title).join('・'));continue;}
  const [lon,lat]=h.geometry.coordinates,e=await get(`https://cyberjapandata2.gsi.go.jp/general/dem/scripts/getelevation.php?lon=${lon}&lat=${lat}&outtype=JSON`),w=n.match(/^札幌市(.+区)$/),a=area[(w?'01100':c)+'00'];
  list.push({c,n,y:w?'さっぽろし'+WARD[w[1]]+'く':a?a.kana:Y2[n]||'',lat:+lat.toFixed(4),lon:+lon.toFixed(4),e:Math.max(0,Math.round(+e.elevation)||0)});}catch(e){bad.push(n+'：'+e.message);}await sleep(120);}}));
list.sort((a,b)=>a.c.localeCompare(b.c));
fs.writeFileSync(OUT,JSON.stringify({built:new Date().toISOString().slice(0,10),list}));console.log(L.length,'件中',list.length,'件。取れなかった：',bad.join(' / ')||'なし');
