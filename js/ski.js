/* Nature SKI RESORT（スキー場のページ）
   - data/ski.json     … スキー場の情報（料金・コース数・駐車場・お得なプラン）。公式サイトで調べた値。checked=調べた日
   - data/ski-map.json … コースとリフトの線（OpenStreetMap）。長さ・標高差・斜度は、地理院の標高から計算ずみ
   - 天気は Open-Meteo。事前に作ったデータがあればそれを使い、なければ表示しているスキー場の分だけ取って2時間使い回す（js/api.js） */
(()=>{'use strict';
const U=window.NatureUtil,esc=U.esc,yen=n=>typeof n==='number'?n.toLocaleString('ja-JP')+'円':esc(n)+'円';
const REG=[['','北海道すべて'],['sapporo','札幌・小樽・余市'],['niseko','ニセコ・ルスツ'],['kamikawa','旭川・富良野・トマム'],['sorachi','空知'],['dohoku','道北'],['okhotsk','オホーツク'],['tokachi','十勝・釧路・根室'],['iburi','胆振・日高'],['donan','道南']];
const RN=Object.fromEntries(REG),GR=['A','B','C'];
const DC=['#2fa866','#2f7fd6','#e0453f','#8a97a3'],DN=['初級','中級','上級','難しさの記録なし'];
const W=['日','月','火','水','木','金','土'];
/* 日本時間の日付 */
const jst=(add=0)=>new Date(Date.now()+9*36e5+add*864e5),iso=d=>d.toISOString().slice(0,10);
const md=s=>{const d=new Date(s+'T00:00:00Z');return (d.getUTCMonth()+1)+'/'+d.getUTCDate();},wd=s=>W[new Date(s+'T00:00:00Z').getUTCDay()];
let J=null,MP=null,day='',days=[],wx={},sn={},wxAt=0,wxErr=false,drive=null,map=null,marks=null,dlg=null,gl3=null,root=null;
let fav=[];try{const a=JSON.parse(localStorage.getItem('nature.ski.fav.v1'));if(Array.isArray(a))fav=a;}catch(e){}
const isF=id=>fav.includes(id);
function setF(id){fav=isF(id)?fav.filter(x=>x!==id):fav.concat(id);try{localStorage.setItem('nature.ski.fav.v1',JSON.stringify(fav));}catch(e){}}
const star=id=>`<button type="button" class="skst" data-fav="${id}" aria-pressed="${isF(id)}" aria-label="お気に入り">${isF(id)?'★':'☆'}</button>`;
/* ライブカメラの行き先（data/ski-cam.json） */
let CAM={};
const camBtn=(o,c='btn primary')=>CAM[o.id]?`<a class="${c}" href="${esc(CAM[o.id])}" target="_blank" rel="noopener">カメラ</a>`:`<a class="${c.replace(' primary','')}" href="https://www.google.com/search?q=${encodeURIComponent(o.n+' スキー場 ライブカメラ')}" target="_blank" rel="noopener">カメラ検索</a>`;
/* 公式コースマップの場所（data/ski-cmap.json）。画像はコピーせず、公式の場所を開く */
let CMAP={},ABOUT={},OPS={};
/* 公式の「リフト・コース運行状況」のページ（data/ski-ops.json）。状況はこのサイトに写さず、当日の公式ページを開く */
const opsBtn=(o,c,t)=>OPS[o.id]?`<a class="${c}" href="${esc(OPS[o.id])}" target="_blank" rel="noopener">${t} ↗</a>`:'';
const mapBtn=o=>CMAP[o.id]?`<a class="btn" href="${esc(CMAP[o.id])}" target="_blank" rel="noopener">公式MAP</a>`:`<a class="btn" href="https://www.google.com/search?q=${encodeURIComponent(o.n+' スキー場 コースマップ')}" target="_blank" rel="noopener">MAP検索</a>`;
/* 比べるために選んだスキー場（この端末に保存） */
const CMAX=6;let cmp=[];try{const a=JSON.parse(localStorage.getItem('nature.ski.cmp.v1'));if(Array.isArray(a))cmp=a.slice(0,CMAX);}catch(e){}
const inC=id=>cmp.includes(id);
function setCmp(id){if(inC(id))cmp=cmp.filter(x=>x!==id);else if(cmp.length<CMAX)cmp=cmp.concat(id);else{alert(`比べられるのは${CMAX}か所までです。どれかを外してから選んでください。`);return;}try{localStorage.setItem('nature.ski.cmp.v1',JSON.stringify(cmp));}catch(e){}cmpUI();}
function cmpUI(){
  if(!root||!J)return;
  root.querySelectorAll('[data-cmp]').forEach(b=>{const on=inC(b.dataset.cmp);b.setAttribute('aria-pressed',on);b.textContent=on?'✓比較':'＋比較';});
  const t=root.querySelector('#skTray');if(!t)return;t.hidden=!cmp.length;
  t.innerHTML=cmp.length?`<div class="sktri">${cmp.map(id=>{const o=J.list.find(x=>x.id===id);return o?`<button type="button" class="skchip" data-rm="${id}" aria-label="${esc(o.n)}を外す">${esc(o.n)}　×</button>`:'';}).join('')}</div><button type="button" class="btn primary" data-go>比べる（${cmp.length}か所）</button><button type="button" class="btn" data-clr>全部外す</button>`:'';
}
const F={f:false,mv:0,x:'',r:'',q:'',nt:false,all:false,sort:'cond',w:'d',min:'',z:''};
/* 新雪を見る期間：k=記号, a〜b=いまからの時間, A/B=この量(cm)以上で A/B */
const WIN=[{k:'d',n:'選んだ日の朝まで',s:'朝まで24h'},{k:'p12',n:'過去12時間',a:-12,b:0,A:10,B:3},{k:'p24',n:'過去24時間',a:-24,b:0,A:15,B:5},{k:'p48',n:'過去48時間',a:-48,b:0,A:25,B:8},{k:'f24',n:'これから24時間',a:0,b:24,A:15,B:5},{k:'f48',n:'これから48時間',a:0,b:48,A:25,B:8}];
const win=k=>WIN.find(w=>w.k===(k||F.w));
/* 規模：標高差・リフト数・コース数から（公式の数がなければ、地図の線の数） */
const SZ=['大','中','小'];
const size=o=>{const l=o.lf||(o.m?o.m[1]:0),c=o.c||(o.m?o.m[0]:0),v=o.el?o.el[1]-o.el[0]:0;return v>=500&&(l>=6||c>=12)?0:v>=200||l>=3||c>=8?1:2;};
const $=s=>root.querySelector(s);

/* ---------- 天気 → 新雪・天気の A/B/C ---------- */
const Api=window.NatureApi,Q=window.NatureSet.Q;let wxR=null;   /* wxR＝いま出している予報の、時刻と新しさ */
const frac=t=>t<=0?1:t>=2?0:1-t/2;   /* 気温から、雪で降る割合 */
/* 水1mmが何cmの雪になるか。寒いほど軽くかさばる。2026/12/25〜30 の道内アメダス（積雪計のある114地点）の実測に合わせた */
const rate=U.snowRate;
/* 山頂の高さの風（js/ridge.js。WEATHER の「稜線の風」と同じ計算） */
const topWind=(o,h,i)=>i==null?null:window.NatureRidge.wind(h,i,o.el?o.el[1]:300)[0];
function digest(o,h){
  const ix={};h.time.forEach((t,i)=>ix[t.slice(0,13)]=i);const at=(d,n)=>{const k=new Date(Date.parse(d+'T00:00:00Z')+n*36e5).toISOString().slice(0,13);return ix[k];};
  const v=(k,i)=>i==null?null:h[k][i];
  /* a時の次の1時間 〜 b時（降水量は「その時刻までの1時間」の合計） */
  const sum=(d,a,b,f)=>{let s=0,n=0;for(let k=a+1;k<=b;k++){const i=at(d,k),p=v('precipitation',i),t=v('temperature_2m',i);if(p==null||t==null)continue;n++;s+=f(p,t);}return n>=(b-a)*.8?s:null;};
  const sn=(p,t)=>p*rate(t)*frac(t),rn=(p,t)=>p*(1-frac(t));const out={};
  for(const d of days){
    const s1=sum(d,-15,9,sn),s2=sum(d,-39,-15,sn),ds=sum(d,9,16,sn),dr=sum(d,9,16,rn);if(s1==null||ds==null)continue;
    let t0=99,t1=-99,wm=0,cl=0,n=0,fog=0,th=false,nw=0;for(let k=9;k<=16;k++){const i=at(d,k),t=v('temperature_2m',i);if(t==null)continue;n++;t0=Math.min(t0,t);t1=Math.max(t1,t);const w=topWind(o,h,i);if(w!=null){wm=Math.max(wm,w);nw++;}cl+=v('cloud_cover',i)||0;const c=v('weather_code',i);if(c===45||c===48)fog++;if(c>=95)th=true;}
    if(n<6||nw<6)continue;cl/=n;
    const hr=[];for(let k=6;k<=21;k+=3){const i=at(d,k),t=v('temperature_2m',i);if(t==null)continue;const w=topWind(o,h,i);const a=sum(d,k-3,k,sn)||0,b=sum(d,k-3,k,rn)||0;hr.push([k,Math.round(t),w==null?null:Math.round(w),+a.toFixed(1),+b.toFixed(1),v('cloud_cover',i)]);}
    out[d]=judge({s1,s2:s2||0,ds,dr,t0:Math.round(t0),t1:Math.round(t1),w:Math.round(wm),cl:Math.round(cl),fog:fog>=3,th,hr});
  }
  return out;
}
/* 1時間ごとの降雪(0.01cm)。「過去○時間・これから○時間」の合計に使う */
function hourly(h){return {t:h.time[0].slice(0,13),v:h.time.map((_,i)=>{const p=h.precipitation[i],t=h.temperature_2m[i];return p==null||t==null?null:Math.round(p*100*rate(t)*frac(t));})};}
/* 表示する数字（四捨五入）と評価が食い違わないよう、丸めた値で決める */
const wg=(c,w)=>{const r=Math.round(c);return r>=w.A?0:r>=w.B?1:2;};
function winEst(o,w){const S=sn[o.id];if(!S)return null;const n=Math.floor((Date.now()+9*36e5-Date.parse(S.t+':00:00Z'))/36e5);let s=0;for(let i=n+w.a+1;i<=n+w.b;i++){const v=S.v[i];if(v==null)return null;s+=v;}return s/100;}
/* 過去は「ふもとの実測」と「山の推定」の多いほう、これからは推定。src=実測のときの観測所 */
function winAll(o,w){const e=winEst(o,w),a=am[o.id],m=a&&w.b===0?a[w.k]:null;if(m!=null&&(e==null||m>=e))return {c:m,src:a.n};return e==null?null:{c:e,src:''};}
/* いま選んでいる期間と日の、評価一式。snow=その期間の降雪(cm), ns=新雪の評価, g=総合 */
function ev(o,k){const x=wx[o.id]&&wx[o.id][day],w=win(k);if(!x)return null;if(w.k==='d')return {x,snow:x.s1,nx:x.s1+x.s2/2,ns:x.ns,g:x.g,p:x.p};
  const v=winAll(o,w);if(!v)return null;const c=v.c,ns=wg(c,w);return {x,src:w.b===0?(v.src?'実測 '+v.src:'推定'):'',snow:c,nx:c,ns,...total(ns,x.wt,c,x.w)};}
/* 評価に使った新雪の量。画面の「24時間」の数字と違うときだけ出す。15cm・5cm の境目の近くは、四捨五入で評価と食い違って見えないよう小数で書く（評価そのものは judge のまま） */
function evN(s,nx){const a=Math.round(s),r=Math.round(nx),t=[15,5].some(v=>nx<v&&r>=v)?(Math.floor(nx*10)/10).toFixed(1):String(r);return t===String(a)?'':t;}
const evS=(s,nx)=>{const t=evN(s,nx);return t?`<small class="skev">評価 ${t}cm</small>`:'';};
function total(ns,wt,nx,w){const p=(2-ns)+(2-wt);return {g:wt===2?2:p>=3?0:p>=2?1:2,p:p*100+Math.min(60,nx)-w/4-(wt===2?300:0)};}
/* 評価の決まり（ページの下の「評価の決め方」と同じにしておく） */
function judge(x){
  const nx=x.s1+x.s2/2;x.ns=nx>=15?0:nx>=5?1:2;
  const bad=[],mid=[];
  if(x.dr>=1)bad.push('日中に雨');if(x.w>=20)bad.push('山頂付近の風が強い（リフトが止まりやすい）');if(x.th)bad.push('雷のおそれ');
  if(x.w>=12&&x.w<20)mid.push('山頂付近はやや風が強い');if(x.t1>=3)mid.push('気温が高く雪が重い');if(x.ds>=5)mid.push('日中も雪で見通しが悪い');if(x.fog)mid.push('霧で見通しが悪い');if(x.t0<=-15)mid.push('冷え込みが厳しい');
  if(x.dr>=.3&&x.dr<1)mid.push('小雨がまじる');
  x.wt=bad.length?2:mid.length?1:0;x.why=bad.concat(mid);
  Object.assign(x,total(x.ns,x.wt,nx,x.w));
  x.ic=x.th?'thunder':x.dr>=.5&&x.dr*1.3>=x.ds?'rain':x.ds>=1?'snow':x.fog?'fog':x.cl<25?'sun':x.cl<70?'partly':'cloud';
  return x;
}
const IC={sun:'晴れ',partly:'晴れ時々くもり',cloud:'くもり',fog:'霧',rain:'雨',snow:'雪',thunder:'雷'};
const icon=k=>`<svg class="skic" role="img" aria-label="${IC[k]}"><use href="#i-${k}"/></svg>`;
/* 近くのアメダス（気象庁）の積雪と降雪。過去の新雪に使う。20km以内に積雪計がなければ使わない */
const AMK='nature.ski.am.v1',AMD='https://www.jma.go.jp/bosai/amedas/';let am={};
async function loadAm(){
  try{const c=JSON.parse(localStorage.getItem(AMK));if(c&&Date.now()-c.t<36e5){am=c.v;return;}}catch(e){}
  const get=async(u,j)=>{const ac=new AbortController(),t=setTimeout(()=>ac.abort(),20000);try{const r=await fetch(AMD+u,{signal:ac.signal});if(!r.ok)throw new Error(r.status);return j?await r.json():await r.text();}finally{clearTimeout(t);}};
  try{
    const lt=(await get('data/latest_time.txt')).trim().slice(0,13),st=h=>new Date(Date.parse(lt+':00:00Z')-h*36e5).toISOString().slice(0,13).replace(/[-T]/g,'')+'0000';
    if(Date.now()+9*36e5-Date.parse(lt+':00:00Z')>4*36e5)return;/* 観測が止まっているときは、古い値を出さない */
    const [tb,m,y]=await Promise.all([get('const/amedastable.json',1),get('data/map/'+st(0)+'.json',1),get('data/map/'+st(24)+'.json',1).catch(()=>null)]);
    const ok=v=>v&&v[0]!=null&&v[1]===0?v[0]:null,S=[];
    for(const k in m){const q=m[k],b=tb[k];if(!b||b.lat[0]<41||ok(q.snow)==null||ok(q.snow24h)==null)continue;const p=y&&y[k]&&ok(y[k].snow)!=null?ok(y[k].snow24h):null;
      S.push({id:k,n:b.kjName,la:b.lat[0]+b.lat[1]/60,lo:b.lon[0]+b.lon[1]/60,alt:b.alt,d:q.snow[0],p12:ok(q.snow12h),p24:q.snow24h[0],p48:p==null?null:q.snow24h[0]+p});}
    const r={};for(const o of J.list){let b=null,bk=20;for(const s of S){const k=window.NatureDrive.hav(o.lat,o.lon,s.la,s.lo);if(k<bk){bk=k;b=s;}}if(b)r[o.id]={...b,km:Math.round(bk),h:+lt.slice(11,13)};}
    am=r;try{localStorage.setItem(AMK,JSON.stringify({t:Date.now(),v:r}));}catch(e){}
  }catch(e){/* 実測が取れないときは、推定だけで出す（画面に「推定」と書く） */}
}
let busy=null,wxWhy='',wxLim=null;
async function loadWx(list){
  const need=list.filter(o=>!wx[o.id]);if(!need.length)return;
  if(busy)await busy.catch(()=>{});const nd=need.filter(o=>!wx[o.id]);if(!nd.length)return;
  wxErr=false;
  busy=(async()=>{
    /* 保存・使い回し・古い予報の扱いは js/api.js。ここでは、届いた1時間ごとの値から評価を計算する */
    const r=await Api.get(Q.ski(nd));let miss=0;
    r.list.forEach((a,k)=>{if(!a){miss++;return;}wx[nd[k].id]=digest(nd[k],a.hourly);sn[nd[k].id]=hourly(a.hourly);});
    if(!wxR||r.stale||r.at<wxR.at)wxR=r;wxAt=wxR.at;if(miss){wxErr=true;wxWhy=r.why;wxLim=r.limit;}
  })();
  try{await busy;}catch(e){wxErr=true;wxWhy=window.NatureApi.msg(e);wxLim=e.limit;}finally{busy=null;}
}

/* ---------- 期間と料金 ---------- */
const inR=(a,b,d)=>(!a||d>=a)&&(!b||d<=b);
function state(o,d){const s=o.s;if(!s)return {k:'x',t:o.sn?o.sn:'今季の日程は未確認'};if(!s[0])return {k:'x',t:'オープン日は未定'+(s[1]?'（'+md(s[1])+'まで）':'')};if(d<s[0])return {k:'b',t:md(s[0])+' オープン予定'};if(s[1]&&d>s[1])return {k:'e',t:'今季は終了（'+md(s[1])+'まで）'};return {k:'o',t:(s[1]?md(s[1])+'まで':o.sn||'営業期間中')};}
function period(o,d){if(!o.p)return null;const we=/[土日]/.test(wd(d));const p=o.p.filter(p=>(p.a||p.b)&&inR(p.a,p.b,d));if(p.length)return p[0];
  const f=o.p.filter(p=>!p.a&&!p.b);if(f.length>1)return f.find(p=>we?/土日/.test(p.t):/平日/.test(p.t))||f[0];return f[0]||null;}
const n0=v=>Array.isArray(v)?(typeof v[0]==='number'&&v[0]?v[0]:v[1]):v;
/* 一覧に出す「大人1日」の値段 */
function price(o,d){const p=period(o,d);if(!p)return null;const r=p.r.find(r=>/1日|日中券|全日|8時間/.test(r[0]))||p.r[0];const v=r[1];if(!v)return null;return {n:n0(v),w:Array.isArray(v)&&v[0]?v[1]:0,l:/^1日券/.test(r[0])?'':r[0].replace(/（.*/,''),day:/1日|日中|全日|8時間/.test(r[0]),old:/2025-26/.test(p.t)};}
const ref=(o,k)=>o.ref&&o.ref.includes(k)?'<i class="skrf" title="公式の文章では確認できなかった参考値">※</i>':'';
const cnt=(o,k)=>k==='c'?(o.c?o.c+'<small class="skun">コース</small>'+ref(o,'c'):o.m&&o.m[0]?o.m[0]+'<small class="skun">コース</small><i class="skrf" title="地図の線から">図</i>':'—'):(o.lf?o.lf+'<small class="skun">基</small>'+ref(o,'lf'):o.m&&o.m[1]?o.m[1]+'<small class="skun">基</small><i class="skrf" title="地図の線から">図</i>':'—');
const len=m=>m>=1000?(m/1000).toFixed(m%1000&&m<10000?1:0)+'km':m+'m';
const badge=(g,c='')=>g==null?`<span class="skg n ${c}">–</span>`:`<span class="skg g${GR[g]} ${c}">${GR[g]}</span>`;

/* ---------- 画面 ---------- */
function mount(el){
  root=el;
  el.innerHTML=`${window.NatureBand.head('ski','Nature SKI RESORT')}
<section class="band skb1"><div class="wrap">
  <div class="skhd pgt"><h2><span id="skH">今日のゲレンデ</span><button type="button" class="tq" data-tip="ski-abc" aria-label="A・B・C の意味">?</button></h2></div>
  <div class="pgt"><p class="status" id="skStat" role="status">読み込み中…</p></div>
  <div class="seg skdays" id="skDays" role="group" aria-label="見る日"></div>
  <div class="skwin"><div class="seg" id="skW" role="group" aria-label="新雪を見る期間"><span>新雪</span>${WIN.map(w=>`${w.k==='p12'?'<span>過去</span>':w.k==='f24'?'<span>今後</span>':''}<button type="button" data-w="${w.k}" aria-pressed="${w.k===F.w}" aria-label="${w.n}">${w.k==='d'?'朝まで':w.k.slice(1)+'h'}</button>`).join('')}</div></div>
  <div class="skctl">
    <select id="skS" aria-label="並び順"><option value="cond">評価がよい順</option><option value="snow">新雪が多い順</option><option value="near">出発地から近い順</option><option value="price">1日券が安い順</option><option value="course">コースが多い順</option><option value="long">コースが長い順</option></select>
    <input id="skQ" class="skq" type="search" placeholder="名前で探す" aria-label="名前で探す" autocomplete="off" enterkeyhint="search">
    <span class="skfv"><label class="skck"><input id="skF" type="checkbox" aria-label="お気に入りだけ"> <span aria-hidden="true">★だけ</span><small id="skFN"></small></label><button type="button" class="btn" id="skC" aria-label="お気に入りを比べる">★を比較</button><button type="button" class="btn" id="skCS">選んで比較</button></span>
  </div>
  <details class="skmore" id="skMore"><summary>条件<span id="skMoreN"></span></summary><div class="skctl">
    <select id="skM" aria-label="新雪の量"></select>
    <select id="skZ" aria-label="規模"><option value="">大・中・小</option><option value="0">大</option><option value="1">中</option><option value="2">小</option><option value="01">大と中</option></select>
    <select id="skR" aria-label="地域">${REG.map(r=>`<option value="${r[0]}">${r[1]}</option>`).join('')}</select>
    <select id="skV" aria-label="車での時間"><option value="0">車で何時間でも</option><option value="60">車で1時間以内</option><option value="90">車で1時間30分以内</option><option value="120">車で2時間以内</option><option value="180">車で3時間以内</option></select>
    <select id="skX" aria-label="こだわり"><option value="">こだわりなし</option>${Object.keys(XT).map(k=>`<option value="${k}">${XT[k][0]}</option>`).join('')}</select>
    <label class="skck"><input id="skN" type="checkbox"> ナイター</label>
    <label class="skck"><input id="skA" type="checkbox"> 営業前・日程未確認も</label>
  </div></details>
  <p id="skCnt" class="note" role="status"></p>
  <div id="skOld"></div>
  <div id="skErr" hidden><p class="err">天気の予報を取得できませんでした。評価は出していません。</p><button type="button" class="btn" id="skRe">もう一度取得する</button></div>
  <div class="skth" aria-hidden="true"><span>評価</span><span>スキー場</span><span id="skTS">新雪</span><span>天気</span><span>大人1日券</span><span>コース</span><span>リフト</span><span>最長</span><span>駐車場</span></div>
  <ul class="sklist" id="skL"></ul>
  <div class="sktray" id="skTray" hidden></div>
</div></section>
<section class="band alt"><div class="wrap"><h2>地図${window.NatureQ('文字は評価、丸の大きさはスキー場の規模です。押すと、名前と立体地図への入口が出ます。スマホでは2本指で動かせます。')}</h2><div id="skMap" class="skmap" aria-label="スキー場の地図"></div></div></section>
<section class="band"><div class="wrap skabout">
  <details><summary>評価の決め方</summary><div>${ABC()}</div></details>
  <details><summary>画面の見方</summary><ul>
    <li><b>上の絵</b>：規模の大きいゲレンデを、西から東へ並べた断面図です。高さは、ふもとと山頂の実際の標高。A・B・Cは選んだ日の評価です。</li>
    <li><b>新雪</b>：その日の朝9時までの24時間に、新しく積もる雪の予想です。予報の降水量を、気温に合わせて1mm＝1.2〜1.7cmで換算した目安です（2026年12月25〜30日の道内アメダス114地点の実測に合わせました。検証は5日分だけです）。局地的な大雪は外れやすく、少なめに出ることがあります。小さな「<b>評価 ○cm</b>」は、A・B・C を決めるのに使った量（この24時間＋その前の24時間の半分）です。上の数字と同じときは省きます。</li>
    <li><b>規模</b>：<b>大</b>＝標高差500m以上で、リフト6基以上かコース12以上。<b>中</b>＝標高差200m以上、リフト3基以上、コース8以上のどれか。<b>小</b>＝それ以外。このページが決めた分け方で、公式の分類ではありません。</li>
    <li><b>天気（9〜16時）</b>：山の中腹の最高／最低気温と、山頂付近でいちばん強い風です。地形で強まる風は含みません。</li>
    <li><b>大人1日券</b>：選んだ日の時期の、窓口の値段です。下に小さく出る額は、WEBなどで買うときの値段です。</li>
    <li><b>※</b>：公式サイトの文章では確かめられず、まとめサイトなどで見た<b>参考値</b>です。<b>図</b>：地図データの線から数えた・測ったもので、公式の数と違うことがあります。最長は、つながった1本の線の長さです。</li>
    <li><b>立体地図</b>：国土地理院の標高タイルと空中写真を立体にし、コースとリフトの線を重ねています。地図の種類は「雪山」（写真を雪の色にしたもの）「イラスト」（標高データから描いた、高さを強調した絵。木の位置は実際とは違います）「地形図」「空中写真」から選べます。<span class="skdot" style="--c:${DC[0]}"></span>初級　<span class="skdot" style="--c:${DC[1]}"></span>中級　<span class="skdot" style="--c:${DC[2]}"></span>上級　<span class="skdot" style="--c:${DC[3]}"></span>記録なし。難しさは地図データの記録で、公式の区分と違うことがあります。新しいコースや、閉鎖中のコースは反映されていません。</li>
    <li><b>☆</b>：押すとお気に入りに入ります（この端末のブラウザにだけ保存）。2か所以上で「お気に入りを比べる」が使えます。</li>
    <li><b>＋比較</b>：押すと比べるスキー場に入ります（6か所まで）。画面の下の「比べる」か「選んで比べる」で、並べた表を開きます。</li>
    <li><b>スキー場の名前（詳しい画面の上）</b>：押すと、料金・営業・コース数などのまとめが開きます。</li>
    <li><b>リフト・コースの運行状況</b>：スキー場の公式サイトの、当日の状況が載るページを開きます（新しいタブ）。このサイトには状況を写していません（古い情報を出さないためです）。ボタンがない所は、そのページを見つけられなかった所です。</li>
    <li><b>カメラ</b>：公式サイト（または公式サイトが案内しているページ）を開きます。見つけられなかった所は「カメラ検索」になります。映る時間や休止は、開いた先で確かめてください。</li>
    <li><b>公式MAP</b>：スキー場が出している公式の地図のページを開きます。見つけられなかった所は「MAP検索」になります。</li>
    <li><b>絵地図</b>：地形・地図・航空写真のデータから、この場で描く雪山の図です。「スマホ」は縦長、「PC」は横長。「保存」でスマホに画像を入れておくと、ゲレンデで電波がなくても見られます。データにないコース名・駐車場・施設は描きません。</li>
    <li><b>麓・左・右・上</b>：立体地図を、その方向から見た向きにします。＋で近づき、－で離れます。</li>
    <li><b>⛶ 全画面</b>：立体地図を画面いっぱいに表示します。「× 閉じる」で戻ります。</li>
    <li><b>5日間の印</b>：名前の下に並ぶ小さなA・B・Cは、日ごとの総合評価（朝までの新雪と天気）です。</li>
    <li><b>移動時間</b>：出発地（Nature Mt.DATA で変えられます）からの下道の目安です。11〜4月は「冬道の目安」として、約1.3倍にしています。吹雪や凍結で、さらに時間がかかることがあります。</li></ul></details>
  <details><summary>データの出どころと注意</summary><ul>
    <li id="skSrc"></li>
    <li>料金・期間・駐車場・お得なプランは、各スキー場や市町村の<b>公式サイト</b>を <span id="skChk"></span> に調べたものです。値段や営業は、雪や天候で変わります。<b>出かける前に、必ず公式サイトで確かめてください。</b></li>
    <li>「12/30 オープン」などの状態は、調べた日のものです。リフトの運休・コースの閉鎖など、当日の状況は、各スキー場の「リフト・コースの運行状況」のボタンから公式サイトで見てください。</li>
    <li>コースとリフトの線：© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>（ODbL）。長さ・標高差・斜度は、その線と国土地理院の標高から計算した目安です。</li>
    <li>地形と写真：<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>（標高タイル・シームレス空中写真）を加工。</li>
    <li>天気：<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>（CC BY 4.0）。1日4回、前もって作った予報（12時間以内）を使います。ないときは、この端末で取得して2時間使い回します。過去の降雪と積雪：<a href="https://www.jma.go.jp/bosai/amedas/" target="_blank" rel="noopener">気象庁アメダス</a>。</li>
    <li>コースの外や、旭岳・黒岳のような山岳の雪には、雪崩の危険があります。<a href="https://data.nadare.jp/avalanche_informations" target="_blank" rel="noopener">日本雪崩ネットワークの雪崩情報</a>を確かめ、スキー場のルールに従ってください。</li>
    <li>地図には載っていても、今季の営業を確かめられなかった所（あさひ・千歳市民・初山別・森町民・木古内など）と、今季休業のニヤマ高原・クラッセ・M's Ashibetsu は載せていません。</li></ul></details>
</div></section>`;
  days=[0,1,2,3,4].map(n=>iso(jst(n)));day=jst().getUTCHours()>=16?days[1]:days[0];
  $('#skDays').innerHTML=days.map((d,i)=>`<button type="button" data-d="${d}" aria-pressed="${d===day}">${i===0?'今日 ':i===1?'明日 ':''}${md(d)}<small>(${wd(d)})</small></button>`).join('');
  $('#skDays').onclick=e=>{const b=e.target.closest('[data-d]');if(!b)return;day=b.dataset.d;$('#skDays').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));update();};
  $('#skMore').open=matchMedia('(min-width:900px)').matches;
  $('#skV').onchange=e=>{F.mv=+e.target.value;update(true);};$('#skX').onchange=e=>{F.x=e.target.value;update();};$('#skF').onchange=e=>{F.f=e.target.checked;update(true);};$('#skC').onclick=()=>compare('fav');$('#skCS').onclick=()=>compare('sel');
  $('#skTray').onclick=e=>{const r=e.target.closest('[data-rm]');if(r)return setCmp(r.dataset.rm);if(e.target.closest('[data-go]'))return compare('sel');if(e.target.closest('[data-clr]')){cmp=[];try{localStorage.removeItem('nature.ski.cmp.v1');}catch(x){}cmpUI();}};
  const setM=()=>{const w=win(),a=w.A||15,b=w.B||5;$('#skM').innerHTML=`<option value="">新雪の量を問わない</option><option value="1">新雪 ${b}cm〜</option><option value="0">新雪 ${a}cm〜</option>`;$('#skM').value=F.min;};setM();
  $('#skW').onclick=e=>{const b=e.target.closest('[data-w]');if(!b)return;F.w=b.dataset.w;$('#skW').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));setM();update();};
  $('#skM').onchange=e=>{F.min=e.target.value;update();};$('#skZ').onchange=e=>{F.z=e.target.value;update();};
  $('#skR').onchange=e=>{F.r=e.target.value;update(true);};$('#skS').onchange=e=>{F.sort=e.target.value;update();};
  $('#skQ').oninput=e=>{F.q=e.target.value.trim();draw();clearTimeout(qT);qT=setTimeout(update,700);};
  $('#skN').onchange=e=>{F.nt=e.target.checked;update();};$('#skA').onchange=e=>{F.all=e.target.checked;update();};
  $('#skRe').onclick=()=>update();
  $('#skL').onclick=e=>{const c=e.target.closest('[data-cmp]');if(c)return setCmp(c.dataset.cmp);const v=e.target.closest('[data-fav]');if(v){setF(v.dataset.fav);if(F.f)update();else{v.outerHTML=star(v.dataset.fav);favN();}return;}const b=e.target.closest('[data-id]');if(b)open(b.dataset.id);};
  window.NatureTip.reg('ski-abc',()=>`<p class="tiph">A・B・C の意味</p>${ABC()}`);
  Promise.all([window.NatureData.load('ski'),window.NatureData.load('ski-cam').catch(()=>({})),window.NatureData.load('ski-cmap').catch(()=>({})),window.NatureData.load('ski-about').catch(()=>({})),window.NatureData.load('ski-ops').catch(()=>({}))]).then(([j,c,cm,ab,op])=>{
    OPS=op.url||{};
    CAM=c.url||{};CMAP=cm.url||{};ABOUT=ab.list||{};J=j;$('#skStat').parentNode.hidden=true;$('#skSrc').textContent=`${j.list.length}か所を掲載。料金などは ${j.season} シーズン、${md(j.checked)} におもに公式サイトで確認しました。`;
    $('#skChk').textContent=j.checked.replace(/-/g,'/');update(true);cmpUI();loadAm().then(()=>{draw();if(dlg&&dlg.open&&dlg.dataset.id){const o=J.list.find(x=>x.id===dlg.dataset.id);if(o)wxBox(o);}});
    const r=new URLSearchParams(location.search).get('r');if(r&&j.list.some(o=>o.id===r))open(r);
    window.NatureDrive.ensure(j.list.map(o=>({id:'ski-'+o.id,lat:o.lat,lon:o.lon,th:[{kind:'t',lat:o.th[0],lon:o.th[1],name:o.n}]}))).then(m=>{drive=m;draw();}).catch(()=>{});
  }).catch(()=>{$('#skStat').textContent='スキー場のデータを読み込めませんでした。通信を確かめて、再読み込みしてください。';$('#skStat').classList.add('err');});
}
let qT=0;
function favN(){$('#skFN').textContent=fav.length?`（${fav.length}）`:'';$('#skC').disabled=fav.length<2;const n=[F.min!=='',F.z,F.r,F.mv,F.x,F.nt,F.all].filter(Boolean).length;$('#skMoreN').textContent=n?`（${n}）`:'';}
const ABC=()=>`<table class="sktab"><thead><tr><th></th><th>新雪</th><th>天気（9〜16時）</th></tr></thead><tbody>
<tr><th>${badge(0)}</th><td>15cm以上</td><td>下のどれにも当てはまらない</td></tr>
<tr><th>${badge(1)}</th><td>5cm以上</td><td>山頂付近の風 12m/s以上、最高気温 3℃以上、日中の雪 5cm以上、小雨、霧、最低 −15℃以下</td></tr>
<tr><th>${badge(2)}</th><td>5cm未満</td><td>雨 1mm以上、山頂付近の風 20m/s以上、雷</td></tr></tbody></table>
<p class="skm">総合：<b>A</b>＝新雪と天気が「AとA」か「AとB」　<b>B</b>＝「BとB」か「AとC」　<b>C</b>＝それ以外と、天気がC の日（新雪が多くても、荒れた日はC）。新雪は、朝9時までの24時間に、その前の24時間の半分を足した量で決めます。「新雪を見る期間」を変えると、下の表の量で決め直します。新雪がなくても天気がA なら、圧雪コースを気持ちよく滑れる「B」です。予報から出した目安で、公式の評価ではありません。</p>
<table class="sktab"><thead><tr><th>新雪を見る期間</th><th>A</th><th>B</th><th>C</th></tr></thead><tbody>${WIN.slice(1).map(w=>`<tr><th>${w.n}</th><td>${w.A}cm以上</td><td>${w.B}cm以上</td><td>${w.B}cm未満</td></tr>`).join('')}</tbody></table>
<p class="skm">期間は、いまの時刻からの時間です。過去の量は、20km以内のアメダス（気象庁・ふもと）の実測と、予報モデルの推定の、多いほうです。どちらを使ったかを、量の下に書いています。天気（9〜16時）の評価は、選んだ日のものを使います。</p>`;
function base(){
  const q=U.fold(F.q);
  return J.list.filter(o=>(!F.r||o.r===F.r)&&(!F.nt||o.nt)&&(!q||U.fold(o.n+o.ct).includes(q))&&(!F.f||isF(o.id))&&(F.all||F.f||q||state(o,day).k==='o')&&(!F.z||F.z.includes(size(o)))&&(!F.mv||(DR(o)&&DR(o).min<=F.mv))&&(!F.x||XT[F.x][1](o)));
}
/* こだわりの条件。難しさの割合は、地図の線の長さから */
const part=(o,i)=>{const m=o.m&&o.m[2],t=m?m[0]+m[1]+m[2]:0;return t>=200?m[i]/t:0;};
const XT={kid:['小学生が無料',o=>!!o.kf],beg:['初級コースが半分以上',o=>part(o,0)>=.5],exp:['上級コースが3割以上',o=>part(o,2)>=.3],car:['駐車場が無料',o=>/^無料/.test(o.cf||'')]};
function picked(){const L=base();return F.min===''?L:L.filter(o=>{const e=ev(o);return e&&e.ns<=+F.min;});}
const W1=o=>ev(o),DR=o=>drive&&drive.get('ski-'+o.id);
function sorted(L){
  const big=o=>(o.m?o.m[2].reduce((a,b)=>a+b,0):0),k={cond:o=>W1(o)?-W1(o).p:1e4,snow:o=>W1(o)?-W1(o).nx:1e4,near:o=>DR(o)?DR(o).min:1e9,price:o=>{const p=price(o,day);return p&&p.day&&typeof p.n==='number'?Math.min(p.n,p.w||1e9):1e9;},course:o=>-(o.c||(o.m?o.m[0]:0)),long:o=>-(o.mx||o.ml||0)}[F.sort];
  return L.slice().sort((a,b)=>k(a)-k(b)||big(b)-big(a));
}
async function update(fit){
  if(!J)return;draw(fit);const L=base();
  if(L.some(o=>!wx[o.id])){$('#skErr').hidden=true;await loadWx(L);draw();}
  $('#skErr').hidden=!wxErr;{const no=L.filter(o=>!wx[o.id]).length,old=wxR&&wxR.stale;$('#skErr .err').textContent=(no<L.length?`${no}か所の予報を取得できませんでした。`:'天気の予報を取得できませんでした。')+(old?'':wxWhy+'。');$('#skRe').hidden=wxLim==='day';}
  $('#skOld').innerHTML=Api.note(wxR);
}
function draw(fit){
  if(!J)return;const B=base(),L=sorted(picked()),w0=win(),i=days.indexOf(day);
  $('#skH').textContent=(i===0?'今日':i===1?'明日':md(day)+'（'+wd(day)+'）')+'のゲレンデ';
  const g=[0,1,2].map(x=>L.filter(o=>W1(o)&&W1(o).g===x).length),got=g[0]+g[1]+g[2];
  $('#skTS').textContent=w0.k==='d'?'新雪':w0.n+'の雪';$('#skCnt').innerHTML=`${L.length}か所`+(got?`　A <b>${g[0]}</b>・B <b>${g[1]}</b>・C <b>${g[2]}</b>`:'')+(busy||(!wxErr&&!B.some(o=>wx[o.id])&&B.length)?'　予報を取得中…':'')+(wxAt&&got?`　<span>${Api.when(wxR)}・おまかせの値</span>`:'')+(drive&&drive.size?`　<span>車は${window.NatureDrive.roadNote()}</span>`:'');
  $('#skL').innerHTML=L.map(row).join('')||'<li class="empty">当てはまるスキー場がありません。'+(F.f&&!fav.length?'スキー場の ☆ を押すと、お気に入りに入ります。':'条件をゆるめてください。')+'</li>';
  favN();drawMap(L,fit);hero();
}
/* 頭の絵：規模の大きいゲレンデ。文字は選んだ日の評価 */
let heroK='';
function hero(){
  const A=J.list.filter(o=>o.el&&size(o)<2).sort((a,b)=>size(a)-size(b)||(b.el[1]-b.el[0])-(a.el[1]-a.el[0])).slice(0,14).map(o=>{const w=wx[o.id]&&wx[o.id][day];return {n:o.n.replace(/^(ニセコ東急 グラン・|ニセコ ?|星野リゾート |国設 |大雪山 )/,'').replace(/(リゾート|スキーリンクス|国際|ロープウェイ)$/,'').replace(/^サッポロ/,''),lon:o.lon,base:o.el[0],top:o.el[1],g:w?GR[w.g]:''};});
  const k=JSON.stringify(A);if(k!==heroK){heroK=k;window.NatureBand.set('ski',A);}
}
/* 5日間の評価を1行で（朝までの新雪と天気） */
const week=o=>{const w=wx[o.id];return w?`<span class="skw5">${days.map(d=>`<span class="${d===day?'on':''}"><small>${md(d).split('/')[1]}日</small>${badge(w[d]?w[d].g:null,'mini')}</span>`).join('')}</span>`:'';};
function row(o){
  const e=W1(o),w=e&&e.x,st=state(o,day),p=price(o,day),dr=DR(o);
  return `<li${OPS[o.id]?' class="hasops"':''}><div class="skli">${star(o.id)}<button type="button" class="skcb" data-cmp="${o.id}" aria-pressed="${inC(o.id)}" aria-label="${esc(o.n)}を比べる">${inC(o.id)?'✓比較':'＋比較'}</button><button type="button" class="skrow" data-id="${o.id}">
<span class="c0">${badge(e?e.g:null,'big')}</span>
<span class="c1"><b>${esc(o.n)}</b><small><i class="sksz z${size(o)}">${SZ[size(o)]}</i>${esc(o.ct)}${dr?'・車'+U.fmtMin(dr.min).replace('約',''):''}</small>${(t=>t?`<small class="st ${st.k}">${t}</small>`:'')([st.t==='営業期間中'?'':esc(st.t),o.nt&&st.k==='o'?'ナイター':''].filter(Boolean).join('・'))}${week(o)}</span>
<span class="c2">${e?`<b>${Math.round(e.snow)}<small>cm</small></b>${evS(e.snow,e.nx)}${e.src?`<small>${esc(e.src)}</small>`:''}`:'—'}</span>
<span class="c3">${w?`${icon(w.ic)}<span><b>${w.t1}<small>／</small>${w.t0}<small>℃</small></b><small>風${w.w}m/s</small></span>`:'—'}</span>
<span class="c4">${p?`<b>${yen(p.n)}</b>${p.w?`<small>${esc(o.wl||'WEB')} ${yen(p.w)}</small>`:''}${p.l?`<small>${esc(p.l)}</small>`:''}${p.old?'<small>昨季</small>':''}`:'<small>公式で</small>'}</span>
<span class="c5" data-l="コース">${cnt(o,'c')}</span><span class="c6" data-l="リフト">${cnt(o,'l')}</span>
<span class="c7${o.mx||o.ml?'':' nil'}" data-l="最長">${o.mx?len(o.mx)+ref(o,'mx'):o.ml?len(o.ml)+'<i class="skrf" title="地図の線から">図</i>':'—'}</span>
<span class="c8${o.car||o.cf?'':' nil'}" data-l="駐車">${o.car?o.car.toLocaleString('ja-JP')+'<small>台</small>'+ref(o,'car'):o.cf?esc(o.cf):'—'}</span>
</button></div>${opsBtn(o,'skopl','運行状況')}</li>`;
}
/* 地図の吹き出しに出す、料金と時間 */
function popFee(o){const p=price(o,day),st=state(o,day),free=!o.p&&o.d&&/無料/.test(o.d[0]);
  const fee=p?`大人${esc(p.l||'1日券')} <b>${yen(p.n)}</b>${o.pr?'<i class="skrf" title="参考値">※</i>':''}${p.w?`（${esc(o.wl||'WEB')} ${yen(p.w)}）`:''}${p.old?'（昨季の値段）':''}`:free?esc(o.d[0]):'料金は公式サイトで確認';
  return `<div class="skpop">${st.k==='o'?'':`<div>${esc(st.t)}</div>`}<div>${fee}</div><div>営業時間 ${o.hr?esc(o.hr):'公式サイトで確認'}</div>${o.nt?`<div>ナイター ${esc(o.nt)}</div>`:''}</div>`;}
