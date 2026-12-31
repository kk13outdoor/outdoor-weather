/* 予報を前もって作る（GitHub Actions から1日4回。手元でも node tools/build-forecast.mjs で動く）。APIキーは使わない。
   作るもの（data/forecast/）：
     syn.json・a-<エリア>.json … FORECAST（天気図と全エリア。取得と計算は js/fcore.js をそのまま使う）
     wx-ov.json・wx-rel.json・wx-<場所>.json・wx-sea.json … WEATHER の標準の場所（一覧・一致度・詳細と登山口・波）
     ski.json … SKI RESORT の一覧　　scope-star.json・scope-view.json … SCOPE の星空と絶景
     index.json … どのファイルを、いつ作ったか。ページは最初にこれを見る
   決まり：
     - 取得に失敗したものは、前回のファイルをそのまま残す（作った時刻も前のまま。ページは時刻を見て、12時間を超えたら使わない）
     - 1回の消費は 1,500回分まで。超えそうなものは取りに行かない。1分あたりの上限（600回分）も超えないように間をあける
     - 項目・日数・地点は js/fset.js と js/fcore.js にある。ページと食い違わないよう、ここには書かない
   使い方：node tools/build-forecast.mjs [--plan] [--prev 公開サイトの住所] [--if-older 時間]
     --plan      … 取りに行かず、消費量の計算だけを出す
     --prev      … 前回のファイルを公開サイトから取り寄せてから始める（手元にないとき）
     --if-older  … 前回のデータがこの時間より新しければ、作り直さない（サイトの更新だけのとき、消費しないため） */
import {createRequire} from 'module';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
const require=createRequire(import.meta.url);
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..'),DIR=path.join(ROOT,'data','forecast');
const F=require('../js/fcore.js'),S=require('../js/fset.js'),{Q,cost}=S;
const arg=k=>{const i=process.argv.indexOf(k);return i<0?null:process.argv[i+1]||'';},PLAN=process.argv.includes('--plan');
const LIMIT=1500,PER_MIN=480,H=3600e3,sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BASE={f:'https://api.open-meteo.com/v1/forecast',sea:'https://marine-api.open-meteo.com/v1/marine'};
const readJ=f=>{try{return JSON.parse(fs.readFileSync(path.join(DIR,f),'utf8'));}catch(e){return null;}};
fs.mkdirSync(DIR,{recursive:true});

