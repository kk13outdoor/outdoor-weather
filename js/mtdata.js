/* Nature Mt.DATA：北海道の山のデータベース（data/mountains.json を読んで一覧にする）
   メイン機能は「山を選ぶ」：出発地からの移動時間・登山時間・標高・標高差・難しさ・特徴を組み合わせて、山を絞り込む。
   出発地はこのページで変えられる（初めは秀岳荘 白石店）。移動時間の計算は store.js の NatureDrive。 */
(()=>{'use strict';
const U=window.NatureUtil,esc=U.esc;
window.NaturePages=window.NaturePages||{};

const IC={
  car:'<path d="M4 15l1.6-5.2A2 2 0 017.5 8.4h9a2 2 0 011.9 1.4L20 15M3 15h18v3.5H3zM6.5 18.5V20M17.5 18.5V20"/><circle cx="7.5" cy="15" r=".6"/><circle cx="16.5" cy="15" r=".6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  peak:'<path d="M2.5 19.5l6.2-10.4 3.6 5.6 2.6-3.6 6.6 8.4z"/>',
  gain:'<path d="M12 4v16M7.5 8.5L12 4l4.5 4.5M7.5 15.5L12 20l4.5-4.5"/>',
  level:'<path d="M4 18a8 8 0 1116 0"/><path d="M12 18l4.2-5.6"/>',
  tag:'<path d="M3.5 12.3V4.5h7.8L20.5 13.7l-7.2 7.2z"/><circle cx="8" cy="9" r="1.1"/>'
};
const ico=k=>`<svg class="pkic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;

/* 傾向の区分。f(m,v) が true の山が、その区分に入る */
const hb=m=>m.overnight?'n':m.hours==null?null:m.hours<=3?'a':m.hours<=6?'b':m.hours<=9?'c':'d';
const gainOf=m=>window.NatureUI.gainOf(m);
/* 「説明がある山」＝難しさの目安・説明文（Wikipedia など）・ガイド本のコース情報のどれかがある山 */
const hasInfo=m=>m.level!=null||!!m.desc||!!m.gd;
const DRV=[[30,'〜30分'],[60,'〜1時間'],[90,'〜1時間30分'],[120,'〜2時間'],[150,'〜2時間30分'],[180,'〜3時間'],[210,'〜3時間30分'],[240,'〜4時間'],[999,'4時間〜']];
const DST=[[20,'〜20km'],[50,'〜50km'],[100,'〜100km'],[150,'〜150km'],[200,'〜200km'],[999,'200km〜']];
const LVC={1:'#2e9b5a',2:'#2d7fcf',3:'#e08a1e',4:'#c8382f'};
function drvF(m,v,ctx){
  const d=ctx.drive.get(m.id);if(!d||m.island)return false;
  const lim=+v;return lim===999?d.min>240:d.min<=lim;
}
function dstF(m,v,ctx){const d=ctx.drive.get(m.id);if(!d||m.island)return false;const lim=+v;return lim===999?d.km>200:d.km<=lim;}
const GROUPS=[
  {k:'drive',ic:'car',title:window.NatureDrive.winter()?'車で（冬道の目安）':'車で（下道）',opts:DRV.map(([v,l])=>[String(v),l]),f:drvF},
  {k:'dist',ic:'car',title:'車での距離',q:'登山口の位置を確かめてある山は登山口まで、それ以外の山は近くの道路までの距離です。',opts:DST.map(([v,l])=>[String(v),l]),f:dstF},
  {k:'time',ic:'clock',title:'登山時間',q:'日帰りの往復の目安です。',opts:[['a','〜3時間'],['b','3〜6時間'],['c','6〜9時間'],['d','9時間以上'],['n','泊まり向き']],f:(m,v)=>hb(m)===v},
  {k:'elev',ic:'peak',title:'標高',opts:[['1','〜1,000m'],['2','1,000〜1,500m'],['3','1,500〜2,000m'],['4','2,000m〜']],f:(m,v)=>({1:m.elev<1000,2:m.elev>=1000&&m.elev<1500,3:m.elev>=1500&&m.elev<2000,4:m.elev>=2000})[v]},
  {k:'gain',ic:'gain',title:'標高差',q:'登山口から山頂までの標高差です。',opts:[['1','〜500m'],['2','500〜1,000m'],['3','1,000m〜']],f:(m,v)=>{const g=gainOf(m);return g==null?false:({1:g<500,2:g>=500&&g<1000,3:g>=1000})[v];}},
  {k:'level',ic:'level',title:'難しさ',q:'作者がまとめた目安です（4段階）。公式の情報ではありません。',opts:[['1','やさしい'],['2','ふつう'],['3','きびしい'],['4','上級向き']],f:(m,v)=>String(m.level)===v}
];
/* 出発地の印：家のマーク */
const HOME_SVG='<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M12 3L1.8 12.2h3V21h5.4v-5.6h3.6V21h5.4v-8.8h3L12 3z"/></svg>';
const optLabel=(g,v)=>(g.opts.find(o=>o[0]===v)||[0,v])[1];
/* 名山リストの印（バッジ）。表示の順番 */
const BADGES=['日本百名山','日本二百名山','日本三百名山','新日本百名山','花の百名山','新・花の百名山','一等三角点百名山','北海道百名山','北海道の山カタログ','国土地理院の主な山','札幌50峰','日本百低山'];
const bdSort=a=>(a||[]).slice().sort((x,y)=>BADGES.indexOf(x)-BADGES.indexOf(y));
const bdHtml=(m,n)=>{const b=bdSort(m.badges);if(!b.length)return '';const s=n?b.slice(0,n):b;return `<p class="mdbds">${s.map(t=>`<button type="button" class="mdbd" data-b="${esc(t)}" data-bdpick="${esc(t)}" title="押すと、${esc(t)}の山だけの一覧にします">${esc(t)}</button>`).join('')}${n&&b.length>n?`<span class="mdbd more">ほか${b.length-n}</span>`:''}</p>`;};

function mount(el){
  el.innerHTML=`
${window.NatureBand.head('mtdata','Nature Mt.DATA')}
<section class="band pkband"><div class="wrap">
  <div class="pk" id="mdFil">
    <div class="pkhd">
      <div class="pgt"><h2>山を選ぶ</h2><p class="status" id="mdStat" role="status">読み込み中…</p></div>
      <div class="pkres" aria-live="polite"><b id="pkN">–</b><span>座</span></div>
    </div>
    <div class="mdfind"><input id="mdQ" type="search" placeholder="山の名前・よみで探す" aria-label="山の名前・よみで探す" autocomplete="off" enterkeyhint="search"><div id="mdHit" class="mdhit" aria-live="polite"></div></div>
    <div class="pkhome" id="pkHome"></div>
    <div class="pkgrid" id="mdFg"></div>
    <div class="pksum"><span id="pkSel" class="pksel"></span><button type="button" class="btn" id="mdClr">解除</button><button type="button" class="btn primary" id="mdGo"></button></div>
  </div>
</div></section>
<section class="band"><div class="wrap">
  <div class="mdmapw">
    <div class="mdmaph"><h3>地図${window.NatureQ('いまの条件に合う山です。丸を押すと山の名前が出ます。紫は説明はあるが難しさが未整理の山、黄は位置と標高だけの山です。')}</h3><p class="note" id="mdMapN" role="status"></p><button type="button" class="btn" id="mdMapBig" aria-pressed="false">拡大</button></div>
    <div id="mdMap" class="mdmap" aria-label="いまの条件に合う山の地図"></div>
    <p class="mdlegend"><span><i style="background:${LVC[1]}"></i>やさしい</span><span><i style="background:${LVC[2]}"></i>ふつう</span><span><i style="background:${LVC[3]}"></i>きびしい</span><span><i style="background:${LVC[4]}"></i>上級向き</span><span><i class="p"></i>説明あり</span><span><i class="g"></i>位置のみ</span><span><i class="hm">${HOME_SVG}</i>出発地</span></p>
  </div>
  <div class="mdctl">
    <label><select id="mdSort" aria-label="並び順"><option value="area">山域ごと</option><option value="drive">出発地から近い順</option><option value="dist">車での距離が近い順</option><option value="elev">標高の高い順</option><option value="hours">日帰りの時間が短い順</option><option value="gain">標高差が小さい順</option><option value="level">やさしい順</option><option value="kana">名前順（五十音）</option></select></label>
    <label class="mdchk"><input id="mdTh" type="checkbox"> <span>登山口あり</span></label>
    <label class="mdchk"><input id="mdDet" type="checkbox"> <span>説明あり</span></label>
  </div>
  <details class="nfold mdarea" id="mdAreaD"><summary>山域<span id="mdAreaT"></span></summary><div id="mdAreas" class="pchips" role="group" aria-label="山域"></div></details>
  <p id="mdCount" class="note" role="status"></p>
  <div id="mdList" class="mdgrid"></div>
  <div class="mdmore" id="mdMoreBox"></div>
  <details class="mdnote nfold">
    <summary>データの出どころと注意</summary>
    <ul>
      <li>上の絵は、収録した山を南から見た稜線です。左右は東西の位置、高さは標高で、白い所が南、うすい色ほど北の山です。</li>
      <li>山の位置・標高・所在地は、国土地理院のデータで確かめています（「位置は目安」の印がある山は、山頂の位置が少しずれている可能性があります）。</li>
      <li>写真は Wikipedia / Wikimedia Commons のものを表示しています（撮影者・ライセンスは「詳しい情報」に載せています）。まだ写真が見つかっていない山は「準備中」です。</li>
      <li>登山口の位置は、国土地理院・OpenStreetMap・このサイトの既存データから拾っています。「最寄りの拠点」は、登山口が林道の先などにある山で、近くの温泉・山荘などの位置です。車で行けない山小屋しか分かっていない山は「登山口は未確認」とし、道案内のボタンを出しません。</li>
      <li>日帰りの時間・難しさ・コース・説明・公園名は、作者がまとめた<b>目安</b>です（公式の情報ではありません）。</li>
      <li>「説明のある山」は、難しさの目安・説明文・ガイド本のコース情報のどれかがある山です。説明文は Wikipedia（CC BY-SA 4.0）の冒頭を短くしたものがあり、出典を詳しい情報に載せています。それ以外の山は、位置・標高・所在地（と、あれば写真・バッジ）だけです。</li>
      <li>日帰りの時間や難しさは、作者が整理した山だけにあります。未整理の山は、時間や難しさでの絞り込みには出てきません。少しずつ増やします。</li>
      <li>「登山ガイドから」の欄は、伊藤健次『改訂版 北海道の山』（新・分県登山ガイド）に載っているコースの数字（歩行時間・距離・標高差・時期）を、作者が要約した目安です。本の文章や写真は使っていません。</li>
      <li>赤色立体地図は、国土地理院が全国で公開している地理院タイル（赤色立体地図はアジア航測株式会社の登録商標・特許技術）を表示しています。</li>
      <li>バッジは、日本百名山・日本二百名山・日本三百名山・新日本百名山・花の百名山・新・花の百名山・一等三角点百名山・北海道百名山（山と溪谷社、初版と新版の108座）・北海道の山カタログ（156座）・国土地理院の主な山（「日本の主な山岳標高」の北海道分127座）・札幌50峰（さっぽろ文庫）・日本百低山（山と溪谷2024年11月号の北海道4座）の印です。Wikipedia や各ページの一覧を元に付けています。</li>
      <li>山名・よみ・一部の標高は OpenStreetMap（© OpenStreetMap contributors, ODbL）のデータも使っています。よみは、わかる山だけ載せています。</li>
      <li>出発地からの移動時間は、道案内の無料サービス（OSRM）の道のりを、下道の平均 約45km/h で割った目安です。11〜4月は「冬道の目安」として、約1.3倍にしています（吹雪・圧雪・凍結・除雪の具合で、さらに時間がかかることがあります）。「登山口まで」は登山口の位置を確かめてある<span id="mdThN">—</span>座、「近くの道路まで」はそれ以外の山で、山に近い道路や最寄りの拠点までの値です（そこから登れるとは限りません）。林道・渋滞・冬の通行止めは入っていません。島の山（利尻山・礼文岳）は、フェリーで渡るため対象外です。移動時間の計算のため、出発地と登山口の位置を OSRM に送ります。</li>
      <li>駐車場の広さ・冬の閉鎖・林道の通行止め・入山規制は、時期で変わります。<b>出発前に、必ず自治体・管理者・最新の情報で確認してください。</b></li>
    </ul>
  </details>
</div></section>`;
  const $=s=>el.querySelector(s);
  let all=[],area='all',ctx={drive:new Map()},driveState='idle',driveKey='';
  const st={q:'',sort:'area',th:false,det:false,sel:{},tags:new Set(),bd:new Set(),shown:24};

  /* ---------- 出発地の表示と、移動時間の計算 ---------- */
  const GSI_ADDR='https://msearch.gsi.go.jp/address-search/AddressSearch?q=';
  let found=[];
  function homeBox(msg){
    const h=window.NatureHome.get(),box=$('#pkHome');
    if(!box.querySelector('.pkhs'))box.innerHTML='<span class="pkhs"></span><span class="muted pkhm" role="status"></span><div class="sphome pkhe" hidden></div>';
    const open=!box.querySelector('.pkhe').hidden;
    box.querySelector('.pkhs').innerHTML=`<span class="pkhl">出発地</span><b>${esc(h.label.replace(/（.*$/,''))}</b><button type="button" class="pkhc" id="hChg" aria-expanded="${open}">変える</button>`;
    box.querySelector('.pkhm').textContent=msg||'';
    box.querySelector('#hChg').onclick=()=>editHome(box.querySelector('.pkhe').hidden);
  }
  /* 出発地の変更欄を開く・閉じる */
  function editHome(open){
    const b=$('#pkHome .pkhe');
    b.hidden=!open;$('#hChg').setAttribute('aria-expanded',String(open));
    if(!open){b.innerHTML='';return;}
    b.innerHTML=`<div class="row"><input id="hQ" type="search" placeholder="地名（例：札幌駅）" aria-label="出発地の地名" autocomplete="off" enterkeyhint="search"><button type="button" class="btn primary" id="hGo">探す</button><button type="button" class="btn" id="hGeo">いまの場所</button></div>
<p class="note" id="hMsg" role="status"></p>
<ul class="spres" id="hRes"></ul>
<p><button type="button" class="btn" id="hCan">やめる</button> ${window.NatureHome.isCustom()?'<button type="button" class="btn" id="hDef">秀岳荘 白石店にもどす</button>':''}</p>
<p class="spprv">この端末だけに、約1km四方に丸めて保存します。</p>`;
    const q=$('#hQ'),say=t=>{const p=$('#hMsg');if(p)p.textContent=t;};
    const go=async()=>{
      const v=q.value.trim();if(!v){say('地名を入れてください。');return;}
      say('探しています…');
      try{
        const r=await fetch(GSI_ADDR+encodeURIComponent(v)).then(x=>x.json());
        const seen=new Set();found=[];
        for(const f of r||[]){const [lo,la]=f.geometry.coordinates,t=f.properties.title;
          if(la<24||la>46||lo<122||lo>146||seen.has(t))continue;seen.add(t);found.push({label:t,lat:la,lon:lo});if(found.length>=6)break;}
        const list=$('#hRes');if(!list)return;
        list.innerHTML=found.map((x,i)=>`<li><button type="button" data-i="${i}">${esc(x.label)}</button></li>`).join('');
        say(found.length?'出発地を選んでください。':'見つかりませんでした。別の言い方（市町村名・駅名など）で試してください。');
      }catch(e){say('検索できませんでした。通信を確かめてください。');}
    };
    $('#hGo').onclick=go;
    q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go();}});
    $('#hRes').onclick=e=>{const bt=e.target.closest('[data-i]');if(bt&&found[+bt.dataset.i])setHome(found[+bt.dataset.i]);};
    $('#hGeo').onclick=()=>{
      if(!navigator.geolocation){say('この端末では、いまの場所を調べられません。地名で探してください。');return;}
      say('いまの場所を調べています…（許可の確認が出たら「許可」を押してください）');
      navigator.geolocation.getCurrentPosition(p=>setHome({lat:p.coords.latitude,lon:p.coords.longitude,label:'いまの場所の近く'}),
        ()=>say('いまの場所を調べられませんでした。地名で探してください。'),{timeout:15000,maximumAge:600000});
    };
    $('#hCan').onclick=()=>editHome(false);
    const d=$('#hDef');if(d)d.onclick=()=>setHome(null);
    q.focus();
  }
  /* h=null は初めの出発地にもどす */
  function setHome(h){
    if(h)window.NatureHome.set(h);else window.NatureHome.reset();
    editHome(false);
    ctx.drive=new Map();driveState='idle';driveKey='';
    if(all.length)calcDrive();else homeBox();
    filters();render();
  }
  async function calcDrive(){
    const key=window.NatureDrive.key();
    if(key===driveKey&&driveState==='ok')return;
    driveKey=key;driveState='load';homeBox('移動時間を計算中…');
    try{
      const d=await window.NatureDrive.ensure(all.filter(m=>!m.island));
      if(key!==window.NatureDrive.key())return;
      ctx.drive=d;driveState='ok';homeBox('車の時間は'+window.NatureDrive.roadNote());
    }catch(e){driveState='ng';homeBox('移動時間を計算できませんでした。');}
    filters();render();
  }

  /* ---------- 山のカード ---------- */
  function thHtml(m){
    const t=window.NatureDrive.road(m);
    if(!t)return (m.th||[]).length?'<p class="mdth"><span class="muted">登山口は未確認</span></p>':'';
    const t1=t.kind==='t';
    return `<p class="mdth"><span class="ptag ${t1?'tt':''}">${t1?'登山口':'最寄りの拠点'}</span> ${esc(t.name)}${(m.th||[]).length>1?` <span class="muted">ほか${m.th.length-1}か所</span>`:''}</p>`;
  }
  const stat=(l,v,s)=>`<div><dt>${l}</dt><dd>${v}${s?`<small>${s}</small>`:''}</dd></div>`;
  function card(m){
    const tags=(m.tags||[]).slice(0,5).map(t=>`<span class="ptag">${esc(t)}</span>`).join(' ');
    const g=gainOf(m),d=ctx.drive.get(m.id),lv=m.level;
    const hrs=m.overnight?'泊まり':m.hours!=null?window.NatureUI.hoursText(m.hours).replace('約',''):'—';
    const ph=m.img?`<div class="mdph"><img src="${esc(window.NatureUI.imgSrc(m.img,330))}" alt="${esc(m.name)}の写真" loading="lazy" decoding="async"></div>`
      :`<div class="mdph none" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round">${IC.peak}</svg></div>`;
    return `<article class="mdcard${lv?'':' basic'}" style="--lv:${LVC[lv]||'var(--axis)'}">
  ${ph}
  <div class="mdhd"><h3>${esc(m.name)}</h3><span class="mdel">${U.fmtE(m.elev)}<small>m</small></span></div>
  <p class="muted mdsub">${esc([m.kana,m.area].filter(Boolean).join(' ・ '))}${m.island?' ・ 島':''}${m.verified?'':' ・ <span class="ptag tw">位置は目安</span>'}</p>
  ${bdHtml(m,3)}
  ${lv?`<p class="mdlv"><i></i>${esc(window.NatureUI.LVL[lv])}</p>`:(m.desc?`<p class="mdbasic mdclamp">${esc(m.desc)}</p>`:'')}
  ${(s=>s?`<dl class="mdst">${s}</dl>`:'')((hrs==='—'?'':stat('日帰り',hrs))+(g==null?'':stat('標高差',U.fmtE(g),'m'))+(d?stat(window.NatureDrive.toLabel(m),esc(U.fmtMin(d.min)).replace('約',''),Math.round(d.km)+'km'):driveState==='load'&&!m.island?stat(window.NatureDrive.toLabel(m),'…'):''))}
  ${tags?`<p style="margin-top:10px">${tags}</p>`:''}
  ${thHtml(m)}
  ${m.city?`<p class="muted mdcity">${esc(m.city)}${m.park?'・'+esc(m.park):''}</p>`:''}
  ${m.note?`<p class="mdnt mdclamp">${esc(m.note)}</p>`:''}
  <p class="mdln"><button type="button" class="btn primary" data-detail="${esc(m.id)}">くわしく</button><a class="btn" href="${esc(U.yamapURL(m.name))}" target="_blank" rel="noopener">YAMAP</a></p>
</article>`;
  }
  const num=(v,d)=>v==null?d:v;

  /* ---------- 地図：いまの条件に合う山をぜんぶ出す（Leaflet＋国土地理院の地図） ---------- */
  let map=null,layer=null,mapKey='';
  const GSI_STD='https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png',GSI_ATTR='<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>';
  function popupHtml(m){
    const d=ctx.drive.get(m.id),lv=m.level;
    return `<div class="mdpp"><b>${esc(m.name)}</b> <span class="muted">${U.fmtE(m.elev)}m</span><br><span class="muted">${esc([m.kana,m.area].filter(Boolean).join(' ・ '))}</span>${lv?`<br>${esc(window.NatureUI.LVL[lv])}`:''}${d&&!m.island?`<br>${window.NatureDrive.toLabel(m)} ${esc(U.fmtMin(d.min)).replace('約','')}（${Math.round(d.km)}km）`:''}<br><button type="button" class="btn primary" data-mpp="${esc(m.id)}">くわしく</button></div>`;
  }
  function drawMap(a,force){
    const box=$('#mdMap');
    if(!window.L){box.innerHTML='<p class="err" style="padding:12px">地図を読み込めませんでした。通信を確かめて、再読み込みしてください。</p>';return;}
    const key=a.length+':'+a.map(m=>m.id).join(',')+'|'+window.NatureDrive.key();
    $('#mdMapN').textContent=a.length?'':'条件に合う山がありません';
    if(key===mapKey&&!force)return;
    const fit=key.split('|')[0]!==mapKey.split('|')[0];
    mapKey=key;
    if(!map){
      map=L.map(box,{zoomControl:true,preferCanvas:true}).setView([43.3,142.9],7);
      L.tileLayer(GSI_STD,{maxZoom:18,attribution:GSI_ATTR}).addTo(map);
      layer=L.layerGroup().addTo(map);
      map.on('popupopen',e=>{const b=e.popup.getElement().querySelector('[data-mpp]');if(!b)return;
        b.onclick=()=>{const m=all.find(x=>x.id===b.dataset.mpp);if(m){map.closePopup();window.NatureUI.showMountain(m,{dr:ctx.drive.get(m.id)});}};});
    }
    layer.clearLayers();
    const pts=[];
    /* 説明のない山を先に描き、説明のある山を上に重ねる */
    for(const m of a.slice().sort((x,y)=>(x.level!=null)-(y.level!=null))){
      if(!isFinite(m.lat)||!isFinite(m.lon))continue;
      pts.push([m.lat,m.lon]);
      L.circleMarker([m.lat,m.lon],{radius:m.level?8:6.5,weight:2,color:m.level?'#fff':'#0b2a4a',fillColor:LVC[m.level]||(hasInfo(m)?'#8e6bd1':'#ffd23f'),fillOpacity:1})
        .bindPopup(()=>popupHtml(m),{maxWidth:260}).bindTooltip(m.name,{direction:'top',offset:[0,-4]}).addTo(layer);
    }
    const h=window.NatureHome.get();
    if(h&&isFinite(h.lat)&&isFinite(h.lon))L.marker([h.lat,h.lon],{icon:L.divIcon({className:'',html:'<div class="spmark home" aria-hidden="true">'+HOME_SVG+'</div>',iconSize:[34,34],iconAnchor:[17,17]}),title:'出発地：'+h.label,zIndexOffset:1000}).addTo(layer);
    map.invalidateSize();
    if(fit&&pts.length)map.fitBounds(L.latLngBounds(pts),{padding:[28,28],maxZoom:11});
  }

  /* ---------- 絞り込み ---------- */
  const passG=(m,g,v)=>g.f(m,v,ctx);
  /* skipK 以外の条件を満たすか（選択肢ごとの「あと何座」を数えるために使う） */
  function pass(m,skipK){
    for(const g of GROUPS){if(g.k===skipK)continue;const v=st.sel[g.k];if(v&&!passG(m,g,v))return false;}
    if(skipK!=='tags')for(const t of st.tags)if(!(m.tags||[]).includes(t))return false;
    if(skipK!=='bd')for(const t of st.bd)if(!(m.badges||[]).includes(t))return false;
    return true;
  }
  /* 名前とよみ（表記のゆれをそろえた形）。1座につき1回だけ作る */
  const nk=new Map(),nameK=m=>{let k=nk.get(m.id);if(k==null)nk.set(m.id,k=U.fold(m.name)+'|'+U.fold(m.kana));return k;};
  /* 探す欄のすぐ下に、名前が合う山を出す（押すと、すぐ詳しい情報が開く）。名前の始まりが合う山を先に、標高の高い順 */
  function hits(){
    const box=$('#mdHit'),k=st.k;if(!k){box.innerHTML='';return;}
    const sc=m=>{const n=nameK(m);return n.startsWith(k)||n.includes('|'+k)?1:0;},a=all.filter(m=>nameK(m).includes(k)).sort((x,y)=>sc(y)-sc(x)||y.elev-x.elev);
    box.innerHTML=a.length?a.slice(0,8).map(m=>`<button type="button" data-detail="${esc(m.id)}"><b>${esc(m.name)}</b><small>${U.fmtE(m.elev)}m・${esc(m.area)}</small></button>`).join('')+(a.length>8?`<span class="note">ほか${a.length-8}座</span>`:''):'<span class="note">見つかりません</span>';
  }
  const base=m=>(area==='all'||m.area===area)&&(!st.th||window.NatureDrive.toTh(m))&&(!st.det||hasInfo(m))&&(!st.k||nameK(m).includes(st.k));
  /* 「山域ごと」：山域の順 → 説明のある山が先 → 標高の高い順 */
  const areaIx=new Map();
  const byArea=(x,y)=>(areaIx.get(x.area)-areaIx.get(y.area))||((y.level!=null)-(x.level!=null))||(y.elev-x.elev);
  const PAGE=24;   /* 写真が多いので、24座ずつ表示する（通信を軽くするため） */
  function render(keep){
    if(!keep)st.shown=PAGE;
    let a=all.filter(m=>base(m)&&pass(m));
    const S=st.sort,dm=m=>{const d=ctx.drive.get(m.id);return d?d.min:9999;};
    if(S==='area')a=a.slice().sort(byArea);
    else if(S==='elev')a=a.slice().sort((x,y)=>y.elev-x.elev);
    else if(S==='kana')a=a.slice().sort((x,y)=>(!x.kana-!y.kana)||(x.kana||x.name).localeCompare(y.kana||y.name,'ja'));
    else if(S==='hours')a=a.slice().sort((x,y)=>num(x.hours,99)-num(y.hours,99));
    else if(S==='gain')a=a.slice().sort((x,y)=>num(gainOf(x),9999)-num(gainOf(y),9999));
    else if(S==='level')a=a.slice().sort((x,y)=>num(x.level,9)-num(y.level,9)||x.elev-y.elev);
    else if(S==='drive')a=a.slice().sort((x,y)=>dm(x)-dm(y));
    else if(S==='dist')a=a.slice().sort((x,y)=>{const f=m=>{const d=ctx.drive.get(m.id);return d?d.km:9999;};return f(x)-f(y);});
    $('#mdCount').textContent=`${a.length}座`;
    $('#pkN').textContent=a.length;
    $('#mdGo').textContent=a.length?`${a.length}座を見る`:'0座';$('#mdGo').disabled=!a.length;
    drawMap(a);
    $('#mdList').innerHTML=a.length?a.slice(0,st.shown).map(card).join(''):'<p class="empty">条件に合う山がありません</p>';
    $('#mdMoreBox').innerHTML=a.length>st.shown?`<button type="button" class="btn primary" id="mdMore">さらに表示（残り${a.length-st.shown}）</button>`:'';
    sel();
  }
  /* いまの条件（押すと外れる） */
  function sel(){
    const bits=[];
    for(const g of GROUPS){const v=st.sel[g.k];if(v)bits.push(`<button type="button" class="pksc" data-g="${g.k}" data-v="${esc(v)}" aria-label="${esc(g.title)}：${esc(optLabel(g,v))} を外す">${esc(g.k==='drive'?'車で'+optLabel(g,v):g.k==='dist'?'道のり'+optLabel(g,v):optLabel(g,v))}<span aria-hidden="true">×</span></button>`);}
    for(const t of st.bd)bits.push(`<button type="button" class="pksc" data-g="bd" data-v="${esc(t)}" aria-label="${esc(t)} を外す">${esc(t)}<span aria-hidden="true">×</span></button>`);
    for(const t of st.tags)bits.push(`<button type="button" class="pksc" data-g="tags" data-v="${esc(t)}" aria-label="${esc(t)} を外す">${esc(t)}<span aria-hidden="true">×</span></button>`);
    if(area!=='all')bits.push(`<button type="button" class="pksc" data-g="area" aria-label="${esc(area)} を外す">${esc(area)}<span aria-hidden="true">×</span></button>`);
    $('#pkSel').innerHTML=bits.length?bits.join(''):'';$('#pkSel').parentNode.hidden=!bits.length;
    $('#mdClr').hidden=!bits.length;
  }
  /* 条件の欄は、広い画面では全部開き、スマホでは最初の1つだけ開く。選んだ条件は見出しの横に出す */
  const wide=matchMedia('(min-width:900px)').matches,opened=new Set(wide?[...GROUPS.map(g=>g.k),'bd','tags']:['drive']);
  const grp=(k,ic,t,q,note,opts,cls='')=>{const on=k==='bd'?[...st.bd]:k==='tags'?[...st.tags]:st.sel[k]?[optLabel(GROUPS.find(g=>g.k===k),st.sel[k])]:[];
    return `<details class="pkg${cls}" data-gk="${k}"${opened.has(k)?' open':''}><summary><h4>${ico(ic)}<span>${esc(t)}</span>${note}</h4>${q?window.NatureQ(q,t+'の説明'):''}${on.length?`<b class="pkon">${esc(on.join('・'))}</b>`:''}</summary><div class="pkopts" data-g="${k}">${opts}</div></details>`;};
  $('#mdFg').addEventListener('toggle',e=>{const k=e.target.dataset&&e.target.dataset.gk;if(!k)return;if(e.target.open)opened.add(k);else opened.delete(k);},true);
  function filters(){
    const tagCnt=new Map();for(const m of all)for(const t of m.tags||[])tagCnt.set(t,(tagCnt.get(t)||0)+1);
    const tags=[...tagCnt].sort((a,b)=>b[1]-a[1]);
    const cnt=(g,v)=>all.filter(m=>base(m)&&pass(m,g.k)&&passG(m,g,v)).length;
    const wait=g=>(g.k==='drive'||g.k==='dist')&&driveState!=='ok';
    $('#mdFg').innerHTML=GROUPS.map(g=>{
      const note=(g.k==='drive'||g.k==='dist')&&driveState==='load'?'<span class="pkw">計算中…</span>':(g.k==='drive'||g.k==='dist')&&driveState==='ng'?'<span class="pkw">計算できませんでした</span>':'';
      return grp(g.k,g.ic,g.title,g.q||'',note,g.opts.map(([v,l])=>{
        const on=st.sel[g.k]===v,n=wait(g)?null:cnt(g,v);
        const dot=g.k==='level'?`<i class="pkdot" style="background:${LVC[v]}"></i>`:'';
        return `<button type="button" class="pko" data-v="${v}" aria-pressed="${on}"${(n===0&&!on)||wait(g)?' data-zero="1"':''}${wait(g)?' disabled':''}>${dot}<span>${esc(l)}</span>${n==null?'':`<small>${n}</small>`}</button>`;}).join(''));}).join('')
      +grp('bd','tag','名山リスト','複数選ぶと、すべてに当てはまる山だけが出ます。','',BADGES.filter(b=>all.some(m=>(m.badges||[]).includes(b))).map(t=>{
        const on=st.bd.has(t),n=all.filter(m=>base(m)&&pass(m,'bd')&&(m.badges||[]).includes(t)&&[...st.bd].filter(x=>x!==t).every(x=>(m.badges||[]).includes(x))).length;
        return `<button type="button" class="pko" data-v="${esc(t)}" aria-pressed="${on}"${n===0&&!on?' data-zero="1"':''}><span>${esc(t)}</span><small>${n}</small></button>`;}).join(''),' pkgw')
      +grp('tags','tag','特徴','複数選ぶと、すべてに当てはまる山だけが出ます。','',tags.map(([t])=>{
        const on=st.tags.has(t),n=all.filter(m=>base(m)&&pass(m,'tags')&&(m.tags||[]).includes(t)&&[...st.tags].filter(x=>x!==t).every(x=>(m.tags||[]).includes(x))).length;
        return `<button type="button" class="pko" data-v="${esc(t)}" aria-pressed="${on}"${n===0&&!on?' data-zero="1"':''}><span>${esc(t)}</span><small>${n}</small></button>`;}).join(''),' pkgw');
  }
  function areas(){
    const cnt=new Map();for(const m of all)cnt.set(m.area,(cnt.get(m.area)||0)+1);
    const bs=[['all','全て',all.length],...[...cnt].map(([a,n])=>[a,a,n])];
    $('#mdAreaT').textContent=area==='all'?'':'：'+area;$('#mdAreas').innerHTML=bs.map(([k,l,n])=>`<button type="button" class="pchip" data-a="${esc(k)}" aria-pressed="${k===area}">${esc(l)} <small>${n}</small></button>`).join('');
  }
  const refresh=()=>{filters();render();};
  /* バッジを押したとき：ほかの条件はすべて外して、そのバッジの山だけの一覧にする */
  let pendBd=null;
  function pickBadge(t){
    if(!all.length){pendBd=t;return;}
    st.sel={};st.tags.clear();st.bd.clear();st.bd.add(t);st.q=st.k='';hits();st.th=false;st.det=false;area='all';
    $('#mdQ').value='';$('#mdTh').checked=false;$('#mdDet').checked=false;
    areas();refresh();
    const s=$('#pkSel');if(s)s.scrollIntoView({block:'center',behavior:'smooth'});
  }
  el._pick=pickBadge;
  el.addEventListener('click',e=>{const b=e.target.closest('[data-bdpick]');if(b){e.preventDefault();pickBadge(b.dataset.bdpick);}});
  $('#mdMapBig').onclick=e=>{
    const b=e.currentTarget,on=b.getAttribute('aria-pressed')!=='true';
    b.setAttribute('aria-pressed',on);b.textContent=on?'縮小':'拡大';
    $('#mdMap').classList.toggle('big',on);
    if(map){map.invalidateSize();if(on)$('#mdMap').scrollIntoView({block:'center',behavior:'smooth'});}
  };
  $('#mdAreas').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;area=b.dataset.a;areas();refresh();});
  $('#mdFg').addEventListener('click',e=>{
    const b=e.target.closest('.pko');if(!b||b.disabled)return;const g=b.parentElement.dataset.g,v=b.dataset.v;
    if(g==='tags'){if(st.tags.has(v))st.tags.delete(v);else st.tags.add(v);}
    else if(g==='bd'){if(st.bd.has(v))st.bd.delete(v);else st.bd.add(v);}
    else st.sel[g]=st.sel[g]===v?null:v;
    refresh();
  });
  $('#pkSel').addEventListener('click',e=>{
    const b=e.target.closest('.pksc');if(!b)return;
    if(b.dataset.g==='area'){area='all';areas();}else if(b.dataset.g==='tags')st.tags.delete(b.dataset.v);else if(b.dataset.g==='bd')st.bd.delete(b.dataset.v);else st.sel[b.dataset.g]=null;
    refresh();
  });
  $('#mdMoreBox').addEventListener('click',e=>{if(e.target.closest('#mdMore')){st.shown+=PAGE;render(true);}});
  $('#mdClr').onclick=()=>{area='all';areas();st.sel={};st.tags.clear();st.bd.clear();refresh();};
  $('#mdQ').addEventListener('input',e=>{st.q=e.target.value;st.k=U.fold(st.q);hits();refresh();});
  /* Enter：1座だけなら詳しい情報を開き、いくつもあれば一覧へ進む */
  const goList=()=>$('.mdctl').scrollIntoView({block:'start'});
  $('#mdQ').addEventListener('keydown',e=>{if(e.key!=='Enter'||e.isComposing||!st.k)return;e.preventDefault();const b=$('#mdHit').querySelectorAll('[data-detail]');e.target.blur();if(b.length===1)b[0].click();else if(b.length)goList();});
  $('#mdGo').onclick=goList;
  $('#mdSort').onchange=e=>{st.sort=e.target.value;render();};
  $('#mdTh').onchange=e=>{st.th=e.target.checked;refresh();};
  $('#mdDet').onchange=e=>{st.det=e.target.checked;refresh();};
  el.addEventListener('click',e=>{const b=e.target.closest('[data-detail]');if(!b)return;const m=all.find(x=>x.id===b.dataset.detail);if(m)window.NatureUI.showMountain(m,{dr:ctx.drive.get(m.id)});});

  homeBox();
  window.NatureData.load('mountains').then(j=>{
    all=j.mountains||[];
    $('#mdThN').textContent=all.filter(window.NatureDrive.toTh).length;
    for(const m of all)if(!areaIx.has(m.area))areaIx.set(m.area,areaIx.size);
    $('#mdStat').textContent='';
    window.NatureBand.set('mtdata',all);
    areas();refresh();calcDrive();
    if(pendBd){const t=pendBd;pendBd=null;pickBadge(t);}
  }).catch(()=>{$('#mdStat').textContent='読み込めませんでした';$('#mdStat').classList.add('err');
    /* データがないときは、押せない条件や空の地図を並べず、失敗したことだけを出す */
    el.querySelectorAll('section.band').forEach(s=>s.hidden=true);
    const s=document.createElement('section');s.className='band';s.innerHTML='<div class="wrap"><div class="empty"><p class="err"><b>山のデータを読み込めませんでした</b></p><p>通信を確かめてから、もう一度読み込んでください。</p><p style="margin-top:12px"><button type="button" class="btn">もう一度読み込む</button></p></div></div>';
    s.querySelector('button').onclick=()=>location.reload();el.append(s);});
  el._show=()=>{homeBox();if(all.length)calcDrive();if(map)setTimeout(()=>{map.invalidateSize();mapKey+='!';render(true);},50);};
}
window.NaturePages.mtdata={mount,show(){const s=document.getElementById('pg-mtdata');if(s&&s._show)s._show();},pick(t){const s=document.getElementById('pg-mtdata');if(s&&s._pick)s._pick(t);}};
})();
