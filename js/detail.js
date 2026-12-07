/* 山の「詳しい情報」を出す画面（Nature SPOTS と Nature Mt.DATA で共通）。
   NatureUI.showMountain(山データ, {dr, days, day}) で開く。dr=移動時間、days=天気の判定（SPOTSから渡す） */
(()=>{'use strict';
const U=window.NatureUtil,esc=U.esc;
const LVL={1:'やさしい',2:'ふつう',3:'きびしい',4:'上級向き'};
const LVD={1:'整備された道の低山。半日までで歩ける',2:'標準的な日帰り登山',3:'長時間・岩場・強風など。体力と経験が必要',4:'泊まり・渡渉・藪・積雪期など。経験者向き'};
const LVN=['行きやすい','注意','厳しい'],SYM=['◎','△','×'];
const gainOf=m=>{const t=(m.th||[]).find(x=>x.kind==='t'&&x.elev!=null);return t?Math.round(m.elev-t.elev):null;};
const hoursText=h=>{if(h==null)return '—';const a=Math.floor(h),b=Math.round((h-a)*60);return '約'+(a?a+'時間':'')+(b?b+'分':'');};
/* 写真（Wikipedia / Wikimedia Commons）の大きさ指定。w=幅(px) */
const imgSrc=(im,w)=>{const s=im&&im.src||'';return /\/\d+px-[^/]+$/.test(s)?s.replace(/\/\d+px-([^/]+)$/,'/'+w+'px-$1'):s;};
const hav=(a,b,c,d)=>{const R=6371,x=Math.PI/180,dl=(c-a)*x,dn=(d-b)*x,q=Math.sin(dl/2)**2+Math.cos(a*x)*Math.cos(c*x)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(q));};
/* 名山リストの印（バッジ）の表示順 */
const BADGES=['日本百名山','日本二百名山','日本三百名山','新日本百名山','花の百名山','新・花の百名山','一等三角点百名山','北海道百名山','北海道の百名山','北海道の山カタログ','国土地理院の主な山','札幌50峰','日本百低山'];
const badgeRow=m=>{const b=(m.badges||[]).slice().sort((x,y)=>BADGES.indexOf(x)-BADGES.indexOf(y));return b.length?`<p class="mdbds mdlgbd">${b.map(t=>`<button type="button" class="mdbd" data-b="${esc(t)}" data-bdpick="${esc(t)}" title="押すと、${esc(t)}の山だけの一覧にします">${esc(t)}</button>`).join('')}</p>`:'';};

/* ---------- 3D表示（国土地理院の標高タイル＋シームレス空中写真を、MapLibre GL JS で立体にする） ---------- */
let mlP=null,map3d=null;
const ML='https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl';
function regDem(gl){
  /* 国土地理院の標高PNG（R×65536+G×256+B ×0.01m）を、MapLibre が読める形（terrarium）に変換して渡す */
  gl.addProtocol('gsidem',async(p,ac)=>{
    const mk=(w,h)=>typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(w,h):Object.assign(document.createElement('canvas'),{width:w,height:h});
    const out=async cv=>cv.convertToBlob?cv.convertToBlob({type:'image/png'}):new Promise(r=>cv.toBlob(r,'image/png'));
    const flat=async()=>{const cv=mk(256,256),cx=cv.getContext('2d');cx.fillStyle='rgb(128,0,0)';cx.fillRect(0,0,256,256);return {data:await (await out(cv)).arrayBuffer()};};
    try{
      const r=await fetch('https://cyberjapandata.gsi.go.jp/xyz/dem_png/'+p.url.replace('gsidem://','')+'.png',{signal:ac.signal});
      if(!r.ok)return await flat();
      const bmp=await createImageBitmap(await r.blob()),cv=mk(bmp.width,bmp.height),cx=cv.getContext('2d',{willReadFrequently:true});
      cx.drawImage(bmp,0,0);const im=cx.getImageData(0,0,bmp.width,bmp.height),q=im.data;
      for(let i=0;i<q.length;i+=4){const x=q[i]*65536+q[i+1]*256+q[i+2];const h=x<8388608?x*0.01:x===8388608?0:(x-16777216)*0.01;const v=h+32768,f=Math.floor(v);q[i]=f>>8;q[i+1]=f&255;q[i+2]=Math.floor((v-f)*256);q[i+3]=255;}
      cx.putImageData(im,0,0);return {data:await (await out(cv)).arrayBuffer()};
    }catch(e){if(e.name==='AbortError')throw e;return await flat();}
  });
}
function loadML(){
  if(mlP)return mlP;
  mlP=new Promise((ok,ng)=>{
    const l=document.createElement('link');l.rel='stylesheet';l.href=ML+'.min.css';document.head.append(l);
    const s=document.createElement('script');s.src=ML+'.min.js';
    s.onload=()=>{try{regDem(window.maplibregl);ok(window.maplibregl);}catch(e){mlP=null;ng(e);}};
    s.onerror=()=>{mlP=null;ng(new Error('maplibre'));};document.head.append(s);
  });
  return mlP;
}
function kill3d(){if(map3d){try{map3d.remove();}catch(e){}map3d=null;}}
/* 3Dの専用画面（詳しい情報の、さらに先）。「詳しい情報にもどる」で戻る */
let dlg3=null;
function open3d(m){
  if(!dlg3){
    dlg3=document.createElement('dialog');dlg3.className='mdlg md3dlg';dlg3.setAttribute('aria-labelledby','md3dT');
    document.body.append(dlg3);
    dlg3.addEventListener('close',kill3d);
  }
  const d=dlg3;kill3d();d.dataset.mid=m.id;
  d.innerHTML=`<div class="mdlgh"><div><h2 id="md3dT">${esc(m.name)}の3D</h2><p class="muted">標高 ${U.fmtE(m.elev)}m ・ ${esc(m.city||m.area)}</p></div><button type="button" class="btn" id="md3dBack">← 詳しい情報にもどる</button></div>
<div class="mdlgb md3db"><div id="md3dw"></div><p class="mdnote2">国土地理院の標高タイルとシームレス空中写真を加工した3Dです（標高は強調して表示）。ボタンで見る方角を変えられます。ドラッグで回転、スマホは2本指で動かし、つまむと拡大縮小します。山の形や尾根の位置を知るための目安で、登山道は写っていません。</p></div>`;
  d.querySelector('#md3dBack').onclick=()=>d.close();
  if(!d.open)d.showModal();
  start3d(d,m);
}
function start3d(d,m){
  const w=d.querySelector('#md3dw');if(!w)return;
  w.innerHTML='<p class="muted">3Dを読み込んでいます…</p>';
  loadML().then(gl=>{
    if(!d.open||d.dataset.mid!==m.id)return;
    w.innerHTML=`<div class="md3dbar" role="group" aria-label="見る方角"><button type="button" class="btn" data-b="180">北から</button><button type="button" class="btn" data-b="270">東から</button><button type="button" class="btn" data-b="0">南から</button><button type="button" class="btn" data-b="90">西から</button><button type="button" class="btn" data-z="1">近づく</button><button type="button" class="btn" data-z="-1">離れる</button></div><div id="md3d" class="md3d" role="img" aria-label="${esc(m.name)}の3D地形"></div>`;
    const touch=matchMedia('(pointer:coarse)').matches,z0=m.elev>1500?11.7:m.elev>800?12.3:13.1;
    kill3d();
    const map=new gl.Map({container:w.querySelector('#md3d'),
      style:{version:8,sources:{
        photo:{type:'raster',tiles:['https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg'],tileSize:256,maxzoom:18,attribution:'<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>（標高タイル・シームレス空中写真）を加工'},
        dem:{type:'raster-dem',tiles:['gsidem://{z}/{x}/{y}'],tileSize:256,maxzoom:14,encoding:'terrarium'}},
        layers:[{id:'photo',type:'raster',source:'photo'}],terrain:{source:'dem',exaggeration:1.2}},
      center:[m.lon,m.lat],zoom:z0,pitch:66,bearing:0,maxPitch:85,minZoom:9,cooperativeGestures:touch,scrollZoom:false,
      locale:{'CooperativeGesturesHandler.MobileHelpText':'2本指で地図を動かします','CooperativeGesturesHandler.WindowsHelpText':'Ctrl＋スクロールで拡大します','CooperativeGesturesHandler.MacHelpText':'⌘＋スクロールで拡大します'}});
    map3d=map;
    const el=document.createElement('div');el.className='md3dpin';el.textContent=m.name;
    new gl.Marker({element:el,anchor:'bottom'}).setLngLat([m.lon,m.lat]).addTo(map);
    w.querySelector('.md3dbar').onclick=e=>{const b=e.target.closest('button');if(!b)return;
      if(b.dataset.b!=null)map.easeTo({bearing:+b.dataset.b,duration:900});
      else if(b.dataset.z)map.easeTo({zoom:Math.min(16,Math.max(9,map.getZoom()+0.8*+b.dataset.z)),duration:500});};
    map.on('error',()=>{});
  }).catch(()=>{if(w.isConnected)w.innerHTML='<p class="muted">3Dを読み込めませんでした。通信を確かめて、もう一度お試しください。</p><p><button type="button" class="btn" id="md3dBtn2">もう一度</button></p>';const b=w.querySelector('#md3dBtn2');if(b)b.onclick=()=>start3d(d,m);});
}

/* ---------- 赤色立体地図（国土地理院が全国で公開しているタイルを、Leaflet で見る） ---------- */
let dlgR=null,mapR=null;
const GSI_ATTR='<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>';
function killRed(){if(mapR){try{mapR.remove();}catch(e){}mapR=null;}}
function openRed(m){
  if(!window.L)return;
  if(!dlgR){
    dlgR=document.createElement('dialog');dlgR.className='mdlg md3dlg';dlgR.setAttribute('aria-labelledby','mdRedT');
    document.body.append(dlgR);dlgR.addEventListener('close',killRed);
  }
  const d=dlgR;killRed();d.dataset.mid=m.id;
  d.innerHTML=`<div class="mdlgh"><div><h2 id="mdRedT">${esc(m.name)}の赤色立体地図</h2><p class="muted">標高 ${U.fmtE(m.elev)}m ・ ${esc(m.city||m.area)}</p></div><button type="button" class="btn" id="mdRedBack">← 詳しい情報にもどる</button></div>
<div class="mdlgb md3db"><div class="md3dbar" role="group" aria-label="重ねる地図"><button type="button" class="btn" data-bg="none" aria-pressed="true">赤色立体地図だけ</button><button type="button" class="btn" data-bg="std" aria-pressed="false">地図と重ねる</button><button type="button" class="btn" data-bg="photo" aria-pressed="false">空中写真と重ねる</button></div>
<div id="mdRedMap" class="md3d" role="img" aria-label="${esc(m.name)}の赤色立体地図"></div>
<p class="mdnote2"><b>見かた：</b>傾斜が急なところほど赤く、尾根は明るく、谷は暗く表示されます。ガレ場・沢・尾根・崖・雪崩の通り道など、地形のくせを読む目安になります（登山道は写っていません）。ドラッグで動かし、ボタンやつまみ操作で拡大縮小できます。<br>これは国土地理院が全国で公開している赤色立体地図（地理院タイル）で、画像の細かさは標高データの細かさ（5〜10mメッシュ）までです。1mメッシュの標高データは、北海道では一部の地域しか公開されておらず、地図タイルとしても配信されていないため、いまは使っていません。赤色立体地図はアジア航測株式会社の登録商標・特許技術です。</p></div>`;
  d.querySelector('#mdRedBack').onclick=()=>d.close();
  if(!d.open)d.showModal();
  const el=d.querySelector('#mdRedMap');
  const map=L.map(el,{zoomControl:true,maxZoom:17,minZoom:8}).setView([m.lat,m.lon],m.elev>1500?13:14);
  mapR=map;
  const std=L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png',{maxZoom:17,maxNativeZoom:18,attribution:GSI_ATTR});
  const photo=L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg',{maxZoom:17,maxNativeZoom:18,attribution:GSI_ATTR});
  const red=L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/sekishoku/{z}/{x}/{y}.png',{maxZoom:17,maxNativeZoom:14,opacity:1,attribution:GSI_ATTR+'（赤色立体地図）'}).addTo(map);
  L.circleMarker([m.lat,m.lon],{radius:7,weight:2.5,color:'#fff',fillColor:'#1f6fd6',fillOpacity:1}).bindTooltip(m.name,{permanent:true,direction:'top',offset:[0,-6]}).addTo(map);
  let base=null;
  d.querySelector('.md3dbar').onclick=e=>{
    const b=e.target.closest('[data-bg]');if(!b)return;
    d.querySelectorAll('[data-bg]').forEach(x=>x.setAttribute('aria-pressed',x===b));
    if(base){map.removeLayer(base);base=null;}
    const k=b.dataset.bg;
    if(k==='std')base=std;else if(k==='photo')base=photo;
    if(base)base.addTo(map).bringToBack();
    red.setOpacity(k==='none'?1:0.55);
  };
  setTimeout(()=>map.invalidateSize(),60);
}

let dlg=null;
function ensure(){
  if(dlg)return dlg;
  dlg=document.createElement('dialog');dlg.className='mdlg';dlg.setAttribute('aria-labelledby','mdlgT');
  document.body.append(dlg);
  dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close();});
  dlg.addEventListener('close',kill3d);
  return dlg;
}
function photo(m){
  const im=m.img;if(!im)return '';
  const cr=[im.credit?esc(im.credit):'',im.license?esc(im.license):''].filter(Boolean).join('／');
  return `<figure class="mdfig"><img src="${esc(imgSrc(im,500))}" alt="${esc(m.name)}の写真" decoding="async">
<figcaption>写真：${cr||'Wikimedia Commons'}　<a href="${esc(im.file||im.wiki)}" target="_blank" rel="noopener">写真の詳細</a>${im.wiki?`　<a href="${esc(im.wiki)}" target="_blank" rel="noopener">Wikipedia「${esc(im.title||m.name)}」</a>`:''}</figcaption></figure>`;
}
/* 登山口についてのWikipediaの記述（林道の通行止めなどの注意が書かれていることがある）。出典を必ず添える */
function thwBlock(m){
  if(!m.thw||!m.thw.length)return '';
  const src=m.dsrc?`<a href="${esc(m.dsrc.u)}" target="_blank" rel="noopener">Wikipedia「${esc(m.dsrc.t)}」</a>（<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ja" target="_blank" rel="noopener">CC BY-SA 4.0</a>）`:'Wikipedia';
  return `<div class="mdthw"><b>登山口・アクセスについての記述</b><ul class="mdul">${m.thw.map(s=>`<li>${esc(s)}</li>`).join('')}</ul><p class="mdnote2">出典：${src}より。記事の内容は古くなっていることがあるので、出発前に最新の情報（通行止めなど）を確認してください。</p></div>`;
}
function thBlock(m){
  const ths=m.th||[];
  if(!ths.length)return '<p class="muted">登山口は、まだ登録がありません。YAMAPや地図アプリで、登山口と駐車場を確かめてください。</p>'+thwBlock(m);
  return thwBlock(m)+'<ul class="mdul">'+ths.map(t=>{
    const t1=t.kind==='t';
    const gain=t1&&t.elev!=null?`　山頂まで標高差 約${U.fmtE(m.elev-t.elev)}m`:'';
    const park=t.park?`<br><span class="mdk">駐車場</span> ${esc(t.park)}`:'<br><span class="mdk">駐車場</span> <span class="muted">情報がありません（現地・自治体で確認）</span>';
    return `<li><span class="ptag ${t1?'tt':''}">${t1?'登山口':'最寄りの拠点'}</span> <b>${esc(t.name)}</b>
<span class="muted">（標高 ${U.fmtE(t.elev)}m${gain}）</span>${park}
<span class="mdthbtn"><a class="btn gnav" href="${esc(U.gmapNavURL(t.lat,t.lon))}" target="_blank" rel="noopener">Googleマップで「${esc(t.name)}」へ行く</a><a class="btn" href="${esc(U.mapURL(t.lat,t.lon))}" target="_blank" rel="noopener">地理院地図で見る</a></span></li>`;
  }).join('')+'</ul>';
}
/* 登山ガイド本（伊藤健次『改訂版 北海道の山』）の掲載データを、作者が要約した目安 */
function gdBlock(m){
  const g=m.gd;if(!g)return '';
  const row=(k,v)=>v?`<div><dt>${k}</dt><dd>${v}</dd></div>`:'';
  return `<section class="mdsec"><h3>登山ガイドから（コースの目安）</h3>
<dl class="mdfacts">${row('登山口',esc(g.t))}${row('歩行時間',esc(g.h))}${row('歩行距離',g.km?esc(g.km)+'<small>km</small>':'')}${row('累積標高差',g.g?'約'+U.fmtE(g.g)+'<small>m</small>':'')}${row('登れる時期',esc(g.s||''))}</dl>
${g.n?`<p class="muted" style="margin-top:6px">${esc(g.n)}</p>`:''}
<p class="mdnote2">伊藤健次『改訂版 北海道の山』（新・分県登山ガイド）に載っているコースの数字を、作者が要約した目安です（本の文章や写真は使っていません）。時間・時期は年や天候で変わります。最新の情報を必ず確認してください。</p></section>`;
}
function wxBlock(ctx){
  if(!ctx||!ctx.days||!ctx.days.length)return '';
  const d=ctx.days[ctx.day||0];if(!d)return '';
  const lv=d.j.lv,why=d.j.why.slice(0,4).map(w=>w.t).join('、')||'目立った注意点なし';
  const strip=ctx.days.map((x,k)=>`<span class="mdwk"><small>${k===0?'今日':esc(x.md)}</small><span class="sbd ${x.j.lv==null?'sn':'s'+x.j.lv}">${x.j.lv==null?'－':SYM[x.j.lv]}</span></span>`).join('');
  return `<section class="mdsec"><h3>この山の天気（${esc(d.md)}(${esc(d.w)})）</h3>
<p><span class="sbd ${lv==null?'sn':'s'+lv}">${lv==null?'－':SYM[lv]}</span> <b>${lv==null?'判定なし':LVN[lv]}</b>　${esc(d.wx.t)}　山頂付近 ${d.tmax==null?'—':Math.round(d.tmax)}／${d.tmin==null?'—':Math.round(d.tmin)}℃${d.ridge!=null?'　稜線の風 '+Math.round(d.ridge)+'m/s':''}</p>
<p class="muted">${lv===0?'目立った注意点なし':'注意点：'+esc(why)}</p><div class="mdwks">${strip}</div></section>`;
}
/* この山の7日間の天気。Nature WEATHER と同じ判定と同じ表示（マスを押すと、WEATHERの詳しい予報へ） */
function fillWx(d,m){
  const box=d.querySelector('#mdWx');if(!box)return;
  const head=`<h3>この山の天気（7日間の予報）</h3>`;
  const btn=`<p class="mdln"><button type="button" class="btn primary" data-wxopen="1">天気の詳細を見る（Nature WEATHER） →</button></p>`;
  const alive=()=>d.open&&d.dataset.mid===m.id;
  box.innerHTML=head+'<p class="note">天気の予報を取得中…</p>';
  box.onclick=async e=>{
    const c=e.target.closest('.cell,[data-wxopen]');if(!c)return;
    const day=c.matches('.cell')?c.dataset.d:null;
    kill3d();d.close();
    try{await window.NatureNav.go('weather');window.NatureWx.openMountain(m,day);}catch(x){}
  };
  (async()=>{
    try{
      await window.NatureNav.ready('weather');
      const w=await window.NatureWx.mountainWeek(m);
      if(!alive())return;
      box.innerHTML=head+`<p class="muted">山頂（標高 ${U.fmtE(m.elev)}m）付近の予報です。◎行きやすい　△注意　×厳しい（登山の基準で、Nature WEATHER と同じ判定です）。マスを押すと、その日の1時間ごとの予報が開きます。</p>${w.html}`+btn;
    }catch(x){
      if(!alive())return;
      box.innerHTML=head+'<p class="note">天気の予報を取得できませんでした。通信を確かめてください。</p>'+btn;
    }
  })();
}
/* 説明文のない山に、データ（位置・標高・所在地・登山口・ガイド本の数字）から作る短い紹介 */
function autoDesc(m,th0){
  const bd=(m.badges||[]).filter(b=>b!=='北海道の山カタログ');
  let s=m.name.replace(/（.*$/,'')+'は、'+(m.city?m.city.replace(/^北海道/,'')+'にある':'北海道にある')+'標高'+U.fmtE(m.elev)+'mの山です。';
  if(m.area)s+='山域は「'+m.area+'」です。';
  if(bd.length)s+=bd.slice(0,3).join('・')+'に選ばれています。';
  if(th0)s+='登山口の目安は「'+th0.name+'」です。';
  return s;
}
/* データ全体を使う項目（標高の順位・近くの山）。データが届いたら差し込む */
function fillRelated(d,m,ctx){
  window.NatureData.load('mountains').then(j=>{
    const all=j.mountains||[];if(!d.open||d.dataset.mid!==m.id)return;
    const rank=all.filter(x=>x.elev>m.elev).length+1;
    const ar=all.filter(x=>x.area===m.area),ra=ar.filter(x=>x.elev>m.elev).length+1;
    const r=d.querySelector('#mdRank');if(r)r.innerHTML=`データの${all.length}座中 <b>${rank}位</b>　／　${esc(m.area)}の${ar.length}座中 <b>${ra}位</b>`;
    const near=all.filter(x=>x.id!==m.id).map(x=>({x,k:hav(m.lat,m.lon,x.lat,x.lon)})).filter(o=>o.k<=25).sort((a,b)=>a.k-b.k).slice(0,6);
    const s=d.querySelector('#mdNear');
    if(s)s.innerHTML=near.length?'<h3>近くの山</h3><div class="mdnear">'+near.map(o=>`<button type="button" class="btn nearb" data-near="${esc(o.x.id)}">▲ ${esc(o.x.name)} <small class="muted">${U.fmtE(o.x.elev)}m・${Math.round(o.k)}km</small></button>`).join('')+'</div>':'';
    d.querySelectorAll('[data-near]').forEach(b=>b.onclick=()=>{const t=all.find(x=>x.id===b.dataset.near);if(t)show(t,null);});
  }).catch(()=>{});
}
function show(m,ctx){
  const d=ensure(),gain=gainOf(m),th0=(m.th||[]).find(x=>x.kind==='t')||(m.th||[])[0];
  kill3d();
  d.dataset.mid=m.id;
  const tags=(m.tags||[]).map(t=>`<span class="ptag">${esc(t)}</span>`).join(' ');
  const dr=ctx&&ctx.dr?`<div><dt>出発地から</dt><dd>下道で ${esc(U.fmtMin(ctx.dr.min))}<small>（約${Math.round(ctx.dr.km)}km${ctx.dr.approx?'・直線からの概算':''}）</small></dd></div>`:'';
  d.innerHTML=`<div class="mdlgh"><div><h2 id="mdlgT">${esc(m.name)}</h2><p class="muted">${esc([m.kana,m.area].filter(Boolean).join(' ・ '))}${m.verified?'':' ・ 位置は目安'}</p>${badgeRow(m)}</div><button type="button" class="dlgx" id="mdlgX" aria-label="閉じる">×</button></div>
<div class="mdlgb">
${photo(m)}
<dl class="mdfacts">
<div><dt>標高</dt><dd>${U.fmtE(m.elev)}<small>m</small></dd></div>
<div><dt>日帰りの目安</dt><dd>${m.overnight?'泊まり向き':hoursText(m.hours)}</dd></div>
<div><dt>登山口からの標高差</dt><dd>${gain==null?'—':'約'+U.fmtE(gain)+'<small>m</small>'}</dd></div>
<div><dt>難しさ</dt><dd>${m.level?LVL[m.level]:'—'}</dd></div>
<div><dt>登れる時期</dt><dd>${esc(m.season||'—')}</dd></div>
${m.city?`<div><dt>所在地</dt><dd>${esc(m.city)}</dd></div>`:''}
${m.park?`<div><dt>公園など</dt><dd>${esc(m.park)}</dd></div>`:''}
${dr}
</dl>
<p class="muted" id="mdRank" style="margin-top:8px"></p>
${m.level?`<p class="muted" style="margin-top:4px">難しさ：${esc(LVD[m.level])}</p>`:''}
${tags?`<p style="margin-top:10px">${tags}</p>`:''}
${wxBlock(ctx)}
<section class="mdsec" id="mdWx"></section>
<section class="mdsec"><h3>この山について</h3><p>${m.desc?esc(m.desc):esc(autoDesc(m,th0))+'<br><span class="muted">日帰りの時間や難しさなど、くわしい説明はまだありません。YAMAPや地図アプリで、登山口やコースを確かめてください。</span>'}</p>${m.dsrc?`<p class="mdnote2" style="margin-top:6px">説明の出典：<a href="${esc(m.dsrc.u)}" target="_blank" rel="noopener">Wikipedia「${esc(m.dsrc.t)}」</a>（<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ja" target="_blank" rel="noopener">CC BY-SA 4.0</a>）の冒頭を短くしたものです。</p>`:''}</section>
<section class="mdsec"><h3>登山口と駐車場</h3>${thBlock(m)}</section>
${gdBlock(m)}
${(m.course&&m.course.length)?`<section class="mdsec"><h3>登山道・コース</h3><ul class="mdul">${m.course.map(c=>`<li>${esc(c)}</li>`).join('')}</ul></section>`:''}
${(m.caution&&m.caution.length)?`<section class="mdsec"><h3>気をつけること</h3><ul class="mdul">${m.caution.map(c=>`<li>${esc(c)}</li>`).join('')}</ul></section>`:''}
<section class="mdsec" id="mdNear"></section>
<p class="mdln">${th0?`<a class="btn gnav" href="${esc(U.gmapNavURL(th0.lat,th0.lon))}" target="_blank" rel="noopener">Googleマップで登山口へ行く</a>`:''}<button type="button" class="btn primary" id="md3dBtn">3Dで見る →</button><button type="button" class="btn redrel" id="mdRedBtn">赤色立体地図で見る →</button><a class="btn yamap" href="${esc(U.yamapURL(m.name))}" target="_blank" rel="noopener">YAMAPの最新の記録</a><a class="btn yamap" href="${esc(U.yamapMtURL(m.name))}" target="_blank" rel="noopener">YAMAPの山の情報</a><a class="btn summit" href="${esc(U.mapURL(m.lat,m.lon))}" target="_blank" rel="noopener">山頂を地図で見る</a></p>
<p class="mdnote2">山頂の位置：北緯${m.lat.toFixed(4)}°・東経${m.lon.toFixed(4)}°。位置と標高・所在地は国土地理院のデータで確認しています（山名・よみ・一部の標高は OpenStreetMap のデータも使っています）。3Dは国土地理院の標高タイルとシームレス空中写真を加工したものです。バッジは、Wikipedia などの名山の一覧を元に付けています。所要時間・難しさ・コース・公園名などの説明は、作者がまとめた<b>目安</b>で、公式の情報ではありません。写真は Wikipedia / Wikimedia Commons から表示しており、権利は撮影者にあります。登る前に、最新の登山情報・入山規制・道路や駐車場の状況を、自治体や管理者で必ず確認してください。</p>
</div>`;
  d.querySelector('#mdlgX').onclick=()=>d.close();
  d.querySelectorAll('[data-bdpick]').forEach(x=>x.onclick=async()=>{
    const t=x.dataset.bdpick;kill3d();d.close();
    try{if(new URLSearchParams(location.search).get('p')!=='mtdata')await window.NatureNav.go('mtdata');window.NaturePages.mtdata.pick(t);}catch(e){}
  });
  const b3=d.querySelector('#md3dBtn');if(b3)b3.onclick=()=>open3d(m);
  const br=d.querySelector('#mdRedBtn');if(br)br.onclick=()=>openRed(m);
  if(!d.open)d.showModal();
  d.scrollTop=0;const b=d.querySelector('.mdlgb');if(b)b.scrollTop=0;
  fillRelated(d,m,ctx);
  fillWx(d,m);
}
window.NatureUI={showMountain:show,LVL,LVD,gainOf,hoursText,imgSrc};
})();
