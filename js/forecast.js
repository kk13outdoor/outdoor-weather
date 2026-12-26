/* Nature FORECAST の画面。
   - 中身（取得・解析・文章づくり）は js/fcore.js（window.NatureFcst）。このファイルは表示だけ
   - データ：data/forecast/ の事前に作ったファイル（GitHub Actions、7時間以内のもの）を優先。無い・古いときはこのページで取得
   - 取得に失敗したときは、古い予報を最新のように見せない（30時間以内のものだけ、はっきり「古い」と書いて出す） */
(()=>{'use strict';
window.NaturePages=window.NaturePages||{};
const V=window.NV?'?v='+window.NV:'';
const KS='nature.fcst.v1',KC='nature.fcst.clim.';
const FRESH=7*3600e3,STALE_OK=30*3600e3;
const LS={get(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let F=null;
function loadCore(){
  if(window.NatureFcst)return Promise.resolve();
  return new Promise((ok,ng)=>{const s=document.createElement('script');s.src='js/fcore.js'+V;s.onload=ok;s.onerror=()=>ng(new Error('fcore'));document.head.append(s);});
}

function mount(el){
  el.innerHTML=`
<header class="phd band"><div class="wrap">
  <h1>Nature FORECAST</h1>
  <p class="lead">北海道の山域ごとの気象解析レポート。気圧配置・寒気・風・降雪から、山のコンディションと今後の傾向を解説します。</p>
  <p class="status" id="frSt" role="status"></p>
</div></header>
<section class="band frctl"><div class="wrap">
  <div class="frg"><h4>エリア</h4><div id="frArea" class="frchips" role="group" aria-label="エリア"></div></div>
  <div class="frrow">
    <div class="frg"><h4>期間</h4><div id="frPer" class="seg frseg" role="group" aria-label="予報の期間"></div></div>
    <div class="frg"><h4>分析テーマ</h4><div id="frTh" class="seg frseg" role="group" aria-label="分析テーマ"></div></div>
  </div>
  <div class="frrow frrow2">
    <label class="inl">表の地点 <select id="frPt" aria-label="日別の表に使う山"></select></label>
    <button type="button" id="frReload" class="btn">最新の予報に更新</button>
  </div>
</div></section>
<section class="band alt frout"><div class="wrap">
  <div id="frMsg" aria-live="polite"></div>
  <div id="frRep" hidden>
    <div class="frhead"><h2 id="frTitle"></h2><p id="frUpd" class="upd"></p></div>
    <div id="frWarn"></div>
    <div id="frSum" class="frsum"></div>
    <nav id="frJump" class="frjump" aria-label="レポートの見出しへ移動"></nav>
    <div id="frSecs"></div>
  </div>
  <div id="frChart" class="frchart" hidden>
    <div class="frctop"><div id="frCtab" class="seg frseg" role="group" aria-label="天気図の種類"><button type="button" data-c="m" aria-pressed="true">予想天気図<span class="lg">（モデル）</span></button><button type="button" data-c="j" aria-pressed="false">気象庁<span class="lg">の天気図</span></button></div>
      <button type="button" id="frFull" class="btn" aria-pressed="false">全画面</button></div>
    <div id="frCm">
      <div class="frcbar"><button type="button" id="frPrev" class="btn" aria-label="6時間前">◀</button><select id="frTime" aria-label="天気図の日時"></select><button type="button" id="frNext" class="btn" aria-label="6時間後">▶</button>
        <label class="inl frchk"><input type="checkbox" id="frT8" checked> 寒気（上空1,500m）</label></div>
      <div id="frMap" class="frmap" role="img" aria-label="海面気圧の等圧線と上空の気温の予想図"></div>
      <p class="frleg"><span><i class="lp"></i>等圧線（4hPaごと。太い線は20hPaごと）</span><span><i class="l6"></i>上空1,500m −6℃</span><span><i class="l12"></i>−12℃</span><span><i class="l18"></i>−18℃以下</span></p>
      <p id="frStep" class="frstep"></p>
      <p class="frn">ECMWF の予報（2.5度ごと・6時間ごとの格子）から、このページで等圧線を描いた図です。格子が粗いため、前線や小さな低気圧は表せません（前線は描いていません）。低・高の気圧は格子での値です。</p>
    </div>
    <div id="frCj" hidden>
      <div id="frJtab" class="seg frseg" role="group" aria-label="気象庁の天気図の時刻"></div>
      <figure class="frjma"><img id="frJimg" alt="" loading="lazy"><figcaption id="frJcap"></figcaption></figure>
      <p class="frn">出典：<a href="https://www.jma.go.jp/bosai/weather_map/" target="_blank" rel="noopener">気象庁ホームページ（天気図）</a>。公式の天気図です（このページの解析とは別）。</p>
    </div>
  </div>
</div></section>
<section class="band" id="frAbout"><div class="wrap">
  <details>
    <summary>画面の見方・使い方</summary>
    <ul class="legend">
      <li><b>用語の説明</b>：レポートの中の点線の下線がある言葉（西高東低の冬型・地衡風・上空1,500mなど）を押すと、その場で説明が小窓で出ます。同じ言葉は見出しごとに最初の1か所だけ押せます。小窓の外を触るか、画面を動かすと閉じます。</li>
      <li><b>使い方</b>：エリア・期間・分析テーマを選ぶと、その場でレポートが変わります。「表の地点」で、日別の表と文章の数値に使う山を変えられます。</li>
      <li><b>期間</b>：今日・明日と3日間は3時間ごとの表つき。7日間は日ごと。10日間は気圧配置や寒気の流れなど「傾向」が中心で、8日目より先は「参考」です。予報データのない日は表示しません。</li>
      <li><b>分析テーマ</b>：総合＝すべての見出しをふつうの量で。気圧配置＝天気図と上空の風・寒気を先に。降雪＝地点ごとの雪の量・雪質を先に。登山リスク＝考察を先に、注意点を多めに。</li>
      <li><b>数値</b>：4つの予報モデル（気象庁・ECMWF・GFS・ICON）の中央値です。かっこ内はモデルの範囲（差が小さいときは省略）。気温は山の標高に合わせた値、稜線の風は上空の風を山の標高に合わせた計算値で、地形で強まる風は入っていません。</li>
      <li><b>「目安」の◎△×</b>：Nature WEATHER と同じ基準です（雪山の季節は稜線の風 10〜20m/sで△、21m/s以上で×。降水1mmで△、10mmで×、雷は×）。風と降水だけの目安なので、寒さや視界は E の札で別に見てください。</li>
      <li><b>危険・警戒・注意</b>：E の札。稜線の風（15m/s・20m/s・25m/s）、体感温度（−12℃・−20℃・−30℃）、雪と風が重なる時間、降雪（15cm・30cm）、山の上での雨、雷、気温の上昇、新雪と風による吹きだまりから決めています。</li>
      <li><b>モデルの一致度</b>：降水量の差（3mm・10mm）、稜線の風の差（4m/s・8m/s）、上空1,500mの気温の差（2.5℃・5℃）で、高い・ふつう・低いを決めています。当たる確率ではありません。</li>
      <li><b>天気図</b>：「予想天気図（モデル）」は ECMWF の海面気圧から描いた10日先までの図で、◀▶で6時間ずつ動かせます。下の文章はその時刻の解説です。「気象庁の天気図」は気象庁の実況と24・48時間後の予想です。</li>
      <li><b>雪崩</b>：このページでは雪崩の危険度は判定しません。雪崩につながることがある気象の要素だけを書きます。必ず日本雪崩ネットワーク（JAN）と気象庁の情報を確認してください。</li>
      <li><b>データの新しさ</b>：前もって作ったデータ（7時間以内）があればそれを使い、なければこのページで取得します。「最新の予報に更新」を押すと、その場で取り直します。取得に失敗したときは古い予報を新しいものとして出しません。</li>
      <li><b>文章</b>：取得した数値から決まった規則で作っています（AIは使っていません）。データがない項目は「判断できません」と書きます。山の上の実際の状況を確認したものではありません。</li>
    </ul>
  </details>
</div></section>`;
  const $=s=>el.querySelector(s);
  const st=(t,err)=>{const e=$('#frSt');e.textContent=t||'';e.classList.toggle('err',!!err);};
  const S=Object.assign({area:'niseko',period:'d3',theme:'all',pt:0},LS.get(KS)||{});
  S.theme='all';  /* 開いたときは「総合コンディション」 */
  const save=()=>LS.set(KS,{area:S.area,period:S.period,pt:S.pt});
  const mem={syn:null,area:{},obs:{},clim:{}};
  /* 天気図の部品は A の見出しの中へ移して使う。レポートを描き直す前に元の場所へ戻す（地図を壊さないように） */
  const chartEl=$('#frChart'),chartHome=chartEl.parentNode;
  let seq=0,syn=null,ar=null,report=null;

  /* ---------- 選ぶ部分 ---------- */
  function buildCtl(){
    if(!F.AREA_BY[S.area])S.area='niseko';if(!F.PERIODS[S.period])S.period='d3';
    $('#frArea').innerHTML=F.AREAS.map(a=>`<button type="button" data-a="${a.id}" aria-pressed="${a.id===S.area}"><b>${esc(a.name)}</b><small>${esc(a.all?'12エリアを比べる':a.pts.filter(p=>!p.base).map(p=>p.n).slice(0,3).join('・'))}</small></button>`).join('');
    $('#frPer').innerHTML=Object.entries(F.PERIODS).map(([k,p])=>`<button type="button" data-p="${k}" aria-pressed="${k===S.period}">${p.t.replace('の傾向','')}</button>`).join('');
    $('#frTh').innerHTML=Object.entries(F.THEMES).map(([k,t])=>`<button type="button" data-t="${k}" aria-pressed="${k===S.theme}">${{all:'総合',syn:'気圧配置・寒気・風',snow:'降雪・雪質',risk:'登山リスク'}[k]}</button>`).join('');
    ptOpts();
  }
  function ptOpts(){
    const a=F.AREA_BY[S.area],ps=a.pts.map((p,i)=>({p,i})).filter(x=>!x.p.base);
    if(!ps.some(x=>x.i===S.pt))S.pt=ps[0].i;
    $('#frPt').innerHTML=ps.map(x=>`<option value="${x.i}"${x.i===S.pt?' selected':''}>${esc(x.p.n)}（${x.p.e.toLocaleString('ja-JP')}m${x.p.ar&&a.all?'・'+esc(x.p.ar):''}）</option>`).join('');
  }
  const press=(box,attr,v)=>box.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[attr]===v)));
  $('#frArea').onclick=e=>{const b=e.target.closest('button[data-a]');if(!b||b.dataset.a===S.area)return;S.area=b.dataset.a;S.pt=0;press($('#frArea'),'a',S.area);ptOpts();save();run(false);};
  $('#frPer').onclick=e=>{const b=e.target.closest('button[data-p]');if(!b)return;S.period=b.dataset.p;press($('#frPer'),'p',S.period);save();draw();};
  $('#frTh').onclick=e=>{const b=e.target.closest('button[data-t]');if(!b)return;S.theme=b.dataset.t;press($('#frTh'),'t',S.theme);draw();};
  $('#frPt').onchange=()=>{S.pt=+$('#frPt').value;save();draw();};
  $('#frReload').onclick=()=>run(true);

  /* ---------- データ ---------- */
  async function getPre(name){
    try{const r=await fetch('data/forecast/'+name+'?h='+Math.floor(Date.now()/600e3),{cache:'no-store'});if(!r.ok)return null;const j=await r.json();return j&&j.at?j:null;}catch(e){return null;}
  }
  /* kind：'syn'（北海道全体）か 'area'。新しい順に「この画面で取ったもの（30分以内）→ 事前のファイル（7時間以内）→ その場で取得」 */
  async function getData(kind,id,force){
    const cur=kind==='syn'?mem.syn:mem.area[id];
    if(!force&&cur&&!cur.stale&&Date.now()-cur.got<30*60e3&&Date.now()-cur.d.at<FRESH)return cur;
    const pre=force?null:await getPre(kind==='syn'?'syn.json':`a-${id}.json`);
    let o;
    if(pre&&Date.now()-pre.at<FRESH)o={d:pre,src:'事前に作成したデータ',got:Date.now()};
    else{
      try{o={d:kind==='syn'?await F.fetchSyn():await F.fetchArea(id),src:'このページで取得',got:Date.now()};}
      catch(e){
        const old=[cur&&cur.d,pre].filter(x=>x&&Date.now()-x.at<STALE_OK).sort((a,b)=>b.at-a.at)[0];
        if(!old)throw e;
        o={d:old,src:'古いデータ',got:Date.now(),stale:true,err:e.message};
      }
    }
    if(kind==='syn')mem.syn=o;else mem.area[id]=o;
    return o;
  }
  function loading(t){$('#frMsg').innerHTML=`<div class="frload"><span class="frspin" aria-hidden="true"></span>${esc(t)}</div>`;}
  async function run(force){
    const my=++seq,id=S.area;
    st('');loading(`${F.AREA_BY[id].name}の予報データを取得しています…（4つのモデル × ${F.AREA_BY[id].pts.length}地点と、北海道周辺の天気図）`);
    $('#frRep').setAttribute('aria-busy','true');
    const [s,a]=await Promise.allSettled([getData('syn',null,force),getData('area',id,force)]);
    if(my!==seq)return;
    $('#frRep').removeAttribute('aria-busy');
    if(a.status!=='fulfilled'){
      ar=null;$('#frRep').hidden=true;chartHome.append(chartEl);chartEl.hidden=true;
      $('#frMsg').innerHTML=`<div class="frerr"><b>予報データを取得できませんでした</b>（${esc(a.reason&&a.reason.message||'理由不明')}）。<br>古い予報や、データのない解説は表示しません。少し待ってから「最新の予報に更新」を押してください。</div>`;
      st('取得できませんでした',true);return;
    }
    syn=s.status==='fulfilled'?s.value:null;ar=a.value;
    $('#frMsg').innerHTML='';
    draw();
    extras(id,my);
  }
  /* 実況（アメダス）と過去10年：あとから取って、レポートを描き直す */
  async function extras(id,my){
    const ok=x=>my===seq&&S.area===id&&x;
    if(F.AREA_BY[id].all)mem.obs[id]={v:null,got:Date.now()};  /* 北海道全域は実況を出さない（地点が広すぎるため） */
    else if(!mem.obs[id]||Date.now()-mem.obs[id].got>10*60e3){
      try{mem.obs[id]={v:await F.fetchObs(id),got:Date.now()};}catch(e){mem.obs[id]={v:false,got:Date.now()};}
      if(ok(true))draw();
    }
    climFor(id,my);
  }
  async function climFor(id,my){
    if(!report||!report.ok)return;
    const start=report.days[0].d,n=report.nd,pt=S.pt,key=`${id}.${pt}.${start}.${n}`;
    if(mem.clim[key]!==undefined)return;
    const c=LS.get(KC+key);
    if(c&&Date.now()-c.got<7*864e5){mem.clim[key]=c.v;draw();return;}
    mem.clim[key]=null;
    try{const v=await F.fetchClim(id,start,n,pt);mem.clim[key]=v;LS.set(KC+key,{v,got:Date.now()});}
    catch(e){mem.clim[key]=false;}
    if(my===seq&&S.area===id)draw();
  }

  /* ---------- レポートの表示 ---------- */
  function draw(){
    if(!ar)return;
    const a=ar.d,sy=syn?syn.d:null;
    const opt={period:S.period,theme:S.theme,pt:S.pt,src:[ar.src,syn&&syn.src].filter((v,i,x)=>v&&x.indexOf(v)===i).join('・')};
    const obs=(mem.obs[S.area]||{}).v;
    report=F.report(sy,a,opt,{obs});
    /* 過去10年：取得済みなら入れて作り直す。まだなら取りに行く（届いたら描き直す） */
    if(report.ok){const c=mem.clim[`${S.area}.${S.pt}.${report.days[0].d}.${report.nd}`];
      if(c!==undefined&&c!==null)report=F.report(sy,a,opt,{obs,clim:c});
      else if(c===undefined)climFor(S.area,seq);}
    const rep=$('#frRep');rep.hidden=false;
    $('#frTitle').innerHTML=`<span>${F.AREA_BY[S.area].name}</span> <span>${F.PERIODS[S.period].t}</span>`;
    $('#frUpd').innerHTML=`${esc(F.THEMES[S.theme])} ・ 予報の取得 <b>${F.fmtAt(a.at)}</b>${sy?` ・ 天気図 <b>${F.fmtAt(sy.at)}</b>`:''}`;
    const w=[];
    for(const x of [ar,syn]){if(x&&x.stale)w.push(`最新の予報を取得できなかったため、<b>${F.fmtAt(x.d.at)}に取得した古い予報</b>を表示しています（最新ではありません。理由：${esc(x.err||'')}）。`);}
    if(!syn)w.push('北海道全体の天気図のデータを取得できなかったため、気圧配置の解析と天気図は表示していません。');
    w.push(...report.warn.map(esc));
    $('#frWarn').innerHTML=w.map(t=>`<p class="frwarn">${t}</p>`).join('');
    chartHome.append(chartEl);
    if(!report.ok){$('#frSum').innerHTML='';$('#frJump').innerHTML='';$('#frSecs').innerHTML='';chartEl.hidden=true;st('データが足りません',true);return;}
    $('#frSum').innerHTML=`<h3>要点</h3><ul>${report.sum.map(t=>`<li>${t}</li>`).join('')}</ul>`;
    $('#frJump').innerHTML=report.secs.map(s=>`<button type="button" data-j="${s.id}">${esc(s.t.replace(/^([A-G])\. /,'$1 ').replace(/：.*/,''))}</button>`).join('');
    $('#frSecs').innerHTML=report.secs.map(s=>`<section class="frs" id="frs-${s.id}"><h3>${esc(s.t)}</h3><div class="frb">${s.html}</div>${s.id==='A'?'<div class="frslot"></div>':''}</section>`).join('');
    glossify($('#frSum'));el.querySelectorAll('#frSecs .frb').forEach(glossify);
    /* 天気図は A の中へ（地図を作り直さないように、同じ部品を移す） */
    const slot=$('#frs-A .frslot'),ch=chartEl;
    if(slot&&syn){slot.append(ch);ch.hidden=false;initMap();}else ch.hidden=true;
    st(`${F.AREA_BY[S.area].name}・${F.PERIODS[S.period].t}のレポート（${report.days[0].md}〜${report.days[report.nd-1].md}）`);
  }
  $('#frJump').onclick=e=>{const b=e.target.closest('button[data-j]');if(!b)return;const t=$('#frs-'+b.dataset.j);if(t)t.scrollIntoView({behavior:'smooth',block:'start'});};

  /* ---------- 天気図 ---------- */
  const mapState={ready:false,map:null,layer:null,k:0,steps:[]};
  function initMap(){
    if(mapState.ready){setTimeout(()=>mapState.map.invalidateSize(),0);drawMap();return;}
    if(!window.L){$('#frMap').innerHTML='<p class="frn">地図の部品を読み込めませんでした。</p>';return;}
    const m=L.map($('#frMap'),{zoomSnap:0.5,minZoom:2,maxZoom:7,dragging:!L.Browser.mobile,tap:false,scrollWheelZoom:false,attributionControl:true});
    /* 地図はうすく（線を目立たせるため） */
    L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png',{maxZoom:7,opacity:.35,attribution:'<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>・ECMWF（Open-Meteo）'}).addTo(m);
    mapState.map=m;homeView();
    mapState.map=m;mapState.layer=L.layerGroup().addTo(m);mapState.ready=true;mapState.canvas=L.canvas({padding:.2});
    mapState.k=-1;drawMap();
  }
  const tLabel=ts=>`${F.mdw(ts.slice(0,10))} ${+ts.slice(11,13)}時`;
  function drawMap(){
    if(!syn||!mapState.ready)return;
    const G=syn.d.grid;
    if(mapState.G!==G){mapState.G=G;mapState.steps=F.synSteps(G);
      const now=F.nowJST();let k=G.time.findIndex(t=>t>=now);if(k<0)k=0;if(k>0&&G.time[k]>now)k--;mapState.k=k;
      $('#frTime').innerHTML=G.time.map((t,i)=>`<option value="${i}">${tLabel(t)}${i>=28?'（参考）':''}</option>`).join('');}
    const k=mapState.k;$('#frTime').value=String(k);
    $('#frPrev').disabled=k<=0;$('#frNext').disabled=k>=G.time.length-1;
    const ly=mapState.layer;ly.clearLayers();
    const R=mapState.canvas;
    /* 等圧線 */
    const P=up(G,'p',k,5);
    if(P){let lo=Infinity,hi=-Infinity;for(const v of P.v)if(v!=null){lo=Math.min(lo,v);hi=Math.max(hi,v);}
      for(let L0=Math.ceil(lo/4)*4;L0<=hi;L0+=4){const segs=contour(P,L0);if(!segs.length)continue;
        /* 白いふちどりを下に敷いて、地図の上でも線が見えるように */
        const thick=L0%20===0;
        L.polyline(segs,{renderer:R,color:'#ffffff',weight:thick?5.5:3.6,opacity:.75,interactive:false}).addTo(ly);
        L.polyline(segs,{renderer:R,color:'#10263f',weight:thick?2.8:1.6,opacity:1,interactive:false}).addTo(ly);
        /* 数字は、いま見えている範囲の東と西の端の少し内側に置く */
        const bb=mapState.map.getBounds(),lE=Math.min(160,bb.getEast()-3),lW=Math.max(121,bb.getWest()+3);
        for(const lab of [pickLabel(segs,lE),pickLabel(segs,lW)])if(lab)L.marker(lab,{interactive:false,icon:L.divIcon({className:'frlab',html:String(L0),iconSize:[34,14],iconAnchor:[17,7]})}).addTo(ly);}}
    /* 寒気（850hPa） */
    if($('#frT8').checked){const T=up(G,'t8',k,5);if(T)[[-6,'#6aa9e9'],[-12,'#2b66a8'],[-18,'#6a4ce2'],[-24,'#a32cc4']].forEach(([lv,c])=>{const segs=contour(T,lv);if(segs.length){L.polyline(segs,{renderer:R,color:'#ffffff',weight:4.5,opacity:.6,interactive:false}).addTo(ly);L.polyline(segs,{renderer:R,color:c,weight:2.6,dashArray:'7 5',opacity:1,interactive:false}).addTo(ly);}});}
    /* 高・低 */
    const s=mapState.steps[k];
    if(s){for(const [list,t,c] of [[s.lows,'低','#c92f31'],[s.highs,'高','#1f6fd6']])for(const x of list){L.marker([x.la,x.lo],{interactive:false,icon:L.divIcon({className:'frhl',html:`<b style="color:${c}">${t}</b><small>${Math.round(x.p)}</small>`,iconSize:[40,34],iconAnchor:[20,17]})}).addTo(ly);}}
    L.circleMarker([43.5,142.8],{radius:3,color:'#d9600f',weight:2,fill:false,interactive:false}).addTo(ly);
    $('#frStep').innerHTML=`<b>${tLabel(G.time[k])}の解説</b>${k>=28?'<small>（7日より先：参考）</small>':''}<br>${esc(F.stepText(s))}`;
    glossify($('#frStep'));
  }

  /* ---------- 用語の説明（言葉を押すと小窓。中身は fcore.js の GLOSS） ----------
     見出しの中ごと（要点・A〜G・天気図の解説）に、それぞれの言葉の最初の1か所だけ押せるようにする */
  let GRX=null,GMAP=null;
  function glossify(root){
    if(!root||!F.GLOSS||!window.NatureTip)return;
    if(!GRX){GMAP=new Map();for(const g of F.GLOSS)for(const w of g.w)GMAP.set(w,g);
      GRX=new RegExp([...GMAP.keys()].sort((a,b)=>b.length-a.length).map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g');}
    const used=new Set(),list=[];
    const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement&&n.parentElement.closest('a,button,select,option,h3,thead,.frgl,.leaflet-container,summary')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
    while(tw.nextNode())list.push(tw.currentNode);
    for(const node of list){
      const s=node.nodeValue;GRX.lastIndex=0;let m,last=0,frag=null;
      while((m=GRX.exec(s))){const g=GMAP.get(m[0]);if(used.has(g.k))continue;used.add(g.k);
        frag=frag||document.createDocumentFragment();frag.append(s.slice(last,m.index));
        const sp=document.createElement('span');sp.className='frgl';sp.textContent=m[0];sp.dataset.g=g.k;sp.setAttribute('role','button');window.NatureTip.mark(sp,'frgl');frag.append(sp);last=m.index+m[0].length;}
      if(frag){frag.append(s.slice(last));node.replaceWith(frag);}
    }
  }
  if(window.NatureTip)window.NatureTip.reg('frgl',a=>{const g=F&&F.GLOSS.find(x=>x.k===a.dataset.g);if(!g)return null;
    return `<p class="tiph">${esc(g.t)}</p>${g.fig?`<div class="tipfig">${g.fig}</div>`:''}<p class="tipd">${esc(g.d)}</p>${g.n?`<p class="tipn">${esc(g.n)}</p>`:''}`;});
  /* 格子を細かくする（直線で按分）。f：1マスを何等分するか */
  function up(G,key,k,f){
    const R=G.lat.length,C=G.lon.length,A=G[key];if(!A)return null;const g=(r,c)=>{const a=A[r*C+c];return a?a[k]:null;};
    const ny=(R-1)*f+1,nx=(C-1)*f+1,v=new Array(nx*ny);
    for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const r=Math.min(R-2,Math.floor(y/f)),c=Math.min(C-2,Math.floor(x/f)),fy=y/f-r,fx=x/f-c;
      const a=g(r,c),b=g(r,c+1),d=g(r+1,c),e=g(r+1,c+1);v[y*nx+x]=a==null||b==null||d==null||e==null?null:a*(1-fx)*(1-fy)+b*fx*(1-fy)+d*(1-fx)*fy+e*fx*fy;}
    return {nx,ny,la0:G.lat[0],lo0:G.lon[0],dl:(G.lat[1]-G.lat[0])/f,dn:(G.lon[1]-G.lon[0])/f,v};
  }
  /* 等値線（マーチングスクエア）。線分の配列 [[緯度,経度],[緯度,経度]] を返す */
  const TB={1:[[3,0]],2:[[0,1]],3:[[3,1]],4:[[1,2]],5:[[3,0],[1,2]],6:[[0,2]],7:[[3,2]],8:[[2,3]],9:[[0,2]],10:[[0,1],[2,3]],11:[[1,2]],12:[[1,3]],13:[[0,1]],14:[[3,0]]};
  function contour(P,lv){
    const {nx,ny,v,la0,lo0,dl,dn}=P,out=[];lv+=1e-4;  /* 値がちょうど境目と同じ平らな所で、細かいギザギザが出ないように */
    for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
      const a=v[y*nx+x],b=v[y*nx+x+1],c=v[(y+1)*nx+x+1],d=v[(y+1)*nx+x];if(a==null||b==null||c==null||d==null)continue;
      const code=(a>lv?1:0)|(b>lv?2:0)|(c>lv?4:0)|(d>lv?8:0);const t=TB[code];if(!t)continue;
      const pt=e=>{const f=(p,q)=>(lv-p)/((q-p)||1e-9);
        if(e===0){const s=f(a,b);return [la0+y*dl,lo0+(x+s)*dn];}
        if(e===1){const s=f(b,c);return [la0+(y+s)*dl,lo0+(x+1)*dn];}
        if(e===2){const s=f(d,c);return [la0+(y+1)*dl,lo0+(x+s)*dn];}
        const s=f(a,d);return [la0+(y+s)*dl,lo0+x*dn];};
      for(const [p,q] of t)out.push([pt(p),pt(q)]);
    }
    return out;
  }
  /* 等圧線の数字を置く場所：東の端（東経160度）と西の端（東経121度）の近くで、北緯28〜57度の線分 */
  function pickLabel(segs,lon0){let b=null,bd=1e9;for(const [p,q] of segs){const la=(p[0]+q[0])/2,lo=(p[1]+q[1])/2;if(la<28||la>57)continue;const d=Math.abs(lo-lon0);if(d<bd){bd=d;b=[la,lo];}}return bd<3?b:null;}
  /* 地図の初めの範囲：格子の全体（北緯25〜60度・東経115〜165度）が入るように */
  const fitB=()=>[[26,116],[59,164]];
  /* 初めの表示：格子の全体が入る大きさから、わずかに引いて（小さく）表示する（ユーザー指定） */
  function homeView(){const m=mapState.map;if(!m)return;
    /* スマホの縦長の画面では全体を入れると小さすぎるので、北海道のまわり（北緯30〜56度・東経126〜160度）を入れる */
    if(m.getSize().x<520){m.fitBounds([[30,126],[56,160]],{animate:false});return;}
    m.fitBounds(fitB(),{animate:false});m.setZoom(m.getZoom()-0.5,{animate:false});}
  /* ---------- 全画面 ----------
     天気図の部品ごと画面いっぱいに広げる（モデル／気象庁の切り替え・時刻の変更もそのまま使える）。Esc・もう一度押すと戻る */
  function setFull(on){
    chartEl.classList.toggle('frfull',on);document.documentElement.classList.toggle('frnoscroll',on);
    $('#frFull').setAttribute('aria-pressed',String(on));$('#frFull').textContent=on?'全画面を閉じる':'全画面';
    if(mapState.map){/* 全画面ではページが動かないので、スマホでも1本指で地図を動かせるようにする */if(on)mapState.map.dragging.enable();else if(L.Browser.mobile)mapState.map.dragging.disable();setTimeout(()=>{mapState.map.invalidateSize();homeView();},60);}
    if(window.NatureTip)window.NatureTip.close();
  }
  $('#frFull').onclick=()=>setFull(!chartEl.classList.contains('frfull'));
  document.addEventListener('keydown',e=>{
    if(!chartEl.classList.contains('frfull'))return;
    if(e.key==='Escape'&&!(window.NatureTip&&window.NatureTip.isOpen()))setFull(false);
    /* 全画面中は ← → で6時間ずつ（選ぶ欄の中で押したときは、その欄の動きに任せる） */
    else if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&!$('#frCm').hidden&&!/^(SELECT|INPUT)$/.test(e.target.tagName)){e.preventDefault();(e.key==='ArrowLeft'?$('#frPrev'):$('#frNext')).click();}
  });
  $('#frTime').onchange=()=>{mapState.k=+$('#frTime').value;drawMap();};
  $('#frPrev').onclick=()=>{if(mapState.k>0){mapState.k--;drawMap();}};
  $('#frNext').onclick=()=>{if(syn&&mapState.k<syn.d.grid.time.length-1){mapState.k++;drawMap();}};
  $('#frT8').onchange=drawMap;
  /* 気象庁の天気図 */
  $('#frCtab').onclick=e=>{const b=e.target.closest('button[data-c]');if(!b)return;press($('#frCtab'),'c',b.dataset.c);const j=b.dataset.c==='j';$('#frCm').hidden=j;$('#frCj').hidden=!j;if(j)jma('now');else if(mapState.map)mapState.map.invalidateSize();};
  $('#frJtab').onclick=e=>{const b=e.target.closest('button[data-k]');if(b)jma(b.dataset.k);};
  function jma(k){
    const c=syn&&syn.d.charts;
    if(!c){$('#frJtab').innerHTML='';$('#frJimg').hidden=true;$('#frJcap').textContent='気象庁の天気図の一覧を取得できませんでした。';return;}
    const lab={now:'実況',ft24:'24時間後の予想',ft48:'48時間後の予想'};
    $('#frJtab').innerHTML=Object.keys(lab).filter(x=>c[x]).map(x=>`<button type="button" data-k="${x}" aria-pressed="${x===k}">${lab[x]}</button>`).join('');
    const x=c[k];if(!x)return;
    const img=$('#frJimg');img.hidden=false;img.src=x.url;img.alt=`気象庁の${lab[k]}天気図`;
    $('#frJcap').textContent=`${lab[k]}：${F.fmtAt(x.valid)}（日本時間）の天気図${k==='now'?'':'（気象庁の予想）'}`;
  }

  /* ---------- はじめ ---------- */
  loadCore().then(()=>{F=window.NatureFcst;buildCtl();run(false);})
    .catch(()=>{$('#frMsg').innerHTML='<div class="frerr">ページの部品を読み込めませんでした。通信を確かめて、再読み込みしてください。</div>';});
}
window.NaturePages.forecast={mount,show(){window.dispatchEvent(new Event('resize'));}};
})();