function drawMap(L,fit){
  if(!window.L)return;const G=window.L;
  if(!map){map=G.map($('#skMap'),{scrollWheelZoom:false,dragging:!G.Browser.mobile,minZoom:6,maxZoom:14,zoomSnap:.5}).setView([43.3,142.6],7);
    G.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',{maxZoom:14,attribution:'<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>'}).addTo(map);marks=G.layerGroup().addTo(map);
    $('#skMap').addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(b)open(b.dataset.id);});}
  marks.clearLayers();
  for(const o of L.slice().reverse()){const w=W1(o),k=w?GR[w.g]:'n',z=size(o),px=[32,26,20][z];
    G.marker([o.lat,o.lon],{icon:G.divIcon({className:'skpin z'+z+' g'+k,html:w?GR[w.g]:'–',iconSize:[px,px]}),title:o.n,alt:o.n+(w?' 評価'+GR[w.g]:''),zIndexOffset:(2-z)*1000+(w?(2-w.g)*100:0)})
     .bindPopup(`<b>${esc(o.n)}</b><br>${w?`${win().k==='d'?'新雪':win().n+'の雪'} ${Math.round(w.snow)}cm・風 ${w.x.w}m/s・${w.x.t1}／${w.x.t0}℃<br>`:''}${popFee(o)}<button type="button" class="btn" data-id="${o.id}">くわしく見る</button>`).addTo(marks);}
  if(fit&&L.length)map.fitBounds(G.latLngBounds(L.map(o=>[o.lat,o.lon])),{padding:[30,30],maxZoom:10,animate:false});
}

