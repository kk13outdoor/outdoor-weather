/* Nature SPOTS：出発地からの下道の移動時間と、山の天気（天気ページと同じ◎△×）で、行き先の候補を出す。
   - 山のデータ：data/mountains.json（Nature Mt.DATA と共通）
   - 天気の判定：window.NatureWx（js/weather.js が用意）
   - 詳しい情報：window.NatureUI（js/detail.js）
   - 出発地：初期値は「秀岳荘 白石店」。変えた場所は、この端末のブラウザの中（localStorage）にだけ保存する。 */
(()=>{'use strict';
const U=window.NatureUtil,esc=U.esc;
window.NaturePages=window.NaturePages||{};

const KS='nature.spots.v1';
const ROAD_KMH=window.NatureDrive.KMH;   /* 下道の平均の速さの目安（km/h）。町や山道をふくめたざっくりの値 */
const MAX_CAND=45;            /* 天気を調べる山の数の上限（近い順） */
const RINGS=[30,60,90,120,150,180,210,240,300,360];
const GSI='https://msearch.gsi.go.jp/address-search/AddressSearch?q=';
const GSI_STD='https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png',GSI_ATTR='<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>';
const WD='日月火水木金土';
const LS={get(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}},del(k){try{localStorage.removeItem(k);}catch(e){}}};
const LVN=['行きやすい','注意','厳しい'],SYM=['◎','△','×'];
const MAXOPT=[[30,'30分まで'],[60,'1時間まで'],[90,'1時間30分まで'],[120,'2時間まで'],[150,'2時間30分まで'],[180,'3時間まで'],[210,'3時間30分まで'],[240,'4時間まで'],[300,'5時間まで'],[360,'6時間まで'],[0,`制限なし（近い順に${MAX_CAND}座）`]];

function mount(el){
  el.innerHTML=`
<header class="phd band"><div class="wrap">
  <h1>Nature SPOTS</h1>
  <p class="lead">出発地からの移動時間と、山の天気から、いま行きやすい山を探します。</p>
  <p class="status" id="spSt" role="status"></p>
</div></header>
<section class="band"><div class="wrap">
  <h2>1. 出発地</h2>
  <div id="spHome" class="sphome" style="margin-top:12px"></div>
  <p class="spprv">変えた出発地は、<b>この端末のブラウザ内だけ</b>に、<b>約1km四方に丸めて</b>保存します。移動時間の計算のため、出発地と登山口の位置を道案内サービス（OSRM）に送ります。</p>
</div></section>
<section class="band alt"><div class="wrap">
  <h2>2. 日にちと移動時間</h2>
  <div class="spctl">
    <div class="spcg"><h4>いつ行く？</h4><div id="spDay" class="spday" role="group" aria-label="行く日"></div></div>
    <div class="spcg"><h4>どこまで走る？</h4><label class="spsel"><select id="spMax" aria-label="下道の移動時間の上限">${MAXOPT.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label><p class="note">出発地から登山口まで、下道での目安（札幌市内は少し時間がかかる前提）</p></div>
  </div>
</div></section>
<section class="band"><div class="wrap">
  <h2>3. 距離のめやす</h2>
  <p class="note" style="margin-top:6px">点線の輪は、出発地から下道で30分・1時間…の目安。印の色は、選んだ日の判定です。</p>
  <div id="spMap" class="spmap" role="img" aria-label="出発地を中心にした、山の位置と移動時間のめやすの地図"></div>
  <div class="spleg"><span><i style="background:#0f3d73"></i>出発地</span><span><i style="background:#127a24"></i>◎ 行きやすい</span><span><i style="background:#fbb315"></i>△ 注意</span><span><i style="background:#d0383a"></i>× 厳しい</span><span><i style="background:#8d99a2"></i>判定なし</span></div>
  <p class="spprv" id="spRingNote"></p>
</div></section>
<section class="band alt"><div class="wrap">
  <h2>4. おすすめの山</h2>
  <p class="note" id="spSum" style="margin-top:6px"></p>
  <div id="spOut"></div>
  <p class="spwarn">◎△×は Nature WEATHER と同じ基準です（雪山は11〜4月）。移動時間は下道の平均${ROAD_KMH}km/hの目安で、<b>林道・市外の渋滞・冬の通行止め・雪崩・入山規制は入っていません</b>（札幌市内を通る分だけは、時速25kmで計算して時間を足してあります）。出発前に、最新の道路・雪崩・予報の情報を確認してください。対象は Nature Mt.DATA の山のうち、難しさの目安がある山です（島の山は除く）。</p>
</div></section>`;
  const $=s=>el.querySelector(s);
  const S=Object.assign({day:0,maxMin:180},LS.get(KS)||{});
  if(!MAXOPT.some(o=>o[0]===S.maxMin))S.maxMin=180;
  S.day=0;   /* 行く日は、開くたびに「今日」から（前回の日が残って、ずれないように） */
  const NH=window.NatureHome;
  let saved=NH.isCustom()?NH.get():null;
  let home=NH.get();
  let mts=null,byId=new Map(),cands=[],seq=0,drive=new Map(),wx=new Map(),wxAt=0,trunc=false,detour=1.4;
  let map=null,layer=null,fitNext=true;

  const setSt=(t,err)=>{const p=$('#spSt');p.textContent=t||'';p.classList.toggle('err',!!err);};
  const saveS=()=>LS.set(KS,S);

  /* ---------- 出発地 ---------- */
  function renderHome(res,msg,changing){
    const b=$('#spHome');
    if(!changing&&!res){
      b.innerHTML=`<div class="sphomeon"><span>出発地：<b>${esc(home.label)}</b>${saved?'':'<span class="muted">（初めの設定）</span>'}</span><button type="button" class="btn" id="hChg">変更する</button>${saved?'<button type="button" class="btn" id="hDef">秀岳荘 白石店にもどす</button>':''}</div>`;
      $('#hChg').onclick=()=>renderHome([],'',true);
      const d=$('#hDef');if(d)d.onclick=resetHome;
      return;
    }
    b.innerHTML=`<div class="row"><input id="hQ" type="search" placeholder="例：札幌駅、北広島市、苫小牧" aria-label="出発地の地名" autocomplete="off" enterkeyhint="search"><button type="button" class="btn primary" id="hGo">探す</button><button type="button" class="btn" id="hGeo">いまの場所を使う</button></div>
<p class="note" id="hMsg" role="status">${esc(msg||'')}</p>
<ul class="spres">${(res||[]).map((r,i)=>`<li><button type="button" data-i="${i}">${esc(r.label)}</button></li>`).join('')}</ul>
<p><button type="button" class="btn" id="hCan">変更をやめる</button> <button type="button" class="btn" id="hDef2">秀岳荘 白石店にもどす</button></p>`;
    const q=$('#hQ');
    const go=async()=>{
      const v=q.value.trim();if(!v){$('#hMsg').textContent='地名を入れてください。';return;}
      $('#hMsg').textContent='探しています…';
      try{
        const r=await fetch(GSI+encodeURIComponent(v)).then(x=>x.json());
        const seen=new Set(),out=[];
        for(const f of r||[]){const [lo,la]=f.geometry.coordinates,t=f.properties.title;
          if(la<24||la>46||lo<122||lo>146||seen.has(t))continue;seen.add(t);out.push({label:t,lat:la,lon:lo});if(out.length>=6)break;}
        el._res=out;
        renderHome(out,out.length?'出発地を選んでください。':'見つかりませんでした。別の言い方（市町村名・駅名など）で試してください。',true);
        $('#hQ').value=v;
      }catch(e){$('#hMsg').textContent='検索できませんでした。通信を確かめてください。';}
    };
    $('#hGo').onclick=go;
    q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go();}});
    $('#hGeo').onclick=()=>{
      if(!navigator.geolocation){$('#hMsg').textContent='この端末では、いまの場所を調べられません。地名で探してください。';return;}
      $('#hMsg').textContent='いまの場所を調べています…（許可の確認が出たら「許可」を押してください）';
      navigator.geolocation.getCurrentPosition(p=>setHome({lat:p.coords.latitude,lon:p.coords.longitude,label:'いまの場所の近く'}),
        ()=>{$('#hMsg').textContent='いまの場所を調べられませんでした。地名で探してください。';},{timeout:15000,maximumAge:600000});
    };
    $('#hCan').onclick=()=>renderHome();
    $('#hDef2').onclick=resetHome;
    $('#spHome').querySelectorAll('[data-i]').forEach(bt=>bt.onclick=()=>{const r=(el._res||[])[+bt.dataset.i];if(r)setHome(r);});
    if(res&&!res.length)q.focus();
  }
  function setHome(h){
    /* 約1km四方に丸めて保存する（自宅などの正確な位置は持たない） */
    saved=NH.set(h);home=saved;
    fitNext=true;renderHome();run();
  }
  function resetHome(){NH.reset();saved=null;home=NH.get();fitNext=true;renderHome();run();}

  /* ---------- 行く日・時間の設定 ---------- */
  function dayChips(){
    const t=new Date(),h=[];
    for(let k=0;k<7;k++){const d=new Date(t.getFullYear(),t.getMonth(),t.getDate()+k);
      const lab=k===0?'今日':k===1?'明日':`${d.getMonth()+1}/${d.getDate()}`;
      const wd=d.getDay(),c=wd===0?' sun':wd===6?' sat':'';
      h.push(`<button type="button" class="spdb${c}" data-k="${k}" aria-pressed="${k===S.day}"><b>${lab}</b><small>${WD[wd]}</small></button>`);}
    $('#spDay').innerHTML=h.join('');
  }
  $('#spDay').addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;S.day=+b.dataset.k;saveS();dayChips();renderResults();});
  $('#spMax').value=String(S.maxMin);
  $('#spMax').onchange=e=>{S.maxMin=+e.target.value;saveS();fitNext=true;run();};

  /* ---------- 移動時間 ---------- */
  const dest=window.NatureDrive.dest;
  async function ensureDrive(list){   /* 計算は store.js の NatureDrive（Mt.DATA と共通） */
    drive=await window.NatureDrive.ensure(list);
    detour=window.NatureDrive.detour();
  }

  /* ---------- 天気 ---------- */
  async function ensureWx(list){
    if(Date.now()-wxAt>45*60e3){wx=new Map();wxAt=Date.now();}
    const need=list.filter(m=>!wx.has(m.id));
    if(!need.length)return;
    const r=await window.NatureWx.mountainDays(need);
    r.forEach((v,k)=>wx.set(k,v));
  }

  /* ---------- 実行 ---------- */
  async function run(){
    const my=++seq,out=$('#spOut');
    setSt('山のデータを読み込んでいます…');
    try{if(!mts){mts=(await window.NatureData.load('mountains')).mountains.filter(m=>!m.island&&m.level);byId=new Map(mts.map(m=>[m.id,m]));}}
    catch(e){setSt('山のデータを読み込めませんでした。通信を確かめて、再読み込みしてください。',true);return;}
    if(my!==seq)return;
    setSt('移動時間を計算しています…');
    await ensureDrive(mts);if(my!==seq)return;
    let c=mts.map(m=>({m,dr:drive.get(m.id)})).filter(x=>x.dr).sort((a,b)=>a.dr.min-b.dr.min);
    if(S.maxMin)c=c.filter(x=>x.dr.min<=S.maxMin);
    trunc=c.length>MAX_CAND;c=c.slice(0,MAX_CAND);
    if(!c.length){cands=[];out.innerHTML='<p class="note" style="margin-top:12px">この移動時間では、データにある山がありません。上限を延ばしてみてください。</p>';$('#spSum').textContent='';drawMap();setSt('');return;}
    setSt(`${c.length}座の天気を調べています…`);
    try{await ensureWx(c.map(x=>x.m));}
    catch(e){if(my!==seq)return;setSt('天気を取得できませんでした。通信を確かめて、少し待ってからもう一度お試しください。（'+e.message+'）',true);return;}
    if(my!==seq)return;
    cands=c;
    const t=new Date();setSt(`${t.getMonth()+1}/${t.getDate()} ${t.getHours()}:${String(t.getMinutes()).padStart(2,'0')} に調べました（出発地：${home.label}）`);
    renderResults();
  }

  /* ---------- 結果 ---------- */
  const dstr=x=>{const a=x.dr.approx?'（直線からの概算）':'';return `下道で ${U.fmtMin(x.dr.min)}（約${Math.round(x.dr.km)}km）${a}`;};
  function destNote(x){
    const d=dest(x.m);
    if(d.kind==='t')return `${d.label} まで`;
    if(d.kind==='b')return `${d.label} まで（登山口は先の林道など。その分は入っていません）`;
    return '登山口の登録がないため、山の位置に近い道路までの目安';
  }
  function weekStrip(x){
    const days=wx.get(x.m.id)||[];
    return days.map((d,k)=>{const lv=d.j.lv;return `<button type="button" data-k="${k}" aria-pressed="${k===S.day}" title="${esc(d.md+'('+d.w+') '+(lv==null?'判定なし':LVN[lv]))}"><span>${k===0?'今日':d.md}</span><span class="sbd ${lv==null?'sn':'s'+lv}">${lv==null?'－':SYM[lv]}</span></button>`;}).join('');
  }
  function infoLine(m){
    const bits=[];
    if(m.overnight)bits.push('泊まり向き');else if(m.hours!=null)bits.push('日帰り '+window.NatureUI.hoursText(m.hours));
    if(m.level)bits.push('難しさ：'+window.NatureUI.LVL[m.level]);
    return bits.length?`<p class="muted" style="font-size:13px;margin-top:2px">${esc(bits.join(' ・ '))}</p>`:'';
  }
  function card(x,rank){
    const d=(wx.get(x.m.id)||[])[S.day];if(!d)return '';
    const lv=d.j.lv,why=d.j.why.slice(0,3).map(w=>w.t).join('、')||'目立った注意点なし';
    /* 降雪は WEATHER の「雪」と同じ、朝9時までの24時間の量 */
    const ns=d.winter&&d.pw&&d.pw.n24>=1?`<span>降雪 約${Math.round(d.pw.n24)}cm</span>`:'';
    const top=rank<=3;
    const ph=top&&x.m.img?`<img class="spph" src="${esc(window.NatureUI.imgSrc(x.m.img,500))}" alt="${esc(x.m.name)}の写真" loading="lazy" decoding="async">`:'';
    return `<article class="spcard${top?' sptp r'+rank:''}">
  ${top?`<div class="sprb">TOP ${rank}</div>`:''}${ph}
  <div class="sphd"><span class="sprk" aria-label="${rank}番目">${rank}</span><h3>${esc(x.m.name)}</h3><span class="sbd ${lv==null?'sn':'s'+lv}" aria-hidden="true">${lv==null?'－':SYM[lv]}</span><b>${lv==null?'判定なし':LVN[lv]}</b></div>
  <p class="muted" style="margin-top:2px">${esc(x.m.area)} ・ 標高 ${U.fmtE(x.m.elev)}m</p>
  ${infoLine(x.m)}
  <p class="spdr">${esc(dstr(x))}</p>
  <p class="muted" style="font-size:13px">${esc(destNote(x))}</p>
  <p class="spwx"><span><svg aria-hidden="true"><use href="#i-${esc(d.wx.k)}"/></svg> ${esc(d.wx.t)}</span><span>山頂付近 ${d.tmax==null?'—':Math.round(d.tmax)}／${d.tmin==null?'—':Math.round(d.tmin)}℃</span>${d.ridge!=null?`<span>稜線の風 ${Math.round(d.ridge)}m/s</span>`:''}${ns}</p>
  <p class="spwhy">${lv===0?'目立った注意点なし':'注意点：'+esc(why)}</p>
  <div class="spwk" role="group" aria-label="1週間の判定">${weekStrip(x)}</div>
  <p class="mdln"><button type="button" class="btn primary" data-detail="${esc(x.m.id)}">詳しい情報を見る</button><a class="btn" href="${esc(U.yamapURL(x.m.name))}" target="_blank" rel="noopener">YAMAPの最新の記録</a></p>
</article>`;
  }
  function items(){
    const it=cands.map(x=>{const d=(wx.get(x.m.id)||[])[S.day];return {...x,d,lv:d?d.j.lv:null};}).filter(x=>x.d);
    const key=x=>x.lv==null?9:x.lv;
    it.sort((a,b)=>key(a)-key(b)||a.dr.min-b.dr.min);
    return it;
  }
  function renderResults(){
    const out=$('#spOut');if(!cands.length)return;
    const it=items();
    const good=it.filter(x=>x.lv!=null&&x.lv<=1),rest=it.filter(x=>!(x.lv!=null&&x.lv<=1));
    const top=good.slice(0,6),more=good.slice(6);   /* 1〜3位は大きな枠、4〜6位は通常のカード */
    const day=(wx.get(cands[0].m.id)||[])[S.day];
    const dl=day?`${day.md}(${day.w})`:'';
    const lim=S.maxMin?(MAXOPT.find(o=>o[0]===S.maxMin)||[0,''])[1].replace('まで','')+'以内':'で近い順';
    $('#spSum').textContent=`${dl}・下道${lim}の${cands.length}座${trunc?`（近い${MAX_CAND}座まで）`:''}から選びました。◎→△、同じなら近い順です。`;
    let h='';
    if(top.length){
      h+=`<div class="sptop">${top.slice(0,3).map((x,i)=>card(x,i+1)).join('')}</div>`;
      if(top.length>3)h+=`<h3 class="sph3">4位以降</h3><div class="splist">${top.slice(3).map((x,i)=>card(x,i+4)).join('')}</div>`;
    }
    else h+='<p class="note" style="margin-top:12px"><b>この日・この移動時間で、◎か△の山はありませんでした。</b>別の日を選ぶか、移動時間の上限を延ばしてみてください。</p>';
    const rows=[...more,...rest];
    if(rows.length)h+=`<details class="sprest"><summary>そのほかの山（${rows.length}座・判定つき）</summary>${rows.map(x=>{const lv=x.lv;return `<div class="sprow"><span class="sbd ${lv==null?'sn':'s'+lv}">${lv==null?'－':SYM[lv]}</span><span><b>${esc(x.m.name)}</b> <span class="muted">${esc(x.m.area)} ・ ${esc(U.fmtMin(x.dr.min))}</span></span><button type="button" class="btn" style="min-height:36px;font-size:13px;padding:0 10px" data-detail="${esc(x.m.id)}">詳しく</button><span class="muted">${lv==null?'判定なし':esc(LVN[lv]+'：'+(x.d.j.why.slice(0,2).map(w=>w.t).join('、')||'目立った注意点なし'))}</span></div>`;}).join('')}</details>`;
    out.innerHTML=h;
    out.querySelectorAll('.spwk').forEach(w=>w.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;S.day=+b.dataset.k;saveS();dayChips();renderResults();}));
    drawMap(it,top);
  }

  /* ---------- 地図 ---------- */
  function ensureMap(){
    if(map||!window.L)return !!map;
    map=L.map($('#spMap'),{zoomControl:true,attributionControl:true}).setView([home.lat,home.lon],8);
    L.tileLayer(GSI_STD,{maxZoom:18,attribution:GSI_ATTR}).addTo(map);
    layer=L.layerGroup().addTo(map);
    return true;
  }
  const lvc=lv=>lv==null?'sn':'s'+lv;
  function drawMap(it,top){
    if(!ensureMap())return;
    layer.clearLayers();
    const H=[home.lat,home.lon];
    const bounds=[H];
    /* 時間の輪：道のり÷直線の中央値で、直線の半径にもどす */
    const far=S.maxMin||Math.max(60,...cands.map(x=>x.dr.min));
    const rings=RINGS.filter(r=>r<=far+0.1);if(!rings.length)rings.push(RINGS[0]);
    for(const r of rings){
      const rad=r/60*ROAD_KMH/detour*1000;
      L.circle(H,{radius:rad,color:'#0f3d73',weight:1.4,opacity:.55,dashArray:'6 6',fill:false,interactive:false}).addTo(layer);
      const lat=home.lat+rad/111000;
      L.marker([lat,home.lon],{icon:L.divIcon({className:'',html:`<span class="spring">${r>=60?(r%60?Math.floor(r/60)+'時間'+(r%60)+'分':(r/60)+'時間'):r+'分'}</span>`,iconSize:[70,16],iconAnchor:[0,8]}),interactive:false,keyboard:false}).addTo(layer);
    }
    const lastRad=rings[rings.length-1]/60*ROAD_KMH/detour*1000;
    bounds.push([home.lat+lastRad/111000,home.lon],[home.lat-lastRad/111000,home.lon]);
    $('#spRingNote').textContent=`輪は、下道の移動時間を直線距離にもどした目安です（道のり÷直線 ${detour.toFixed(2)} 倍、平均${ROAD_KMH}km/h。札幌市内の時間の上乗せは含みません）。曲がった道や林道が多い山は、もっとかかります。`;
    /* 出発地 */
    L.marker(H,{icon:L.divIcon({className:'',html:'<div class="spmark home" aria-hidden="true"><svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M12 3L1.8 12.2h3V21h5.4v-5.6h3.6V21h5.4v-8.8h3L12 3z"/></svg></div>',iconSize:[34,34],iconAnchor:[17,17]}),title:'出発地：'+home.label,zIndexOffset:1000}).addTo(layer);
    /* 山 */
    const rank=new Map((top||[]).map((x,i)=>[x.m.id,i+1]));
    const list=it||cands.map(x=>({...x,lv:null}));
    for(const x of list){
      const n=rank.get(x.m.id),c=lvc(x.lv);
      const icon=n?L.divIcon({className:'',html:`<div class="spmark ${c}">${n}</div>`,iconSize:[28,28],iconAnchor:[14,14]}):L.divIcon({className:'',html:`<div class="spmark sm ${c}"></div>`,iconSize:[14,14],iconAnchor:[7,7]});
      const mk=L.marker([x.m.lat,x.m.lon],{icon,title:x.m.name,zIndexOffset:n?500:0}).addTo(layer);
      mk.bindPopup(`<div class="sppop"><b>${esc(x.m.name)}</b>　${x.lv==null?'判定なし':SYM[x.lv]+' '+LVN[x.lv]}<br>標高 ${U.fmtE(x.m.elev)}m ・ 下道で ${esc(U.fmtMin(x.dr.min))}<br><button type="button" data-detail="${esc(x.m.id)}">詳しい情報を見る</button></div>`);
      bounds.push([x.m.lat,x.m.lon]);
      if(n){L.polyline([H,[x.m.lat,x.m.lon]],{color:'#1569cf',weight:1.6,opacity:.6,dashArray:'2 6',interactive:false}).addTo(layer);}
    }
    map.invalidateSize();
    if(fitNext){map.fitBounds(L.latLngBounds(bounds),{padding:[24,24],maxZoom:11});fitNext=false;}
  }

  /* 「詳しい情報を見る」ボタン（カード・一覧・地図の吹き出し） */
  el.addEventListener('click',e=>{
    const b=e.target.closest('[data-detail]');if(!b)return;
    const m=byId.get(b.dataset.detail);if(!m)return;
    const x=cands.find(c=>c.m.id===m.id);
    window.NatureUI.showMountain(m,{dr:x?x.dr:drive.get(m.id),days:wx.get(m.id),day:S.day});
  });

  dayChips();renderHome();
  run();
  el._show=()=>{if(map)setTimeout(()=>map.invalidateSize(),50);};
}
window.NaturePages.spots={mount,show(){const s=document.getElementById('pg-spots');if(s&&s._show)s._show();}};
})();
