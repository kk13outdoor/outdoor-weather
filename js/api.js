/* 予報の取得・保存・使い回し（全ページ共通）。Open-Meteo への通信は、必ずここを通す。
   NatureApi.get({pts,hourly,daily,models,q,keep,pre,partial,align,force}) → {list,at,stale,why,net,pre}
   - 保存先は IndexedDB（ブラウザの中の、容量の大きい置き場）。1地点ずつ保存し、足りない地点だけを取りに行く
   - 保存の名前（キー）には、地点・標高・項目・モデル・日数を全部入れる（違う予報と取り違えないため）
   - 使う順番：①事前に作ったデータ（12時間以内）と保存データの新しいほう ②keep 時間以内の保存データ ③通信
   - 通信に失敗したら、24時間以内の保存データを stale:true で返す。画面には必ず note() の「古い」を出すこと
   - 上限（429）は、1日・1時間・1分を読み分ける。1日の上限のあいだは、自動では一切取りに行かない
   list の順番は pts と同じ。partial:true のときは、取れなかった地点が null になる */
window.NatureApi=(()=>{'use strict';
const H=3600e3,PRE_OK=12*H,STALE_OK=24*H,AGAIN=10*60e3;
const BASE={f:'https://api.open-meteo.com/v1/forecast',sea:'https://marine-api.open-meteo.com/v1/marine',prev:'https://previous-runs-api.open-meteo.com/v1/forecast',hist:'https://historical-forecast-api.open-meteo.com/v1/forecast',arch:'https://archive-api.open-meteo.com/v1/archive'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const LS={get(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};

/* ---------- 保存（IndexedDB）。使えない設定のブラウザでは、開いている間だけ覚える ---------- */
const mem=new Map();
let dbP=null;
function db(){
  return dbP||(dbP=new Promise(ok=>{
    let r;try{r=indexedDB.open('nature',1);}catch(e){return ok(null);}
    r.onupgradeneeded=()=>{r.result.createObjectStore('om',{keyPath:'k'}).createIndex('at','at');};
    r.onsuccess=()=>{ok(r.result);purge(r.result);};
    r.onerror=r.onblocked=()=>ok(null);
  }));
}
/* 24時間を過ぎた予報は、もう出さないので消す */
function purge(d){try{const s=d.transaction('om','readwrite').objectStore('om').index('at').openCursor(IDBKeyRange.upperBound(Date.now()-STALE_OK));s.onsuccess=()=>{const c=s.result;if(c){c.delete();c.continue();}};}catch(e){}}
async function read(ks){
  const out=ks.map(k=>mem.get(k)||null),d=out.every(Boolean)?null:await db();
  if(d)await new Promise(ok=>{let t;try{t=d.transaction('om');}catch(e){return ok();}
    const s=t.objectStore('om');ks.forEach((k,i)=>{if(!out[i])s.get(k).onsuccess=e=>{const v=e.target.result;if(v){out[i]=v;mem.set(k,v);}};});t.oncomplete=t.onerror=t.onabort=()=>ok();});
  const now=Date.now();return out.map(v=>v&&now-v.at<STALE_OK?v:null);
}
async function write(rows){
  for(const r of rows)mem.set(r.k,r);
  const d=await db();if(!d)return;
  await new Promise(ok=>{try{const t=d.transaction('om','readwrite'),s=t.objectStore('om');for(const r of rows)s.put(r);t.oncomplete=t.onerror=t.onabort=()=>ok();}catch(e){ok();}});
}

/* ---------- 上限（429） ---------- */
const BK='nature.api.block';
const dayEnd=()=>(Math.floor(Date.now()/864e5)+1)*864e5;   /* 1日の上限は、世界標準時の0時＝日本の朝9時に戻る */
function limitMsg(b){
  const m=Math.max(1,b.until-Date.now());
  if(b.kind==='day'){const j=new Date(b.until+9*H),n=new Date(Date.now()+9*H);return `今日の取得上限に達しました。${j.getUTCDate()===n.getUTCDate()?'きょう':'あす'}の朝9時すぎに、また取得できます`;}
  if(b.kind==='hour')return `1時間あたりの取得上限に達しました。約${Math.max(1,Math.round(m/60e3))}分後に取得できます`;
  return `1分あたりの取得上限に達しました。約${Math.ceil(m/1e3)}秒後に取得できます`;
}
/* 画面に出す失敗の理由。内部の英語の文は出さず、日本語にする（元の文は、開発者用の記録に残す） */
function msg(e){
  const t=String(e&&e.message||'');if(/[ぁ-んァ-ヶ一-龠]/.test(t))return t;
  console.error('取得の失敗',e);
  const h=t.match(/^HTTP (\d+)$/);return h?`相手のサーバーから、データが返ってきませんでした（番号 ${h[1]}）`:'データを読み取れませんでした';
}
function limitErr(b){const e=new Error(limitMsg(b));e.limit=b.kind;e.until=b.until;return e;}
function setBlock(host,r,reason){
  const t=String(reason||''),kind=/daily|tomorrow/i.test(t)?'day':/hour/i.test(t)?'hour':'min';
  const ra=+(r.headers.get('retry-after')||0)*1e3,now=Date.now();
  const until=kind==='day'?dayEnd():kind==='hour'?now+(ra>0&&ra<=H?ra:H-now%H+5e3):now+(ra>0&&ra<=H?ra:60e3);
  const all=LS.get(BK)||{};all[host]={kind,until,at:now};LS.set(BK,all);return all[host];
}
const blockOf=host=>{const b=(LS.get(BK)||{})[host];return b&&b.until>Date.now()?b:null;};

/* ---------- 通信 ---------- */
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
/* 今日この端末が使った量（世界標準時の日ごと）。サーバーが返す実際の値を足す。なければ計算した値 */
function count(n){const d=new Date().toISOString().slice(0,10),c=LS.get('nature.api.used')||{};LS.set('nature.api.used',{d,n:Math.round(((c.d===d?c.n:0)+n)*10)/10});}
const used=()=>{const c=LS.get('nature.api.used');return c&&c.d===new Date().toISOString().slice(0,10)?c.n:0;};
async function call(url,est,force){
  const host=new URL(url).host,b=blockOf(host);
  /* 1日の上限のあいだは取りに行かない。ただし「更新」を押したときは、10分に1回だけ確かめる（回線が変わると戻ることがあるため） */
  if(b&&!(force&&b.kind==='day'&&Date.now()-b.at>AGAIN))throw limitErr(b);
  for(let n=0;;n++){
    const ac=new AbortController(),t=setTimeout(()=>ac.abort(),n?40000:25000);
    try{
      const r=await fetch(url,{signal:ac.signal}),j=await r.json().catch(()=>null);
      if(r.status===429)throw limitErr(setBlock(host,r,j&&j.reason));
      if(!r.ok){const e=new Error(r.status>=500?'予報サービスの調子が悪いようです':(j&&j.reason)||('HTTP '+r.status));e.again=r.status>=500;throw e;}
      if(j==null)throw new Error('データの形が正しくありません');
      count(+(r.headers.get('x-ratelimit-cost')||0)||est||1);
      if(b){const a=LS.get(BK)||{};delete a[host];LS.set(BK,a);}
      return j;
    }catch(e){
      const net=ac.signal.aborted||e.name==='TypeError';
      const x=ac.signal.aborted?new Error('応答がなく、時間切れになりました'):e.name==='TypeError'?new Error(navigator.onLine===false?'圏外か、通信が切れています':'通信できませんでした'):e;
      /* 時間切れ・相手側の一時的な不調だけ、1回やり直す。上限と圏外は、やり直さない */
      if(n||!(net||e.again)||navigator.onLine===false)throw x;
      await sleep(1500);
    }finally{clearTimeout(t);}
  }
}

/* ---------- 事前に作ったデータ（data/forecast/） ---------- */
const files={};let ixP=null,ixAt=0;
const local=async u=>{const r=await fetch(u+'?h='+Math.floor(Date.now()/AGAIN),{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);return r.json();};
/* 一覧（どのファイルが、いつ作られたか）。10分ごとに見直す */
function index(){if(!ixP||Date.now()-ixAt>AGAIN){ixAt=Date.now();ixP=local('data/forecast/index.json').catch(()=>null);}return ixP;}
async function preFile(name){
  const ix=await index(),at=ix&&ix.files&&ix.files[name];
  if(!at||Date.now()-at>=STALE_OK)return null;
  if(!files[name]||files[name].at!==at){files[name]={at,p:local(`data/forecast/${name}.json`).catch(()=>null)};}
  const j=await files[name].p;if(!j){delete files[name];return null;}
  return j.at&&Date.now()-j.at<STALE_OK?j:null;
}
const locKey=p=>[(+p.lat).toFixed(4),(+p.lon).toFixed(4),p.elev==null?'':Math.round(p.elev)].join();
/* 事前のファイルから、頼んだ地点・項目がそろっているものだけを、通信の返事と同じ形にして取り出す */
function fromPre(F,r,p){
  const o=F.pts[locKey(p)];if(!o)return null;
  const need=r.models?r.models.flatMap(m=>r.hourly.map(v=>v+'_'+m)):r.hourly,h={};
  for(const k of need){if(!(k in o.h))return null;h[k]=o.h[k];}
  if((F.past||0)<(r.q.past_days||0)||F.fc<(r.q.forecast_days??7)||(r.daily&&!o.d))return null;
  if(!F.time){const t0=Date.parse(F.t0+':00Z');F.time=Array.from({length:F.n},(_,i)=>new Date(t0+i*H).toISOString().slice(0,16));}
  h.time=F.time;return {utc_offset_seconds:o.u,hourly:h,daily:o.d};
}

/* ---------- 取得の本体 ---------- */
const qs=o=>Object.entries(o).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
const pend=new Map();
const start=e=>((e.d.hourly||e.d.daily||{}).time||[''])[0].slice(0,10);
async function get(r){
  const base=r.base||'f',q=r.q||{},now=Date.now(),keep=r.keep??H;
  const sig=[base,(r.hourly||[]).join(),r.daily||'',(r.models||[]).join(),qs(q)].join('|'),ks=r.pts.map(p=>locKey(p)+'|'+sig);
  const id=ks.join('\n')+(r.force?'!':'')+(r.only?'?':'')+keep;
  if(pend.has(id))return pend.get(id);
  const job=(async()=>{
    const saved=await read(ks);
    const F=r.pre?await preFile(r.pre):null,pre=r.pts.map(p=>{const d=F&&fromPre(F,r,p);return d?{at:F.at,d,pre:true}:null;});
    const newer=(a,b)=>!a?b:!b?a:a.at>=b.at?a:b;
    /* align：地点どうしの時刻の並びをそろえる必要があるもの（天気図・エリア）。日付をまたいだ保存データは使わない */
    const day0=r.align?new Date(now+9*H-(q.past_days||0)*864e5).toISOString().slice(0,10):null;
    let list=ks.map((k,i)=>{
      const s=saved[i],p=pre[i];let v=null;
      if(r.force){v=newer(s&&now-s.at<AGAIN?s:null,p&&now-p.at<AGAIN?p:null);}   /* 「更新」でも、10分以内に取ったものは取り直さない */
      else if(p&&now-p.at<PRE_OK)v=newer(p,s);
      else if(s&&now-s.at<keep)v=s;
      return v&&day0&&start(v)!==day0?null:v;
    });
    const miss=list.map((v,i)=>v?-1:i).filter(i=>i>=0);let err=null,stale=false,net=0;
    if(miss.length){
      if(r.only)err=new Error('保存したデータがありません');
      else try{
        const P=miss.map(i=>r.pts[i]),o={latitude:P.map(p=>p.lat).join(),longitude:P.map(p=>p.lon).join()};
        if(P[0].elev!=null)o.elevation=P.map(p=>Math.round(p.elev)).join();
        if(r.hourly)o.hourly=r.hourly.join();if(r.daily)o.daily=r.daily;if(r.models)o.models=r.models.join();
        const j=await call(BASE[base]+'?'+qs({...o,...q}),window.NatureSet?window.NatureSet.cost({...r,pts:P}):P.length,r.force),a=Array.isArray(j)?j:[j];
        if(a.length!==P.length||!(a[0].hourly||a[0].daily))throw new Error('予報のデータが足りません');
        const at=Date.now(),rows=miss.map((i,n)=>({k:ks[i],at,d:{utc_offset_seconds:a[n].utc_offset_seconds,hourly:a[n].hourly,daily:a[n].daily}}));
        miss.forEach((i,n)=>{list[i]=rows[n];});net=rows.length;
        if(!r.nosave)write(rows).catch(()=>{});
      }catch(e){err=e;
        /* 取れなかったら、24時間以内の保存データ（古い） */
        for(const i of miss){const v=newer(saved[i],pre[i]);if(v){list[i]=v;stale=true;}}
      }
    }
    if(day0&&err&&list.every(Boolean)&&new Set(list.map(start)).size>1){list=ks.map((_,i)=>newer(saved[i],pre[i]));if(new Set(list.map(start)).size>1)throw err;}
    const got=list.filter(Boolean);
    if(!got.length||(!r.partial&&got.length<list.length))throw err||new Error('予報のデータが足りません');
    return {list:list.map(v=>v&&v.d),at:Math.min(...got.map(v=>v.at)),stale,why:err?msg(err):'',limit:err&&err.limit||null,net,pre:!!got.reduce((a,b)=>b.at<a.at?b:a).pre,runs:F&&got.every(v=>v.pre)?F.runs:null};
  })();
  pend.set(id,job);
  try{return await job;}finally{pend.delete(id);}
}
/* 同じ一覧を、いくつかの頼み方に分けて取り、id ごとにまとめる。reqOf(部分の一覧)→get の中身 */
async function getBy(lists,reqOf,force){
  const rs=await Promise.allSettled(lists.map(l=>get({...reqOf(l),force}))),map=new Map(),ok=[];let why='',limit=null,e0=null;
  rs.forEach((r,i)=>{if(r.status==='rejected'){e0=r.reason;why=msg(e0);limit=e0.limit||limit;return;}
    ok.push(r.value);why=r.value.why||why;limit=r.value.limit||limit;lists[i].forEach((s,k)=>{if(r.value.list[k])map.set(s.id,r.value.list[k]);});});
  if(!ok.length)throw e0||new Error('予報のデータが足りません');
  return {map,at:Math.min(...ok.map(o=>o.at)),stale:ok.some(o=>o.stale),why,limit,net:ok.reduce((a,o)=>a+o.net,0),pre:ok.reduce((a,b)=>b.at<a.at?b:a).pre,runs:ok[0].runs};
}

/* ---------- モデルの計算時刻（予報の消費量には数えられない小さなファイル）。1時間使い回す ---------- */
function meta(id){const k='meta|'+id;if(!pend.has(k))pend.set(k,meta1(id).finally(()=>pend.delete(k)));return pend.get(k);}
async function meta1(id){
  const k='meta|'+id,[s]=await read([k]);if(s&&Date.now()-s.at<H)return s.d;
  const ac=new AbortController(),t=setTimeout(()=>ac.abort(),15000);
  try{const r=await fetch(`https://api.open-meteo.com/data/${id}/static/meta.json`,{signal:ac.signal});if(!r.ok)throw new Error('HTTP '+r.status);
    const j=await r.json(),d={init:j.last_run_initialisation_time*1e3,avail:j.last_run_availability_time*1e3};write([{k,at:Date.now(),d}]);return d;}
  catch(e){if(s)return s.d;throw e;}finally{clearTimeout(t);}
}

/* ---------- 画面に出す言葉 ---------- */
const stamp=ms=>{const t=new Date(ms+9*H);return `${t.getUTCMonth()+1}/${t.getUTCDate()} ${t.getUTCHours()}:${pad(t.getUTCMinutes())}`;};
const ago=ms=>{const m=Math.max(0,Date.now()-ms);return m<H?`${Math.max(1,Math.round(m/60e3))}分前`:`${Math.round(m/H)}時間前`;};
/* 「12/31 4:50 作成」（事前のデータ）か「12/31 9:12 取得」 */
const when=r=>`${stamp(r.at)} ${r.pre?'作成':'取得'}`;
/* 古い予報を出すときの目立つ表示。古くなければ空 */
const note=r=>r&&r.stale?`<p class="nstale" role="alert"><b>${ago(r.at)}の予報（古い）</b><span>${when(r)}。${esc(r.why)}。</span></p>`:'';
/* 「更新」を押しても通信しなかったときの言葉 */
const recent=at=>`${ago(at)}に取得したばかりです。取り直せるのは10分ごとです。`;

/* 前の版が使っていた保存場所を空ける */
try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(/^nature\.(scope\.(stars|view)\.|ski\.(wx|d)\.)/.test(k||''))localStorage.removeItem(k);}}catch(e){}
return {get,getBy,msg,meta,preFile,index,note,when,ago,stamp,recent,used,PRE_OK,STALE_OK,AGAIN};
})();