/* ---------- お気に入りを並べて比べる ---------- */
let dlgC=null;
let cmode='sel';
async function compare(mode){
  cmode=mode;
  const pickL=()=>(cmode==='fav'?fav:cmp).map(id=>J.list.find(o=>o.id===id)).filter(Boolean);
  let L=pickL();if(!J||(mode==='fav'&&L.length<2))return;
  if(!dlgC){dlgC=document.createElement('dialog');dlgC.className='mdlg skcmp';dlgC.setAttribute('aria-labelledby','skCT');document.body.append(dlgC);dlgC.addEventListener('click',e=>{if(e.target===dlgC||e.target.closest('.dlgx')){dlgC.close();return;}const r=e.target.closest('[data-rm]');if(r){setCmp(r.dataset.rm);dlgC.repaint();return;}const b=e.target.closest('[data-id]');if(b){dlgC.close();open(b.dataset.id);}});
    dlgC.addEventListener('change',e=>{const s=e.target.closest('[data-add]');if(s&&s.value){if(!inC(s.value))setCmp(s.value);dlgC.repaint();}});}
  const add=()=>cmode==='fav'?'':`<p class="skadd"><label class="inl"><select data-add aria-label="スキー場を追加" ${cmp.length>=CMAX?'disabled':''}><option value="">${cmp.length>=CMAX?CMAX+'か所まで選んでいます':'＋ スキー場を追加'}</option>${REG.filter(r=>r[0]).map(r=>`<optgroup label="${esc(r[1])}">${J.list.filter(o=>o.r===r[0]&&!inC(o.id)).map(o=>`<option value="${o.id}">${esc(o.n)}</option>`).join('')}</optgroup>`).join('')}</select></label></p>`;
  const paint=()=>{
    L=pickL();
    const head=`<div class="mdlgh"><div><h2><span id="skCT">${cmode==='fav'?'お気に入りを比較':'比較'}</span>${window.NatureQ('<p>色のついたマスが、その行でいちばん良いところです。名前を押すと、立体地図と料金が開きます。</p><p>初・中・上級は、地図の線の長さの割合です。※は参考値、「図」は地図の線から測った値です。積雪は近くのアメダス（ふもと）の値です。</p>')}</h2></div><button type="button" class="dlgx" aria-label="閉じる">×</button></div>`;
    if(L.length<2){dlgC.innerHTML=head+`<div class="mdlgb">${add()}<p class="muted">2か所以上選んでください${L.length?`（いま：${esc(L[0].n)}）`:''}。</p></div>`;return;}
    const best=(f,hi)=>{const v=L.map(f),n=v.filter(x=>typeof x==='number'&&isFinite(x));if(n.length<2)return ()=>'';const m=hi?Math.max(...n):Math.min(...n);return i=>v[i]===m&&n.some(x=>x!==m)?' class="best"':'';};
    const tr=(k,f,b)=>`<tr><th>${k}</th>${L.map((o,i)=>`<td${b?b(i):''}>${f(o)||'—'}</td>`).join('')}</tr>`,W=(o,d)=>wx[o.id]&&wx[o.id][d];
    const pr=o=>{const p=price(o,day);return p&&p.day?p:null;};
    dlgC.innerHTML=head+`<div class="mdlgb">${add()}${Api.note(wxR)}${wxErr&&L.some(o=>!wx[o.id])?'<p class="err">天気の予報を取得できませんでした。日ごとの評価は「—」にしています。</p>':''}<div class="scroll"><table class="sktab skct"><thead><tr><th></th>${L.map(o=>`<th><button type="button" class="tlink" data-id="${o.id}">${esc(o.n)}</button> <i class="sksz z${size(o)}">${SZ[size(o)]}</i>${cmode==='sel'?`<button type="button" class="skrm" data-rm="${o.id}" aria-label="${esc(o.n)}を外す">外す</button>`:''}</th>`).join('')}</tr></thead><tbody>
${days.map((d,i)=>tr((i===0?'今日 ':i===1?'明日 ':'')+md(d)+'('+wd(d)+')',o=>{const x=W(o,d);return x?badge(x.g)+` ${Math.round(x.s1)}<small>cm</small>${evS(x.s1,x.s1+x.s2/2)}<span class="skcw">風${x.w}m/s</span>`:'';},best(o=>{const x=W(o,d);return x?x.p:NaN;},1))).join('')}
${tr('1日券（'+md(day)+'）',o=>{const p=pr(o);return p?yen(p.n)+(p.w?`<small>${esc(o.wl||'WEB')} ${yen(p.w)}</small>`:''):'';},best(o=>{const p=pr(o);return p&&typeof p.n==='number'?p.w||p.n:NaN;}))}
${tr(`車で<small class="skrn">${window.NatureDrive.roadNote()}</small>`,o=>DR(o)?U.fmtMin(DR(o).min):'',best(o=>DR(o)?DR(o).min:NaN))}
${tr('コース',o=>cnt(o,'c'),best(o=>o.c||(o.m?o.m[0]:NaN),1))}${tr('リフト',o=>cnt(o,'l'),best(o=>o.lf||(o.m?o.m[1]:NaN),1))}
${tr('最長コース',o=>o.mx?len(o.mx)+ref(o,'mx'):o.ml?len(o.ml)+'<i class="skrf" title="地図の線から">図</i>':'',best(o=>o.mx||o.ml||NaN,1))}${tr('標高差',o=>o.el?U.fmtE(o.el[1]-o.el[0])+'m':'',best(o=>o.el?o.el[1]-o.el[0]:NaN,1))}
${tr('初・中・上級',o=>{const m=o.m&&o.m[2],t=m?m[0]+m[1]+m[2]:0;return t>=200?m.slice(0,3).map(x=>Math.round(x/t*100)).join('・')+'<small>%</small>':'';})}
${tr('いまの積雪',o=>am[o.id]?am[o.id].d+'cm<small>'+esc(am[o.id].n)+'の実測</small>':'')}
${tr('営業',o=>`<small>${esc(state(o,day).t)}</small>`)}${tr('営業時間',o=>o.hr?`<small>${esc(o.hr)}</small>`:'')}${tr('運行状況',o=>opsBtn(o,'btn','公式'))}${tr('ライブカメラ',o=>camBtn(o,'btn'))}
${tr('ナイター',o=>o.nt?'<small>'+esc(o.nt)+'</small>':'')}${tr('駐車場',o=>(o.car?U.fmtE(o.car)+'台'+ref(o,'car'):'')+(o.cf?'<small>'+esc(o.cf)+'</small>':''))}
</tbody></table></div></div>`;};
  const need=async()=>{const n=pickL();if(n.length>1&&n.some(o=>!wx[o.id])){try{await loadWx(n);}catch(e){wxErr=true;}if(dlgC.open)paint();}};
  dlgC.repaint=()=>{paint();need();};
  paint();if(!dlgC.open)dlgC.showModal();need();
}