/* ---------- 前回のファイル ---------- */
const prev=arg('--prev');
if(prev&&!PLAN){
  try{
    const get=async f=>{const r=await fetch(new URL('data/forecast/'+f+'?t='+Date.now(),prev),{signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error(f+' HTTP '+r.status);return r.text();};
    const ix=JSON.parse(await get('index.json')),mine=readJ('index.json');
    if(!mine||(ix.at||0)>(mine.at||0)){
      const names=Object.keys(ix.files||{}).filter(n=>/^[a-z0-9-]+$/.test(n));let n=0;
      for(const f of names){try{const t=await get(f+'.json');JSON.parse(t);fs.writeFileSync(path.join(DIR,f+'.json'),t);n++;}catch(e){delete ix.files[f];console.log('  前回のファイルなし',e.message);}}
      fs.writeFileSync(path.join(DIR,'index.json'),JSON.stringify(ix));console.log(`前回のファイルを取り寄せました（${n}件）`);
    }
  }catch(e){console.log('前回のファイルは取り寄せられませんでした：',e.message);}
}
const IX=readJ('index.json')||{at:0,files:{}};
/* 前に作ったことがあり、ファイルもあるものだけを残す */
for(const n of Object.keys(IX.files))if(!fs.existsSync(path.join(DIR,n+'.json')))delete IX.files[n];
const older=arg('--if-older');
/* 予報は新しくても、SKI の項目を増やした直後で古い形のファイルなら、SKI だけ作り直す */
const skiOld=()=>{const f=readJ('ski.json'),h=f&&Object.values(f.pts)[0]?.h;return !h||Q.ski([]).hourly.some(k=>!(k in h));};
const ONLY=older&&Date.now()-IX.at<+older*H&&skiOld()?/^SKI RESORT/:null;
if(older&&!ONLY&&Date.now()-IX.at<+older*H){console.log(`前回のデータ（${F.fmtAt(IX.at)}作成）がまだ新しいので、そのまま使います。消費 0回分`);process.exit(0);}

/* ---------- 通信（消費量を数えながら、間をあけて） ---------- */
let used=0,real=0;const log=[];
async function room(c){
  if(used+c>LIMIT)throw new Error(`1回の上限（${LIMIT}回分）を超えるため、取りに行きません`);
  for(;;){const now=Date.now();while(log.length&&now-log[0][0]>61e3)log.shift();
    const s=log.reduce((a,x)=>a+x[1],0);if(!log.length||s+c<=PER_MIN)break;await sleep(Math.max(500,log[0][0]+61e3-now));}
  used+=c;log.push([Date.now(),c]);
}
let dead=null;   /* 1日の上限に当たったら、その回はもう取りに行かない */
async function get(r){
  const c=cost(r),p={latitude:r.pts.map(x=>x.lat).join(),longitude:r.pts.map(x=>x.lon).join()};
  if(r.pts[0].elev!=null)p.elevation=r.pts.map(x=>Math.round(x.elev)).join();
  p.hourly=r.hourly.join();if(r.daily)p.daily=r.daily;if(r.models)p.models=r.models.join();
  const url=BASE[r.base||'f']+'?'+new URLSearchParams({...p,...r.q});
  for(let n=0;;n++){
    if(dead)throw new Error(dead);await room(c);
    try{
      const res=await fetch(url,{signal:AbortSignal.timeout(90000)}),j=await res.json().catch(()=>null);
      if(res.status===429){used-=c;const t=String(j&&j.reason||'');if(!/minute|concurrent/i.test(t)||n>1){if(/daily|hour/i.test(t))dead='取得上限に達しました（'+t+'）';throw Object.assign(new Error(t||'HTTP 429'),{stop:true});}await sleep(65e3);continue;}
      if(!res.ok)throw Object.assign(new Error((j&&j.reason)||'HTTP '+res.status),{stop:res.status<500});
      real+=+(res.headers.get('x-ratelimit-cost')||0);
      const a=Array.isArray(j)?j:[j];if(a.length!==r.pts.length||!a[0].hourly)throw new Error('データが足りません');
      return {list:a,at:Date.now(),net:a.length};
    }catch(e){if(e.stop||n)throw e;console.log('  もう一度：',e.message);await sleep(5000);}
  }
}
const metaC={};
const meta=id=>metaC[id]??=(async()=>{const r=await fetch(`https://api.open-meteo.com/data/${id}/static/meta.json`,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();return {init:j.last_run_initialisation_time*1e3,avail:j.last_run_availability_time*1e3};})();
F.setApi({get,meta});

/* ---------- 書き出し ---------- */
const ok=[],ng=[];
function put(name,o){const t=JSON.stringify(o),f=path.join(DIR,name+'.json');fs.writeFileSync(f+'.tmp',t);fs.renameSync(f+'.tmp',f);IX.files[name]=o.at;ok.push(name);console.log(`  ${name}.json ${Math.round(t.length/1024)}KB`);}
/* 数字の細かさ：積雪の深さと波は小数2けた、高さ・風向き・割合・見通しは整数、ほかは小数1けた */
const digit=k=>/^(snow_depth|wave_height)/.test(k)?100:/^(geopotential|freezing|wind_direction|visibility|cloud|relative|precipitation_prob|weather)/.test(k)?1:10;
const LK=p=>[(+p.lat).toFixed(4),(+p.lon).toFixed(4),p.elev==null?'':Math.round(p.elev)].join();
/* 通信の返事を、ページが読む小さな形にする。keys＝残す項目、cut＝モデル名を外す（一覧は「おまかせ」だけなので、名前なしにする）、from＝先頭から何時間を捨てるか */
function pack(rows,q,o={}){
  const F0={at:Math.min(...rows.map(r=>r.at)),runs:o.runs,past:o.from?0:q.past_days||0,fc:q.forecast_days,pts:{}},a=o.from||0;
  for(const r of rows){
    const T=r.d.hourly.time;F0.t0??=T[a];F0.n??=T.length-a;if(T[a]!==F0.t0||T.length-a!==F0.n)throw new Error('時刻の並びがそろいません');
    const h={};for(const k of Object.keys(r.d.hourly)){if(k==='time')continue;const n=o.cut?(k.endsWith(o.cut)?k.slice(0,-o.cut.length):null):k;if(!n||(o.keys&&!o.keys(n)))continue;const g=digit(n);h[n]=r.d.hourly[k].slice(a).map(v=>v==null?null:Math.round(v*g)/g);}
    let d=r.d.daily;if(d&&o.cut)d=Object.fromEntries(Object.entries(d).filter(([k])=>k==='time'||k.endsWith(o.cut)).map(([k,v])=>[k.replace(o.cut,''),v]));
    const K=LK(r.p);if(F0.pts[K])Object.assign(F0.pts[K].h,h);else F0.pts[K]={u:r.d.utc_offset_seconds,...(d&&!o.noDaily?{d}:{}),h};
  }
  return F0;
}
const zip=(r,R)=>r.pts.map((p,i)=>({p,d:R.list[i],at:R.at}));

/* ---------- 予定 ---------- */
const jobs=[];const add=(name,c,run)=>jobs.push({name,c,run});
/* WEATHER：詳細の返事（5モデル）に一覧・一致度の項目も入れて、1回の取得で3種類のファイルを作る。上空の風は山だけ */
const wxReq=l=>{const a=Q.detail(l[0]),b=Q.ov(l,7);return {...a,pts:b.pts,hourly:[...new Set([...a.hourly,...b.hourly])]};};
const WG=S.groups(S.PRESETS),TH=S.PRESETS.filter(s=>S.PRESET_TH[s.id]);
const thReq={...Q.th(S.PRESET_TH[TH[0].id],TH[0].id),pts:TH.map(s=>{const t=S.PRESET_TH[s.id];return {lat:t.lat,lon:t.lon,elev:t.elev};})};
add('WEATHER 標準の場所',WG.reduce((a,l)=>a+cost(wxReq(l)),0)+cost(thReq),async runs=>{
  const all=new Map();for(const l of WG){const r=wxReq(l),z=zip(r,await get(r));l.forEach((s,i)=>all.set(s.id,z[i]));}
  const th=new Map();{const z=zip(thReq,await get(thReq));TH.forEach((s,i)=>th.set(s.id,z[i]));}
  const q=Q.detail(S.PRESETS[0]).q,rows=[...all.values()],rel=new Set(Q.rel([{act:'mtn'}]).hourly.flatMap(v=>S.MODELS.slice(1).map(m=>v+'_'+m)));
  /* 一覧：おまかせだけ。詳細にしか使わない項目（0℃の高さ・積雪）は外す */
  put('wx-ov',pack(rows,q,{runs,cut:'_best_match',keys:k=>!/^(freezing|snow_depth)/.test(k)}));
  /* 一致度：4モデル。今日の0時から */
  put('wx-rel',pack(rows,{...q,past_days:0},{from:48,keys:k=>rel.has(k),noDaily:true}));
  for(const s of S.PRESETS)put('wx-'+s.id,pack([all.get(s.id),...(th.has(s.id)?[th.get(s.id)]:[])],q,{runs,keys:k=>!/^(cloud|relative)/.test(k)}));
});
const seaReq=Q.sea(S.PRESETS.filter(s=>s.water==='sea'),8);
add('WEATHER 海の波',cost(seaReq),async()=>put('wx-sea',pack(zip(seaReq,await get(seaReq)),seaReq.q)));
const SK=JSON.parse(fs.readFileSync(path.join(ROOT,'data','ski.json'),'utf8')).list,skReq=Q.ski(SK);
add('SKI RESORT 一覧',cost(skReq),async runs=>put('ski',pack(zip(skReq,await get(skReq)),skReq.q,{runs})));
for(const [n,t,r] of [['scope-star','SCOPE 星空',Q.star()],['scope-view','SCOPE 絶景',Q.view()]])add(t,cost(r),async runs=>put(n,pack(zip(r,await get(r)),r.q,{runs})));
const n=F.CLAT.length*F.CLON.length,all0=Array(n).fill(0);
add('FORECAST 天気図',cost(F.reqPts(all0,all0))+3,async()=>{const d=await F.fetchSyn();if(!d.sst)console.log('  海面水温は取れませんでした');put('syn',d);});
const areas=F.AREAS.filter(a=>!a.all),got={};
for(const a of areas)add('FORECAST '+a.name,cost(F.reqArea(a.pts)),async()=>{const d=await F.fetchArea(a.id);got[a.id]=d;put('a-'+a.id,d);});
/* 北海道全域は、各エリアの1番目の山を並べたもの。取り直さず、上で取ったものから組み立てる（173回分の節約） */
add('FORECAST 北海道全域',0,async()=>{
  const A=F.AREA_BY.hokkaido,p=A.pts.map(x=>got[x.arId]);if(p.some(x=>!x)||new Set(p.map(x=>x.time[0])).size>1)throw new Error('そろっていないエリアがあります');
  put('a-hokkaido',{kind:'area',id:'hokkaido',at:Math.min(...p.map(x=>x.at)),time:p[0].time,pts:A.pts.map((x,i)=>({...x,m:p[i].pts[0].m}))});
});

/* ---------- 実行 ---------- */
const total=jobs.reduce((a,j)=>a+j.c,0);
console.log('予定の消費量（地点数×max(1,項目数×モデル数÷10)×max(1,日数÷7)）');for(const j of jobs)console.log(`  ${j.name}：${j.c.toFixed(1)}`);
console.log(`  合計 ${total.toFixed(0)}回分（1回の上限 ${LIMIT}）・1日4回で ${(total*4).toFixed(0)}回分`);
if(PLAN)process.exit(total>LIMIT?1:0);
let runs=null;{const R=['jma_msm','jma_gsm','ecmwf_ifs025','ncep_gfs013','dwd_icon'];runs=await Promise.all(R.map(async id=>{try{return {id,...await meta(id)};}catch(e){return {id,init:null};}}));}
for(const j of jobs){if(ONLY&&!ONLY.test(j.name))continue;console.log(j.name);try{await j.run(runs);}catch(e){ng.push(j.name);console.log('  取得できませんでした。前回のファイルを残します：',e.message);}}
if(ok.length&&!ONLY)IX.at=Date.now();
IX.cost=Math.round(used);
fs.writeFileSync(path.join(DIR,'index.json'),JSON.stringify(IX));
console.log(`完了：書き出し ${ok.length}件・失敗 ${ng.length}件${ng.length?'（'+ng.join('、')+'）':''}`);
console.log(`消費量：計算 ${used.toFixed(0)}回分・サーバーの記録 ${real.toFixed(0)}回分`);
/* 1つも作れなかったときだけ、失敗として知らせる（前回のファイルは残っている） */
if(!ok.length)process.exit(1);
