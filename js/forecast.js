/* Nature FORECAST の画面。
   - 中身（取得・解析・文章づくり）は js/fcore.js（window.NatureFcst）。このファイルは表示だけ
   - データ：data/forecast/ の事前に作ったファイル（GitHub Actions、12時間以内のもの）を優先。無い・古いときは取得する
   - 取得・保存・使い回し・上限の判断は js/api.js。失敗したときは、24時間以内のものだけを、はっきり「古い」と書いて出す */
(()=>{'use strict';
window.NaturePages=window.NaturePages||{};
const V=window.NV?'?v='+window.NV:'';
const KS='nature.fcst.v1',KC='nature.fcst.clim.';
const Api=window.NatureApi;
const LS={get(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let F=null;
function loadCore(){
  if(window.NatureFcst)return Promise.resolve();
  return new Promise((ok,ng)=>{const s=document.createElement('script');s.src='js/fcore.js'+V;s.onload=ok;s.onerror=()=>ng(new Error('fcore'));document.head.append(s);});
}

function mount(el){
  el.innerHTML=`
${window.NatureBand.head('forecast','Nature FORECAST')}
<section class="band frctl"><div class="wrap">
  <div class="pgt"><div id="frMode" class="seg frmode" role="group" aria-label="予報の種類"><button type="button" data-m="mt">山域の気象解析</button><button type="button" data-m="tw">まちの天気</button></div><p class="status" id="frSt" role="status"></p></div>
  <div id="frSel" class="frsel">
    <div id="frArea" class="frchips" role="group" aria-label="エリア"></div>
    <div class="frrow">
      <div class="frg"><h4>テーマ</h4><div id="frTh" class="seg frseg" role="group" aria-label="分析テーマ"></div></div>
      <div class="frg"><h4>表の地点</h4><select id="frPt" aria-label="日別の表に使う山"></select></div>
    </div>
  </div>
  <div id="frTwC" class="frsel" hidden></div>
  <div class="frrow frrow2">
    <div id="frPer" class="seg frseg" role="group" aria-label="予報の期間"></div>
    <button type="button" id="frReload" class="tlink">更新</button>
  </div>
</div></section>
<section class="band alt frout"><div class="wrap">
  <div id="frTw" hidden></div>
  <div id="frMt">
  <div id="frMsg" aria-live="polite"></div>
  <div id="frRep" hidden>
    <div class="frhead"><h2 id="frTitle"></h2><p id="frUpd" class="upd"></p></div>
    <div id="frWarn"></div>
    <div id="frSum" class="frsum"></div>
    <nav id="frJump" class="frjump" aria-label="レポートの見出しへ移動"></nav>
    <div id="frSecs"></div>
  </div>
  <div id="frChart" class="frchart" hidden>
    <div class="frctop"><div id="frCtab" class="seg frseg" role="group" aria-label="天気図の種類"><button type="button" data-c="m" aria-pressed="true">予想天気図</button><button type="button" data-c="j" aria-pressed="false">気象庁</button></div>
      <button type="button" id="frFull" class="btn" aria-pressed="false">全画面</button></div>
    <div id="frCm">
      <div class="frcbar"><button type="button" id="frPrev" class="btn" aria-label="6時間前">◀</button><select id="frTime" aria-label="天気図の日時"></select><button type="button" id="frNext" class="btn" aria-label="6時間後">▶</button>
        <label class="inl frchk"><input type="checkbox" id="frT8" checked> 寒気</label><button type="button" id="frWideBtn" class="btn">広域</button></div>
      <p id="frWideMsg" class="frwide" role="status" hidden></p>
      <div id="frMap" class="frmap" role="img" aria-label="海面気圧の等圧線と上空の気温の予想図"></div>
      <p class="frleg"><span><i class="lp"></i><span id="frLegP">等圧線 2hPaごと</span></span><span><i class="l6"></i>上空1,500m −6℃</span><span><i class="l12"></i>−12℃</span><span><i class="l18"></i>−18℃以下</span></p>
      <p id="frStep" class="frstep"></p>
      <details class="nfold frnotes"><summary>天気図の注釈</summary><p class="frn">ECMWF の予報（2.5度ごと・6時間ごとの格子）から、このページで等圧線を描いた図です（太い線は20hPaごと）。格子が粗いため、前線や小さな低気圧は表せません（前線は描いていません）。低・高の気圧は格子での値です。地図の海岸線は大まかな形です。広い範囲のデータは、地図を縮小したときに追加で読み込みます。</p></details>
    </div>
    <div id="frCj" hidden>
      <div id="frJtab" class="seg frseg" role="group" aria-label="気象庁の天気図の時刻"></div>
      <figure class="frjma"><img id="frJimg" alt="" loading="lazy"><figcaption id="frJcap"></figcaption></figure>
      <p class="frsrc">出典：<a href="https://www.jma.go.jp/bosai/weather_map/" target="_blank" rel="noopener">気象庁</a></p>
    </div>
  </div>
  </div>
</div></section>
<section class="band" id="frAbout"><div class="wrap">
  <details>
    <summary>画面の見方・使い方</summary>
    <ul class="legend">
      <li><b>まちの天気</b>：道内188の市区町村（札幌は区ごと）の、役場・役所のあたりの予報です。住所でも探せます。「朝」「昼前」などの区切りは3時間ごとで、気象庁の天気予報の用語と同じです。雪の量は降水量からの換算です。位置と標高は<a href="https://maps.gsi.go.jp/" target="_blank" rel="noopener">国土地理院</a>のデータです。</li>
      <li><b>上の絵</b>：北緯43度（札幌のあたり）の気圧を、西の大陸から東の太平洋へ並べた断面図です。高気圧が山、低気圧が谷になります。白い線は4hPaごと。データが取れないときは、平らな線だけになります。</li>
      <li><b>用語の説明</b>：レポートの中の点線の下線がある言葉（西高東低の冬型・地衡風・上空1,500mなど）を押すと、その場で説明が小窓で出ます。同じ言葉は見出しごとに最初の1か所だけ押せます。小窓の外を触るか、画面を動かすと閉じます。</li>
      <li><b>使い方</b>：エリア・期間・分析テーマを選ぶと、その場でレポートが変わります。「表の地点」で、日別の表と文章の数値に使う山を変えられます。</li>
      <li><b>期間</b>：今日・明日と3日間は3時間ごとの表つき。7日間は日ごと。10日間は気圧配置や寒気の流れなど「傾向」が中心で、8日目より先は「参考」です。予報データのない日は表示しません。</li>
      <li><b>分析テーマ</b>：総合＝すべての見出しをふつうの量で。気圧配置＝天気図と上空の風・寒気を先に。降雪＝地点ごとの雪の量・雪質を先に。登山リスク＝考察を先に、注意点を多めに。</li>
      <li><b>数値</b>：4つの予報モデル（気象庁・ECMWF・GFS・ICON）の中央値です。かっこ内はモデルの範囲（差が小さいときは省略）。気温は山の標高に合わせた値、稜線の風は上空の風を山の標高に合わせた計算値で、地形で強まる風は入っていません。</li>
      <li><b>「目安」の◎△×</b>：Nature WEATHER と同じ基準です（雪山の季節は稜線の風 10〜20m/sで△、21m/s以上で×。降水1mmで△、10mmで×、雷は×）。風と降水だけの目安なので、寒さや視界は 「登山者向けの考察」の札で別に見てください。</li>
      <li><b>危険・警戒・注意</b>：「登山者向けの考察」の札。稜線の風（15m/s・20m/s・25m/s）、体感温度（−12℃・−20℃・−30℃）、雪と風が重なる時間、降雪（15cm・30cm）、山の上での雨、雷、気温の上昇、新雪と風による吹きだまりから決めています。</li>
      <li><b>モデルの一致度</b>：降水量の差（3mm・10mm）、稜線の風の差（4m/s・8m/s）、上空1,500mの気温の差（2.5℃・5℃）で、高い・ふつう・低いを決めています。当たる確率ではありません。</li>
      <li><b>天気図</b>：「予想天気図（モデル）」は ECMWF の海面気圧から描いた10日先までの図で、◀▶で6時間ずつ動かせます。はじめは北海道のまわりを表示し、「広域を見る」や「−」で縮小すると広い範囲を追加で読み込みます。下の文章はその時刻の解説です。「気象庁の天気図」は気象庁の実況と24・48時間後の予想です。</li>
      <li><b>雪崩</b>：このページでは雪崩の危険度は判定しません。雪崩につながることがある気象の要素だけを書きます。必ず日本雪崩ネットワーク（JAN）と気象庁の情報を確認してください。</li>
      <li><b>データの新しさ</b>：1日4回、前もって作った予報（12時間以内）を使い、なければこの端末で取得して3時間（天気図は6時間）使い回します。「更新」を押すと取り直します（10分ごと）。取得できないときは、24時間以内の予報だけを「古い」と書いて出します。</li>
      <li><b>文章</b>：取得した数値から決まった規則で作っています（AIは使っていません）。データがない項目は「判断できません」と書きます。山の上の実際の状況を確認したものではありません。</li>
    </ul>
  </details>
</div></section>`;
  const $=s=>el.querySelector(s);
  const st=(t,err)=>{const e=$('#frSt');e.textContent=t||'';e.classList.toggle('err',!!err);};
  const S=Object.assign({area:'niseko',period:'d3',theme:'all',pt:0,mode:'mt'},LS.get(KS)||{});
  S.theme='all';  /* 開いたときは「総合コンディション」 */
  const save=()=>LS.set(KS,{area:S.area,period:S.period,pt:S.pt,mode:S.mode});
  const mem={syn:null,area:{},obs:{},clim:{}};
  /* 天気図の部品は A の見出しの中へ移して使う。レポートを描き直す前に元の場所へ戻す（地図を壊さないように） */
  const chartEl=$('#frChart'),chartHome=chartEl.parentNode;
  let seq=0,syn=null,ar=null,report=null;

  /* ---------- 選ぶ部分 ---------- */
  function buildCtl(){
    if(!F.AREA_BY[S.area])S.area='niseko';if(!F.PERIODS[S.period])S.period='d3';
    $('#frArea').innerHTML=F.AREAS.map(a=>`<button type="button" data-a="${a.id}" aria-pressed="${a.id===S.area}"><b>${esc(a.name)}</b><small>${esc(a.all?'12エリアを比べる':a.pts.filter(p=>!p.base).map(p=>p.n).slice(0,3).join('・'))}</small></button>`).join('');
    $('#frPer').innerHTML=Object.entries(F.PERIODS).map(([k,p])=>`<button type="button" data-p="${k}" aria-pressed="${k===S.period}">${p.t.replace('の傾向','').replace(/^今後|間$/g,'')}</button>`).join('');
    $('#frTh').innerHTML=Object.entries(F.THEMES).map(([k,t])=>`<button type="button" data-t="${k}" aria-pressed="${k===S.theme}">${{all:'総合',syn:'気圧配置',snow:'降雪',risk:'登山リスク'}[k]}</button>`).join('');
    ptOpts();
  }
  function ptOpts(){
    const a=F.AREA_BY[S.area],ps=a.pts.map((p,i)=>({p,i})).filter(x=>!x.p.base);
    if(!ps.some(x=>x.i===S.pt))S.pt=ps[0].i;
    $('#frPt').innerHTML=ps.map(x=>`<option value="${x.i}"${x.i===S.pt?' selected':''}>${esc(x.p.n)}（${x.p.e.toLocaleString('ja-JP')}m${x.p.ar&&a.all?'・'+esc(x.p.ar):''}）</option>`).join('');
  }
  const press=(box,attr,v)=>box.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[attr]===v)));
  $('#frArea').onclick=e=>{const b=e.target.closest('button[data-a]');if(!b||b.dataset.a===S.area)return;S.area=b.dataset.a;S.pt=0;press($('#frArea'),'a',S.area);ptOpts();save();run(false);
    /* スマホ・タブレットでは、選んでも変わる所が画面の下に隠れているので、レポートまで進める */
    if(innerWidth<900)$('.frout').scrollIntoView({block:'start'});};
  $('#frPer').onclick=e=>{const b=e.target.closest('button[data-p]');if(!b)return;S.period=b.dataset.p;press($('#frPer'),'p',S.period);save();draw();};
  $('#frTh').onclick=e=>{const b=e.target.closest('button[data-t]');if(!b)return;S.theme=b.dataset.t;press($('#frTh'),'t',S.theme);draw();};
  $('#frPt').onchange=()=>{S.pt=+$('#frPt').value;save();draw();};
  $('#frReload').onclick=()=>S.mode==='tw'?window.NatureTown&&window.NatureTown.run(true):run(true);

  /* ---------- データ ---------- */
  /* kind：'syn'（北海道全体）か 'area'。事前のファイル（12時間以内）と、この端末に保存した予報の、新しいほうを使う。どちらもなければ取得する */
  async function getData(kind,id,force){
    const cur=kind==='syn'?mem.syn:mem.area[id],old=x=>Date.now()-x.at;
    if(!force&&cur&&!cur.d.stale&&Date.now()-cur.got<30*60e3)return cur;
    const go=o=>kind==='syn'?F.fetchSyn(o):F.fetchArea(id,o),put=(d,src)=>{const o={d,src,got:Date.now()};if(kind==='syn')mem.syn=o;else mem.area[id]=o;return o;};
    const pre=await Api.preFile(kind==='syn'?'syn':'a-'+id);
    if(!force&&pre&&old(pre)<Api.PRE_OK){
      let d=null;try{d=await go({only:true,keep:old(pre)});}catch(e){}   /* 事前のファイルより後に、この端末で取ったものがあれば、そちら */
      return d?put(d,'この端末で取得'):put(pre,'事前に作成');
    }
    let d;try{d=await go({force:!!force});}
    catch(e){if(!pre)throw e;return put({...pre,stale:true,why:window.NatureApi.msg(e)},'事前に作成');}
    if(d.stale&&pre&&pre.at>d.at)return put({...pre,stale:true,why:d.why},'事前に作成');
    return put(d,'この端末で取得');
  }
  function loading(t){$('#frMsg').innerHTML=`<div class="frload"><span class="frspin" aria-hidden="true"></span>${esc(t)}</div>`;}
  async function run(force){
    const my=++seq,id=S.area;
    st('');loading(`${F.AREA_BY[id].name}の予報を取得しています…`);
    $('#frRep').setAttribute('aria-busy','true');
    const [s,a]=await Promise.allSettled([getData('syn',null,force),getData('area',id,force)]);
    if(my!==seq)return;
    $('#frRep').removeAttribute('aria-busy');
    if(a.status!=='fulfilled'){
      ar=null;$('#frRep').hidden=true;chartHome.append(chartEl);chartEl.hidden=true;
      $('#frMsg').innerHTML=`<div class="frerr"><b>予報データを取得できませんでした</b>。<br>${esc(a.reason?Api.msg(a.reason):'理由不明')}。</div>`;
      st('取得できませんでした',true);return;
    }
    syn=s.status==='fulfilled'?s.value:null;ar=a.value;
    if(syn&&syn.d.grid){const G=syn.d.grid,now=F.nowJST();let k=G.time.findIndex(t=>t>=now);if(k<0)k=0;window.NatureBand.set('forecast',{G,k});}
    $('#frMsg').innerHTML='';
    draw();
    if(force&&!ar.d.net&&!ar.d.why&&!(syn&&syn.d.net))st(Api.recent(ar.d.at));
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
    $('#frTitle').innerHTML=`<span>${F.AREA_BY[S.area].name}</span> <small>${report.ok?`${report.days[0].md}〜${report.days[report.nd-1].md}`:F.PERIODS[S.period].t}</small>`;
    $('#frUpd').innerHTML=a.stale?'':`<b>${F.fmtAt(a.at)}</b> ${ar.src.includes('作成')?'作成':'取得'}・4モデルの中央値`;
    const w=[];
    if(!syn)w.push('北海道全体の天気図のデータを取得できなかったため、気圧配置の解析と天気図は表示していません。');
    w.push(...report.warn.map(esc));
    const old=a.stale?a:sy&&sy.stale?sy:null;   /* エリアの予報か天気図が古いとき。理由は同じなので1つだけ出す */
    $('#frWarn').innerHTML=(old?Api.note({...old,pre:(old===a?ar:syn).src.includes('作成')}):'')+w.map(t=>`<p class="frwarn">${t}</p>`).join('');
    chartHome.append(chartEl);
    if(!report.ok){$('#frSum').innerHTML='';$('#frJump').innerHTML='';$('#frSecs').innerHTML='';chartEl.hidden=true;st('データが足りません',true);return;}
    $('#frSum').innerHTML=`<h3>要点</h3><ul>${report.sum.map(t=>`<li>${t}</li>`).join('')}</ul>`;
    $('#frJump').innerHTML=report.secs.map(s=>`<button type="button" data-j="${s.id}">${esc(s.t.replace(/^[A-G]\. /,'').replace(/[：（].*/,'').replace(/^(エリア別コンディション|日別の予報|気象現象の解説|登山者向けの考察|予報の信頼性|データ情報|気象概況)$/,k=>({'エリア別コンディション':'エリア','日別の予報':'日別','気象現象の解説':'現象','登山者向けの考察':'考察','予報の信頼性':'信頼性','データ情報':'データ','気象概況':'概況'})[k]))}</button>`).join('');
    /* 解説の文章は開いたまま。データ情報（G）だけは閉じておく */
    $('#frSecs').innerHTML=report.secs.map(s=>s.id==='G'?`<details class="nfold frs" id="frs-G"><summary><h3>データ情報</h3></summary><div class="frb">${s.html}</div></details>`:`<section class="frs" id="frs-${s.id}"><h3>${esc(s.t.replace(/^[A-G]\. /,'').replace(/：.*/,''))}</h3><div class="frb">${s.html}</div>${s.id==='A'?'<div class="frslot"></div>':''}</section>`).join('');
    glossify($('#frSum'));el.querySelectorAll('#frSecs .frb').forEach(glossify);
    /* 小さい字の注釈は、見出しごとに1つにまとめて閉じておく */
    el.querySelectorAll('#frSecs section.frs').forEach(sec=>{const n=[...sec.querySelectorAll('.frb .frn')];if(!n.length)return;const d=document.createElement('details');d.className='nfold frnotes';d.innerHTML='<summary>注釈</summary>';d.append(...n);sec.append(d);});
    /* 天気図は A の中へ（地図を作り直さないように、同じ部品を移す） */
    const slot=$('#frs-A .frslot'),ch=chartEl;
    if(slot&&syn){slot.append(ch);ch.hidden=false;initMap();}else ch.hidden=true;
    st('');
  }
  $('#frJump').onclick=e=>{const b=e.target.closest('button[data-j]');if(!b)return;const t=$('#frs-'+b.dataset.j);if(t&&t.tagName==='DETAILS')t.open=true;if(t)t.scrollIntoView({behavior:'smooth',block:'start'});};

  /* ---------- 天気図 ---------- */
  const mapState={ready:false,map:null,layer:null,k:0,steps:[]};
  /* 海岸線の略図（緯度,経度）。地図は位置の目安なので大まかな形にして、気圧の線を目立たせる */
  const HOKKAIDO='45.52,141.94 45.25,142.25 44.93,142.6 44.58,142.97 44.36,143.36 44.12,143.9 44.02,144.27 43.93,144.7 44.07,144.95 44.34,145.33 44.02,145.19 43.66,145.13 43.55,145.3 43.36,145.55 43.38,145.82 43.17,145.5 43.05,145.1 42.93,144.75 42.98,144.38 42.82,143.8 42.6,143.55 42.3,143.33 41.93,143.25 42.13,142.9 42.34,142.37 42.55,141.9 42.63,141.6 42.5,141.3 42.31,140.97 42.45,140.85 42.58,140.6 42.55,140.42 42.35,140.3 42.13,140.57 41.95,140.95 41.8,141.18 41.71,140.95 41.77,140.73 41.7,140.6 41.55,140.42 41.4,140.2 41.47,140.03 41.87,140.12 42.17,139.91 42.45,139.84 42.63,139.95 42.79,140.2 42.98,140.5 43.05,140.45 43.2,140.33 43.37,140.47 43.25,140.62 43.21,140.8 43.19,141.01 43.26,141.33 43.55,141.38 43.73,141.33 43.86,141.52 43.95,141.65 44.36,141.7 44.73,141.77 45.0,141.67 45.3,141.62 45.45,141.65 45.41,141.75';
  const LAND=[
    /* 本州・四国・九州 */
    '41.53,140.91 41.43,141.46 40.95,141.38 40.55,141.55 39.95,141.95 39.55,142.07 39.02,141.75 38.35,141.55 38.27,141.05 37.8,140.99 37.0,141.0 36.4,140.62 35.73,140.87 35.3,140.4 34.9,139.87 35.15,139.83 35.65,139.82 35.3,139.65 35.15,139.62 35.3,139.15 35.05,139.1 34.6,138.85 35.1,138.88 34.97,138.5 34.6,138.22 34.68,137.6 34.58,137.02 34.75,137.3 35.05,136.85 34.55,136.55 34.5,136.85 34.25,136.83 33.9,136.2 33.45,135.78 33.9,135.1 34.25,135.1 34.68,135.4 34.65,134.7 34.45,133.45 34.35,132.7 34.3,132.3 33.95,132.15 34.05,131.3 33.95,130.93 34.4,130.9 34.45,131.4 34.9,132.05 35.45,132.65 35.57,133.3 35.5,134.2 35.65,135.0 35.77,135.22 35.5,135.45 35.6,135.75 35.75,136.0 35.98,135.96 36.3,136.3 36.75,136.72 37.35,136.73 37.53,137.33 37.15,136.9 36.8,137.05 36.98,137.6 37.18,138.25 37.6,138.7 37.95,139.05 38.5,139.45 39.1,139.87 39.92,139.7 40.0,139.95 40.6,139.93 41.25,140.34 40.95,140.65 40.83,140.75 40.95,141.1 41.27,141.18 41.15,140.8 41.4,140.8',
    '34.35,134.05 34.2,134.62 33.85,134.73 33.25,134.18 33.55,133.7 33.4,133.3 32.72,133.0 33.2,132.45 33.35,132.02 33.65,132.65 34.07,132.98 33.95,133.5',
    '33.95,130.95 33.6,131.72 33.25,131.65 33.3,131.9 32.8,131.95 31.9,131.47 31.37,131.35 31.0,130.67 31.55,130.65 31.2,130.6 31.25,130.25 31.7,130.3 32.1,130.18 32.6,130.45 33.1,130.3 32.7,129.8 33.35,129.55 33.5,130.0 33.6,130.35 33.9,130.55',
    '38.33,138.5 37.82,138.57 37.82,138.22 38.02,138.25',
    /* サハリン・千島 */
    '45.9,142.08 46.6,141.85 47.3,142.05 48.0,142.2 49.0,142.05 50.3,142.1 51.4,141.65 52.2,141.65 53.3,141.8 54.0,142.3 54.42,142.72 53.7,143.0 52.5,143.3 51.4,143.5 50.0,143.95 49.2,144.0 48.65,144.75 49.25,143.1 48.5,142.75 47.5,142.8 46.8,143.2 46.05,143.45 46.65,142.75 46.6,142.4',
    '45.65,149.45 46.2,150.5 46.05,150.55 45.6,149.65',
    '46.85,151.75 47.15,152.2 47.0,152.25 46.8,151.85',
    '49.2,154.55 49.65,154.85 49.4,154.9',
    '50.05,155.2 50.75,156.15 50.55,156.45 50.2,155.6',
    /* 大陸（朝鮮半島・沿海地方・カムチャツカ） */
    '62.5,178 60.5,170 60.0,166 58.0,163.0 56.2,163.3 54.9,162.1 54.0,159.9 53.0,159.0 51.5,158.0 50.87,156.65 52.0,156.4 54.0,155.6 56.0,155.7 57.8,156.8 59.0,159.0 60.5,160.5 61.8,164.0 62.5,163.0 61.0,160.0 61.8,157.0 60.0,155.0 59.5,151.0 59.2,148.0 59.36,143.2 57.0,138.5 55.0,135.4 54.6,137.0 54.3,139.2 53.6,140.7 53.1,141.3 52.2,141.3 51.5,140.9 50.0,140.55 49.0,140.32 47.0,138.8 45.5,137.2 44.0,135.5 42.8,133.9 42.75,132.4 43.25,132.0 43.1,131.75 42.3,130.7 41.8,129.8 40.8,129.7 40.0,128.2 39.2,127.5 38.6,128.35 37.5,129.1 36.05,129.55 35.1,129.1 34.8,128.0 34.4,127.3 34.35,126.5 34.8,126.3 36.0,126.6 37.0,126.3 37.6,126.6 37.75,125.7 38.1,124.7 39.0,125.2 39.8,124.3 39.0,121.65 40.5,122.2 40.9,121.1 39.9,119.6 39.1,117.8 38.2,118.0 37.5,118.9 37.15,119.3 37.75,120.7 37.4,122.7 36.7,121.5 36.05,120.3 35.0,119.2 34.3,120.3 32.5,121.0 31.7,121.9 30.9,121.8 30.2,121.0 29.9,122.1 28.0,121.0 26.0,119.7 24.5,118.2 22.7,115.5 22.3,113.5 20.0,108 20.0,90 75.0,90 75.0,178',
    '25.3,121.55 24.6,121.85 23.0,121.35 21.9,120.85 22.6,120.25 24.2,120.5 25.1,121.2',
    '33.55,126.5 33.5,126.95 33.22,126.55 33.3,126.17',
  ];
  /* 利尻・礼文・奥尻・色丹・国後・択捉 */
  const ISLES=['45.24,141.23 45.22,141.31 45.14,141.32 45.1,141.24 45.13,141.15 45.2,141.14','45.45,140.96 45.38,141.04 45.27,141.05 45.28,140.99 45.38,140.97','42.25,139.44 42.2,139.55 42.06,139.47 42.1,139.41','43.84,146.9 43.86,146.78 43.75,146.6 43.72,146.72','43.72,145.43 43.83,145.47 43.98,145.66 44.1,145.93 44.27,146.1 44.46,146.47 44.42,146.57 44.3,146.42 44.12,146.22 43.95,146.02 43.86,145.8 43.76,145.6','44.45,146.87 44.6,147.02 44.72,147.2 44.95,147.55 45.08,147.68 45.22,148.0 45.33,148.4 45.52,148.85 45.38,148.9 45.22,148.72 45.1,148.35 44.93,147.92 44.8,147.75 44.65,147.45 44.48,147.1'];
  /* 位置の目安の町（拡大しているときだけ出す） */
  const CITY=[['稚内',45.41,141.68],['網走',44.02,144.27],['旭川',43.77,142.37],['札幌',43.06,141.35],['帯広',42.92,143.2],['釧路',42.98,144.38],['函館',41.77,140.73]];
  const ZIN=5.75;  /* これより拡大していれば「北海道のまわり」の表示 */
  const ring=s=>s.split(' ').map(p=>p.split(',').map(Number));
  function initMap(){
    if(mapState.ready){setTimeout(()=>mapState.map.invalidateSize(),0);drawMap();return;}
    if(!window.L){$('#frMap').innerHTML='<p class="frn">地図の部品を読み込めませんでした。</p>';return;}
    const m=L.map($('#frMap'),{zoomSnap:0.25,zoomDelta:0.5,minZoom:3,maxZoom:8,dragging:!L.Browser.mobile,tap:false,scrollWheelZoom:false,attributionControl:true});
    mapState.map=m;homeView();
    /* 海岸線は線の下の段に描く */
    m.createPane('frcoast').style.zIndex=250;
    const base=L.canvas({pane:'frcoast',padding:.5});
    for(const s of LAND)L.polygon(ring(s),{renderer:base,color:'#8a9692',weight:1,fillColor:'#e2e5de',fillOpacity:1,interactive:false}).addTo(m);
    L.polygon([HOKKAIDO,...ISLES].map(s=>[ring(s)]),{renderer:base,color:'#a9540f',weight:1.6,fillColor:'#fbe8cc',fillOpacity:1,interactive:false}).addTo(m);
    mapState.city=L.layerGroup(CITY.map(([n,la,lo])=>L.marker([la,lo],{interactive:false,keyboard:false,icon:L.divIcon({className:'frcity',html:`<i></i><span>${n}</span>`,iconSize:[0,0]})})));
    m.attributionControl.addAttribution('ECMWF（Open-Meteo）・海岸線は略図');
    mapState.layer=L.layerGroup().addTo(m);mapState.ready=true;mapState.canvas=L.canvas({padding:.2});
    mapState.k=-1;drawMap();
    /* 地図を動かしたら、数字の位置を置き直す。広い範囲が見えたら、そのぶんを追加で読み込む */
    m.on('moveend',()=>{drawLines();loadWide();});
    loadWide();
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
    drawLines();loadWide();
    const s=mapState.steps[k];
    $('#frStep').innerHTML=`<b>${tLabel(G.time[k])}の解説</b>${k>=28?'<small>（7日より先：参考）</small>':''}<br>${esc(F.stepText(s))}`;
    glossify($('#frStep'));
  }
  function drawLines(){
    if(!syn||!mapState.ready||!mapState.G)return;
    const G=syn.d.wide||mapState.G,k=mapState.k,m=mapState.map,ly=mapState.layer,R=mapState.canvas;ly.clearLayers();
    if(mapState.dg!==G){mapState.dg=G;mapState.dsteps=F.synSteps(G);}
    const zin=m.getZoom()>=ZIN,gap=zin?2:4,fineN=zin?16:8;
    $('#frLegP').textContent=`等圧線 ${gap}hPaごと`;
    $('#frWideBtn').textContent=zin?'広域':'北海道';
    if(zin){if(!m.hasLayer(mapState.city))mapState.city.addTo(m);}else mapState.city.remove();
    const size=m.getSize(),px=p=>m.latLngToContainerPoint(p);
    /* 数字や「高」「低」が重ならないように、置いた場所を覚えておく（左上は拡大ボタン、右下は出典） */
    const at=m.attributionControl.getContainer(),aw=at.offsetWidth,ah=at.offsetHeight;
    const used=[{x:25,y:45,w:50,h:90},{x:size.x-aw/2,y:size.y-ah/2,w:aw,h:ah+4}];
    const free=(q,w,h)=>used.every(u=>Math.abs(u.x-q.x)*2>=u.w+w||Math.abs(u.y-q.y)*2>=u.h+h);
    if(zin)for(const [,la,lo] of CITY){const q=px([la,lo]);used.push({x:q.x+18,y:q.y,w:48,h:18});}
    /* 高・低（数字より先に場所を取る） */
    const s=mapState.dsteps[k];
    if(s){for(const [list,t,c] of [[s.lows,'低','#c22326'],[s.highs,'高','#1458bd']])for(const x of list){const q=px([x.la,x.lo]);
      if(q.x<22||q.x>size.x-22||q.y<22||q.y>size.y-22)continue;  /* 端で半分に切れるものは出さない */
      used.push({x:q.x,y:q.y,w:40,h:46});
      L.marker([x.la,x.lo],{interactive:false,zIndexOffset:1000,icon:L.divIcon({className:'frhl',html:`<b style="color:${c}">${t}</b><small>${Math.round(x.p)}</small>`,iconSize:[48,42],iconAnchor:[24,21]})}).addTo(ly);}}
    /* 線1本ごとに数字を置く。画面の端に近い場所を選ぶ（北海道の上をふさがないように）。長い線は2か所 */
    const label=(path,text,cls,color)=>{
      const w=text.length*8+10,h=18,pts=path.map(p=>({p,q:px(p)}));
      let len=0;const c=[];
      for(let i=0;i<pts.length;i++){const q=pts[i].q,inside=q.x>w/2+4&&q.x<size.x-w/2-4&&q.y>13&&q.y<size.y-13;
        if(inside){c.push({p:pts[i].p,q,e:Math.min(q.x,size.x-q.x,q.y,size.y-q.y)});if(i)len+=Math.hypot(q.x-pts[i-1].q.x,q.y-pts[i-1].q.y);}}
      if(len<50)return;
      c.sort((a,b)=>a.e-b.e);
      let first=null;
      for(const x of c){if(!free(x.q,w,h))continue;if(first&&Math.hypot(x.q.x-first.x,x.q.y-first.y)<Math.min(420,size.x*.6))continue;
        used.push({x:x.q.x,y:x.q.y,w,h});
        L.marker(x.p,{interactive:false,icon:L.divIcon({className:cls,html:color?`<span style="color:${color}">${text}</span>`:text,iconSize:[w,h],iconAnchor:[w/2,h/2]})}).addTo(ly);
        if(first||len<520)break;first=x.q;}
    };
    /* 等圧線 */
    const P=up(G,'p',k,fineN);
    if(P){let lo=Infinity,hi=-Infinity;for(const v of P.v)if(v!=null){lo=Math.min(lo,v);hi=Math.max(hi,v);}
      for(let L0=Math.ceil(lo/gap)*gap;L0<=hi;L0+=gap){const paths=join(contour(P,L0));if(!paths.length)continue;
        const thick=L0%20===0;
        L.polyline(paths,{renderer:R,color:'#ffffff',weight:thick?6:4.6,opacity:.7,interactive:false}).addTo(ly);
        L.polyline(paths,{renderer:R,color:'#0e1f36',weight:thick?3.4:2.2,opacity:1,interactive:false}).addTo(ly);
        for(const path of paths)label(path,String(L0),'frlab');}}
    /* 寒気（850hPa）。等圧線より細い点線にする */
    if($('#frT8').checked){const T=up(G,'t8',k,fineN);if(T)[[-6,'#2f8fd8'],[-12,'#1b5fc0'],[-18,'#6a3fd0'],[-24,'#a3249c']].forEach(([lv,c])=>{const paths=join(contour(T,lv));if(!paths.length)return;
      L.polyline(paths,{renderer:R,color:c,weight:1.8,dashArray:'6 6',opacity:.9,interactive:false}).addTo(ly);
      for(const path of paths)label(path,'−'+(-lv)+'℃','frtl',lv===-6?'#1f74b8':c);});}
  }

  /* ---------- 広域の追加読み込み ----------
     標準の格子（北緯32.5〜57.5度・東経117.5〜160度）の外が見えたときだけ取りに行く */
  function wideMsg(t){const e=$('#frWideMsg');t=t||'';if(e.textContent===t)return;e.textContent=t;e.hidden=!t;
    if(mapState.map)mapState.map.invalidateSize();  /* 文が出ると地図の高さが変わる（全画面中） */}
  async function loadWide(){
    const d=syn&&syn.d,m=mapState.map;if(!d||!m||!mapState.ready)return;
    const b=m.getBounds(),g=d.grid;
    const out=b.getSouth()<g.lat[0]||b.getNorth()>g.lat[g.lat.length-1]||b.getWest()<g.lon[0]||b.getEast()>g.lon[g.lon.length-1];
    if(d.wide||!out){wideMsg('');return;}
    if(mapState.busy===d)return;
    if(mapState.fail&&mapState.fail.d===d&&Date.now()-mapState.fail.at<60e3){wideMsg(mapState.fail.t);return;}
    mapState.busy=d;wideMsg('広い範囲の天気図を読み込んでいます…');
    try{d.wide=await F.fetchWide(g);mapState.fail=null;}
    catch(e){mapState.fail={d,at:Date.now(),t:`広い範囲のデータを読み込めませんでした。北海道のまわりだけ表示しています。${window.NatureApi.msg(e)}。`};}
    if(mapState.busy===d)mapState.busy=null;
    if(!syn||syn.d!==d)return;
    wideMsg(d.wide?'':mapState.fail.t);drawLines();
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
  /* 格子を細かくする。まわりの4×4の値からなめらかに（Catmull-Rom）。足りない所は直線で按分。f：1マスを何等分するか */
  function up(G,key,k,f){
    const R=G.lat.length,C=G.lon.length,A=G[key];if(!A)return null;
    const g=(r,c)=>{const a=A[Math.max(0,Math.min(R-1,r))*C+Math.max(0,Math.min(C-1,c))];return a?a[k]:null;};
    const cr=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
    const ny=(R-1)*f+1,nx=(C-1)*f+1,v=new Array(nx*ny);
    for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const r=Math.min(R-2,Math.floor(y/f)),c=Math.min(C-2,Math.floor(x/f)),fy=y/f-r,fx=x/f-c;
      const n=[];for(let i=-1;i<3;i++)for(let j=-1;j<3;j++)n.push(g(r+i,c+j));
      let z=null;
      if(n.every(q=>q!=null))z=cr(cr(n[0],n[1],n[2],n[3],fx),cr(n[4],n[5],n[6],n[7],fx),cr(n[8],n[9],n[10],n[11],fx),cr(n[12],n[13],n[14],n[15],fx),fy);
      else{const a=n[5],b=n[6],d=n[9],e=n[10];if(a!=null&&b!=null&&d!=null&&e!=null)z=a*(1-fx)*(1-fy)+b*fx*(1-fy)+d*(1-fx)*fy+e*fx*fy;}
      v[y*nx+x]=z;}
    return {nx,ny,la0:G.lat[0],lo0:G.lon[0],dl:(G.lat[1]-G.lat[0])/f,dn:(G.lon[1]-G.lon[0])/f,v};
  }
  /* ばらばらの線分を、端どうしをつないで1本の線にする */
  function join(segs){
    const key=p=>p[0].toFixed(4)+','+p[1].toFixed(4),at=new Map(),done=new Array(segs.length),out=[];
    segs.forEach((s,i)=>s.forEach(p=>{const k=key(p);(at.get(k)||at.set(k,[]).get(k)).push(i);}));
    for(let i=0;i<segs.length;i++){if(done[i])continue;done[i]=true;const path=segs[i].slice();
      for(const head of [false,true]){
        for(;;){const end=head?path[0]:path[path.length-1],ek=key(end),j=at.get(ek).find(x=>!done[x]);if(j===undefined)break;
          done[j]=true;const [a,b]=segs[j],nx=key(a)===ek?b:a;if(head)path.unshift(nx);else path.push(nx);}}
      out.push(path);}
    return out;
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
  /* 表示の大きさ。標準は北海道が画面いっぱい（Windy の図の大きさ）。広域は日本海〜千島の東 */
  function homeView(wide){const m=mapState.map;if(!m)return;
    if(!wide){m.fitBounds([[41.25,139.3],[45.65,146.1]],{animate:false});return;}
    m.fitBounds(m.getSize().x<520?[[36,132.5],[51,153.5]]:[[35,131],[52,155]],{animate:false});
    /* 横に広い画面では、データのない左右が目立たないように少し寄せる（横はおよそ経度54度ぶんまで） */
    const z=Math.round(Math.log2(m.getSize().x/54*360/256)*4)/4;if(z>m.getZoom())m.setView([43.8,141.5],z,{animate:false});}
  $('#frWideBtn').onclick=()=>{if(mapState.map)homeView(mapState.map.getZoom()>=ZIN);};
  /* ---------- 全画面 ----------
     天気図の部品ごと画面いっぱいに広げる（モデル／気象庁の切り替え・時刻の変更もそのまま使える）。Esc・もう一度押すと戻る */
  function setFull(on){
    if(on===chartEl.classList.contains('frfull'))return;
    if(on)window.NatureBack.open('frchart',()=>setFull(false));else window.NatureBack.done('frchart');
    chartEl.classList.toggle('frfull',on);document.documentElement.classList.toggle('frnoscroll',on);
    $('#frFull').setAttribute('aria-pressed',String(on));$('#frFull').textContent=on?'× 閉じる':'全画面';
    if(mapState.map){const wide=mapState.map.getZoom()<ZIN;/* 全画面ではページが動かないので、スマホでも1本指で地図を動かせるようにする */if(on)mapState.map.dragging.enable();else if(L.Browser.mobile)mapState.map.dragging.disable();setTimeout(()=>{mapState.map.invalidateSize();homeView(wide);},60);}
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
  /* 山域の解析と、まちの天気の切り替え。選んでいないほうの予報は取りに行かない */
  let tw=null,mt=null;const bad=e=>{console.error(e);$('#frTw').innerHTML='<div class="frerr">ページの部品を読み込めませんでした。通信を確かめて、再読み込みしてください。</div>';tw=null;};
  function mode(m){
    S.mode=m==='tw'?'tw':'mt';const t=S.mode==='tw';press($('#frMode'),'m',S.mode);
    for(const [q,on] of [['#frSel',!t],['#frPer',!t],['#frMt',!t],['#frTwC',t],['#frTw',t]])$(q).hidden=!on;st('');
    if(t)tw=tw||new Promise((ok,ng)=>{const s=document.createElement('script');s.src='js/fctown.js'+V;s.onload=ok;s.onerror=()=>ng(new Error('fctown'));document.head.append(s);}).then(()=>window.NatureTown.mount($('#frTwC'),$('#frTw'))).catch(bad);
    else{mt=mt||run(false);window.dispatchEvent(new Event('resize'));}
  }
  $('#frMode').onclick=e=>{const b=e.target.closest('button[data-m]');if(b&&b.dataset.m!==S.mode){mode(b.dataset.m);save();}};
  loadCore().then(()=>{F=window.NatureFcst;buildCtl();mode(S.mode);})
    .catch(()=>{$('#frMsg').innerHTML='<div class="frerr">ページの部品を読み込めませんでした。通信を確かめて、再読み込みしてください。</div>';});
}
window.NaturePages.forecast={mount,show(){window.dispatchEvent(new Event('resize'));}};
})();