/* ---------- 1か所の詳しい画面 ---------- */
function setURL(id){try{const u=new URL(location.href);if(id)u.searchParams.set('r',id);else u.searchParams.delete('r');history.replaceState(history.state,'',u);}catch(e){}}
function open(id){
  const o=J.list.find(x=>x.id===id);if(!o)return;
  if(!dlg){dlg=document.createElement('dialog');dlg.className='mdlg md3dlg skdlg';dlg.setAttribute('aria-labelledby','skT');document.body.append(dlg);dlg.addEventListener('close',()=>{if(dlg.open)return;/* 閉じてすぐ別のスキー場を開いたとき */kill();setURL('');});dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close();});}
  kill();const d=dlg,st=state(o,day);d.dataset.id=id;
  const f=(k,v)=>v?`<div><dt>${k}</dt><dd>${v}</dd></div>`:'';
  const pn=price(o,day),dr=DR(o);
  d.innerHTML=`<div class="mdlgh"><div><h2 id="skT"><button type="button" class="skname" aria-expanded="false" aria-controls="skInfo">${esc(o.n)}<span aria-hidden="true">▾</span></button> <i class="sksz z${size(o)}">${SZ[size(o)]}</i>${star(o.id)}</h2><p class="muted">${esc(o.ct)}・${esc(st.t)}</p></div><button type="button" class="dlgx" aria-label="閉じる" autofocus>×</button></div>
<div class="mdlgb">
<p class="skacts">${opsBtn(o,'btn primary','運行状況')}${camBtn(o,OPS[o.id]?'btn':'btn primary')}<a class="btn" href="${esc(o.u)}" target="_blank" rel="noopener">公式HP</a>${mapBtn(o)}<button type="button" class="btn" data-art>絵地図</button>${window.NatureBlend.has(o.id)?'<button type="button" class="btn" data-sun>日当たり</button>':''}<button type="button" class="btn" data-info aria-expanded="false" aria-controls="skInfo">情報・料金</button><button type="button" class="btn" data-cmpd aria-pressed="${inC(o.id)}">${inC(o.id)?'✓比較中':'＋比較'}</button></p>
<div id="skInfo" class="skinfo" hidden>
${about(o)}
<dl class="mdfacts skquick">${f('大人1日券',pn?yen(pn.n)+(pn.w?`<small>${esc(o.wl||'WEB')} ${yen(pn.w)}</small>`:'')+(pn.l?`<small>${esc(pn.l)}</small>`:'')+(pn.old?'<small>昨季の値段</small>':''):'<small>公式サイトで確認</small>')}${f('車で',dr?U.fmtMin(dr.min)+`<small>（${window.NatureDrive.roadNote()}）</small>`:'')}</dl>
<section class="mdsec"><h3>データ</h3><dl class="mdfacts">
${f('コース数',cnt(o,'c'))}${f('リフト',cnt(o,'l')+(o.g&&o.lf?`<small>うちゴンドラなど${o.g}</small>`:''))}
${f('最長コース',o.mx?U.fmtE(o.mx)+'<small>m</small>'+ref(o,'mx'):o.ml?'約'+U.fmtE(o.ml)+'<small>m（地図の線）</small>':'')}${f('滑走距離',o.tot?(o.tot/1000).toFixed(1)+'<small>km</small>':o.m&&o.m[2].reduce((a,b)=>a+b)>200?'約'+(o.m[2].reduce((a,b)=>a+b)/1000).toFixed(1)+'<small>km（地図の線）</small>':'')}
${f('最大斜度',o.sl?o.sl+'<small>度</small>'+ref(o,'sl'):'')}${f('標高',o.el?`${U.fmtE(o.el[0])}→${U.fmtE(o.el[1])}<small>m（差${U.fmtE(o.el[1]-o.el[0])}）</small>`:'')}
${f('駐車場',(o.car?U.fmtE(o.car)+'<small>台</small>'+ref(o,'car'):'')+(o.cf?` <small>${esc(o.cf)}${o.car||o.pk?'':'（台数は未確認）'}${!o.car&&o.pk?'・'+esc(o.pk):''}</small>`:'')||(o.pk?'<small>'+esc(o.pk)+'</small>':'<small>台数は未確認</small>'))}
${f('営業期間',`<small>${o.s&&o.s[0]?md(o.s[0])+'〜'+(o.s[1]?md(o.s[1]):esc(o.sn||'未定')):esc(st.t)}</small>${ref(o,'s')}`)}${f('営業時間',o.hr?`<small>${esc(o.hr)}</small>`:'')}${f('ナイター',o.nt?`<small>${esc(o.nt)}</small>`:'')}
</dl>${o.no?`<p class="skm">${esc(o.no)}</p>`:''}</section>
<section class="mdsec"><h3>料金</h3>${prices(o)}</section>
${o.d?`<section class="mdsec"><h3>割引</h3><ul class="mdul skdeal">${o.d.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></section>`:''}
</div>
<div id="sk3w"></div>
<section class="mdsec"><h3>山頂・山麓の天気</h3><div id="skDtl"></div></section>
<section class="mdsec" id="skWx"></section>
<section class="mdsec" id="skFee"><h3>料金・営業時間</h3><dl class="mdfacts">${f('営業時間',o.hr?`<small>${esc(o.hr)}</small>`:'<small>公式サイトで確認</small>')}${f('ナイター',o.nt?`<small>${esc(o.nt)}</small>`:'')}</dl>${prices(o)}</section>
<p class="mdln"><button type="button" class="btn" data-share>共有</button>${o.pu?`<a class="btn" href="${esc(o.pu)}" target="_blank" rel="noopener">公式の料金</a>`:''}<a class="btn" href="${esc(U.gmapNavURL(o.th[0],o.th[1]))}" target="_blank" rel="noopener">Googleマップ</a></p>
<details class="skper2"><summary>注意と出どころ</summary><p class="mdnote2">${md(J.checked)} に調べた内容です。${o.ref?'※は、公式の文章では確かめられなかった参考値です。':''}値段・営業・リフトの運行は変わるので、出かける前に公式サイトで確かめてください。コースとリフトの線：© OpenStreetMap contributors。地形と写真：地理院タイルを加工。</p></details></div>`;
  d.querySelector('.dlgx').onclick=()=>d.close();
  /* 名前か「情報・料金」で、まとめを開け閉め（はじめは閉じている） */
  const info=()=>{const p=d.querySelector('#skInfo'),on=p.hidden;p.hidden=!on;d.querySelectorAll('[aria-controls=skInfo]').forEach(x=>x.setAttribute('aria-expanded',on));d.querySelector('[data-info]').textContent=on?'情報・料金▴':'情報・料金';if(on)d.querySelector('.mdlgb').scrollTop=0;};
  d.querySelector('[data-info]').onclick=info;
  d.querySelector('[data-art]').onclick=()=>art(o);
  {const b=d.querySelector('[data-sun]');if(b)b.onclick=()=>window.NatureBlend.sun(o);}
  d.querySelector('[data-cmpd]').onclick=e=>{setCmp(id);const on=inC(id);e.target.setAttribute('aria-pressed',on);e.target.textContent=on?'✓比較中':'＋比較';};
  d.querySelector('.mdlgh').onclick=e=>{if(e.target.closest('.skname'))return info();const v=e.target.closest('[data-fav]');if(v){setF(id);v.outerHTML=star(id);draw();}};
  d.querySelector('[data-share]').onclick=async e=>{const b=e.currentTarget,u=location.origin+location.pathname+'?p=ski&r='+id;try{if(navigator.share&&matchMedia('(pointer:coarse)').matches)await navigator.share({title:o.n+'｜Nature SKI RESORT',url:u});else{await navigator.clipboard.writeText(u);b.textContent='リンクをコピーしました';}}catch(x){if(x.name!=='AbortError')b.textContent='コピーできませんでした';}};
  if(!d.open)d.showModal();d.querySelector('.mdlgb').scrollTop=0;setURL(id);
  const X=window.NatureSkiWx;X.start(o.id,day);X.mount(d.querySelector('#skDtl'),o);
  wxBox(o);if(!wx[o.id]){loadWx([o]).then(()=>{if(d.open&&d.dataset.id===id)wxBox(o);draw();});}
  view3(o);
}
function wxBox(o){
  const b=dlg.querySelector('#skWx');if(!b)return;const w=wx[o.id];const h='<h3>評価<button type="button" class="tq" data-tip="ski-abc" aria-label="評価の決め方">?</button></h3>'+Api.note(wxR);
  if(!w||!Object.keys(w).length){b.innerHTML=h+(wxErr||w?'<p class="err">天気の予報を取得できませんでした。評価は出していません。</p>':'<p class="wait">天気の予報を取得中…</p>');return;}
  let s=w[day]?day:Object.keys(w)[0];
  const paint=()=>{const x=w[s];b.innerHTML=h+`<div class="skwk" role="group" aria-label="見る日">${days.map((d,i)=>{const y=w[d];return `<button type="button" data-d="${d}" ${y?'':'disabled'} aria-pressed="${d===s}"><small>${i===0?'今日':i===1?'明日':md(d)}(${wd(d)})</small>${badge(y?y.g:null)}<small>${y?Math.round(y.s1)+'cm':'—'}</small></button>`;}).join('')}</div>
<p class="skwl">${badge(x.g,'big')}<span><b>新雪 ${GR[x.ns]}</b>　朝まで24h ${Math.round(x.s1)}cm（その前 ${Math.round(x.s2)}cm）${(t=>t?`・評価 ${t}cm`:'')(evN(x.s1,x.s1+x.s2/2))}<br><b>天気 ${GR[x.wt]}</b>${x.why.length?'　'+esc(x.why.join('、')):''}</span></p>
<p class="sklb">新雪</p><div class="skws">${WIN.slice(1).map(v=>{const q=winAll(o,v),c=q&&q.c;return `<div><small>${v.n}</small><b>${q?Math.round(c):'—'}<small>cm</small></b>${badge(q?wg(c,v):null)}<small>${q?(q.src?'実測 '+esc(q.src):'推定'):''}</small></div>`;}).join('')}</div>${am[o.id]?`<p class="skm skam">積雪 <b>${am[o.id].d}cm</b>（<a href="${AMD}#amdno=${am[o.id].id}" target="_blank" rel="noopener">アメダス ${esc(am[o.id].n)}</a>・${am[o.id].km}km先・${am[o.id].alt}m・${am[o.id].h}時）</p>`:''}
<details class="skper2"><summary>中腹の3時間ごと</summary><div class="scroll"><table class="sktab skhr"><thead><tr><th>時刻</th>${x.hr.map(r=>`<th>${r[0]}時</th>`).join('')}</tr></thead><tbody>
<tr><th>天気</th>${x.hr.map(r=>`<td>${icon(r[4]>=.3&&r[4]*1.3>=r[3]?'rain':r[3]>=.4?'snow':r[5]<25?'sun':r[5]<70?'partly':'cloud')}</td>`).join('')}</tr>
<tr><th>気温（中腹）</th>${x.hr.map(r=>`<td>${r[1]}℃</td>`).join('')}</tr><tr><th>風（山頂付近）</th>${x.hr.map(r=>`<td class="${r[2]>=20?'bad':r[2]>=12?'warn':''}">${r[2]==null?'—':r[2]+'m/s'}</td>`).join('')}</tr>
<tr><th>前3時間の雪・雨</th>${x.hr.map(r=>`<td>${r[3]>=.1?r[3]+'cm':r[4]>=.1?'雨'+r[4]+'mm':'0'}</td>`).join('')}</tr></tbody></table></div></details>`;
    b.querySelector('.skwk').onclick=e=>{const c=e.target.closest('[data-d]');if(c&&!c.disabled){s=c.dataset.d;paint();window.NatureSkiWx.set({day:s});}};};
  paint();
  window.NatureSkiWx.on(st=>{if(b.isConnected&&st.id===o.id&&w[st.day]&&st.day!==s){s=st.day;paint();}});
}
/* 歴史・経営会社・特徴（data/ski-about.json）。出典で確認できた内容だけを出す */
function about(o){
  const a=ABOUT[o.id],src=a?.s?`<a href="${esc(a.s[1])}" target="_blank" rel="noopener">${esc(a.s[0])}</a>`:'';
  const rows=[a?.f&&['特徴',esc(a.f)],a?.h?.length&&['歩み',`<ul>${a.h.map(([y,t])=>`<li><b>${y}年</b> ${esc(t)}</li>`).join('')}</ul>`],a?.o&&['運営会社',`${esc(a.o)}<small>公式サイトの表記</small>`],!a?.o&&a?.c&&['経営・運営',`${esc(a.c[0])}<small>百科事典の記載。今は変わっていることがあります</small>`]].filter(Boolean);
  return !rows.length?'':`<section class="mdsec skabout"><h3>紹介</h3>${rows.length?`<dl>${rows.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`:''}<p class="muted">${src?`出典：${src}（CC BY-SA）`:''}</p></section>`;
}
/* オリジナルのコース図：押したときに、この端末で描く */
let dlgA=null,artN=0,SPOT=null,COURSE=null;const ARTS=new Map();
function art(o){
  if(!dlgA){dlgA=document.createElement('dialog');dlgA.className='mdlg skartd';dlgA.setAttribute('aria-labelledby','skAT');document.body.append(dlgA);dlgA.addEventListener('click',e=>{if(e.target===dlgA||e.target.closest('.dlgx'))dlgA.close();});}
  const n=++artN;
  dlgA.innerHTML=`<div class="mdlgh"><div><h2 id="skAT">${esc(o.n)}の絵地図</h2><p class="muted">公式マップではありません。</p></div><button type="button" class="dlgx" aria-label="閉じる">×</button></div><div class="mdlgb"><p class="skacts"><button type="button" class="btn" data-m="p">スマホ</button><button type="button" class="btn" data-m="l">PC</button><button type="button" class="btn" data-z="-1" disabled aria-label="縮小">－</button><button type="button" class="btn" data-z="1" disabled aria-label="拡大">＋</button><button type="button" class="btn" data-save="jpeg" disabled>保存</button><button type="button" class="btn" data-save="png" disabled>PNG</button>${mapBtn(o)}</p><div class="skart" role="img" aria-label="${esc(o.n)}のコース図"><p class="wait">地形を読み込んで描いています…（20秒ほどかかることがあります）</p></div></div>`;
  if(!dlgA.open)dlgA.showModal();
  const box=dlgA.querySelector('.skart'),wait=box.innerHTML,ms=[...dlgA.querySelectorAll('[data-m]')];
  /* 初めは、指で使う端末と狭い画面はスマホ用（縦）、そのほかはパソコン用（横）。選んだ方はこの端末で覚える */
  let mode=innerWidth<700||matchMedia('(pointer:coarse)').matches?'p':'l';try{const v=localStorage.getItem('nature.ski.art.v1');if(v==='p'||v==='l')mode=v;}catch(e){}
  let turn=0;
  /* 画面が開き終わり、「描いています」が見えてから描き始める（描く処理は重く、先に始めると画面が開かない） */
  const calm=()=>Promise.race([Promise.allSettled(dlgA.getAnimations().map(a=>a.finished)).then(()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,30)))),new Promise(r=>setTimeout(r,900))]);
  const make=async md=>{const key=o.id+md;if(ARTS.has(key))return ARTS.get(key);const m=MP||(MP=await window.NatureData.load('ski-map')),q=parts(o,m.map[o.id]||{p:[],l:[]}),sp=SPOT||(SPOT=await window.NatureData.load('ski-spot')),co=COURSE||(COURSE=await window.NatureData.load('ski-course')),E=await window.NatureData.load('ski-land/'+o.id),cv=await window.NatureSkiArt.draw(o,q.P,q.Lf,q.br,q.L,sp.map[o.id],co.map[o.id],md,E);if(ARTS.size>1)ARTS.clear();ARTS.set(key,cv);return cv;};
  const show=md=>{const t=++turn;mode=md;ms.forEach(x=>x.setAttribute('aria-pressed',x.dataset.m===md));
    dlgA.querySelectorAll('[data-z],[data-save]').forEach(x=>x.disabled=true);box.classList.remove('big');box.innerHTML=wait;
    (ARTS.has(o.id+md)?make(md):calm().then(()=>make(md))).then(cv=>{if(n!==artN||t!==turn||!dlgA.open)return;box.innerHTML='';box.append(cv);ready(cv,md);
    }).catch(e=>{if(n!==artN||t!==turn)return;console.error('オリジナル図',o.id,e);box.innerHTML=`<p class="err">図を描けませんでした（${esc(window.NatureApi.msg(e))}）。</p>`;});};
  const ready=(cv,md)=>{
    /* 拡大：画面の幅の1・2・3・4倍。はみ出した分は指やスクロールで動かす */
    let zm=1;const zs=[...dlgA.querySelectorAll('[data-z]')],set=v=>{const cx=(box.scrollLeft+box.clientWidth/2)/box.scrollWidth,cy=(box.scrollTop+box.clientHeight/2)/box.scrollHeight;zm=Math.max(1,Math.min(4,v));box.classList.toggle('big',zm>1);cv.style.width=zm*100+'%';box.scrollLeft=cx*box.scrollWidth-box.clientWidth/2;box.scrollTop=cy*box.scrollHeight-box.clientHeight/2;zs[0].disabled=zm<=1;zs[1].disabled=zm>=4;};
    set(1);for(const z of zs)z.onclick=()=>set(zm+ +z.dataset.z);cv.onclick=()=>set(zm>=4?1:zm+1);
    let jpg=null;const name=t=>`${o.n}_絵地図_${md==='l'?'PC':'スマホ'}.${t==='jpeg'?'jpg':'png'}`,down=(blob,t)=>{const u=URL.createObjectURL(blob),x=document.createElement('a');x.href=u;x.download=name(t);x.click();setTimeout(()=>URL.revokeObjectURL(u),5000);};
    cv.toBlob(x=>jpg=x,'image/jpeg',.9);
    for(const sv of dlgA.querySelectorAll('[data-save]')){sv.disabled=false;sv.onclick=()=>{const t=sv.dataset.save;
      if(t==='jpeg'&&jpg){const file=new File([jpg],name(t),{type:'image/jpeg'});if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[file]}))return navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError')down(jpg,t);});return down(jpg,t);}
      cv.toBlob(x=>down(x,t),'image/'+t,.9);};}
  };
  for(const x of ms)x.onclick=()=>{if(x.dataset.m===mode)return;try{localStorage.setItem('nature.ski.art.v1',x.dataset.m);}catch(e){}show(x.dataset.m);};
  show(mode);
}
function prices(o){
  if(!o.p)return `<p class="muted">${o.d&&/無料/.test(o.d[0])?esc(o.d[0])+'。':'料金は、公式サイトの文章では確認できませんでした。'}</p>`;
  const now=period(o,day),wl=o.wl||'WEB';
  const cell=v=>!v?'<td>—</td>':Array.isArray(v)?`<td>${v[0]?yen(v[0]):''}<small>${esc(wl)} ${yen(v[1])}</small></td>`:`<td>${yen(v)}</td>`;
  const tb=p=>`<div class="scroll"><table class="sktab skpr"><thead><tr><th>券</th>${o.h.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${p.r.map(r=>`<tr><th>${esc(r[0])}</th>${o.h.map((_,i)=>cell(r[i+1])).join('')}</tr>`).join('')}</tbody></table></div>`;
  const ti=p=>esc(p.t)+(p.a?`　${md(p.a)}〜${p.b?md(p.b):''}`:'');
  const ls=o.p.filter(p=>p!==now);
  return `${o.pr?'<p class="skm">まとめサイトで確かめた<b>参考値</b></p>':''}${now?`<p class="skper"><b>${ti(now)}</b>${now.a?``:''}</p>${tb(now)}`:'<p class="muted">選んだ日は、営業期間の外です。</p>'}${ls.map(p=>`<details class="skper2"><summary>${ti(p)}</summary>${tb(p)}</details>`).join('')}`;
}

/* ---------- 立体地図（コースとリフトの線を、地形に重ねる） ---------- */
function kill(){clearInterval(tmr);tmr=0;if(dlg)dlg.classList.remove('skfsd');if(gl3){try{gl3.remove();}catch(e){}gl3=null;}}
let tmr=0;
function dec(s){const r=[];let i=0,y=0,x=0;const f=()=>{let b,sh=0,v=0;do{b=s.charCodeAt(i++)-63;v|=(b&31)<<sh;sh+=5;}while(b>=32);return v&1?~(v>>1):v>>1;};while(i<s.length){y+=f();x+=f();r.push([x/1e5,y/1e5]);}return r;}
/* 地図の種類。イラストは、標高タイルから その場で描く（段々の陰・等高線・木の点） */
const BASE=[['snow','雪山'],['ill','イラスト'],['std','地形図'],['photo','写真']],BK='nature.ski.base.v1';
let base3='ill';try{const b=localStorage.getItem(BK);if(BASE.some(x=>x[0]===b))base3=b;}catch(e){}
let illOn=false;
function regIll(gl){
  if(illOn)return;illOn=true;const N=512,mk=()=>typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(N,N):Object.assign(document.createElement('canvas'),{width:N,height:N});
  const out=async c=>({data:await (await (c.convertToBlob?c.convertToBlob({type:'image/png'}):new Promise(r=>c.toBlob(r,'image/png')))).arrayBuffer()});
  const rnd=(a,b)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v);};
  gl.addProtocol('skill',async(p,ac)=>{
    const [z,x,y,bg]=p.url.replace('skill://','').split('/').map(Number),cv=mk(),cx=cv.getContext('2d',{willReadFrequently:true});
    const r=await fetch(`https://cyberjapandata.gsi.go.jp/xyz/dem_png/${z}/${x}/${y}.png`,{signal:ac.signal});
    if(!r.ok){cx.fillStyle='#bfe0ef';cx.fillRect(0,0,N,N);return out(cv);}
    const bm=await createImageBitmap(await r.blob()),c2=mk(),c=c2.getContext('2d',{willReadFrequently:true});c.drawImage(bm,0,0);const q=c.getImageData(0,0,256,256).data,H=new Float32Array(65536);
    for(let i=0;i<65536;i++){const v=q[i*4]*65536+q[i*4+1]*256+q[i*4+2];H[i]=v===8388608?NaN:v<8388608?v*.01:(v-16777216)*.01;}
    const at=(i,j)=>H[Math.min(255,Math.max(0,j))*256+Math.min(255,Math.max(0,i))];
    const hh=(u,v)=>{const a=Math.floor(u),b=Math.floor(v),s=u-a,t=v-b;return (at(a,b)*(1-s)+at(a+1,b)*s)*(1-t)+(at(a,b+1)*(1-s)+at(a+1,b+1)*s)*t;};
    const lat=Math.atan(Math.sinh(Math.PI*(1-2*(y+.5)/2**z))),m=40075016.7*Math.cos(lat)/2**z/256,st=z>=14?20:z>=13?40:z>=12?100:200;
    const im=cx.createImageData(N,N),d=im.data,SL=new Float32Array(N*N);
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){const u=i/2-.25,v=j/2-.25,h=hh(u,v),k=(j*N+i)*4;d[k+3]=255;
      if(h!==h){d[k]=191;d[k+1]=224;d[k+2]=239;SL[j*N+i]=-1;continue;}
      const ax=Math.min(253,Math.max(1.5,u)),ay=Math.min(253,Math.max(1.5,v)),gx=(hh(ax+1.5,ay)-hh(ax-1.5,ay))/(3*m),gy=(hh(ax,ay+1.5)-hh(ax,ay-1.5))/(3*m),sl=Math.hypot(gx,gy)||0;SL[j*N+i]=sl;
      const il=(1+.9*(gx+gy))/Math.sqrt(1+gx*gx*2.2+gy*gy*2.2),lv=il>1.12?0:il>.93?1:il>.78?2:3;
      let col=[[255,255,255],[241,247,252],[205,224,241],[166,196,224]][lv];if(sl<.07&&h<700)col=[233,240,226];
      const g=Math.max(Math.abs(gx),Math.abs(gy))*m/2,f0=h/st,e=Math.abs(f0-Math.round(f0))*st;const ln=sl>=.07&&e<g*.55?(Math.round(f0)%5===0?.62:.82):1;
      d[k]=col[0]*ln;d[k+1]=col[1]*(ln+(1-ln)*.25);d[k+2]=col[2]*(ln+(1-ln)*.5);}
    cx.putImageData(im,0,0);
    /* 木：斜面だけに、少しずらした間隔で三角を描く（見ている向きに立つよう回す）。高い所（1200m〜）は描かない */
    if(z>=12){const cs=Math.cos((bg||0)*Math.PI/180),sn2=Math.sin((bg||0)*Math.PI/180),G=z>=14?17:z>=13?13:10,w=G*.32;for(let b=0;b*G<N;b++)for(let a=0;a*G<N;a++){const r1=rnd(x*61+a,y*67+b),r2=rnd(y*71+b,x*73+a);if(r1<.3)continue;const X=(a+.2+r1*.6)*G,Y=(b+.2+r2*.6)*G,i=Math.min(N-1,X|0),j=Math.min(N-1,Y|0),h=hh(i/2,j/2),sl=SL[j*N+i];if(!(sl>.1&&sl<1.1)||h>1050+r2*250)continue;
      cx.fillStyle=r2>.5?'#5f9a86':'#79ad97';const t=(px,py)=>[X+px*cs-py*sn2,Y+px*sn2+py*cs];cx.beginPath();cx.moveTo(...t(0,-w*1.6));cx.lineTo(...t(w*.85,w*.7));cx.lineTo(...t(-w*.85,w*.7));cx.fill();}}
    return out(cv);
  });
}
const illURL=b=>'skill://{z}/{x}/{y}/'+((Math.round(b/30)*30%360+360)%360);
function view3(o){
  const w=dlg.querySelector('#sk3w');w.innerHTML='<p class="wait">コースの立体地図を読み込んでいます…</p>';
  const ok=()=>dlg.open&&dlg.dataset.id===o.id;
  Promise.all([window.NatureUI.loadML(),MP||window.NatureData.load('ski-map').then(m=>MP=m)]).then(([gl])=>{if(ok())draw3(gl,o,w,MP.map[o.id]||{p:[],l:[]});})
   .catch(e=>{console.error('立体地図',o.id,e);if(!ok())return;w.innerHTML='<p class="err">立体地図を読み込めませんでした。通信を確かめて、もう一度お試しください。</p><p><button type="button" class="btn">もう一度</button></p>';w.querySelector('button').onclick=()=>view3(o);});
}
/* コースとリフトの整理（同じ名前の線をまとめる）と、ふもと→山の上の向き */
function parts(o,m){
  const P=m.p.map((p,i)=>({i,n:p[0],d:p[1],k:p[2]%10,a:p[2]%100>=10,g:dec(p[3]),len:p[4],dz:p[5],av:p[6],mx:p[7]})),Lf=m.l.map((l,i)=>({i,n:l[0],t:l[1],oc:l[2],g:dec(l[3]),len:l[4],dz:l[5]}));
  /* 同じ名前の線をまとめて、コースの一覧にする */
  const C=new Map();let un=0;for(const p of P){if(p.k===1)continue;if(!p.n){un++;continue;}const c=C.get(p.n)||{n:p.n,d:p.d,len:0,dz:0,mx:0,ps:[]};c.ps.push(p.i);if(!p.a){c.len+=p.len;c.dz+=p.dz;c.mx=Math.max(c.mx,p.mx);}if(p.d<3)c.d=c.d===3?p.d:c.d;C.set(p.n,c);}
  const L=[...C.values()].filter((c,_,A)=>c.len?c.len>=120:!(/^[\x00-\u024f]+$/.test(c.n)&&A.some(x=>x.len&&/[^\x00-\u024f]/.test(x.n)))).sort((a,b)=>a.d-b.d||b.len-a.len);
  const mean=a=>[a.reduce((s,p)=>s+p[0],0)/a.length,a.reduce((s,p)=>s+p[1],0)/a.length];
  let br=0;const lo=Lf.length?mean(Lf.map(l=>l.g[0])):P.length?mean(P.map(p=>p.g.at(-1))):null,hi=Lf.length?mean(Lf.map(l=>l.g.at(-1))):P.length?mean(P.map(p=>p.g[0])):null;
  if(lo&&hi)br=Math.atan2((hi[0]-lo[0])*Math.cos(o.lat*Math.PI/180),hi[1]-lo[1])*180/Math.PI;
  return {P,Lf,C,un,L,br};
}
function draw3(gl,o,w,m){
  const {P,Lf,C,un,L,br}=parts(o,m);
  const all=P.flatMap(p=>p.g).concat(Lf.flatMap(l=>l.g));
  regIll(gl);
  const Z=zone(P.filter(p=>!p.a).map(p=>p.g).concat(Lf.map(l=>l.g)),P.filter(p=>p.a).map(p=>p.g),o.lat),W4=[[o.lon-1,o.lat-.8],[o.lon+1,o.lat-.8],[o.lon+1,o.lat+.8],[o.lon-1,o.lat+.8],[o.lon-1,o.lat-.8]];
  w.innerHTML=`<div class="skbase"><div class="seg" role="group" aria-label="地図の種類">${BASE.map(b=>`<button type="button" data-bs="${b[0]}" aria-pressed="${b[0]===base3}">${b[1]}</button>`).join('')}</div></div><div class="md3dbar" role="group" aria-label="見る向き"><button type="button" class="btn" data-v="0" aria-label="ふもとから見る" title="ふもとから見る">麓</button><button type="button" class="btn" data-v="90" aria-label="左から見る" title="左から見る">左</button><button type="button" class="btn" data-v="-90" aria-label="右から見る" title="右から見る">右</button><button type="button" class="btn" data-v="180" aria-label="山の上から見る" title="山の上から見る">上</button><button type="button" class="btn" data-z=".7" aria-label="近づく" title="近づく">＋</button><button type="button" class="btn" data-z="-.7" aria-label="離れる" title="離れる">－</button>${L.length||Lf.some(l=>l.n)?'<button type="button" class="btn" data-nm aria-pressed="false" aria-label="名前を出す" title="名前を出す">名前</button>':''}<button type="button" class="btn" data-big aria-pressed="false" aria-label="地図の枠を広く・戻す">広く</button></div>
<div class="skfsw"><div class="skmapbox"><button type="button" class="skfsx" data-fs aria-pressed="false">⛶ 全画面</button><div class="md3d sk3d" id="sk3d" role="img" aria-label="${esc(o.n)}のコースの立体地図"></div><div class="skfoc" role="group" aria-label="見る場所"><button type="button" data-f="all" aria-pressed="true">全体</button><button type="button" data-f="top" aria-pressed="false">山頂</button><button type="button" data-f="base" aria-pressed="false">山麓</button></div></div>
<div class="sktime" hidden></div></div>
<div class="sklg"${all.length?'':' hidden'}>${['初級','中級','上級','記録なし'].map((n,i)=>L.some(c=>c.d===i)||P.some(p=>p.d===i)?`<button type="button" data-lv="${i}" aria-pressed="false"><i style="--c:${DC[i]}"></i>${n}<small>${L.filter(c=>c.d===i).length||''}</small></button>`:'').join('')}<span><i class="lf"></i>リフト</span><span><i class="zn"></i>範囲</span>${P.length?window.NatureQ('難しさの色を押すと、その難しさだけを表示します。番号は下の一覧と同じ、矢印は滑る向きです。コースやリフトの線、下の名前を押すと、長さや斜度が出ます。'):''}</div>
${P.length?'':`<p class="skm">コースの線は、地図データにまだありません。</p>`}
<p class="skpick" id="skPick" role="status"></p>
${L.length||Lf.length?`<details class="skcl" ><summary>コース・リフト</summary><div class="skcs">${L.map((c,i)=>`<button type="button" data-c="${i}" data-d="${c.d}"><b class="skno" style="--c:${DC[c.d]}">${i+1}</b>${esc(c.n)}${c.len?`<small>${len(c.len)}</small>`:''}</button>`).join('')}${un?`<span class="muted">ほかに、名前の記録がない線が${un}本</span>`:''}</div>${Lf.length?`<div class="skcs">${Lf.map((l,i)=>`<button type="button" data-l="${i}"><i class="lf"></i>${esc(l.n||l.t)}<small>${l.n&&l.t!=='リフト'?esc(l.t)+' ':''}${len(l.len)}</small></button>`).join('')}</div>`:''}</details>`:''}`;
  const ft=(g,pr,a)=>({type:'Feature',properties:pr,geometry:a?{type:'Polygon',coordinates:[g]}:{type:'LineString',coordinates:g}}),fc=f=>({type:'FeatureCollection',features:f});
  /* ふもと→山の上の向き：リフトの下と上の平均から。リフトがなければコースから（線はどちらも 上→下 か 下→上 にそろえてある） */
  const B=all.length?all.reduce((b,p)=>b.extend(p),new gl.LngLatBounds(all[0],all[0])):null;
  kill();
  const snow=on=>on?{'raster-saturation':-.9,'raster-brightness-min':.62,'raster-contrast':.1}:{'raster-saturation':0,'raster-brightness-min':0,'raster-contrast':0};
  const vis=re=>({visibility:re.test(base3)?'visible':'none'}),EX={snow:1.2,ill:1.7,std:1.3,photo:1.2},SH={snow:.55,std:.35},CW={ill:13};
  const col=['match',['get','d'],0,DC[0],1,DC[1],2,DC[2],DC[3]];
  const map=new gl.Map({container:w.querySelector('#sk3d'),style:{version:8,sources:{
     photo:{type:'raster',tiles:['https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg'],tileSize:256,maxzoom:17},
     std:{type:'raster',tiles:['https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png'],tileSize:256,maxzoom:17},
     ill:{type:'raster',tiles:[illURL(br)],tileSize:256,maxzoom:14},
     dem:{type:'raster-dem',tiles:['gsidem://{z}/{x}/{y}'],tileSize:256,maxzoom:14,encoding:'terrarium'},
     dem2:{type:'raster-dem',tiles:['gsidem://{z}/{x}/{y}'],tileSize:256,maxzoom:14,encoding:'terrarium'},
     zone:{type:'geojson',data:fc(Z.map(r=>ft(r,{},1)))},
     mask:{type:'geojson',data:fc(Z.length?[{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[W4,...Z]}}]:[])},
     ends:{type:'geojson',data:fc(Lf.flatMap(l=>[l.g[0],l.g.at(-1)]).map(c=>({type:'Feature',properties:{},geometry:{type:'Point',coordinates:c}})))},
     area:{type:'geojson',data:fc(P.filter(p=>p.a).map(p=>ft(p.g,{i:p.i,d:p.d},1)))},
     run:{type:'geojson',attribution:'<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>を加工 ｜ © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',data:fc(P.filter(p=>!p.a).map(p=>ft(p.g,{i:p.i,d:p.d,k:p.k})))},
     lift:{type:'geojson',data:fc(Lf.map(l=>ft(l.g,{i:l.i})))}},
    layers:[{id:'photo',type:'raster',source:'photo',paint:snow(base3==='snow'),layout:vis(/snow|photo/)},{id:'std',type:'raster',source:'std',layout:vis(/std/)},{id:'ill',type:'raster',source:'ill',layout:vis(/ill/)},
     {id:'shade',type:'hillshade',source:'dem2',layout:vis(/snow|std/),paint:{'hillshade-exaggeration':SH[base3]||.55,'hillshade-shadow-color':'#3c5b80','hillshade-highlight-color':'#ffffff','hillshade-accent-color':'#7d96b3'}},
     {id:'mask',type:'fill',source:'mask',paint:{'fill-color':'#10243c','fill-opacity':.3}},
     {id:'zone',type:'fill',source:'zone',paint:{'fill-color':'#fff','fill-opacity':.28}},
     {id:'zonel',type:'line',source:'zone',layout:{'line-join':'round'},paint:{'line-color':'#0f3d73','line-width':2,'line-dasharray':[2,1.5]}},
     {id:'area',type:'fill',source:'area',paint:{'fill-color':col,'fill-opacity':.3}},
     {id:'runb',type:'line',source:'run',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':['case',['==',['get','k'],1],3,CW[base3]||7],'line-opacity':.85}},
     {id:'run',type:'line',source:'run',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':col,'line-width':['case',['==',['get','k'],1],1.5,4.2]}},
     {id:'sel',type:'line',source:'run',filter:['in',['get','i'],['literal',[]]],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#ffd23f','line-width':9}},
     {id:'selA',type:'line',source:'area',filter:['in',['get','i'],['literal',[]]],paint:{'line-color':'#ffd23f','line-width':5}},
     {id:'liftb',type:'line',source:'lift',paint:{'line-color':'#fff','line-width':4.5}},{id:'lift',type:'line',source:'lift',paint:{'line-color':'#17212b','line-width':2.4,'line-dasharray':[3,1.2]}},
     {id:'ends',type:'circle',source:'ends',paint:{'circle-radius':4,'circle-color':'#fff','circle-stroke-color':'#17212b','circle-stroke-width':2}},
     {id:'selL',type:'line',source:'lift',filter:['in',['get','i'],['literal',[]]],paint:{'line-color':'#ffd23f','line-width':6}},
     {id:'hit',type:'line',source:'run',paint:{'line-color':'#000','line-opacity':0,'line-width':22}},{id:'hitL',type:'line',source:'lift',paint:{'line-color':'#000','line-opacity':0,'line-width':22}}],
    terrain:{source:'dem',exaggeration:EX[base3]}},
   center:[o.lon,o.lat],zoom:13.4,pitch:60,bearing:br,maxPitch:80,minZoom:9,maxZoom:17,cooperativeGestures:matchMedia('(pointer:coarse)').matches,scrollZoom:false,
   locale:{'CooperativeGesturesHandler.MobileHelpText':'2本指で地図を動かします','CooperativeGesturesHandler.WindowsHelpText':'Ctrl＋スクロールで拡大します','CooperativeGesturesHandler.MacHelpText':'⌘＋スクロールで拡大します'}});
  gl3=map;map.on('error',()=>{});
  let ib=illURL(br);const turn=b=>{const u=illURL(b);if(base3==='ill'&&u!==ib&&map.getSource('ill')){ib=u;map.getSource('ill').setTiles([u]);}};
  const home=(b,t)=>{turn(b);const tall=map.getContainer().clientHeight;const cam=B&&map.cameraForBounds(B,{padding:{top:tall<300?30:70,bottom:tall<300?30:70,left:map.getContainer().clientWidth<500?52:40,right:map.getContainer().clientWidth<500?52:40},bearing:b,maxZoom:15.4});map.easeTo({center:cam?cam.center:[o.lon,o.lat],zoom:cam?cam.zoom+(tall<300?-.2:map.getContainer().clientWidth<500?0:.15):13.4,bearing:b,pitch:60,duration:t});};
  let moved=false;map.on('dragstart',()=>moved=true);map.on('resize',()=>{if(!moved)home(map.getBearing(),0);});
  home(br,0);map.once('load',()=>{if(gl3===map)home(br,0);});
  const pick=w.querySelector('#skPick'),show=(ps,ls)=>{map.setFilter('sel',['in',['get','i'],['literal',ps]]);map.setFilter('selA',['in',['get','i'],['literal',ps]]);map.setFilter('selL',['in',['get','i'],['literal',ls]]);};
  const go=g=>{const b=g.reduce((b,p)=>b.extend(p),new gl.LngLatBounds(g[0],g[0]));const c=map.cameraForBounds(b,{padding:60,bearing:map.getBearing(),maxZoom:15.6});if(c)map.easeTo({center:c.center,zoom:c.zoom,duration:800});};
  const dt=(d,l,dz,mx,av)=>`${DN[d]}${l?`・長さ ${U.fmtE(l)}m・標高差 ${U.fmtE(dz)}m・平均 ${av}度・最大 ${mx}度`:''}`;
  const course=(c,fly)=>{show(c.ps,[]);pick.innerHTML=`<i class="skdot" style="--c:${DC[c.d]}"></i><b>${esc(c.n)}</b>　${dt(c.d,c.len,c.dz,c.mx,c.len?Math.round(Math.atan(c.dz/c.len)*180/Math.PI):0)}`;if(fly)go(c.ps.flatMap(i=>P[i].g));};
  const lift=(l,fly)=>{show([],[l.i]);pick.innerHTML=`<i class="skdot lf"></i><b>${esc(l.n||l.t)}</b>　${esc(l.t)}${l.oc?`・${l.oc}人乗り`:''}・長さ ${U.fmtE(l.len)}m・標高差 ${U.fmtE(l.dz)}m`;if(fly)go(l.g);};
  map.on('click',e=>{const f=map.queryRenderedFeatures(e.point,{layers:['hit','hitL','area']});if(!f.length){show([],[]);return;}const a=f[0];if(a.layer.id==='hitL')return lift(Lf[a.properties.i]);const p=P[a.properties.i];if(p.n)course(C.get(p.n)||{n:p.n,d:p.d,len:p.len,dz:p.dz,mx:p.mx,ps:[p.i]});else{show([p.i],[]);pick.innerHTML=`<i class="skdot" style="--c:${DC[p.d]}"></i><b>${p.k===1?'連絡コース':'名前の記録がないコース'}</b>　${dt(p.d,p.len,p.dz,p.mx,p.av)}`;}});
  for(const y of ['hit','hitL','area']){map.on('mouseenter',y,()=>map.getCanvas().style.cursor='pointer');map.on('mouseleave',y,()=>map.getCanvas().style.cursor='');}
  /* 重なる札は、大事な順（天気札→番号→名前）に残す */
  let nm=null,num=[],card=[],lv=null;
  const tidy=()=>{const box=card.map(x=>x.getElement().getBoundingClientRect());for(const x of num.concat(nm||[])){const e=x.getElement();if(e.hidden)continue;e.style.visibility='';const r=e.getBoundingClientRect();if(box.some(b=>r.left<b.right+1&&r.right>b.left-1&&r.top<b.bottom+1&&r.bottom>b.top-1))e.style.visibility='hidden';else box.push(r);}};
  /* 札の位置は描いた後に決まるので、描くたびに少し待ってから間引く */
  let tt=0;const later=()=>{if(!tt)tt=setTimeout(()=>{tt=0;if(gl3===map)tidy();},150);};for(const ev of ['render','moveend','idle'])map.on(ev,later);
  const mid=g=>{const d=g.slice(1).map((p,i)=>Math.hypot(p[0]-g[i][0],p[1]-g[i][1]));let h=d.reduce((a,b)=>a+b,0)/2;for(let i=0;i<d.length;i++){if(h<=d[i]){const t=d[i]?h/d[i]:0;return [g[i][0]+(g[i+1][0]-g[i][0])*t,g[i][1]+(g[i+1][1]-g[i][1])*t];}h-=d[i];}return g[0];};
  const main=c=>P[c.ps.slice().sort((a,b)=>P[b].len-P[a].len)[0]].g;
  num=L.map((c,i)=>{const e=document.createElement('button');e.type='button';e.className='skmno';e.style.setProperty('--c',DC[c.d]);e.textContent=i+1;e.title=c.n;e.setAttribute('aria-label',`${i+1} ${c.n}`);e.dataset.d=c.d;e.onclick=ev=>{ev.stopPropagation();course(c);};return new gl.Marker({element:e}).setLngLat(mid(main(c))).addTo(map);});
  /* 滑る向きの矢印（線は 上→下 にそろっている） */
  map.once('load',()=>{if(gl3!==map||map.hasImage('skarr'))return;const cv=Object.assign(document.createElement('canvas'),{width:28,height:28}),c=cv.getContext('2d');c.lineCap=c.lineJoin='round';for(const [s,w] of [['#17212b',8],['#fff',4]]){c.strokeStyle=s;c.lineWidth=w;c.beginPath();c.moveTo(10,7);c.lineTo(19,14);c.lineTo(10,21);c.stroke();}
    map.addImage('skarr',c.getImageData(0,0,28,28),{pixelRatio:1.6});map.addLayer({id:'arr',type:'symbol',source:'run',layout:{'symbol-placement':'line','symbol-spacing':80,'icon-image':'skarr','icon-allow-overlap':true}},'sel');if(lv!=null)map.setFilter('arr',['==',['get','d'],lv]);});
  const level=v=>{lv=v;const f=v==null?null:['==',['get','d'],v];for(const y of ['runb','run','arr','area','hit'])if(map.getLayer(y))map.setFilter(y,f);
    num.forEach(x=>{const e=x.getElement();e.hidden=v!=null&&+e.dataset.d!==v;});w.querySelectorAll('[data-lv]').forEach(x=>x.setAttribute('aria-pressed',+x.dataset.lv===v));w.querySelectorAll('[data-c]').forEach(x=>x.hidden=v!=null&&+x.dataset.d!==v);tidy();};
  /* 山頂と山麓の場所：リフト（なければコース）の端のうち、斜面のいちばん上と下 */
  const up=p=>(p[0]-o.lon)*Math.cos(o.lat*Math.PI/180)*Math.sin(br*Math.PI/180)+(p[1]-o.lat)*Math.cos(br*Math.PI/180);
  const ends=(Lf.length?Lf:P).flatMap(l=>[l.g[0],l.g.at(-1)]).sort((a,b)=>up(a)-up(b)),SPOT=ends.length?{base:ends[0],top:ends.at(-1)}:null;
  const focus=f=>{w.querySelectorAll('[data-f]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.f===f));if(f==='all')return home(map.getBearing(),800);if(!SPOT)return;const a0=up(SPOT.base),a1=up(SPOT.top),g=all.filter(p=>f==='top'?up(p)>=a1-(a1-a0)*.3:up(p)<=a0+(a1-a0)*.3),bb=g.reduce((b,p)=>b.extend(p),new gl.LngLatBounds(SPOT[f],SPOT[f])),cam=map.cameraForBounds(bb,{padding:{top:100,bottom:50,left:56,right:56},bearing:map.getBearing(),maxZoom:14.8});if(cam)map.easeTo({center:cam.center,zoom:cam.zoom,pitch:50,duration:900});};
  if(!SPOT)w.querySelector('.skfoc').hidden=true;
  weather(o,w,map,gl,SPOT,c=>{card=c;tidy();});
  const names=on=>{if(nm)nm.forEach(x=>x.remove());nm=null;if(!on)return tidy();const mk=(t,g,c)=>{const e=document.createElement('div');e.className='sknm '+c;e.textContent=t;return new gl.Marker({element:e,anchor:'bottom'}).setLngLat(g[g.length>>1]).addTo(map);};
    nm=L.slice().sort((a,b)=>b.len-a.len).map(c=>mk(c.n,P[c.ps.slice().sort((a,b)=>P[b].len-P[a].len)[0]].g,'d'+c.d)).concat(Lf.filter(l=>l.n).map(l=>mk(l.n,[l.g.at(-1)],'lf')));tidy();};
  /* 地図の種類の切り替え（選んだものは、この端末で覚える） */
  w.querySelector('.skbase').onclick=e=>{const b=e.target.closest('[data-bs]');if(!b||gl3!==map)return;base3=b.dataset.bs;try{localStorage.setItem(BK,base3);}catch(x){}
    w.querySelectorAll('[data-bs]').forEach(x=>x.setAttribute('aria-pressed',x===b));
    const go2=()=>{for(const [i,re] of [['photo',/snow|photo/],['std',/std/],['ill',/ill/],['shade',/snow|std/]])map.setLayoutProperty(i,'visibility',re.test(base3)?'visible':'none');
      const s=snow(base3==='snow');for(const k in s)map.setPaintProperty('photo',k,s[k]);if(SH[base3])map.setPaintProperty('shade','hillshade-exaggeration',SH[base3]);
      map.setPaintProperty('runb','line-width',['case',['==',['get','k'],1],3,CW[base3]||7]);map.setTerrain({source:'dem',exaggeration:EX[base3]});};
    if(map.getLayer('photo')){go2();turn(map.getBearing());}else map.once('load',go2);};
  w.querySelector('.skfoc').onclick=e=>{const b=e.target.closest('[data-f]');if(b&&gl3===map)focus(b.dataset.f);};
  w.querySelector('.sklg').onclick=e=>{const b=e.target.closest('[data-lv]');if(b&&gl3===map&&map.getLayer('run'))level(lv===+b.dataset.lv?null:+b.dataset.lv);};
  /* 全画面：できる端末は画面全体、できない端末（iPhoneなど）は窓を画面いっぱいにする */
  const fsw=w.querySelector('.skfsw'),fsb=w.querySelector('[data-fs]');
  const fsDone=()=>{const on=document.fullscreenElement===fsw||fsw.classList.contains('skfs');fsb.textContent=on?'× 閉じる':'⛶ 全画面';fsb.setAttribute('aria-pressed',on);setTimeout(()=>{if(gl3!==map)return;moved=false;map.resize();home(map.getBearing(),0);},120);};
  const fill=()=>{fsw.classList.add('skfs');dlg.classList.add('skfsd');fsDone();};
  fsw.addEventListener('fullscreenchange',fsDone);
  fsb.onclick=()=>{if(document.fullscreenElement===fsw)document.exitFullscreen();else if(fsw.classList.contains('skfs')){fsw.classList.remove('skfs');dlg.classList.remove('skfsd');fsDone();}else if(fsw.requestFullscreen)fsw.requestFullscreen().catch(fill);else fill();};
  w.querySelector('.md3dbar').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.big!=null){const on=w.querySelector('#sk3d').classList.toggle('big');b.setAttribute('aria-pressed',on);b.textContent=on?'戻す':'広く';moved=false;map.resize();home(map.getBearing(),0);}else if(b.dataset.v!=null)home(br+ +b.dataset.v,900);else if(b.dataset.z)map.easeTo({zoom:map.getZoom()+ +b.dataset.z,duration:400});
    else{const on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',on);names(on);}};
  w.onclick=e=>{const b=e.target.closest('[data-c],[data-l]');if(!b||gl3!==map)return;if(b.dataset.c!=null)course(L[+b.dataset.c],1);else lift(Lf[+b.dataset.l],1);w.querySelector('#sk3d').scrollIntoView({block:'nearest',behavior:'smooth'});};
}
/* 地図の上の天気札と、下の時刻の帯。時刻と日は、詳しい天気の欄と共有する */
function weather(o,w,map,gl,SPOT,done){
  const X=window.NatureSkiWx,bar=w.querySelector('.sktime');
  X.load(o).then(d=>{
    if(gl3!==map||X.state.id!==o.id)return;
    const ds=X.days(d),today=iso(jst()),f1=v=>v<10?Math.round(v*10)/10:Math.round(v);
    if(!X.state.day)X.set({day:ds.includes(X.state.want)?X.state.want:ds[0]});
    const M={};if(SPOT)for(const k of ['top','base']){const e=document.createElement('div');e.className='skmwx '+k;M[k]=new gl.Marker({element:e,anchor:k==='top'?'bottom':'top',offset:[0,k==='top'?-8:8]}).setLngLat(SPOT[k]).addTo(map);}
    bar.hidden=false;
    bar.innerHTML=`<div class="sktdays" role="group" aria-label="日を選ぶ">${ds.map(x=>{const s=d.t.reduce((a,t,i)=>a+(t.startsWith(x)?d.top.sn[i]||0:0),0);return `<button type="button" data-day="${x}"><small>${x===today?'今日':X.md(x)}</small><b>雪${Math.round(s)}<small>cm</small></b></button>`;}).join('')}</div>
<div class="skthr"><button type="button" class="btn" data-play aria-pressed="false">▶ 再生</button><output aria-live="off"></output><span>風 m/s・山頂${window.NatureQ('風は、上空の風から計算した山頂の高さの風です（Nature WEATHER の稜線の風と同じ計算）。突風は、地面の近くの予報です。別々の予報なので、風のほうが突風より大きくなる時間もあります。矢印は、風が吹いていく向きです。','風と突風の説明')}<i class="sksn"></i>雪<i class="skrn"></i>雨</span></div>
<div class="skbars"></div><input type="range" min="0" max="23" step="1" aria-label="時刻">`;
    const out=bar.querySelector('output'),rg=bar.querySelector('input'),bars=bar.querySelector('.skbars'),play=bar.querySelector('[data-play]');let shown='';
    const stop=()=>{clearInterval(tmr);tmr=0;play.textContent='▶ 再生';play.setAttribute('aria-pressed','false');};
    const paint=()=>{
      if(gl3!==map||!bar.isConnected)return;const st=X.state,i=X.at(d,st.day,st.hour);
      bar.querySelectorAll('[data-day]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.day===st.day));
      if(shown!==st.day){shown=st.day;const ix=Array.from({length:24},(_,h)=>X.at(d,st.day,h)),mx=Math.max(1,...ix.flatMap(j=>j<0?[]:['top','base'].map(k=>Math.max(d[k].sn[j]||0,d[k].rn[j]||0))));
        const col=(k,j)=>{const s=j<0?0:d[k].sn[j]||0,r=j<0?0:d[k].rn[j]||0,v=Math.max(s,r);return `<span>${v>=.05?`<i class="${s>=r?'sksn':'skrn'}" style="height:${Math.max(8,v/mx*100)}%"></i>`:''}</span>`;};
        /* 気温は色つきの数字、風は向きの矢印（吹いていく方向）と風速。狭い画面では、気温の数字を3時間ごとに間引く（CSS） */
        const val=(k,q,j)=>j<0||d[k][q][j]==null?null:Math.round(d[k][q][j])+0,wc=v=>v>=20?'bad':v>=12?'warn':'',tc=t=>t==null?'':` style="background:${t<=0?`rgba(47,134,216,${Math.min(.42,.04-t*.018).toFixed(2)})`:`rgba(226,110,50,${Math.min(.42,.06+t*.018).toFixed(2)})`}"`;
        const tp=(k,j)=>{const t=val(k,'T',j);return `<span class="skte"${tc(t)}><b>${t==null?'':t}</b></span>`;};
        bars.innerHTML=`<div class="skblab"><span class="skte">山頂℃</span><span class="skte">山麓℃</span><span>山頂 雪</span><span>山麓 雪</span><span class="skwi">風</span><span class="skgu">突風</span><span class="skbh">時</span></div>`+ix.map((j,h)=>{const g=val('top','G',j),v=val('top','W',j),t=val('top','T',j),b=val('base','T',j);
          return `<button type="button" data-h="${h}" class="${h%3?'':'h3'}" aria-label="${h}時${t==null?'':` 気温 山頂${t}度・山麓${b}度`}${v==null?'':` 山頂の風${X.dir(d.top.D[j])}${v}メートル`}${g==null?'':` 突風${g}メートル`}">${tp('top',j)}${tp('base',j)}${col('top',j)}${col('base',j)}<span class="skwi ${wc(v)}">${v==null?'':`<em style="transform:rotate(${(d.top.D[j]||0)+180}deg)">↑</em>${v}`}</span><span class="skgu ${g>=20?'bad':g>=15?'warn':''}">${g==null?'':g}</span><span class="skbh">${h%3?'':h}</span></button>`;}).join('');}
      bars.querySelectorAll('[data-h]').forEach(x=>x.setAttribute('aria-pressed',+x.dataset.h===st.hour));
      rg.value=st.hour;out.textContent=`${X.md(st.day)} ${st.hour}:00`;
      for(const k in M){const p=X.point(d,k,i),e=M[k].getElement();e.innerHTML=`<small>${k==='top'?'山頂':'山麓'} ${U.fmtE(d[k].el)}m</small>`+(p?`<p>${X.icon(p.k)}<b>${Math.round(p.T)}℃</b><em class="${p.rn>p.sn&&p.rn>=.1?'skrnt':'sksnt'}">${p.sn>=.1&&p.sn>=p.rn?'雪'+f1(p.sn)+'cm':p.rn>=.1?'雨'+f1(p.rn)+'mm':'降水なし'}</em></p>${p.W==null?'':`<small class="${p.W>=20?'bad':p.W>=12?'warn':''}"><i style="transform:rotate(${(p.D||0)+180}deg)">↑</i>${X.dir(p.D)} ${Math.round(p.W)}m/s${p.G==null?'':`（突風${Math.round(p.G)}）`}</small>`}`:'<p>予報なし</p>');}
      done(Object.values(M));
    };
    bar.onclick=e=>{const h=e.target.closest('[data-h]'),x=e.target.closest('[data-day]');
      if(h){stop();X.set({hour:+h.dataset.h});}else if(x){stop();X.set({day:x.dataset.day});}
      else if(e.target.closest('[data-play]')){if(tmr)return stop();play.textContent='■ 止める';play.setAttribute('aria-pressed','true');tmr=setInterval(()=>{if(gl3!==map)return stop();const s=X.state;if(s.hour<23)X.set({hour:s.hour+1});else{const n=ds[ds.indexOf(s.day)+1];if(n)X.set({day:n,hour:0});else stop();}},800);}};
    rg.oninput=()=>{stop();X.set({hour:+rg.value});};
    X.on(paint);paint();
  }).catch(()=>{if(gl3!==map||!bar.isConnected)return;bar.hidden=false;bar.innerHTML='<p class="err">時刻ごとの天気を取得できませんでした。地図だけを表示しています。</p>';
    /* 下の欄の「もう一度」で取得できたら、地図の側にも出す */
    const off=X.on(()=>{off();weather(o,w,map,gl,SPOT,done);});});
}
/* ゲレンデの範囲：コースとリフトの線から約70m以内を塗り、その外周を取り出す */
function zone(lines,polys,lat){
  const R=70,ky=111320,kx=ky*Math.cos(lat*Math.PI/180),xy=p=>[p[0]*kx,p[1]*ky],L=lines.map(g=>g.map(xy)),A=polys.map(g=>g.map(xy)),pts=L.concat(A).flat();
  if(!pts.length)return [];
  let x0=1e12,y0=1e12,x1=-1e12,y1=-1e12;for(const [x,y] of pts){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
  x0-=R*2;y0-=R*2;x1+=R*2;y1+=R*2;
  const c=Math.max(15,Math.sqrt((x1-x0)*(y1-y0)/120000)),W=Math.ceil((x1-x0)/c)+1,H=Math.ceil((y1-y0)/c)+1,D=new Float32Array(W*H).fill(R*3);
  const each=(ax,ay,bx,by,f)=>{for(let j=Math.max(0,Math.floor((ay-y0)/c));j<=Math.min(H-1,Math.ceil((by-y0)/c));j++)for(let i=Math.max(0,Math.floor((ax-x0)/c));i<=Math.min(W-1,Math.ceil((bx-x0)/c));i++)f(j*W+i,x0+i*c,y0+j*c);};
  for(const g of L.concat(A))for(let n=1;n<g.length;n++){const [ax,ay]=g[n-1],[bx,by]=g[n],dx=bx-ax,dy=by-ay,q=dx*dx+dy*dy||1;each(Math.min(ax,bx)-R-c,Math.min(ay,by)-R-c,Math.max(ax,bx)+R+c,Math.max(ay,by)+R+c,(k,x,y)=>{const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/q)),d=Math.hypot(x-ax-t*dx,y-ay-t*dy);if(d<D[k])D[k]=d;});}
  const inside=(x,y,g)=>{let on=false;for(let i=0,j=g.length-1;i<g.length;j=i++){const [xi,yi]=g[i],[xj,yj]=g[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)on=!on;}return on;};
  for(const g of A){const xs=g.map(p=>p[0]),ys=g.map(p=>p[1]);each(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys),(k,x,y)=>{if(inside(x,y,g))D[k]=0;});}
  /* 外周をたどる（格子の辺を番号にして、つないでいく） */
  const P=new Map(),N=new Map(),hit=(k,o)=>{const e=k*2+o;if(!P.has(e)){const k2=o?k+W:k+1,t=(R-D[k])/(D[k2]-D[k]),i=k%W,j=k/W|0;P.set(e,[(x0+(i+(o?0:t))*c)/kx,(y0+(j+(o?t:0))*c)/ky]);}return e;},link=(a,b)=>{(N.get(a)||N.set(a,[]).get(a)).push(b);(N.get(b)||N.set(b,[]).get(b)).push(a);};
  for(let j=0;j<H-1;j++)for(let i=0;i<W-1;i++){const k=j*W+i,a=D[k]<R,b=D[k+1]<R,d=D[k+W]<R,e=D[k+W+1]<R,s=[];if(a!==b)s.push(hit(k,0));if(b!==e)s.push(hit(k+1,1));if(d!==e)s.push(hit(k+W,0));if(a!==d)s.push(hit(k,1));if(s.length===2)link(s[0],s[1]);else if(s.length===4){link(s[0],s[a?1:3]);link(s[2],s[a?3:1]);}}
  const seen=new Set(),rings=[];
  for(const s of N.keys()){if(seen.has(s))continue;const r=[];let cur=s,prev=null;while(cur!=null&&!seen.has(cur)){seen.add(cur);r.push(P.get(cur));const nx=N.get(cur).find(v=>v!==prev&&!seen.has(v));prev=cur;cur=nx;}if(r.length>5){r.push(r[0]);rings.push(r);}}
  const area=r=>Math.abs(r.reduce((a,p,i)=>i?a+(r[i-1][0]*p[1]-p[0]*r[i-1][1]):a,0)),out=[];
  for(const r of rings.sort((a,b)=>area(b)-area(a)))if(!out.some(o=>inside(r[0][0],r[0][1],o)))out.push(r);
  return out;
}
window.NaturePages=window.NaturePages||{};
window.NaturePages.ski={mount,show(){if(map)setTimeout(()=>map.invalidateSize(),50);}};
})();
