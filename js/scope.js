/* Nature SCOPE：宇宙・上空・地上・大地・星空・絶景の6つの高さから、いまの北海道をのぞくページ。
   - 宇宙：NASA GIBS の衛星写真（日付を動かす・何年前と比べる・雪を強調・夜の明かり）
   - 上空：気象庁 ひまわり（日本域）の雲の早回し＋雨雲レーダー（ナウキャスト）
   - 地上：気象庁 アメダスの最新値（気温・積雪・降雪・風・雨）とランキング、ライブカメラへのリンク
   - 大地：気象庁 噴火警報（北海道の火山）と、最近の地震
   - 星空：今夜の星図（astronomy-engine）、ISSの見える時刻（satellite.js＋CelesTrak）、オーロラ（NOAA）、流星群
   - 絶景：Open-Meteo の予報から、雲海・ダイヤモンドダスト・霧氷・朝焼け・夕焼け・星空の「チャンス」を規則で判定
   どれも無料・APIキーなし。取得に失敗したものは「取れなかった」と出し、古い値を新しく見せない。 */
(()=>{'use strict';
window.NaturePages=window.NaturePages||{};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const JMA='https://www.jma.go.jp/bosai/';
const GIBS='https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/';
const GSI_STD='https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png';
const GSI_ATTR='<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>';
const HB=[[41.35,139.3],[45.55,145.85]];   /* 北海道が入る範囲 */
const LIBS={astro:['https://cdn.jsdelivr.net/npm/astronomy-engine@2.1.19/astronomy.browser.min.js','Astronomy'],
  sat:['https://cdnjs.cloudflare.com/ajax/libs/satellite.js/5.0.0/satellite.min.js','satellite']};
const WD='日月火水木金土';
const pad=n=>String(n).padStart(2,'0');
const J=d=>new Date(d.getTime()+9*36e5);   /* 日本時間の数字を getUTC* で読むため */
const hm=d=>{const j=J(d);return pad(j.getUTCHours())+':'+pad(j.getUTCMinutes());};
const md=d=>{const j=J(d);return `${j.getUTCMonth()+1}/${j.getUTCDate()}(${WD[j.getUTCDay()]})`;};
const ymd=d=>{const j=J(d);return `${j.getUTCFullYear()}-${pad(j.getUTCMonth()+1)}-${pad(j.getUTCDate())}`;};
const jdate=s=>new Date(s+'T12:00:00+09:00');
const tUTC=s=>new Date(Date.UTC(+s.slice(0,4),+s.slice(4,6)-1,+s.slice(6,8),+s.slice(8,10),+s.slice(10,12)));
const f1=v=>(Math.round(v*10)/10).toFixed(1).replace('-','−');
const r0=v=>String(Math.round(v)).replace('-','−');
async function getJSON(u,ms){const ac=new AbortController(),t=setTimeout(()=>ac.abort(),ms||20000);
  try{const r=await fetch(u,{signal:ac.signal});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json();}finally{clearTimeout(t);}}
async function getText(u){const r=await fetch(u);if(!r.ok)throw new Error('HTTP '+r.status);return r.text();}
const libP={};
function lib(k){const [src,g]=LIBS[k];if(window[g])return Promise.resolve();
  return libP[k]||(libP[k]=new Promise((ok,ng)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{libP[k]=null;ng(new Error(k));};document.head.append(s);}));}
const LS={get(k,maxAge){try{const o=JSON.parse(localStorage.getItem(k));if(o&&(!maxAge||Date.now()-o.t<maxAge))return o.v;}catch(e){}return null;},
  set(k,v){try{localStorage.setItem(k,JSON.stringify({t:Date.now(),v}));}catch(e){}}};
const memo={};   /* そのページを開いている間だけ覚える（同じデータを何度も取らない） */
async function once(k,ms,f){const m=memo[k];if(m&&Date.now()-m.t<ms)return m.p;const p=f();memo[k]={t:Date.now(),p};p.catch(()=>{if(memo[k]&&memo[k].p===p)delete memo[k];});return p;}

/* ---------- アイコン（線だけの簡単な絵） ---------- */
/* 切り替えの絵は Blender で作ったもの（tools/icon3d）。星空は、天気のマークの「晴れた夜」と同じ */
const ico=k=>`<img src="data/icon/${k==='sky'?'star':'scope-'+k}.webp${window.NV?'?v='+window.NV:''}" alt="" width="36" height="36" decoding="async">`;
const MODES=[
  {k:'sat',t:'宇宙',s:'衛星写真'},
  {k:'cloud',t:'上空',s:'雲と雨雲'},
  {k:'ground',t:'地上',s:'いまの現地'},
  {k:'earth',t:'大地',s:'火山と地震'},
  {k:'sky',t:'星空',s:'夜空と宇宙'},
  {k:'view',t:'絶景',s:'チャンス予報'},
];

function mount(el){
  el.innerHTML=`
${window.NatureBand.head('scope','Nature SCOPE')}
<section class="band scnext"><div class="wrap">
  <div class="pgt"><h2>いまの北海道</h2></div>
  <div class="sctoday" id="scToday" aria-live="polite"><span class="sctl0">読み込み中…</span></div>
  <h2 class="scnh">36時間の見どころ</h2>
  <ol class="sctimeline" id="scLine"><li class="sctl0">計算中…</li></ol>
</div></section>
<section class="band scband"><div class="wrap">
  <div class="scmodes" role="tablist" aria-label="見る高さ">${MODES.map(m=>`<button type="button" role="tab" class="scmode" data-m="${m.k}" aria-selected="false">${ico(m.k)}<b>${m.t}</b><small>${m.s}</small></button>`).join('')}</div>
  <div class="scstage">
    <div class="scmapw" id="scMapW">
      <div class="scmap" id="scMap" aria-label="地図"></div>
      <div class="scmap sccmp" id="scMap2" hidden aria-label="比べる地図"></div>
      <div class="scmlab" id="scLab1" hidden></div><div class="scmlab r" id="scLab2" hidden></div>
      <div class="sctb" id="scTb" hidden>
        <button type="button" class="scplay" id="scPlay" aria-label="再生">▶</button>
        <input type="range" id="scRange" min="0" max="0" value="0" aria-label="時刻">
        <span class="sctlab" id="scTLab"></span>
      </div>
      <p class="scmsg" id="scMsg" role="status" hidden></p>
      <button type="button" class="scfs" id="scFs" aria-pressed="false">全画面</button>
      <div class="scfsm" id="scFsM">${MODES.map(m=>`<button type="button" data-m="${m.k}">${m.t}</button>`).join('')}</div>
    </div>
    <div class="scleg" id="scLeg"></div>
  </div>
  <div class="schr" id="scHour" hidden></div>
  <div class="scpanel" id="scPanel"></div>
  <details class="sclog" id="scLog"><summary><b>発見ノート</b><span id="scLogN" class="sclogn"></span></summary><div id="scLogB"></div></details>
</div></section>
<section class="band alt"><div class="wrap">
  <details class="scabout"><summary>画面の見方・データの出どころ</summary>
  <ul>
    <li><b>地図</b>：スマホでは2本指で拡大・移動します。指1本で動かすときは「全画面」を押してください。</li>
    <li>上の絵は、札幌の南の空に見える主な星座です（昼は今夜21時、夜はいま）。左が東、右が西。並びと高さは計算した目安で、小さな点は飾りです。</li>
    <li><b>宇宙</b>：NASA の衛星画像（GIBS / Worldview）。2018年からは NOAA-20 の VIIRS、それより前は Terra の MODIS。1日1〜2回の撮影で、1つの点が約250m（夜の明かりは約750m）。雲があると地面は見えません。「雪と氷を強調」は、雪や氷が水色、雲が白に写る色の組み合わせです。</li>
    <li><b>上空</b>：気象庁 ひまわり9号の日本域の画像（赤外＝夜も見える、見た目の色＝昼だけ、雲頂強調＝雲の高さを強調）と、雨雲レーダー（降水ナウキャストの実況）。</li>
    <li><b>地上</b>：気象庁 アメダスの最新の観測値（10分ごと）。地点を押して「前後の時間を見る」を押すと、過去24時間の観測と、これから48時間の予報（Open-Meteo）を1時間ごとに出します。ランキングは北海道内の観測点だけ。ライブカメラは各サイトのページを開きます。</li>
    <li><b>大地</b>：気象庁の噴火警報・予報と、地震の情報（震源・震度に関する情報）。北海道とその周りの海だけを表示しています。<b>防災の判断は、必ず気象庁や自治体の発表で確かめてください。</b></li>
    <li><b>星空</b>：星と惑星の位置は astronomy-engine で計算。ISS（国際宇宙ステーション）の軌道は CelesTrak の軌道要素から satellite.js で計算した目安です（数分ずれることがあります）。見える通過＝空が暗く、ISSに日が当たっていて、高さ10度以上。オーロラは NOAA 宇宙天気予報センターの Kp 指数（地磁気の乱れ。0〜9）。北海道で見える目安は Kp7 以上で、北の空の低いところが写真で赤く写る程度です。</li>
    <li><b>星座の話</b>（星空）：ウィキペディア日本語版の各星座の記事（CC BY-SA）を、このサイトで短くまとめたものです。解説の図の星の位置・明るさ・色（スペクトル型）・名前は Wikidata とウィキペディアから。方角と高さ・高くなる時期は計算した目安です。</li>
    <li><b>これから36時間の見どころ</b>：日の出・日の入りとISS・流星群は「星空」で選んだ場所の計算、チャンスは「絶景」の判定が「チャンスあり」以上のものです。<b>地図の「全画面」</b>では下のボタンで見る高さを切り替え、時刻のつまみは←→キーでも動きます（Escで閉じる）。</li>
    <li><b>星が見える％</b>（星空）：23の地域・星の名所の代表地点の雲の予報から、(1−低い雲)×(1−中くらいの雲)×(1−高い雲の半分) を時間ごとに出し、気象庁・欧州（ECMWF）・米国（GFS）の3モデルで平均した目安です。信頼度は3モデルの差で決め、予報は3夜先までです。</li>
    <li><b>絶景</b>：Open-Meteo の予報（気温・湿度・雲の量・風・視程）から、このページが決めた規則で「チャンス」を出しています。見られることを保証するものではありません。
      雲海＝明け方に霧や低い雲が多く・風が弱く・上空の雲が少ない。ダイヤモンドダスト＝明け方に−10℃以下・風が弱く・晴れ。霧氷＝明け方に−5℃以下・湿度90%以上。朝焼け・夕焼け＝日の出・日の入りのころに中・上空の雲がほどよくあり、低い雲が少ない。星空＝夜（21〜2時）の雲が少ない（月が明るいと1段下げる）。</li>
  </ul></details>
</div></section>`;
  const $=s=>el.querySelector(s);
  const st={mode:LS.get('nature.scope.mode')||'sat'};
  if(!MODES.some(m=>m.k===st.mode))st.mode='sat';
  const msg=(t,err)=>{const p=$('#scMsg');p.hidden=!t;p.textContent=t||'';p.classList.toggle('err',!!err);};

  /* ---------- 地図 ---------- */
  const map=L.map($('#scMap'),{zoomControl:true,minZoom:2,maxZoom:12,worldCopyJump:true,zoomSnap:.5});
  map.fitBounds(HB);
  const base=L.tileLayer(GSI_STD,{maxZoom:18,attribution:GSI_ATTR,opacity:.55});
  let map2=null,syncing=false;
  const sync=(a,b)=>a.on('move',()=>{if(syncing||!b)return;syncing=true;b.setView(a.getCenter(),a.getZoom(),{animate:false});syncing=false;});
  function ensureMap2(){
    if(map2)return map2;
    map2=L.map($('#scMap2'),{zoomControl:false,attributionControl:false,minZoom:2,maxZoom:12,zoomSnap:.5});
    map2.setView(map.getCenter(),map.getZoom());
    if(window.matchMedia('(pointer:coarse)').matches&&!$('#scMapW').classList.contains('scfull'))map2.dragging.disable();
    sync(map,map2);sync(map2,map);return map2;
  }
  const resize=()=>{map.invalidateSize();if(map2)map2.invalidateSize();};

  /* ---------- 時刻のつまみ（宇宙・上空で使う） ---------- */
  const TB={n:0,i:0,timer:null,fn:null,lab:null,speed:700,
    set(n,i,lab,fn,speed){this.stop();this.n=n;this.lab=lab;this.fn=fn;this.speed=speed||700;
      const r=$('#scRange');r.max=String(Math.max(0,n-1));$('#scTb').hidden=n<2;this.go(i);},
    go(i){this.i=Math.max(0,Math.min(this.n-1,i));$('#scRange').value=String(this.i);$('#scTLab').textContent=this.lab?this.lab(this.i):'';if(this.fn)this.fn(this.i);},
    play(){if(this.timer){this.stop();return;}$('#scPlay').textContent='❚❚';$('#scPlay').setAttribute('aria-label','止める');
      if(this.i>=this.n-1)this.go(0);
      this.timer=setInterval(()=>{if(this.i>=this.n-1){this.go(0);}else this.go(this.i+1);},this.speed);},
    stop(){if(this.timer)clearInterval(this.timer);this.timer=null;$('#scPlay').textContent='▶';$('#scPlay').setAttribute('aria-label','再生');},
    hide(){this.stop();this.fn=null;$('#scTb').hidden=true;}
  };
  $('#scPlay').onclick=()=>TB.play();
  $('#scRange').oninput=e=>{TB.stop();TB.go(+e.target.value);};

  /* =====================================================================
     宇宙：衛星写真
     ===================================================================== */
  const SATP={
    true:{t:'見た目の色',id:d=>d>='2018-01-05'?'VIIRS_NOAA20_CorrectedReflectance_TrueColor':'MODIS_Terra_CorrectedReflectance_TrueColor',lv:9,ext:'jpg',min:'2000-03-01'},
    snow:{t:'雪と氷を強調',id:d=>d>='2018-01-05'?'VIIRS_NOAA20_CorrectedReflectance_BandsM11-I2-I1':'MODIS_Terra_CorrectedReflectance_Bands721',lv:9,ext:'jpg',min:'2000-03-01'},
    night:{t:'夜の明かり',id:()=>'VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance',lv:8,ext:'png',min:'2018-01-05'},
  };
  const satName=(p,d)=>p==='night'||d>='2018-01-05'?'NOAA-20（VIIRS）':'Terra（MODIS）';
  const gibs=(p,d)=>{const P=SATP[p];return L.tileLayer(`${GIBS}${P.id(d)}/default/${d}/GoogleMapsCompatible_Level${P.lv}/{z}/{y}/{x}.${P.ext}`,
    {maxNativeZoom:P.lv,maxZoom:12,attribution:'衛星画像：<a href="https://worldview.earthdata.nasa.gov/" target="_blank" rel="noopener">NASA Worldview / GIBS</a>'});};
  /* 新しい日の画像は、北海道の上を通る昼すぎ（13時半ごろ）＋処理の時間のあとに出る。17時までは前の日を最新とする */
  /* 夜の明かりは夜中（日本時間1時半ごろ）の撮影で、世界時では前の日の日付になる。さらに処理を待つため、もう1日前を最新とする */
  const latestSatDay=p=>{const j=J(new Date());const d=new Date(Date.UTC(j.getUTCFullYear(),j.getUTCMonth(),j.getUTCDate()));if(j.getUTCHours()<17)d.setUTCDate(d.getUTCDate()-1);if(p==='night')d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);};
  const addDays=(s,n)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
  const yearsAgo=(s,n)=>{let [y,m,d]=s.split('-').map(Number);y-=n;if(m===2&&d===29)d=28;return `${y}-${pad(m)}-${pad(d)}`;};
  const fmtDay=s=>{const d=new Date(s+'T00:00:00Z');return `${d.getUTCFullYear()}年${d.getUTCMonth()+1}月${d.getUTCDate()}日(${WD[d.getUTCDay()]})`;};
  const SPOTS=[['北海道全体',null],['流氷（オホーツク海）',[44.5,144.3],7],['大雪山・十勝岳',[43.55,142.75],9],['知床半島',[44.1,145.1],9],['石狩湾と札幌',[43.2,141.2],9],['羊蹄山・ニセコ',[42.85,140.8],10],['道南・駒ヶ岳',[42.0,140.7],9],['日高山脈',[42.75,142.75],8.5],['釧路湿原と阿寒',[43.3,144.2],8.5]];
  const SAT={p:'true',day:null,cmp:false,cmpY:1,lay:null,lay2:null,
    on(){
      if(!this.day)this.day=latestSatDay(this.p);
      map.removeLayer(base);
      this.panel();this.frames();this.draw();
    },
    off(){if(this.lay){map.removeLayer(this.lay);this.lay=null;}this.setCmp(false,true);TB.hide();map.addLayer(base);},
    frames(){/* つまみ＝選んだ日の前の30日 */
      if(this.day>latestSatDay(this.p))this.day=latestSatDay(this.p);
      const end=this.day,days=[];for(let k=29;k>=0;k--)days.push(addDays(end,-k));
      this.days=days;TB.set(days.length,days.length-1,i=>fmtDay(days[i]),i=>{this.day=days[i];this.draw(true);},1100);
    },
    draw(fromTB){
      const d=this.day,P=SATP[this.p];
      if(d<P.min){msg(`${P.t}の画像は ${P.min.slice(0,4)}年からです。`,true);return;}
      msg('');
      const old=this.lay;this.lay=gibs(this.p,d).addTo(map);
      if(old){const rm=()=>map.removeLayer(old);this.lay.once('load',rm);setTimeout(rm,5000);}
      const l1=$('#scLab1');l1.hidden=false;l1.textContent=`${fmtDay(d)}　${satName(this.p,d)}`;
      if(this.cmp)this.drawCmp();
      if(!fromTB)$('#scDay').value=d;
      const nt=$('#scSatNote');if(nt)nt.innerHTML='画像：NASA。曇りの日は雲しか写りません。'+(this.p==='night'?'夜の明かり：夜中（1時半ごろ）の撮影。街の明かり・イカ釣り漁船の光・月明かりの雲や雪が写ります。':'昼すぎ（13時半ごろ）の撮影。白いところは雲か雪。「雪と氷を強調」にすると、雪・氷は水色、雲は白っぽく分かれます。');
    },
    drawCmp(){
      const m2=ensureMap2(),d2=yearsAgo(this.day,this.cmpY);
      if(this.lay2)m2.removeLayer(this.lay2);
      this.lay2=gibs(this.p,d2).addTo(m2);
      const l2=$('#scLab2');l2.hidden=false;l2.textContent=`${this.cmpY}年前　${fmtDay(d2)}`;
    },
    setCmp(on,quiet){
      this.cmp=on;$('#scMapW').classList.toggle('cmp',on);$('#scMap2').hidden=!on;$('#scLab2').hidden=!on;
      if(!on){if(this.lay2&&map2){map2.removeLayer(this.lay2);}this.lay2=null;}
      setTimeout(()=>{resize();if(on){map2.setView(map.getCenter(),map.getZoom(),{animate:false});}},30);
      if(on&&!quiet)this.drawCmp();
      const b=$('#scCmp');if(b)b.setAttribute('aria-pressed',String(on));
    },
    panel(){
      $('#scLeg').innerHTML='<span class="muted">画像：NASA</span>';
      $('#scPanel').innerHTML=`
<div class="scrow">
  <div class="scgrp"><h3>写し方<button type="button" class="tq" data-tip="q" aria-label="説明" aria-expanded="false">?</button><template id="scSatNote"></template></h3><div class="scseg" id="scSatP">${Object.entries(SATP).map(([k,P])=>`<button type="button" data-p="${k}" aria-pressed="${k===this.p}">${P.t}</button>`).join('')}</div></div>
  <div class="scgrp"><h3>日付</h3>
    <div class="scline"><input type="date" id="scDay" aria-label="衛星写真の日付" min="2000-03-01" max="${latestSatDay(this.p)}" value="${this.day}"><button type="button" class="btn" id="scLatest">最新</button></div>
    <div class="scseg" id="scAgo">${[1,5,10,20].map(n=>`<button type="button" data-y="${n}">${n}年前</button>`).join('')}</div>
  </div>
  <div class="scgrp"><h3>比べる${window.NatureQ('左が選んだ日、右がその何年前の同じ日。地図は一緒に動きます。')}</h3>
    <div class="scline"><button type="button" class="btn" id="scCmp" aria-pressed="${this.cmp}">左右で比べる</button>
    <select id="scCmpY" aria-label="比べる年">${[1,2,3,5,10,15,20].map(n=>`<option value="${n}"${n===this.cmpY?' selected':''}>${n}年前と</option>`).join('')}</select></div></div>
</div>
<h3 class="sch3">場所</h3>
<div class="scchips" id="scSpots">${SPOTS.map((s,i)=>`<button type="button" class="scchip" data-i="${i}">${esc(s[0])}</button>`).join('')}</div>`;
      $('#scSatP').onclick=e=>{const b=e.target.closest('[data-p]');if(!b)return;this.p=b.dataset.p;
        if(this.day<SATP[this.p].min)this.day=latestSatDay(this.p);
        $('#scSatP').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));this.frames();};
      $('#scDay').onchange=e=>{const v=e.target.value;if(!v)return;this.day=v>latestSatDay(this.p)?latestSatDay(this.p):v;this.frames();};
      $('#scLatest').onclick=()=>{this.day=latestSatDay(this.p);this.frames();};
      $('#scAgo').onclick=e=>{const b=e.target.closest('[data-y]');if(!b)return;this.day=yearsAgo(latestSatDay(this.p),+b.dataset.y);this.frames();};
      $('#scCmp').onclick=()=>this.setCmp(!this.cmp);
      $('#scCmpY').onchange=e=>{this.cmpY=+e.target.value;if(this.cmp)this.drawCmp();else this.setCmp(true);};
      $('#scSpots').onclick=e=>{const b=e.target.closest('[data-i]');if(!b)return;const s=SPOTS[+b.dataset.i];if(s[1])map.flyTo(s[1],s[2],{duration:1.2});else map.flyToBounds(HB,{duration:1.2});};
    }
  };

  /* =====================================================================
     上空：ひまわり＋雨雲レーダー
     ===================================================================== */
  const HIMA=JMA+'himawari/data/satimg/';
  const HP={'B13/TBB':'赤外（夜も見える）','REP/ETC':'見た目の色（昼だけ）','SND/ETC':'雲頂強調（高い雲）'};
  const CLD={p:'B13/TBB',range:'3h',radar:true,frames:[],lays:[],
    async on(){
      this.panel();
      map.fitBounds([[38.5,131],[48.5,152]]);
      await this.load();
    },
    off(){this.clear();TB.hide();$('#scLab1').hidden=true;},
    clear(){for(const l of this.lays)if(l){map.removeLayer(l.h);if(l.r)map.removeLayer(l.r);}this.lays=[];},
    async load(){
      msg('ひまわりの画像の一覧を読み込んでいます…');
      let hs,rs;
      try{[hs,rs]=await Promise.all([
        once('hima',3*60e3,()=>getJSON(HIMA+'targetTimes_jp.json')),
        once('nowc',3*60e3,()=>getJSON(JMA+'jmatile/data/nowc/targetTimes_N1.json').catch(()=>[]))]);}
      catch(e){msg('ひまわりの画像の一覧を読み込めませんでした。時間をおいて、もう一度開いてください。',true);return;}
      if(cur!==this)return;
      msg('');
      const list=hs.slice().sort((a,b)=>a.validtime<b.validtime?-1:1);
      let fr;
      if(this.range==='3h'){fr=list.filter(x=>+x.validtime.slice(10,12)%10===0).slice(-19);}
      else{fr=list.filter(x=>x.validtime.slice(10,12)==='00').slice(-25);}
      const rad=(rs||[]).filter(x=>x.basetime===x.validtime&&(x.elements||[]).includes('hrpns')).map(x=>({...x,t:tUTC(x.validtime).getTime()})).sort((a,b)=>a.t-b.t);
      this.frames=fr.map(x=>{const t=tUTC(x.validtime);let r=null;
        for(const y of rad)if(y.t<=t.getTime()&&t.getTime()-y.t<=10*60e3)r=y;
        return {b:x.basetime,v:x.validtime,t,r};});
      this.clear();this.lays=new Array(this.frames.length).fill(null);
      if(!this.frames.length){msg('ひまわりの画像がありません。',true);return;}
      TB.set(this.frames.length,this.frames.length-1,i=>{const f=this.frames[i];return `${md(f.t)} ${hm(f.t)}${this.radar&&!f.r?'（雨雲なし）':''}`;},i=>this.show(i),this.range==='3h'?450:600);
    },
    layer(i){
      if(this.lays[i])return this.lays[i];
      const f=this.frames[i];
      const h=L.tileLayer(`${HIMA}${f.b}/jp/${f.v}/${this.p}/{z}/{x}/{y}.jpg`,{minNativeZoom:4,maxNativeZoom:6,maxZoom:12,opacity:0,attribution:'衛星画像：<a href="https://www.jma.go.jp/bosai/map.html#contents=himawari" target="_blank" rel="noopener">気象庁</a>'}).addTo(map);
      let r=null;
      if(this.radar&&f.r)r=L.tileLayer(`${JMA}jmatile/data/nowc/${f.r.basetime}/none/${f.r.validtime}/surf/hrpns/{z}/{x}/{y}.png`,{minNativeZoom:4,maxNativeZoom:10,maxZoom:12,opacity:0,attribution:'雨雲：気象庁'}).addTo(map);
      return this.lays[i]={h,r};
    },
    show(i){
      for(let k=1;k<=2;k++)if(i+k<this.frames.length)this.layer(i+k);   /* 次のコマを先に読み込んでおく */
      const L0=this.layer(i);
      this.lays.forEach((l,k)=>{if(!l)return;const on=k===i;l.h.setOpacity(on?.75:0);if(l.r)l.r.setOpacity(on?.85:0);});
      const lb=$('#scLab1');lb.hidden=false;lb.textContent=`ひまわり ${HP[this.p]}　${md(this.frames[i].t)} ${hm(this.frames[i].t)}`;
      void L0;
    },
    panel(){
      $('#scLeg').innerHTML=this.radar?`<span class="scramp"><i style="background:#f2f2ff"></i>1<i style="background:#a0d2ff"></i>5<i style="background:#218cff"></i>10<i style="background:#0041ff"></i>20<i style="background:#faf500"></i>30<i style="background:#ff9900"></i>50<i style="background:#ff2800"></i>80<i style="background:#b40068"></i> mm/時</span>`:'<span class="muted">白いほど高く冷たい雲（赤外）</span>';
      $('#scPanel').innerHTML=`
<div class="scrow">
  <div class="scgrp"><h3>写し方${window.NatureQ('冬型の日は、日本海に筋のような雪雲が並び、北海道の日本海側に流れこむ様子が見えます。雨雲レーダーは過去3時間までです。')}</h3><div class="scseg" id="scHP">${Object.entries(HP).map(([k,t])=>`<button type="button" data-p="${k}" aria-pressed="${k===this.p}">${t}</button>`).join('')}</div></div>
  <div class="scgrp"><h3>早回し</h3><div class="scseg" id="scHR"><button type="button" data-r="3h" aria-pressed="${this.range==='3h'}">3時間</button><button type="button" data-r="24h" aria-pressed="${this.range==='24h'}">24時間</button></div></div>
  <div class="scgrp"><h3>重ねる</h3><label class="scchk"><input type="checkbox" id="scRad"${this.radar?' checked':''}> 雨雲レーダー</label></div>
</div>`;
      $('#scHP').onclick=e=>{const b=e.target.closest('[data-p]');if(!b)return;this.p=b.dataset.p;this.panel();this.load();};
      $('#scHR').onclick=e=>{const b=e.target.closest('[data-r]');if(!b)return;this.range=b.dataset.r;this.panel();this.load();};
      $('#scRad').onchange=e=>{this.radar=e.target.checked;this.panel();this.load();};
    }
  };

  /* =====================================================================
     地上：アメダス＋ライブカメラ
     ===================================================================== */
  const isHK=id=>{const p=+String(id).slice(0,2);return p>=11&&p<=24;};   /* 北海道のアメダス番号は11〜24で始まる */
  const sc=(v,st)=>{for(const [x,c] of st)if(v<=x)return c;return st[st.length-1][1];};
  const EL={
    temp:{t:'気温',u:'℃',f:f1,c:v=>sc(v,[[-20,'#3b1f8f'],[-15,'#2a4bd7'],[-10,'#2f86e8'],[-5,'#5fb6f0'],[0,'#a6dcf5'],[5,'#e8f2c2'],[10,'#ffe082'],[20,'#ffb04c'],[99,'#e5402a']])},
    snow:{t:'積雪の深さ',u:'cm',f:r0,c:v=>sc(v,[[0,'#cfd8e0'],[10,'#d8ecfa'],[30,'#9fd0f2'],[50,'#5fa8e8'],[100,'#2f6fd0'],[150,'#3a3fb8'],[999,'#6b2fa8']]),skip0:true},
    snow24h:{t:'24時間の降雪',u:'cm',f:r0,c:v=>sc(v,[[0,'#cfd8e0'],[5,'#d8ecfa'],[10,'#9fd0f2'],[20,'#5fa8e8'],[30,'#2f6fd0'],[50,'#3a3fb8'],[999,'#6b2fa8']]),skip0:true},
    wind:{t:'風速（10分平均）',u:'m/s',f:f1,c:v=>sc(v,[[3,'#e3f2e1'],[5,'#c5e8a8'],[8,'#ffe082'],[10,'#ffb04c'],[15,'#f26b3a'],[99,'#c62828']])},
    gustD:{t:'今日の最大瞬間風速',u:'m/s',f:f1,day:true,c:v=>sc(v,[[8,'#e3f2e1'],[12,'#c5e8a8'],[16,'#ffe082'],[20,'#ffb04c'],[30,'#f26b3a'],[99,'#c62828']])},
    mxwD:{t:'今日の最大風速',u:'m/s',f:f1,day:true,c:v=>sc(v,[[3,'#e3f2e1'],[5,'#c5e8a8'],[8,'#ffe082'],[10,'#ffb04c'],[15,'#f26b3a'],[99,'#c62828']])},
    precipitation1h:{t:'1時間の降水',u:'mm',f:f1,c:v=>sc(v,[[0,'#cfd8e0'],[1,'#d8ecfa'],[5,'#9fd0f2'],[10,'#218cff'],[20,'#faf500'],[30,'#ff9900'],[999,'#ff2800']]),skip0:true},
  };
  const WNCAMS=[['稚内市',45.385,141.712,'douhoku','410003018'],['留萌市港町',43.943,141.637,'douhoku','7CDDE907A38A'],['小樽市',43.205,140.968,'douou','7CDDE906428E'],['倶知安町',42.896,140.753,'douou','7CDDE9068774'],['夕張市',42.986,142.007,'douou','7CDDE908B6B7'],['上川町',43.866,142.807,'douhoku','410003019'],['美瑛町',43.587,142.468,'douhoku','7CDDE906EEC2'],['富良野市',43.347,142.403,'douhoku','7CDDE9068968'],['苫小牧市',42.680,141.697,'dounan','7CDDE907B89A'],['函館市（東向き）',41.761,140.718,'dounan','410003023'],['紋別市',44.357,143.347,'doutou','7CDDE9080B29'],['斜里町',43.893,144.649,'doutou','7CDDE906F81A'],['阿寒湖畔スキー場',43.424,144.084,'doutou','7CDDE9085DED'],['釧路市',43.001,144.380,'doutou','7CDDE90689DC']];
  const NCAMS=[['大雪山旭岳（姿見駅から）',43.6628,142.8315,108],['摩周湖（第一展望台）',43.5536,144.5050,107],['屈斜路湖（美幌峠から）',43.6490,144.2495,118],['濤沸湖と斜里岳',43.9290,144.4090,113],['釧路湿原のタンチョウ（鶴居村）',43.2000,144.3250,73],['サロベツ湿原（幌延）',45.0320,141.7060,78]];
  const CAMS=[...NCAMS.map(c=>({n:c[0],lat:c[1],lon:c[2],k:'山・湖・湿原（環境省）',u:`https://www.sizenken.biodic.go.jp/view_new.php?no=${c[3]}`})),
    ...WNCAMS.map(c=>({n:c[0],lat:c[1],lon:c[2],k:'町・港（ウェザーニュース）',u:`https://weathernews.jp/onebox/livecam/hokkaido/${c[3]}/${c[4]}/`}))];
  async function amedas(){
    return once('amedas',5*60e3,async()=>{
      const lt=(await getText(JMA+'amedas/data/latest_time.txt')).trim();
      const t=new Date(lt),j=J(t),stamp=`${j.getUTCFullYear()}${pad(j.getUTCMonth()+1)}${pad(j.getUTCDate())}${pad(j.getUTCHours())}${pad(j.getUTCMinutes())}00`;
      /* 積雪は1時間ごとの観測なので、正時の値でうめる */
      const hs=stamp.slice(0,10)+'0000';
      const [m,tb,mh]=await Promise.all([getJSON(`${JMA}amedas/data/map/${stamp}.json`),once('amtable',864e5,()=>getJSON(JMA+'amedas/const/amedastable.json')),
        hs===stamp?Promise.resolve(null):getJSON(`${JMA}amedas/data/map/${hs}.json`).catch(()=>null)]);
      if(mh)for(const id in mh)if(m[id])for(const k of ['snow','snow1h','snow6h','snow12h','snow24h'])if(!m[id][k]&&mh[id][k])m[id][k]=mh[id][k];
      const out=[];
      for(const id in m){if(!isHK(id)||!tb[id])continue;const s=tb[id];
        out.push({id,n:s.kjName,lat:s.lat[0]+s.lat[1]/60,lon:s.lon[0]+s.lon[1]/60,alt:s.alt,v:m[id]});}
      return {t,list:out};
    });
  }
  /* 今日の最高・最低気温、最大風速、最大瞬間風速、積雪の平年比（気象庁「最新の気象データ」のCSV。約1時間ごとに更新） */
  const MDRR='https://www.data.jma.go.jp/stats/data/mdrr/';
  const DAYF={mx:['tem_rct/alltable/mxtemsadext00_rct.csv',/^\d+日の最高気温.℃.$/],mn:['tem_rct/alltable/mntemsadext00_rct.csv',/^\d+日の最低気温.℃.$/],
    mxw:['wind_rct/alltable/mxwsp00_rct.csv',/^\d+日の最大値.m\/s.$/],gust:['wind_rct/alltable/gust00_rct.csv',/^\d+日の最大値.m\/s.$/],sc:['snc_rct/alltable/snc00_rct.csv',/^現在の積雪の深さ.cm.$/]};
  function dayCsv(tx,re){
    const ln=tx.split(/\r?\n/),H=ln[0].split(','),at=(r,i=0)=>H.findIndex((h,k)=>k>=i&&r.test(h));
    const iv=at(re);if(iv<0)throw new Error('csv');
    const ih=at(/起時（時）/),im=at(/起時（分）/),id=at(/観測時の風向$/),nd=at(/^平年差/),np=at(/平年比/),nv=at(/^日平年値$/);
    const best=r=>{const i=at(r);if(i<0)return null;const y=at(/(の年|（年）)$/,i);return [i,y];},ba=best(/観測史上1位の値.(m\/s|℃|cm)/),bm=best(/月の1位の値/);
    const num=x=>x==null||x.trim()===''||isNaN(+x)?null:+x,out={};
    for(const l of ln.slice(1)){const c=l.split(',');if(c.length<10||!/^\d+$/.test(c[0])||!isHK(c[0]))continue;
      const now=new Date(Date.UTC(+c[4],+c[5]-1,+c[6],+c[7]-9,+c[8]));if(Date.now()-now>6*36e5)continue;   /* 古い値は使わない */
      const v=num(c[iv]),q=num(c[iv+1]);if(v==null||q==null||q<4)continue;
      const B=b=>{if(!b)return null;const x=num(c[b[0]]);return x==null?null:{v:x,d:[c[b[1]],c[b[1]+1],c[b[1]+2]].map(Number).join('/')};};
      const o=out[c[0]]={v,now,day:+c[6],mon:+c[5],ar:c[1].replace(/^北海道\s*/,''),t:ih>=0&&c[ih]!==''?+c[ih]+':'+pad(+c[im]):'',dir:id>=0?c[id]:'',nd:nd>=0?num(c[nd]):null,np:np>=0?num(c[np]):null,nv:nv>=0?num(c[nv]):null,all:B(ba),mb:B(bm)};void o;}
    return out;
  }
  const dayData=()=>once('mdrr',10*60e3,async()=>{
    const ks=Object.keys(DAYF),r=await Promise.allSettled(ks.map(async k=>{const p=await fetch(MDRR+DAYF[k][0]);if(!p.ok)throw new Error('HTTP '+p.status);return dayCsv(new TextDecoder('shift_jis').decode(await p.arrayBuffer()),DAYF[k][1]);}));
    const o={};ks.forEach((k,i)=>{o[k]=r[i].status==='fulfilled'&&Object.keys(r[i].value).length?r[i].value:null;});
    if(!ks.some(k=>o[k]))throw new Error('mdrr');return o;});
  const DIR=['静穏','北北東','北東','東北東','東','東南東','南東','南南東','南','南南西','南西','西南西','西','西北西','北西','北北西','北'];
  /* 気象庁の「風の強さ」の言葉（10分間の平均風速に対する区分） */
  const windW=v=>v>=30?'猛烈な風':v>=20?'非常に強い風':v>=15?'強い風':v>=10?'やや強い風':'';
  const SPR='14163';   /* 札幌は、順位にかかわらず必ず出す */
  const RK=[{k:'temp',up:true,t:'いま一番寒い',m:'いまの気温'},{k:'temp',t:'いま一番暖かい',m:'いまの気温'},
    {k:'snow24h',t:'24時間で雪が多く降った',m:'24時間に降った雪の深さの合計',h:true},{k:'snow',t:'積雪が深い',m:'いま積もっている雪の深さ',h:true},
    {k:'wind',t:'いま風が強い',m:'10分間の平均風速'},{k:'mxwD',t:'今日の最大風速',m:'10分間平均の、その日の最大',s:'mxw'},
    {k:'gustD',t:'今日の最大瞬間風速',m:'一瞬（3秒平均）の、その日の最大',s:'gust'},{k:'precipitation1h',t:'いま雨・雪が強い',m:'1時間の降水量（雪は水にした量）'}];
  /* 濃い色の上では白い文字にする */
  const onCol=c=>{const m=/^#([0-9a-f]{6})$/i.exec(c);if(!m)return '#10233a';const n=parseInt(m[1],16),f=x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4;};return .2126*f(n>>16)+.7152*f(n>>8&255)+.0722*f(n&255)<.2?'#fff':'#10233a';};
  const val=(s,k)=>{const x=s.v[k];return x&&x[0]!=null&&x[1]===0?x[0]:null;};
  const GRD={el:'temp',cams:false,lay:null,cam:null,data:null,day:null,dayS:'load',more:{},sel:null,
    async on(){
      if(map.getZoom()<5.5)map.fitBounds(HB);
      this.panel();msg('アメダスの最新値を読み込んでいます…');
      try{this.data=await amedas();}catch(e){msg('アメダスを読み込めませんでした。時間をおいて、もう一度開いてください。',true);return;}
      if(cur!==this)return;
      msg('');this.draw();this.rank();this.loadDay();
      const lb=$('#scLab1');lb.hidden=false;lb.textContent=`アメダス ${md(this.data.t)} ${hm(this.data.t)} の観測`;
    },
    async loadDay(){
      let d=null;try{d=await dayData();}catch(e){}
      this.day=d;this.dayS=d?'ok':'ng';
      for(const s of this.data.list){const g=k=>d&&d[k]&&d[k][s.id]||null;s.d={mx:g('mx'),mn:g('mn'),mxw:g('mxw'),gust:g('gust'),sc:g('sc')};
        for(const [e,k] of [['gustD','gust'],['mxwD','mxw']])if(s.d[k])s.v[e]=[s.d[k].v,0];else delete s.v[e];}
      if(cur!==this)return;
      if(EL[this.el].day)this.draw();this.rank();
    },
    off(){if(this.lay){map.removeLayer(this.lay);this.lay=null;}if(this.cam){map.removeLayer(this.cam);this.cam=null;}$('#scLab1').hidden=true;},
    draw(){
      if(this.lay)map.removeLayer(this.lay);
      const E=EL[this.el];this.lay=L.layerGroup().addTo(map);
      for(const s of this.data.list){const v=val(s,this.el);if(v==null||(E.skip0&&v===0))continue;
        const wd=this.el==='wind'&&s.v.wind?s.v.windDirection&&s.v.windDirection[0]:null;
        const arrow=wd!=null&&wd>0&&v>=1?`<i class="scarr" style="transform:rotate(${wd*22.5+180}deg)">↑</i>`:'';
        L.marker([s.lat,s.lon],{icon:L.divIcon({className:'',html:`<span class="scv" style="background:${E.c(v)};color:${onCol(E.c(v))}">${arrow}${E.f(v)}</span>`,iconSize:null,iconAnchor:[14,10]}),title:s.n,zIndexOffset:Math.round(Math.abs(v)*10)})
          .bindPopup(()=>this.pop(s),{maxWidth:260}).addTo(this.lay).nv=v;}
      this.thin();
      /* 「今日の」値は、何時までの値か（取れないときはその理由）を書く */
      const dk=this.el==='gustD'?'gust':'mxw',dx=E.day&&this.day&&this.day[dk]&&Object.values(this.day[dk])[0];
      const nt=!E.day?'':dx?`<span>${this.til(dx)}までの値</span>`:`<span>${this.dayS==='load'?'読み込み中…':'気象庁のデータを読み込めなかったため、地図に出せません。'}</span>`;
      $('#scLeg').innerHTML=`<span><b>${dx?E.t.replace('今日',this.dl(dx)):E.t}</b>（${E.u}）</span>${nt}<span>地点を押すと、前後の時間が見られます</span>`;
      this.drawCams();
    },
    /* 数字が重なって読めない地点は、色の点にする（値の大きい・小さい順に数字を残す。拡大すると数字に戻る） */
    thin(){
      if(!this.lay)return;
      const a=[];this.lay.eachLayer(m=>a.push(m));if(!a.length)return;
      const vs=a.map(m=>m.nv).sort((x,y)=>x-y),mid=vs[vs.length>>1];
      a.sort((x,y)=>Math.abs(y.nv-mid)-Math.abs(x.nv-mid));
      const put=[];
      for(const m of a){const e=m.getElement();if(!e)continue;const p=map.latLngToContainerPoint(m.getLatLng());
        const hit=put.some(q=>Math.abs(q.x-p.x)<46&&Math.abs(q.y-p.y)<22);if(!hit)put.push(p);
        e.firstElementChild.classList.toggle('dot',hit);m.setZIndexOffset(hit?-4000:4000);}
    },
    dl(x){const t=this.data&&this.data.t,j=J(t);return x&&x.day!==j.getUTCDate()?x.day+'日':'今日';},
    pop(s){const rows=Object.entries(EL).map(([k,E])=>{const v=val(s,k);const dd=E.day&&s.d&&s.d[k==='gustD'?'gust':'mxw'];return v==null?'':`<tr><th>${dd?E.t.replace('今日',this.dl(dd)):E.t}</th><td>${E.f(v)} ${E.u}${dd&&dd.t?`（${dd.t}）`:''}</td></tr>`;}).join('');
      const d=s.d||{},x=[d.mx&&[this.dl(d.mx)+'の最高気温',`${f1(d.mx.v)} ℃（${d.mx.t}）`],d.mn&&[this.dl(d.mn)+'の最低気温',`${f1(d.mn.v)} ℃（${d.mn.t}）`]].filter(Boolean).map(r=>`<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('');
      return `<div class="scpp"><b>${esc(s.n)}</b> <span class="muted">標高${s.alt}m</span><table>${rows}${x}</table><button type="button" class="btn schr-b" data-hr="${s.id}">前後の時間を見る</button><a href="https://www.jma.go.jp/bosai/amedas/#amdno=${s.id}" target="_blank" rel="noopener">気象庁のアメダスで見る</a></div>`;},
    drawCams(){
      if(this.cam){map.removeLayer(this.cam);this.cam=null;}
      if(!this.cams)return;
      this.cam=L.layerGroup().addTo(map);
      for(const c of CAMS)L.marker([c.lat,c.lon],{icon:L.divIcon({className:'',html:'<span class="sccam">📷</span>',iconSize:[26,26],iconAnchor:[13,13]}),title:c.n,zIndexOffset:5000})
        .bindPopup(`<div class="scpp"><b>${esc(c.n)}</b><br><span class="muted">${esc(c.k)}</span><br><a href="${esc(c.u)}" target="_blank" rel="noopener">カメラの画像を開く</a></div>`).addTo(this.cam);
    },
    /* 順位の行に添える、短い補足 */
    sub(s,c){
      const d=s.d||{},v=val(s,c.k),wd=s.v.windDirection&&s.v.windDirection[0],J2=a=>a.filter(Boolean).join('・');
      if(c.k==='temp'){const x=c.up?d.mn:d.mx;return x?`${this.upto(x)}の${c.up?'最低':'最高'} ${f1(x.v)}℃（${x.t}）`:'';}
      if(c.k==='wind')return J2([wd!=null&&DIR[wd]?(wd?DIR[wd]+'の風':'静穏'):'',windW(v)])+(d.gust?`<i>${this.upto(d.gust)}の最大瞬間 ${f1(d.gust.v)}m/s（${d.gust.t}）</i>`:'');
      if(c.s){const x=d[c.s];return x?J2([x.dir&&x.dir+'の風',x.t&&x.t+'に記録',c.s==='mxw'&&windW(x.v),this.rec(x)]):'';}
      if(c.k==='snow')return d.sc&&d.sc.np!=null?`平年の${r0(d.sc.np)}%（平年 ${r0(d.sc.nv)}cm）`:'';
      if(c.k==='snow24h'){const a=val(s,'snow6h'),b=val(s,'snow12h');return J2([a!=null&&`6時間で${r0(a)}cm`,b!=null&&`12時間で${r0(b)}cm`]);}
      if(c.k==='precipitation1h'){const a=val(s,'precipitation24h');return a!=null?`24時間で${f1(a)}mm`:'';}
      return '';
    },
    /* 過去の記録をこえたか（low＝低いほうの記録） */
    rec(x,low){const o=(a,b)=>b&&(low?a<b.v:a>b.v);return !x?'':o(x.v,x.all)?'<em class="screc">観測史上1位を更新</em>':o(x.v,x.mb)?`<em class="screc">${x.mon}月の1位を更新</em>`:'';},
    /* 名前を押すと開く、その地点のくわしい値 */
    det(s){
      const d=s.d||{},g=(k,f,u)=>{const v=val(s,k);return v==null?null:f(v)+u;},wd=s.v.windDirection&&s.v.windDirection[0];
      const R=(t,v)=>v?`<div><dt>${t}</dt><dd>${v}</dd></div>`:'',L1=x=>x?`${f1(x.v)}`:'',B=(x,u,low)=>x?[x.all&&`観測史上1位 ${(u==='cm'?r0:f1)(x.all.v)}${u} <span>（${x.all.d}）</span>`,x.mb&&`${x.mon}月の1位 ${(u==='cm'?r0:f1)(x.mb.v)}${u} <span>（${x.mb.d}）</span>`,this.rec(x,low)].filter(Boolean).join('<br>'):'';
      const w=val(s,'wind'),nd=x=>x.nd==null?'':` <span>平年より${x.nd>0?'+':''}${f1(x.nd)}℃</span>`,any=d.mx||d.mn||d.gust||d.mxw;
      const now=R('気温',g('temp',f1,'℃'))+R('風（10分間の平均）',w==null?null:`${f1(w)}m/s${wd?' <span>'+DIR[wd]+'の風</span>':''}${windW(w)?' <span>'+windW(w)+'</span>':''}`)+R('湿度',g('humidity',r0,'%'))+R('気圧（海面での値）',g('normalPressure',f1,'hPa'))+R('見通せる距離',g('visibility',v=>v>=1000?r0(v/1000)+'km':r0(v)+'m',''))
        +R('降水 1時間／24時間',val(s,'precipitation1h')==null?null:`${f1(val(s,'precipitation1h'))}／${g('precipitation24h',f1,'')||'—'}mm`)+R('積雪の深さ',g('snow',r0,'cm')&&g('snow',r0,'cm')+(d.sc&&d.sc.np!=null?`（平年の${r0(d.sc.np)}%）`:''))+R('降雪 6／12／24時間',val(s,'snow24h')==null?null:['snow6h','snow12h','snow24h'].map(k=>g(k,r0,'')||'—').join('／')+'cm');
      const day=R('最高気温',d.mx&&`${L1(d.mx)}℃（${d.mx.t}）${nd(d.mx)}`)+R('最低気温',d.mn&&`${L1(d.mn)}℃（${d.mn.t}）${nd(d.mn)}`)+R('最大風速（10分間の平均）',d.mxw&&`${L1(d.mxw)}m/s（${d.mxw.t}）${d.mxw.dir?` <span>${esc(d.mxw.dir)}の風</span>`:''}`)+R('最大瞬間風速',d.gust&&`${L1(d.gust)}m/s（${d.gust.t}）${d.gust.dir?` <span>${esc(d.gust.dir)}の風</span>`:''}`);
      const his=R('最大瞬間風速',B(d.gust,'m/s'))+R('最大風速',B(d.mxw,'m/s'))+R('最低気温',B(d.mn,'℃',true))+R('最高気温',B(d.mx,'℃'))+R('積雪の深さ',B(d.sc,'cm'));
      const ar=(d.mn||d.gust||d.sc||{}).ar;
      return `<div class="scdet"><p>${ar?esc(ar)+'・':''}標高${s.alt}m</p><h5>いまの観測（${hm(this.data.t)}）</h5><dl>${now}</dl>${any?`<h5>${this.dl(any)}（${this.til(any)}まで）</h5><dl>${day}</dl>`:`<p>${this.dayS==='load'?'今日の最高・最低などを読み込み中…':'今日の最高・最低などは、読み込めませんでした。'}</p>`}${his?`<details><summary>過去の記録とくらべる</summary><dl>${his}</dl></details>`:''}<div class="scdb"><button type="button" class="btn" data-hr="${s.id}">前後の時間</button><button type="button" class="btn" data-map="${s.id}">地図で見る</button><a class="btn" href="https://www.jma.go.jp/bosai/amedas/#amdno=${s.id}" target="_blank" rel="noopener">気象庁で見る</a></div></div>`;
    },
    /* 気象庁の集計は約1時間おくれるので、「何時までの値か」を書く */
    upto(x){return this.dl(x)==='今日'?this.til(x)+'まで':x.day+'日';},
    til(x){const j=J(x.now);return j.getUTCHours()===0&&x.day!==j.getUTCDate()?'24:00':hm(x.now);},
    /* 順位の表1つ分。最初は5位までと札幌。押すと20位まで、次にぜんぶ */
    card(i){
      const c=RK[i],E=EL[c.k],all=this.data.list,ob=all.map(s=>({s,v:val(s,c.k)})).filter(x=>x.v!=null),a=ob.filter(x=>!E.skip0||x.v>0);
      a.sort((x,y)=>c.up?x.v-y.v:y.v-x.v);a.forEach((x,k)=>{x.r=k&&a[k-1].v===x.v?a[k-1].r:k+1;});
      const n=this.more[i]||5,row=x=>{const id=x.s.id,op=this.sel===i+':'+id,z=this.sub(x.s,c);
        return `<li class="${id===SPR?'spr':''}"><span class="no">${x.r?x.r:'—'}</span><button type="button" data-id="${id}" aria-expanded="${op}">${esc(x.s.n)}</button><span class="vv"><b>${x.v==null?'—':E.f(x.v)}</b><small>${x.v==null?'':E.u}</small></span>${z||x.nt?`<span class="sb">${x.nt||z}</span>`:''}${op?this.det(x.s):''}</li>`;};
      let L=a.slice(0,n),tail='';
      const sp=a.findIndex(x=>x.s.id===SPR);
      if(a.length&&sp<0){const s=all.find(x=>x.id===SPR);if(s){const v=val(s,c.k);tail=row({s,v,r:0,nt:v===0?(c.k==='snow'?'積雪なし':'降っていません'):'いまは観測値がありません'});}}
      else if(sp>=n)tail=row(a[sp]);
      else if(n===5&&a[5])L=a.slice(0,6);   /* 札幌が5位までに入っているときは、6位もそのまま出す */
      const x0=c.s&&a[0]&&a[0].s.d&&a[0].s.d[c.s],when=c.s?(x0?`${x0.day!==J(this.data.t).getUTCDate()?x0.mon+'/'+x0.day+'の値・':''}${this.til(x0)}まで`:''):c.h?hm(new Date(Math.floor(this.data.t/36e5)*36e5)):hm(this.data.t);
      const none=c.s&&!(this.day&&this.day[c.s])?(this.dayS==='load'?'<p class="wait">読み込み中…</p>':'<p class="muted">気象庁のデータを読み込めませんでした。</p>'):'<p class="muted">該当する地点はありません。</p>';
      const nx=L.length<a.length?(n===5?20:999):0;
      return `<h4>${x0&&this.dl(x0)!=='今日'?c.t.replace('今日',this.dl(x0)):c.t}</h4><p class="scm">${c.m}${when?`<span>${when}</span>`:''}</p>${a.length?`<ol>${L.map(row).join('')}${tail}</ol><div class="scmore">${nx?`<button type="button" class="tlink" data-more="${nx}">${n===5?'もっと見る':'すべて見る'}</button>`:''}${n>5?'<button type="button" class="tlink" data-more="5">閉じる</button>':''}</div>`:none}`;
    },
    rank(){
      const box=$('#scRank');if(!box||!this.data)return;
      box.innerHTML=RK.map((c,i)=>`<div class="scrk" data-i="${i}">${this.card(i)}</div>`).join('');
      /* 北海道全体のようす */
      const l=this.data.list,N=f=>l.filter(f).length,D=k=>l.filter(s=>s.d&&s.d[k]).length,F=[],hv=(k,f)=>N(s=>s.d&&s.d[k]&&f(s.d[k].v));
      const put=(t,n,m,must)=>{if(m&&(n||must))F.push(`<div><small>${t}</small><b>${n}</b><small>／${m}地点</small></div>`);};
      put('この1時間に雨か雪を観測',N(s=>val(s,'precipitation1h')>0),N(s=>val(s,'precipitation1h')!=null),true);
      const d0=(l.find(s=>s.d&&(s.d.mn||s.d.gust||s.d.mx))||{}).d,x0=d0&&(d0.mn||d0.gust||d0.mx),dn=this.dl(x0),td=dn==='今日',mon=x0?x0.mon:J(this.data.t).getUTCMonth()+1;
      if(D('mx')){put(`${dn}の最高気温が0℃未満`,N(s=>s.d&&s.d.mx&&s.d.mx.v<0&&!(td&&val(s,'temp')>=0)),D('mx'));put(`${dn}の最高気温が30℃以上`,hv('mx',v=>v>=30),D('mx'));}
      if(D('mn'))put(`${dn}−20℃以下になった`,N(s=>s.d&&s.d.mn&&(s.d.mn.v<=-20||(td&&(val(s,'temp')??0)<=-20))),D('mn'));
      put('24時間の降雪が20cm以上',N(s=>val(s,'snow24h')>=20),N(s=>val(s,'snow24h')!=null&&val(s,'snow')!=null));
      put(`${dn}の最大瞬間が20m/s以上`,hv('gust',v=>v>=20),D('gust'),true);
      const nr=N(s=>s.d&&(this.rec(s.d.gust)||this.rec(s.d.mxw)||this.rec(s.d.mx)||this.rec(s.d.mn,true)||this.rec(s.d.sc)));
      put(`${mon}月の1位の記録を更新`,nr,D('gust')||D('mn'));
      $('#scAll').innerHTML=F.join('');
      /* 記録を更新した地点の名前と値 */
      const rc=[];for(const s of l)for(const [k,n,u,f] of [['mn','最低気温','℃',f1],['mx','最高気温','℃',f1],['mxw','最大風速','m/s',f1],['gust','最大瞬間風速','m/s',f1],['sc','積雪の深さ','cm',r0]]){const x=s.d&&s.d[k],r=this.rec(x,k==='mn');if(r)rc.push(`<li><b>${esc(s.n)}</b> ${n} ${f(x.v)}${u} ${r}</li>`);}
      const re=$('#scRec');re.hidden=!rc.length;re.innerHTML=rc.slice(0,12).join('')+(rc.length>12?`<li>ほか${rc.length-12}件</li>`:'');
    },
    panel(){
      $('#scPanel').innerHTML=`
<div class="scrow">
  <div class="scgrp"><h3>地図の値${window.NatureQ('数字や点を押すと、その地点の観測値の一覧が出ます。重なる所は点で、地図を拡大すると数字になります。')}</h3><div class="scseg" id="scEl">${Object.entries(EL).map(([k,E])=>`<button type="button" data-k="${k}" aria-pressed="${k===this.el}">${E.t.replace('風速（10分平均）','いまの風速')}</button>`).join('')}</div></div>
  <div class="scgrp"><h3>重ねる</h3><label class="scchk"><input type="checkbox" id="scCams"${this.cams?' checked':''}> カメラ</label></div>
</div>
<h3 class="sch3">今日の北海道一番${window.NatureQ('アメダスの最新値です。地点の名前を押すと、風向・記録した時刻・平年との差・過去の記録などが開きます。札幌はいつも表示します。「今日の」値は約1時間ごとに更新される途中の値で、0時からの最大・最低です。')}</h3>
<div class="scfacts scall" id="scAll"></div>
<ul class="screcs" id="scRec" hidden></ul>
<div class="scranks" id="scRank"><p class="wait">読み込み中…</p></div>
<p class="note scsrc">出典：<a href="https://www.jma.go.jp/bosai/amedas/" target="_blank" rel="noopener">気象庁アメダス</a>、<a href="https://www.data.jma.go.jp/stats/data/mdrr/index.html" target="_blank" rel="noopener">気象庁「最新の気象データ」</a>（加工）</p>`;
      $('#scEl').onclick=e=>{const b=e.target.closest('[data-k]');if(!b)return;this.el=b.dataset.k;$('#scEl').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(this.data)this.draw();};
      $('#scCams').onchange=e=>{this.cams=e.target.checked;this.drawCams();};
      $('#scRank').onclick=e=>{if(!this.data)return;const cd=e.target.closest('.scrk'),i=cd&&+cd.dataset.i;
        const m=e.target.closest('[data-map]');
        if(m){const s=this.data.list.find(x=>x.id===m.dataset.map);if(!s)return;$('#scMapW').scrollIntoView({behavior:'smooth',block:'start'});
          map.flyTo([s.lat,s.lon],9,{duration:1});map.once('moveend',()=>L.popup({maxWidth:260,autoPanPaddingTopLeft:[10,64]}).setLatLng([s.lat,s.lon]).setContent(this.pop(s)).openOn(map));return;}
        const b=e.target.closest('[data-id]'),q=e.target.closest('[data-more]');if(!b&&!q)return;
        const old=this.sel;
        if(b){const k=i+':'+b.dataset.id;this.sel=old===k?null:k;}else this.more[i]=+q.dataset.more;
        cd.innerHTML=this.card(i);
        if(b&&old&&!old.startsWith(i+':')){const p=$('#scRank').querySelector(`[data-i="${old.split(':')[0]}"]`);if(p)p.innerHTML=this.card(+p.dataset.i);}
        const f=b?cd.querySelector(`[data-id="${b.dataset.id}"]`):cd.querySelector('[data-more]');if(f)f.focus({preventScroll:true});
        if(q&&+q.dataset.more===5)cd.scrollIntoView({block:'nearest'});};
    }
  };

  /* =====================================================================
     時間ごと：地点・地域を押すと、地図の下に前後の時間の詳しい値を出す（ページは移らない）
     ===================================================================== */
  const {icon,wxKey}=window.NatureSkiWx;
  const HR={sel:null,seq:0,
    close(){this.sel=null;this.seq++;const b=$('#scHour');b.hidden=true;b.innerHTML='';},
    frame(title,sub,body){
      return `<div class="schr-h"><h3>${esc(title)}<small>${sub}</small></h3><button type="button" class="schr-x" data-x aria-label="閉じる">×</button></div>${body}`;},
    show(scroll){
      const b=$('#scHour');b.hidden=false;
      const w=b.querySelector('.schr-s');
      if(w){const n=w.querySelector('thead th.now'),f=w.querySelector('tbody th');if(n)w.scrollLeft=Math.max(0,n.offsetLeft-(f?f.offsetWidth:80)-n.offsetWidth*2);}
      if(scroll){if(full)setFull(false);setTimeout(()=>b.scrollIntoView({behavior:'smooth',block:'nearest'}),80);}
    },
    /* cols: [{d:日付, h:見出し, c:クラス}]。rows: [[見出し, 値の配列]] */
    table(cols,rows){
      let day='',head='';const span=[];
      for(const c of cols){if(c.d!==day){day=c.d;span.push([c.d,1]);}else span[span.length-1][1]++;}
      head=`<tr class="d"><th rowspan="2"></th>${span.map(([d,n])=>`<th colspan="${n}"><span>${d}</span></th>`).join('')}</tr><tr>${cols.map(c=>`<th class="${c.c}">${c.h}</th>`).join('')}</tr>`;
      return `<div class="schr-s" tabindex="0" aria-label="時間ごとの表。左右に動かせます"><table><thead>${head}</thead><tbody>${rows.map(([t,v,k])=>`<tr class="${k||''}"><th scope="row">${t}</th>${v.map((x,i)=>`<td class="${cols[i].c}">${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;},
    arrow(deg,v){return deg==null||v<.5?'':`<i class="scarr" style="transform:rotate(${deg+180}deg)">↑</i>`;},
    dname(deg){return deg==null?'':DIR[Math.round(deg/22.5)%16||16];},
    /* ---------- 地上：観測（過去24時間）と予報（これから48時間） ---------- */
    async ground(id,scroll){
      const s=GRD.data&&GRD.data.list.find(x=>x.id===id);if(!s)return;
      const me=++this.seq;this.sel={k:'g',id};
      const box=$('#scHour'),sub='前後の時間';
      box.innerHTML=this.frame(s.n,`標高${s.alt}m・${sub}`,'<p class="wait">読み込み中…</p>');this.show(scroll);
      const now=GRD.data.t.getTime();
      const [obs,fc]=await Promise.all([this.obs(id,now).catch(()=>null),Api.get(Q.spot({lat:s.lat,lon:s.lon,elev:s.alt})).catch(e=>({err:Api.msg(e)}))]);
      if(me!==this.seq)return;
      const cols=[],get=[],last=Math.floor(now/36e5)*36e5;
      if(obs)for(let t=last-23*36e5;t<=last;t+=36e5){const o=obs.get(t);if(o&&t<now)get.push({t,o});}
      if(obs){const o=obs.get(now);if(o)get.push({t:now,o,now:true});}
      const H=fc&&fc.list&&fc.list[0]&&fc.list[0].hourly;
      if(H)H.time.forEach((tm,i)=>{const t=Date.parse(tm+':00+09:00');if(t>now&&t<=now+48*36e5)get.push({t,i});});
      for(const g of get){const d=new Date(g.t);cols.push({d:md(d),h:g.now?`いま<small>${hm(d)}</small>`:`${J(d).getUTCHours()}時`,c:g.now?'now':g.o?'obs':'fc'});}
      if(!cols.length){box.innerHTML=this.frame(s.n,`標高${s.alt}m`,`<p class="err">時間ごとの値を読み込めませんでした。${fc&&fc.err?esc(fc.err)+'。':''}</p>`);return;}
      const V=(o,k)=>val({v:o},k),F=(k,i)=>H[k]?H[k][i]:null,N=(v,f)=>v==null?'—':f(v);
      const temp=get.map(g=>N(g.o?V(g.o,'temp'):F('temperature_2m',g.i),v=>`<b>${f1(v)}</b>`));
      const wind=get.map(g=>{
        if(g.o){const v=V(g.o,'wind'),d=g.o.windDirection&&g.o.windDirection[0];return N(v,x=>`${d?this.arrow(d*22.5,x):''}<b>${f1(x)}</b><small>${d!=null?DIR[d]||'':''}</small>`);}
        const v=F('wind_speed_10m',g.i),d=F('wind_direction_10m',g.i);return N(v,x=>`${this.arrow(d,x)}<b>${f1(x)}</b><small>${x<.5?'静穏':this.dname(d)}</small>`);});
      const gust=get.map(g=>g.o?'<span class="no">—</span>':N(F('wind_gusts_10m',g.i),f1));
      const rain=get.map(g=>N(g.o?V(g.o,'precipitation1h'):F('precipitation',g.i),v=>v?`<b>${f1(v)}</b>`:'0'));
      const snow=get.map(g=>N(g.o?V(g.o,'snow1h'):F('snowfall',g.i),v=>v?`<b>${Number.isInteger(v)?v:f1(v)}</b>`:'0'));
      const sky=get.map(g=>{if(g.o)return '<span class="no">—</span>';const c=F('weather_code',g.i);if(c==null)return '—';
        const P=F('precipitation',g.i)||0,sn=F('snowfall',g.i)||0,cold=F('temperature_2m',g.i)<=.5;   /* 氷点下の降水は雪の記号にする */
        return icon(wxKey(c,cold&&P>=.1?Math.max(sn,.1):sn,cold?0:Math.max(0,P-sn/.7)));});
      const rows=[['区分',get.map(g=>g.o?'観測':'予報'),'kind'],['天気',sky],['気温<small>℃</small>',temp],['風<small>m/s</small>',wind],['突風<small>m/s</small>',gust],['降水<small>mm</small>',rain],['降雪<small>cm</small>',snow]];
      if(get.some(g=>g.o&&V(g.o,'snow')!=null))rows.push(['積雪<small>cm</small>',get.map(g=>g.o?N(V(g.o,'snow'),r0):'<span class="no">—</span>')]);
      const why=!obs?'<p class="err">観測の記録を読み込めなかったため、予報だけを出しています。</p>':!H?`<p class="err">予報を読み込めなかったため、観測だけを出しています。${fc&&fc.err?esc(fc.err)+'。':''}</p>`:'';
      box.innerHTML=this.frame(s.n,`標高${s.alt}m・${sub}`,`${why}${fc&&fc.list?Api.note(fc):''}${this.table(cols,rows)}<p class="note">観測は気象庁アメダス、予報はOpen-Meteo（この地点の標高）。突風・天気は予報だけ、積雪は観測だけです。</p>`);
      this.show(scroll);
    },
    /* アメダス1地点の記録（3時間ごとのファイル）。10分ごとの値を、時刻（ミリ秒）で引けるようにする */
    async obs(id,now){
      const files=[];
      for(let t=Math.floor((now-23*36e5)/(3*36e5))*3*36e5;t<=now;t+=3*36e5){
        const j=J(new Date(t));files.push(`${j.getUTCFullYear()}${pad(j.getUTCMonth()+1)}${pad(j.getUTCDate())}_${pad(j.getUTCHours())}`);}
      const all=await Promise.all(files.map((f,i)=>once('pt'+id+f,i<files.length-1?36e5:5*60e3,()=>getJSON(`${JMA}amedas/data/point/${id}/${f}.json`)).catch(()=>null)));
      const m=new Map();
      for(const o of all)if(o)for(const k in o)m.set(tUTC(k).getTime()-9*36e5,o[k]);
      if(!m.size)throw new Error('amedas');
      return m;
    },
    /* ---------- 星空：その地域の、夜の時間ごとの雲と星の見え方 ---------- */
    async star(i,scroll){
      const me=++this.seq;this.sel={k:'s',i};
      const a=SAREA[i],box=$('#scHour'),n=SKY.nsel,nl=['今晩','明日の夜','明後日の夜'][n];
      if(!box.querySelector('.schr-s'))box.innerHTML=this.frame(a[0],'時間ごと','<p class="wait">読み込み中…</p>');
      this.show(scroll);
      let v;try{v=await starData();}catch(e){if(me===this.seq)box.innerHTML=this.frame(a[0],'時間ごと',`<p class="err">雲の予報を取得できませんでした。${esc(Api.msg(e))}。</p>`);return;}
      const first=SAREA.slice(0,i).reduce((s,x)=>s+x.length-3,0),pts=v.pts.slice(first,first+a.length-3);
      const fc=await Api.get(Q.spot({lat:a[3][0],lon:a[3][1]})).catch(()=>null);
      if(me!==this.seq)return;
      const H=fc&&fc.list&&fc.list[0]&&fc.list[0].hourly,night=starNight(n),base=Date.parse(night+'T00:00:00+09:00'),A=window.Astronomy,nowH=Math.floor(Date.now()/36e5)*36e5;
      const hours=[];for(let h=16;h<=32;h++)hours.push(h);
      const T=hours.map(h=>new Date(base+h*36e5)),key=d=>ymd(d)+'T'+pad(J(d).getUTCHours())+':00';
      const cols=T.map(d=>({d:md(d),h:d.getTime()===nowH?'いま':`${J(d).getUTCHours()}時`,c:d.getTime()===nowH?'now':d.getTime()<nowH?'obs':'fc'}));
      const ob=A&&new A.Observer(a[1],a[2],0),alt=(b,d)=>{const e=A.Equator(A.Body[b],d,ob,true,true);return A.Horizon(d,ob,e.ra,e.dec,'normal').altitude;};
      const pct=hours.map(h=>{const p=starPct(v,String(h),n).res[i].p;return p==null?'－':`<span class="schr-p" style="--c:${pctColor(p)}">${p}%</span>`;});
      const cloud=k=>T.map(d=>{const tm=key(d);let s=0,c=0;for(const p of pts){if(!p)continue;const x=p.h.time.indexOf(tm);if(x<0)continue;
        for(const m of SMODELS){const y=(p.h[k+'_'+m]||[])[x];if(y!=null){s+=y;c++;}}}return c?Math.round(s/c)+'%':'－';});
      const at=(k,d)=>{if(!H)return null;const x=H.time.indexOf(key(d));return x<0||!H[k]?null:H[k][x];};
      const rows=[];
      if(A)rows.push(['空',T.map(d=>{const s=alt('Sun',d);return s>-6?'明るい':s>-18?'薄明':'<b>暗い</b>';})]);
      rows.push(['星が見える',pct],['低い雲',cloud('cloud_cover_low')],['中くらいの雲',cloud('cloud_cover_mid')],['高い雲',cloud('cloud_cover_high')]);
      if(A)rows.push(['月の高さ',T.map(d=>{const m=alt('Moon',d);return m>0?Math.round(m)+'°':'<span class="no">下</span>';})]);
      if(H)rows.push(['気温<small>℃</small>',T.map(d=>{const t=at('temperature_2m',d);return t==null?'—':f1(t);})],
        ['風<small>m/s</small>',T.map(d=>{const w=at('wind_speed_10m',d),g=at('wind_direction_10m',d);return w==null?'—':`${this.arrow(g,w)}<b>${f1(w)}</b>`;})]);
      box.innerHTML=this.frame(a[0],`${nl}の時間ごと`,`<div class="scseg schr-n">${['今晩','明日','明後日'].map((l,k)=>`<button type="button" data-sn="${k}" aria-pressed="${k===n}">${l}</button>`).join('')}</div>${Api.note(v)}${this.table(cols,rows)}<p class="note">雲は気象庁・欧州・米国の3モデルの予報の平均（地域内の地点）。気温と風は地域内の1地点の予報です。過ぎた時間も予報の値です。</p>`);
      this.show(scroll);
    }
  };

  /* =====================================================================
     大地：火山と地震
     ===================================================================== */
  const inHKsea=(la,lo)=>la>=40.8&&la<=46.6&&lo>=138.8&&lo<=149.8;
  const parseCod=c=>{const m=/^([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)([+-]\d+)?/.exec(c||'');return m?{lat:+m[1],lon:+m[2],dep:m[3]!=null?Math.abs(+m[3])/1000:null}:null;};
  const SHINDO={'1':'#d6e9f8','2':'#9fd0f2','3':'#5fb6f0','4':'#ffe082','5-':'#ffb04c','5+':'#f58b3a','6-':'#e5402a','6+':'#c62828','7':'#7b1fa2'};
  const shindoTx=s=>s?('震度'+s.replace('-','弱').replace('+','強')):'震度なし';
  async function quakes(){
    return once('quake',5*60e3,async()=>{
      const a=await getJSON(JMA+'quake/data/list.json');
      const seen=new Set(),out=[];
      for(const e of a){if(seen.has(e.eid))continue;const c=parseCod(e.cod);if(!c||e.mag==null||e.mag===''||isNaN(+e.mag))continue;seen.add(e.eid);
        if(!inHKsea(c.lat,c.lon))continue;out.push({t:new Date(e.at),place:e.anm,mag:+e.mag,maxi:e.maxi||'',...c,json:e.json});}
      return out;
    });
  }
  async function volcanoes(){
    return once('volc',10*60e3,async()=>{
      const [list,warn]=await Promise.all([once('vlist',864e5,()=>getJSON(JMA+'volcano/const/volcano_list.json')),getJSON(JMA+'volcano/data/warning.json')]);
      const lv={};
      for(const w of warn)for(const vi of w.volcanoInfos||[])if(/対象火山/.test(vi.type))for(const it of vi.items||[])for(const ar of it.areas||[])lv[ar.code]={name:it.name,code:+it.code,t:w.reportDatetime};
      return list.filter(v=>v.code[0]==='1'&&+v.latlon[0]>41.3&&+v.latlon[1]<146).map(v=>({code:v.code,n:v.name_jp,lat:+v.latlon[0],lon:+v.latlon[1],w:lv[v.code]||null}));
    });
  }
  const vLv=w=>w&&w.code>=11&&w.code<=15?w.code-10:null;
  const ERT={days:30,lay:null,
    async on(){
      if(map.getZoom()<5.5||map.getZoom()>9)map.fitBounds([[40.8,139],[46.2,148.5]]);
      this.panel();msg('火山と地震の情報を読み込んでいます…');
      let q=null,v=null;
      [q,v]=await Promise.all([quakes().catch(()=>null),volcanoes().catch(()=>null)]);
      if(cur!==this)return;
      if(!q&&!v){msg('火山と地震の情報を読み込めませんでした。',true);return;}
      msg(!q?'地震の情報を読み込めませんでした。':!v?'火山の情報を読み込めませんでした。':'',!q||!v);
      this.q=q||[];this.v=v||[];this.draw();this.list();
    },
    off(){if(this.lay){map.removeLayer(this.lay);this.lay=null;}},
    draw(){
      if(this.lay)map.removeLayer(this.lay);
      this.lay=L.layerGroup().addTo(map);
      const since=Date.now()-this.days*864e5;
      for(const e of this.q.filter(x=>x.t.getTime()>=since).slice().reverse()){
        const age=(Date.now()-e.t.getTime())/864e5;
        L.circleMarker([e.lat,e.lon],{radius:Math.max(3,e.mag*3),weight:1,color:'#333',fillColor:SHINDO[e.maxi]||'#bbb',fillOpacity:age<1?.95:age<7?.75:.45})
          .bindPopup(`<div class="scpp"><b>${esc(e.place)}</b><br>${md(e.t)} ${hm(e.t)}<br>マグニチュード ${e.mag.toFixed(1)}・深さ ${e.dep==null?'不明':e.dep<1?'ごく浅い':'約'+Math.round(e.dep)+'km'}<br>最大 ${shindoTx(e.maxi)}</div>`).addTo(this.lay);
      }
      for(const v of this.v){const l=vLv(v.w),c=l==null?(v.w?'w':'n'):'l'+l;
        L.marker([v.lat,v.lon],{icon:L.divIcon({className:'',html:`<span class="scvol ${c}">▲</span>`,iconSize:[22,22],iconAnchor:[11,14]}),title:v.n,zIndexOffset:8000})
          .bindPopup(`<div class="scpp"><b>${esc(v.n)}</b><br>${v.w?`<b>${esc(v.w.name)}</b><br><span class="muted">${esc(v.w.t.slice(0,10))} 発表</span>`:'噴火警報は出ていません（噴火予報）'}<br><a href="https://www.jma.go.jp/bosai/map.html#contents=volcano" target="_blank" rel="noopener">気象庁の火山の情報</a></div>`).addTo(this.lay);}
      $('#scLeg').innerHTML=`<span class="scvl"><span class="scvol l2">▲</span>レベル2</span><span class="scvl"><span class="scvol l3">▲</span>レベル3以上</span><span class="scvl"><span class="scvol n">▲</span>警報なし</span>　<span class="scramp">震度${['1','2','3','4','5-','6-'].map(s=>`<span><i style="background:${SHINDO[s]}"></i>${s.replace('-','弱')}</span>`).join('')}</span>`;
    },
    list(){
      const since=Date.now()-this.days*864e5,q=this.q.filter(x=>x.t.getTime()>=since);
      const w=this.v.filter(v=>v.w);
      const d1=q.filter(x=>Date.now()-x.t.getTime()<864e5).length,big=q.filter(x=>/^[3-7]/.test(x.maxi)).length;
      $('#scEList').innerHTML=`
<div class="scfacts"><div><small>警報が出ている火山</small><b>${w.length}</b></div><div><small>地震（${this.days}日）</small><b>${q.length}</b></div><div><small>そのうち24時間</small><b>${d1}</b></div><div><small>震度3以上</small><b>${big}</b></div></div>
${w.length?`<h4>噴火警報</h4><ul class="sclist">${w.map(v=>`<li><button type="button" data-ll="${v.lat},${v.lon}">${esc(v.n)}</button> <span class="scvol ${vLv(v.w)!=null?'l'+vLv(v.w):'w'}">▲</span> ${esc(v.w.name)} <span class="muted">${esc(v.w.t.slice(0,10))}発表</span></li>`).join('')}</ul>`:'<p>北海道の火山に、いま噴火警報は出ていません。</p>'}
<h4>最近の地震</h4>
${q.length?`<ul class="sclist">${q.slice(0,25).map((e,i)=>`<li${i>6?' class="scold"':''}><button type="button" data-ll="${e.lat},${e.lon}">${md(e.t)} ${hm(e.t)}　${esc(e.place)}</button> M${e.mag.toFixed(1)}・<span class="scsd" style="background:${SHINDO[e.maxi]||'#ccc'}">${e.maxi?esc(e.maxi.replace('-','弱').replace('+','強')):'－'}</span></li>`).join('')}</ul>${q.length>7?'<button type="button" class="tlink" data-old>もっと見る</button>':''}`:'<p class="muted">この期間に表示できる地震はありません。</p>'}`;
    },
    panel(){
      $('#scPanel').innerHTML=`
<div class="scrow"><div class="scgrp"><h3>地震の期間${window.NatureQ('地図の丸の色は最大震度、大きさはマグニチュード、薄い丸は古い地震です。北海道とその周りだけを表示しています。気象庁の一覧は最近の数百件だけなので、古い期間はすべては入っていません。')}</h3><div class="scseg" id="scQD">${[1,7,30].map(n=>`<button type="button" data-d="${n}" aria-pressed="${n===this.days}">${n===1?'24時間':n+'日'}</button>`).join('')}</div></div></div>
<div id="scEList"><p class="wait">読み込み中…</p></div>`;
      $('#scQD').onclick=e=>{const b=e.target.closest('[data-d]');if(!b)return;this.days=+b.dataset.d;$('#scQD').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(this.q){this.draw();this.list();}};
      $('#scEList').onclick=e=>{const b=e.target.closest('[data-ll]');if(!b)return;const [a,o]=b.dataset.ll.split(',').map(Number);map.flyTo([a,o],9,{duration:1});};
    }
  };

  /* =====================================================================
     星空：星図・ISS・オーロラ・流星群
     ===================================================================== */
  /* 明るい星（J2000の赤経[時]・赤緯[度]・等級） */
  const STARS={Sirius:[6.752,-16.716,-1.46,'シリウス'],Arcturus:[14.261,19.182,-.05,'アークトゥルス'],Vega:[18.616,38.784,.03,'ベガ'],Capella:[5.278,45.998,.08,'カペラ'],
    Rigel:[5.242,-8.202,.13,'リゲル'],Procyon:[7.655,5.225,.34,'プロキオン'],Betelgeuse:[5.919,7.407,.5,'ベテルギウス'],Altair:[19.846,8.868,.77,'アルタイル'],
    Aldebaran:[4.599,16.509,.85,'アルデバラン'],Antares:[16.49,-26.432,1.09,'アンタレス'],Spica:[13.42,-11.161,.97,'スピカ'],Pollux:[7.755,28.026,1.14,'ポルックス'],
    Fomalhaut:[22.961,-29.622,1.16,'フォーマルハウト'],Deneb:[20.69,45.28,1.25,'デネブ'],Regulus:[10.139,11.967,1.35,'レグルス'],Castor:[7.577,31.888,1.58,'カストル'],
    Bellatrix:[5.419,6.35,1.64],Alnilam:[5.604,-1.202,1.69],Alnitak:[5.679,-1.943,1.74],Mintaka:[5.533,-.299,2.23],Saiph:[5.796,-9.67,2.06],Polaris:[2.53,89.264,1.98,'北極星'],
    Dubhe:[11.062,61.751,1.79],Merak:[11.031,56.382,2.37],Phecda:[11.897,53.695,2.44],Megrez:[12.257,57.033,3.31],Alioth:[12.9,55.96,1.77],Mizar:[13.399,54.925,2.27],Alkaid:[13.792,49.313,1.86],
    Caph:[.153,59.15,2.27],Schedar:[.675,56.537,2.24],GamCas:[.945,60.717,2.47],Ruchbah:[1.43,60.235,2.68],Segin:[1.907,63.67,3.37],
    Shaula:[17.56,-37.104,1.62],Dschubba:[16.006,-22.622,2.29],Acrab:[16.091,-19.806,2.62],Sargas:[17.622,-42.998,1.86],
    Denebola:[11.818,14.572,2.14],Algieba:[10.333,19.842,2.08],Zosma:[11.235,20.524,2.56],Alcyone:[3.791,24.105,2.87,'すばる'],Elnath:[5.438,28.608,1.65]};
  /* 星座線。s＝星（STARSの名前、または [赤経(時),赤緯(度),等級]）、l＝結ぶ順番（番号の列） */
  const CONS=[
    ['オリオン',['Betelgeuse','Bellatrix','Mintaka','Alnilam','Alnitak','Saiph','Rigel',[5.585,9.93,3.4]],[[0,7,1,2,3,4,5,6,2],[0,4]]],
    ['おおいぬ',['Sirius',[6.378,-17.96,2],[7.14,-26.39,1.8],[6.977,-28.97,1.5],[7.402,-29.30,2.4]],[[1,0,2,3],[2,4]]],
    ['こいぬ',['Procyon',[7.453,8.29,2.9]],[[0,1]]],
    ['ふたご',['Castor','Pollux',[7.335,21.98,3.5],[7.068,20.57,4],[6.629,16.40,1.9],[6.732,25.13,3],[6.383,22.51,2.9]],[[0,5,6],[1,2,3,4],[0,1]]],
    ['おうし',['Aldebaran','Elnath',[4.478,19.18,3.5],[4.330,15.63,3.7],[4.382,17.54,3.8],[5.627,21.14,3],[4.011,12.49,3.5]],[[1,2,4,3,0,5],[3,6]]],
    ['ぎょしゃ',['Capella',[5.992,44.95,1.9],[5.995,37.21,2.7],'Elnath',[4.950,33.17,2.7]],[[0,1,2,3,4,0]]],
    ['ペルセウス',[[3.405,49.86,1.8],[3.136,40.96,2.1],[3.080,53.51,2.9],[3.715,47.79,3],[3.964,40.01,2.9],[3.902,31.88,2.9],[2.845,55.90,3.8]],[[6,2,0,3,4,5],[0,1]]],
    ['カシオペヤ',['Caph','Schedar','GamCas','Ruchbah','Segin'],[[0,1,2,3,4]]],
    ['ケフェウス',[[21.310,62.59,2.5],[21.478,70.56,3.2],[23.656,77.63,3.2],[22.828,66.20,3.5],[22.181,58.20,3.4]],[[0,1,2,3,4,0],[1,3]]],
    ['こぐま',['Polaris',[17.537,86.59,4.4],[16.766,82.04,4.2],[15.734,77.79,4.3],[14.845,74.16,2.1],[15.345,71.83,3],[16.292,75.76,5]],[[0,1,2,3,4,5,6,3]]],
    ['北斗七星',['Dubhe','Merak','Phecda','Megrez','Alioth','Mizar','Alkaid'],[[0,1,2,3,0],[3,4,5,6]]],
    ['りゅう',[[17.943,51.49,2.2],[17.507,52.30,2.8],[17.536,55.18,4.9],[17.892,56.87,3.7],[19.209,67.66,3.1],[18.351,72.73,3.6],[17.146,65.71,3.2],[16.400,61.51,2.7],[15.415,58.97,3.3],[14.073,64.38,3.7],[11.523,69.33,3.8]],[[0,1,2,3,0],[3,4,5,6,7,8,9,10]]],
    ['ペガスス',[[23.063,28.08,2.4],[23.079,15.21,2.5],[.220,15.18,2.8],[.140,29.09,2.1],[22.691,10.83,3.4],[21.736,9.88,2.4]],[[0,1,2,3,0],[1,4,5]]],
    ['アンドロメダ',[[.140,29.09,2.1],[.655,30.86,3.3],[1.162,35.62,2.1],[2.065,42.33,2.2]],[[0,1,2,3]]],
    ['はくちょう',['Deneb',[20.371,40.26,2.2],[19.512,27.96,3.1],[19.749,45.13,2.9],[20.770,33.97,2.5]],[[0,1,2],[3,1,4]]],
    ['こと',['Vega',[18.746,37.61,4.3],[18.835,33.36,3.5],[18.982,32.69,3.2],[18.908,36.90,4.3]],[[0,1,2,3,4,1]]],
    ['わし',['Altair',[19.771,10.61,2.7],[19.922,6.41,3.7],[19.425,3.11,3.4],[19.090,13.86,3],[20.188,-.82,3.2],[19.104,-4.88,3.4]],[[1,0,2,5],[4,3,0],[3,6]]],
    ['ヘルクレス',[[16.503,21.49,2.8],[16.688,31.60,2.8],[16.715,38.92,3.5],[17.251,36.81,3.2],[17.005,30.93,3.9],[17.250,24.84,3.1],[17.244,14.39,3.3]],[[0,1,2,3,4,1],[4,5,6]]],
    ['かんむり',[[15.464,29.11,3.7],[15.548,31.36,3.7],[15.578,26.71,2.2],[15.713,26.30,3.8],[15.960,26.88,4.1]],[[1,0,2,3,4]]],
    ['うしかい',['Arcturus',[14.750,27.07,2.4],[15.258,33.31,3.5],[15.032,40.39,3.5],[14.535,38.31,3],[14.530,30.37,3.6],[13.911,18.40,2.7]],[[6,0,1,2,3,4,5,0]]],
    ['おとめ',['Spica',[12.694,-1.45,2.7],[13.036,10.96,2.8],[12.927,3.40,3.4],[11.845,1.76,3.6],[13.578,-.60,3.4]],[[2,3,1,4],[1,0,5,3]]],
    ['しし',['Regulus',[10.122,16.76,3.5],'Algieba',[10.278,23.42,3.4],[9.879,26.01,3.9],[9.764,23.77,3],'Zosma','Denebola',[11.237,15.43,3.3]],[[0,1,2,3,4,5],[2,6,7,8,0]]],
    ['かに',[[8.975,11.86,4.3],[8.745,18.15,3.9],[8.722,21.47,4.7],[8.778,28.76,4],[8.275,9.19,3.5]],[[0,1,2,3],[1,4]]],
    ['おひつじ',[[2.120,23.46,2],[1.911,20.81,2.6],[1.892,19.29,3.9],[2.833,27.26,3.6]],[[3,0,1,2]]],
    ['うお',[[1.525,15.35,3.6],[2.034,2.76,3.8],[1.690,5.49,4.4],[1.049,7.89,4.3],[23.989,6.86,4],[23.666,5.63,4.1],[23.286,3.28,3.7]],[[0,1,2,3,4,5,6]]],
    ['みずがめ',[[20.795,-9.50,3.8],[21.526,-5.57,2.9],[22.096,-.32,2.9],[22.361,-1.39,3.8],[22.877,-7.58,3.7],[22.911,-15.82,3.3]],[[0,1,2,3,4,5]]],
    ['やぎ',[[20.301,-12.54,3.6],[20.350,-14.78,3.1],[20.864,-26.92,4.1],[21.444,-22.41,3.7],[21.784,-16.13,2.9],[21.099,-17.23,4.1]],[[0,1,2,3,4,5,0]]],
    ['いて',[[18.097,-30.42,3],[18.403,-34.38,1.8],[18.350,-29.83,2.7],[18.466,-25.42,2.8],[18.761,-26.99,3.2],[18.921,-26.30,2],[19.044,-29.88,2.6],[19.115,-27.67,3.3]],[[0,1,2,0],[2,3,4,2],[4,5,7,6,4]]],
    ['さそり',['Acrab','Dschubba','Antares',[16.836,-34.29,2.3],'Sargas','Shaula'],[[0,1,2,3,4,5]]],
    ['てんびん',[[14.848,-16.04,2.8],[15.283,-9.38,2.6],[15.592,-14.79,3.9],[15.068,-25.28,3.3]],[[3,0,1,2]]],
    ['くじら',[[3.038,4.09,2.5],[2.722,3.24,3.5],[2.322,-2.98,3],[1.857,-10.34,3.7],[1.143,-10.18,3.5],[.726,-17.99,2]],[[0,1,2,3,4,5]]],
  ];
  /* 星雲・星団・銀河（暗い場所なら肉眼や双眼鏡で見えるもの） */
  const DEEP=[['すばる',3.791,24.11],['オリオン大星雲',5.588,-5.39],['アンドロメダ銀河',.712,41.27],['二重星団',2.33,57.14],['プレセペ星団',8.667,19.67],['ヘルクレス球状星団',16.695,36.46]];
  /* 流星群の放射点（流れ星が飛び出して見える点）。[月,日,赤経,赤緯,名前] */
  const RADIANT=[[1,4,15.33,49,'しぶんぎ群'],[4,22,18.07,34,'こと群'],[5,6,22.5,-1,'みずがめη群'],[8,13,3.2,58,'ペルセウス群'],[10,21,6.35,16,'オリオン群'],[11,18,10.15,22,'しし群'],[12,14,7.48,33,'ふたご群']];
  /* 星図に重ねるもの（端末に覚える） */
  const LAYERS=[['line','星座線'],['name','星座の名前'],['milky','天の川'],['ecl','黄道'],['equ','天の赤道'],['deep','星雲・星団']];
  const DOME=Object.assign({line:true,name:true,milky:true,ecl:true,equ:false,deep:true},LS.get('nature.scope.dome')||{});
  const RAD=Math.PI/180;
  /* 銀河座標→赤経・赤緯（天の川の線を作る） */
  function gal(l,b){const dg=27.12825*RAD,x=(122.93192-l)*RAD,bb=b*RAD;
    const dec=Math.asin(Math.sin(bb)*Math.sin(dg)+Math.cos(bb)*Math.cos(dg)*Math.cos(x));
    const ra=192.85948*RAD+Math.atan2(Math.cos(bb)*Math.sin(x),Math.cos(dg)*Math.sin(bb)-Math.sin(dg)*Math.cos(bb)*Math.cos(x));
    return [(((ra/RAD)%360+360)%360)/15,dec/RAD];}
  /* 黄道（太陽の通り道）の上の点 */
  function ecl(lam){const e=23.4393*RAD,a=lam*RAD;return [(((Math.atan2(Math.cos(e)*Math.sin(a),Math.cos(a))/RAD)+360)%360)/15,Math.asin(Math.sin(e)*Math.sin(a))/RAD];}
  const TRI=[['冬の大三角',['Betelgeuse','Sirius','Procyon']],['夏の大三角',['Vega','Deneb','Altair']]];
  const PLANETS=[['Mercury','水星','#d9c7b0'],['Venus','金星','#fff4c2'],['Mars','火星','#ff8a5c'],['Jupiter','木星','#ffe0a8'],['Saturn','土星','#eedb98']];
  const PLACES=[['home','出発地（Mt.DATA）'],['sapporo','札幌',43.06,141.35],['asahikawa','旭川',43.77,142.37],['obihiro','帯広',42.92,143.2],['kushiro','釧路',42.98,144.38],['hakodate','函館',41.77,140.73],['wakkanai','稚内',45.42,141.67],['rikubetsu','陸別（星の町）',43.47,143.74]];
  const METEORS=[['しぶんぎ座流星群',1,4,'1時間に20個ほど（条件がよいと多い）'],['こと座流星群',4,22,'1時間に5〜10個'],['みずがめ座η流星群',5,6,'1時間に5個ほど（北海道では少なめ）'],['ペルセウス座流星群',8,13,'1時間に30〜50個。夏の大流星群'],['オリオン座流星群',10,21,'1時間に5〜10個'],['しし座流星群',11,18,'1時間に5個ほど'],['ふたご座流星群',12,14,'1時間に40〜50個。冬の大流星群']];
  /* 軌道のデータは12時間ごと。同時に頼まれても1回だけ取り、断られたら10分は頼み直さない（提供元が、短い間の取り直しを断るため） */
  let tleP=null,tleNg=0;
  function tle(){
    const c=LS.get('nature.scope.tle',12*36e5);if(c)return Promise.resolve(c);
    if(tleP)return tleP;
    if(Date.now()-tleNg<6e5)return Promise.reject(new Error('TLE'));
    return tleP=(async()=>{
      const t=await getText('https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE');
      const l=t.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),l1=l.find(s=>s.startsWith('1 ')),l2=l.find(s=>s.startsWith('2 '));
      if(!l1||!l2)throw new Error('TLE');const v={l1,l2};LS.set('nature.scope.tle',v);return v;
    })().catch(e=>{tleNg=Date.now();throw e;}).finally(()=>{tleP=null;});
  }
  /* ISSの通過を探す（これから72時間、20秒ごと） */
  function passes(rec,o,hours){
    const S=window.satellite,A=window.Astronomy,obs={longitude:o.lon*Math.PI/180,latitude:o.lat*Math.PI/180,height:.05},ao=new A.Observer(o.lat,o.lon,0);
    const out=[];let cur=null;const t0=Date.now(),step=20e3;
    for(let t=t0;t<t0+hours*36e5;t+=step){
      const d=new Date(t),pv=S.propagate(rec,d);if(!pv||!pv.position)continue;
      const g=S.gstime(d),la=S.ecfToLookAngles(obs,S.eciToEcf(pv.position,g)),el=la.elevation*180/Math.PI;
      if(el>=10){
        const sv=A.GeoVector(A.Body.Sun,d,true),sn=Math.hypot(sv.x,sv.y,sv.z),s={x:sv.x/sn,y:sv.y/sn,z:sv.z/sn},r=pv.position;
        const dot=r.x*s.x+r.y*s.y+r.z*s.z,perp=Math.hypot(r.x-dot*s.x,r.y-dot*s.y,r.z-dot*s.z),lit=dot>0||perp>6371;
        const sunAlt=A.Horizon(d,ao,...(e=>[e.ra,e.dec])(A.Equator(A.Body.Sun,d,ao,true,true)),'normal').altitude;
        const p={t:d,az:la.azimuth*180/Math.PI,el,lit,dark:sunAlt<-6};
        if(!cur)cur={pts:[]};cur.pts.push(p);
      }else if(cur){out.push(cur);cur=null;}
    }
    if(cur)out.push(cur);
    return out.map(p=>{const v=p.pts.filter(x=>x.lit&&x.dark);const mx=p.pts.reduce((a,b)=>b.el>a.el?b:a);
      return {pts:p.pts,vis:v,start:(v[0]||p.pts[0]).t,end:(v[v.length-1]||p.pts[p.pts.length-1]).t,max:mx,
        visible:v.length>=2,maxVis:v.length?v.reduce((a,b)=>b.el>a.el?b:a):null};});
  }
  /* いまの場所のISSの通過（72時間分）。30分は計算し直さない */
  async function getPasses(){
    const o=SKY.obs(),key=o.lat+','+o.lon;
    return once('pass'+key,30*60e3,async()=>{
      await Promise.all([lib('astro'),lib('sat')]);
      const x=await tle(),rec=window.satellite.twoline2satrec(x.l1,x.l2);
      await new Promise(r=>setTimeout(r,30));
      return {rec,ps:passes(rec,o,72)};
    });
  }
  /* 星空の％を出す地域。[名前, 印の緯度, 印の経度, 代表地点[緯度,経度]...] */
  const {SAREA,VSP,SMODELS,Q}=window.NatureSet,Api=window.NatureApi;   /* 地点と予報の頼み方は js/fset.js */
  /* 星空は3夜先まで。雲の予報はそれより先だと当たりにくいので出さない */
  const SNIGHTS=3;
  async function starData(){
    const r=await Api.get(Q.star());return {...r,pts:r.list.map(p=>({h:p.hourly}))};
  }
  /* その1時間に、雲にじゃまされず星が見える割合。低い雲・中くらいの雲はそのまま、高いうすい雲は半分だけじゃまにする */
  const openSky=(lo,mi,hi)=>(1-lo/100)*(1-mi/100)*(1-.5*hi/100);
  /* 何夜目か（0=今晩）の日付。朝4時までは前の日の夜を「今晩」とする */
  function starNight(n){const j=J(new Date());const base=j.getUTCHours()<4?Date.now()-864e5:Date.now();return ymd(new Date(base+(n||0)*864e5));}
  const SHOURS=[['all','夜の平均'],['18','18時'],['21','21時'],['24','0時'],['27','3時']];
  /* 地域ごとの％。3モデルの平均を％にし、モデル同士の差で信頼度（2=高・1=中・0=低）を決める */
  function starPct(v,sel,n){
    const night=starNight(n),base=new Date(night+'T00:00:00+09:00').getTime();
    const at=h=>{const d=new Date(base+h*36e5);return ymd(d)+'T'+pad(J(d).getUTCHours())+':00';};
    const nowH=(Date.now()-base)/36e5;
    const hours=sel==='all'?[18,19,20,21,22,23,24,25,26,27].filter(h=>h>=Math.floor(nowH)):[+sel];
    if(!hours.length)hours.push(27);
    const keys=hours.map(at);let k=0;
    const res=SAREA.map(a=>{const sum=SMODELS.map(()=>[0,0]);
      for(let i=0;i<a.length-3;i++){const p=v.pts[k++];if(!p)continue;
        for(const tm of keys){const x=p.h.time.indexOf(tm);if(x<0)continue;
          SMODELS.forEach((m,mi)=>{const lo=(p.h['cloud_cover_low_'+m]||[])[x],md_=(p.h['cloud_cover_mid_'+m]||[])[x],hi=(p.h['cloud_cover_high_'+m]||[])[x];
            if(lo==null||md_==null||hi==null)return;sum[mi][0]+=openSky(lo,md_,hi);sum[mi][1]++;});}}
      const each=sum.filter(s=>s[1]).map(s=>s[0]/s[1]*100);
      let p=null,conf=0;
      if(each.length){p=Math.round(each.reduce((x,y)=>x+y,0)/each.length);
        const gap=Math.max(...each)-Math.min(...each);
        conf=each.length<2?0:gap<=20&&each.length===SMODELS.length?2:gap<=40?1:0;
        if(n>=2&&conf>1)conf=1;}   /* 明後日は、そろっていても「中」まで */
      return {n:a[0],lat:a[1],lon:a[2],p,conf};});
    return {res,from:hours[0],night};
  }
  const CONF=['低','中','高'];
  const pctColor=p=>p==null?'#8d99a2':p>=70?'#ff8a1f':p>=45?'#3d8fe0':p>=20?'#7fb8e0':'#6c7b8c';
  const dir8=a=>['北','北東','東','南東','南','南西','西','北西'][Math.round(((a%360)+360)%360/45)%8];
  /* 星座のいまの位置（平均の方角と高さ）と、夜8時にいちばん高くなる時期。北緯43度では、赤緯47度より北の星は沈まない */
const conName=n=>n==='北斗七星'||n==='すばる'?n:n+'座';
function skyPos(q,cat){
  let x=0,y=0,a=0,rx=0,ry=0;
  for(const p of q){const c=Math.cos(p.alt*Math.PI/180),z=p.az*Math.PI/180;x+=c*Math.cos(z);y+=c*Math.sin(z);a+=p.alt;}
  for(const s of cat){rx+=Math.cos(s[0]*Math.PI/12);ry+=Math.sin(s[0]*Math.PI/12);}
  const ra=(Math.atan2(ry,rx)*12/Math.PI+24)%24,day=(80+((ra-8.42+24)%24)*365/24)%365,t=new Date(Date.UTC(2027,0,1)+day*864e5);
  return {az:(Math.atan2(y,x)*180/Math.PI+360)%360,alt:a/q.length,circ:cat.every(s=>s[1]>47),season:`${t.getUTCMonth()+1}月${t.getUTCDate()<=10?'上旬':t.getUTCDate()<=20?'中旬':'下旬'}`};
}
/* 星座の形の図。北が上・東が左。色は星の種類（スペクトル型）から。g＝{s:[赤経(時),赤緯(度),等級,型,名前?], l:結ぶ順番} */
const STARC={O:['#9db8ff','青白'],B:['#a9c6ff','青白'],A:['#eef3ff','白'],F:['#fff3cf','黄白'],G:['#ffd84d','黄色'],K:['#ffa23e','オレンジ'],M:['#ff5a3c','赤']};
const starColor=k=>(STARC[k]||['#eef3ff'])[0];
function starFig(g,title){
  const R=Math.PI/180,W=340,H=230,PAD=34;
  let vx=0,vy=0,vz=0;
  for(const a of g.s){const ra=a[0]*15*R,d=a[1]*R;vx+=Math.cos(d)*Math.cos(ra);vy+=Math.cos(d)*Math.sin(ra);vz+=Math.sin(d);}
  const ra0=Math.atan2(vy,vx),d0=Math.atan2(vz,Math.hypot(vx,vy));
  const q=g.s.map(a=>{const dr=a[0]*15*R-ra0,d=a[1]*R,c=Math.sin(d0)*Math.sin(d)+Math.cos(d0)*Math.cos(d)*Math.cos(dr);
    return [-Math.cos(d)*Math.sin(dr)/c,-(Math.cos(d0)*Math.sin(d)-Math.sin(d0)*Math.cos(d)*Math.cos(dr))/c];});
  const xs=q.map(p=>p[0]),ys=q.map(p=>p[1]),mx=(Math.min(...xs)+Math.max(...xs))/2,my=(Math.min(...ys)+Math.max(...ys))/2;
  const k=Math.min((W-PAD*2)/(Math.max(...xs)-Math.min(...xs)||1e-6),(H-PAD*2)/(Math.max(...ys)-Math.min(...ys)||1e-6));
  const P=q.map(p=>[W/2+(p[0]-mx)*k,H/2+(p[1]-my)*k]),rad=m=>Math.max(2.2,Math.min(8,6.6-m*1.15)),f=v=>v.toFixed(1);
  let o=g.l.map(l=>`<polyline points="${l.map(i=>f(P[i][0])+','+f(P[i][1])).join(' ')}" class="scfl"/>`).join('');
  g.s.forEach((a,i)=>{const [x,y]=P[i],r=rad(a[2]),c=starColor(a[3]);
    o+=`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r*2.3)}" fill="${c}" class="scfh${a[4]?' tw':''}" style="animation-delay:-${(i*.7%3).toFixed(1)}s"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${c}"/>`;});
  /* 名前は、ほかの名前や星に重ならない場所に置く */
  const box=P.map(([x,y],i)=>{const r=rad(g.s[i][2]);return [x-r,y-r,x+r,y+r];});
  const hit=b=>box.reduce((n,c)=>n+(b[0]<c[2]&&b[2]>c[0]&&b[1]<c[3]&&b[3]>c[1]?1:0),0)+(b[0]<2||b[2]>W-2||b[1]<2||b[3]>H-2?5:0);
  g.s.map((a,i)=>[a,i]).filter(([a])=>a[4]).sort((a,b)=>a[0][2]-b[0][2]).forEach(([a,i])=>{
    const [x,y]=P[i],r=rad(a[2])+4,w=a[4].length*11.5;
    const cand=[[x+r,y+4,'start'],[x-r,y+4,'end'],[x,y+r+10,'middle'],[x,y-r-2,'middle'],[x+r*.7,y-r*.7,'start'],[x+r*.7,y+r+7,'start'],[x-r*.7,y-r*.7,'end'],[x-r*.7,y+r+7,'end'],[x+r,y+18,'start'],[x-r,y-10,'end'],[x,y+r+23,'middle'],[x,y-r-16,'middle']]
      .map(([tx,ty,an])=>{const l=an==='start'?tx:an==='end'?tx-w:tx-w/2;return {tx,ty,an,b:[l,ty-10,l+w,ty+3]};});
    const best=cand.reduce((m,c)=>hit(c.b)<hit(m.b)?c:m);box.push(best.b);
    o+=`<text x="${f(best.tx)}" y="${f(best.ty)}" text-anchor="${best.an}" class="scfn" fill="${starColor(a[3])}">${esc(a[4])}</text>`;});
  const named=g.s.filter(a=>a[4]).sort((a,b)=>a[2]-b[2]),warm=named.find(a=>a[3]==='M')||named.find(a=>a[3]==='K'),cool=named.find(a=>a[3]==='O'||a[3]==='B')||named.find(a=>a[3]==='A');
  const dot=x=>`<i class="scfd" style="background:${starColor(x[3])}"></i><b>${esc(x[4])}</b>`;
  const play=warm&&cool?`${STARC[warm[3]][1]}の${dot(warm)}と、${STARC[cool[3]][1]}の${dot(cool)}。色の違いを見比べてみて。`
    :named.length&&named.every(a=>a[3]==='B'||a[3]==='O')?'どれも青白く光る、熱い星の仲間です。'
    :warm?`${dot(warm)}は${STARC[warm[3]][1]}の星。空で色を確かめてみて。`:'';
  return `<figure class="scfig"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}の星の並び">${o}</svg>
<figcaption>${play?`<span class="scfp">${play}</span>`:''}<span class="scfk">${named.map(a=>`<span><i style="background:${starColor(a[3])}"></i>${esc(a[4])}${STARC[a[3]]?`<small>${STARC[a[3]][1]}</small>`:''}</span>`).join('')}</span></figcaption></figure>`;
}
const SKY={slots:null,view:'pct',hsel:'all',nsel:0,plg:null,mk:null,place:LS.get('nature.scope.place')||'home',lay:null,timer:null,rec:null,ps:null,pkey:'',slot:null,
    obs(){const p=PLACES.find(x=>x[0]===this.place)||PLACES[0];if(p[0]==='home'){const h=window.NatureHome?window.NatureHome.get():{lat:43.06,lon:141.35,label:'札幌'};return {lat:h.lat,lon:h.lon,n:h.label};}return {lat:p[2],lon:p[3],n:p[1]};},
    async on(){
      this.panel();msg('星の計算の部品を読み込んでいます…');
      try{await Promise.all([lib('astro'),lib('sat')]);}catch(e){msg('星の計算の部品を読み込めませんでした。通信を確かめてください。',true);return;}
      if(cur!==this)return;msg('');
      this.night();this.dome();this.aurora();this.meteor();
      this.mapView(this.view);
      this.iss();
    },
    async stars(){
      const box=$('#scPct');if(!box)return;
      let v;try{v=await starData();}catch(e){box.innerHTML=`<p class="err">雲の予報を取得できませんでした。${esc(window.NatureApi.msg(e))}。</p>`;if(this.plg){map.removeLayer(this.plg);this.plg=null;}return;}
      if(cur!==this)return;
      const all=[...Array(SNIGHTS).keys()].map(n=>starPct(v,this.hsel,n));
      const {res,from,night}=all[this.nsel];
      const nl=n=>['今晩','明日の夜','明後日の夜'][n],ds=d=>{const x=jdate(d),j=J(x);return `${j.getUTCMonth()+1}/${j.getUTCDate()}`;};
      const lab=this.hsel==='all'?`${nl(this.nsel)}（${from%24}時〜3時）の平均`:`${nl(this.nsel)}の${this.hsel%24}時ごろ`;
      if(this.plg)map.removeLayer(this.plg);
      this.plg=L.layerGroup();
      for(const a of res)L.marker([a.lat,a.lon],{icon:L.divIcon({className:'',html:`<span class="scpct${a.conf===0?' low':''}" style="--c:${pctColor(a.p)}"><b>${a.p==null?'－':a.p+'%'}</b><small>${a.n}</small></span>`,iconSize:[54,40],iconAnchor:[27,20]}),title:`${a.n} ${a.p==null?'データなし':a.p+'%（信頼度'+CONF[a.conf]+'）'}`,zIndexOffset:a.p||0}).on('click',()=>HR.star(res.indexOf(a),true)).addTo(this.plg);
      if(this.view==='pct'){this.plg.addTo(map);const l=$('#scLab1');l.hidden=false;l.textContent=`星が見える見込み　${ds(night)} ${lab}`;}
      el.querySelectorAll('#scNS button').forEach((b,n)=>{b.innerHTML=`${nl(n).replace('の夜','')} <small>${ds(all[n].night)}</small>`;b.setAttribute('aria-pressed',String(n===this.nsel));});
      let moon='';
      if(window.Astronomy){const A=window.Astronomy;moon=`<tr class="scmoon"><th>月の明るさ</th>${all.map((x,n)=>`<td class="${n===this.nsel?'on':''}">${Math.round(A.Illumination(A.Body.Moon,new Date(x.night+'T23:00:00+09:00')).phase_fraction*100)}%</td>`).join('')}</tr>`;}
      const order=res.map((a,i)=>i).sort((x,y)=>(res[y].p??-1)-(res[x].p??-1));
      if(HR.sel&&HR.sel.k==='s')HR.star(HR.sel.i,false);
      box.innerHTML=`${Api.note(v)||`<p class="scwhen">${Api.when(v)}</p>`}<table class="scstar${this.pctAll?' all':''}"><thead><tr><th>地域</th>${all.map((x,n)=>`<th class="${n===this.nsel?'on':''}"><button type="button" data-n="${n}">${nl(n).replace('の夜','')}<small>${ds(x.night)}</small></button></th>`).join('')}</tr></thead>
<tbody>${moon}${order.map(i=>`<tr><th><button type="button" data-ll="${res[i].lat},${res[i].lon}">${res[i].n}</button></th>${all.map((x,n)=>{const a=x.res[i];return a.p==null?`<td class="${n===this.nsel?'on':''}">－</td>`:`<td class="${n===this.nsel?'on':''}"><span class="scpc" style="--c:${pctColor(a.p)};--w:${a.p}%"><b>${a.p}%</b></span>${a.conf===2?'':`<small class="c${a.conf}">信頼度${CONF[a.conf]}</small>`}</td>`;}).join('')}</tr>`).join('')}</tbody></table>${res.length>9&&!this.pctAll?'<button type="button" class="tlink" data-all>もっと見る</button>':''}`;
    },
    mapView(v){
      this.view=v;if(v!=='pct')HR.close();
      el.querySelectorAll('#scSkyMap button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));
      for(const id of ['#scHGrp','#scNGrp']){const g=$(id);if(g)g.hidden=v!=='pct';}
      if(v==='pct'){
        if(this.lay)map.removeLayer(this.lay);
        $('#scLeg').innerHTML=[['70%以上',70],['45〜69%',45],['20〜44%',20],['20%未満',0]].map(([l,p])=>`<span><i class="scdot" style="background:${pctColor(p)}"></i>${l}</span>`).join('')+'<span>地域を押すと、時間ごとに見られます</span>';
        /* 狭い画面では、％の札が重ならないように少し大きく寄る */
        if($('#scMap').clientWidth<520)map.setView([43.45,142.55],6,{animate:false});else map.fitBounds(HB,{animate:false});
        this.stars();
      }else{
        if(this.plg)map.removeLayer(this.plg);
        $('#scLeg').innerHTML='<span class="muted">ISSの位置と前後45分の通り道（点線＝過去）</span>';
        if(this.lay){this.lay.addTo(map);if(this.mk)map.setView(this.mk.getLatLng(),2.5,{animate:false});if(this.tick)this.tick();}
        else $('#scLab1').hidden=true;
      }
    },
    off(){if(this.timer)clearInterval(this.timer);this.timer=null;if(this.lay){map.removeLayer(this.lay);this.lay=null;}if(this.plg){map.removeLayer(this.plg);this.plg=null;}this.mk=null;this.tick=null;$('#scLab1').hidden=true;},
    /* 今夜の時刻（日の入り〜日の出、30分ごと） */
    night(){
      const A=window.Astronomy,o=this.obs(),ob=new A.Observer(o.lat,o.lon,0),now=new Date();
      const sunAlt=d=>A.Horizon(d,ob,...(e=>[e.ra,e.dec])(A.Equator(A.Body.Sun,d,ob,true,true)),'normal').altitude;
      /* 夜ならその夜の日の入りを、昼ならこれからの日の入りを使う */
      let set=A.SearchRiseSet(A.Body.Sun,ob,-1,sunAlt(now)<0?new Date(now.getTime()-864e5):now,1),rise;
      if(set&&set.date.getTime()>now.getTime()&&sunAlt(now)<0)set=A.SearchRiseSet(A.Body.Sun,ob,-1,new Date(now.getTime()-1.2*864e5),1);
      rise=A.SearchRiseSet(A.Body.Sun,ob,+1,set.date,1);
      const dusk=A.SearchAltitude(A.Body.Sun,ob,-1,set.date,1,-18),dawn=A.SearchAltitude(A.Body.Sun,ob,+1,set.date,1,-18);
      const slots=[];for(let t=Math.ceil(set.date.getTime()/18e5)*18e5;t<=rise.date.getTime();t+=18e5)slots.push(new Date(t));
      this.slots=slots;
      let i=slots.findIndex(d=>d.getTime()>=now.getTime()-9e5);
      if(sunAlt(now)>-6)i=Math.max(0,slots.findIndex(d=>sunAlt(d)<-12));
      if(i<0)i=0;this.slot=i;
      const mp=A.MoonPhase(now),ill=A.Illumination(A.Body.Moon,now).phase_fraction,age=mp/360*29.53;
      const mr=A.SearchRiseSet(A.Body.Moon,ob,+1,set.date,1),ms=A.SearchRiseSet(A.Body.Moon,ob,-1,set.date,1);
      $('#scNight').innerHTML=`
<div class="scfacts"><div><small>日の入り</small><b>${hm(set.date)}</b></div><div><small>星がよく見える</small><b>${dusk?hm(dusk.date):'－'}〜${dawn?hm(dawn.date):'－'}</b></div><div><small>月齢</small><b>${age.toFixed(1)}</b><small>輝き${Math.round(ill*100)}%</small></div><div><small>月の出・月の入り</small><b>${mr?hm(mr.date):'－'} / ${ms?hm(ms.date):'－'}</b></div></div>
<p class="note">${ill<.3?'月明かりが少なく、暗い星まで見やすい夜':ill>.7?'月が明るく、暗い星は見えにくい夜':'月が沈んでいる時間がねらい目'}</p>`;
      const r=$('#scSkyT');r.max=String(Math.max(0,slots.length-1));r.value=String(i);
    },
    dome(){
      const A=window.Astronomy,o=this.obs(),ob=new A.Observer(o.lat,o.lon,0),d=this.slots[this.slot]||new Date();
      $('#scSkyTL').textContent=`${md(d)} ${hm(d)}`;
      const R=180,cx=200,cy=200;
      const P=(az,alt)=>{const r=(90-alt)/90*R,a=az*Math.PI/180;return [cx-r*Math.sin(a),cy-r*Math.cos(a)];};
      const hz=(ra,dec)=>{const h=A.Horizon(d,ob,ra,dec,'normal');return {az:h.azimuth,alt:h.altitude};};
      const pos={};for(const [k,s] of Object.entries(STARS)){const h=hz(s[0],s[1]);pos[k]={...h,xy:P(h.az,h.alt),m:s[2],n:s[3]};}
      const f1=v=>v.toFixed(1);
      /* 名前は最後にまとめて置く。大事な順に、空いている所をさがし、重なる物は出さない（拡大すると全部出る） */
      const big=$('#scDomeS').classList.contains('big'),ph=!big&&innerWidth<=640,LB=[],dots=[];
      const FS={skc:[8,13,11],skn:[7.5,13,10],skpn:[8.5,14,12],skin:[8,14,11],skrat:[7.5,13,10.5],skect:[7.5,13,10],skeqt:[7.5,13,10],skdpt:[7,12.5,9.5],sksm:[6.5,12,9]};   /* 拡大・スマホ・PC の字の大きさ */
      const lab=(pri,x,y,cls,t,mid,at)=>LB.push({pri,x,y,k:cls.split(' ')[0],cls,t,mid,at:at||''});
      const place=()=>{
        const used=dots.slice();let o='';
        for(const l of LB.sort((a,b)=>a.pri-b.pri)){
          const fs=FS[l.k][big?0:ph?1:2],w=[...l.t].reduce((a,c)=>a+(c.charCodeAt(0)<256?.56:1),0)*fs,x0=l.mid?l.x-w/2:l.x,far=l.mid?0:-w-10;
          for(const [dx,dy] of [[0,0],[0,fs],[0,-fs],[far,0],[far,fs],[0,1.7*fs],[0,-1.7*fs],[far,-fs]]){
            const y=l.y+dy,h=Math.max(Math.abs(y-fs*.8-cy),Math.abs(y+fs*.2-cy));if(h>R-6)continue;
            const c=Math.sqrt(R*R-h*h)-4;if(2*c<w)continue;
            const x=Math.min(cx+c-w,Math.max(cx-c,x0+dx)),b=[x-1.5,y-fs*.86,x+w+1.5,y+fs*.22];
            if(used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1]))continue;
            used.push(b);o+=`<text x="${f1(x)}" y="${f1(y)}" class="${l.cls}" style="font-size:${fs}px;text-anchor:start"${l.at}>${l.t}</text>`;break;
          }
        }
        return o;
      };
      let g=`<defs><radialGradient id="scSkyG"><stop offset="0" stop-color="#14254a"/><stop offset="1" stop-color="#060c1c"/></radialGradient><clipPath id="scSkyC"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath><filter id="scMwB" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter></defs>
<circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#scSkyG)"/>
<g clip-path="url(#scSkyC)">`;
      /* 空の上の線。地平線よりずっと下の区間は描かない */
      const path=(pts)=>{const h=pts.map(([ra,dec])=>hz(ra,dec));let s='',on=false;for(let i=1;i<h.length;i++){const a=h[i-1],b=h[i];if(a.alt<-8&&b.alt<-8){on=false;continue;}const q=P(b.az,b.alt);if(!on){const p=P(a.az,a.alt);s+=`M${f1(p[0])} ${f1(p[1])}`;on=true;}s+=`L${f1(q[0])} ${f1(q[1])}`;}return {d:s,h};};
      if(DOME.milky){
        let band='',core='';
        for(let l=0;l<360;l+=6){const c=Math.max(0,Math.cos(l*RAD)),w=(11+15*c*c+(l>=60&&l<=96?4:0))*R/90;
          const s=path([gal(l,0),gal(l+6,0)]).d;if(!s)continue;
          band+=`<path d="${s}" stroke-width="${f1(w)}"/>`;core+=`<path d="${s}" stroke-width="${f1(w*.4)}"/>`;}
        g+=`<g class="skmw" filter="url(#scMwB)">${band}</g><g class="skmw c" filter="url(#scMwB)">${core}</g>`;
      }
      g+=`<circle cx="${cx}" cy="${cy}" r="${R*2/3}" class="skr"/><circle cx="${cx}" cy="${cy}" r="${R/3}" class="skr"/>`;lab(8,cx+3,cy-R*2/3-3,'sksm','高さ30°');lab(8,cx+3,cy-R/3-3,'sksm','60°');
      const circleLine=(pts,cls,label,at)=>{const r=path(pts);g+=`<path d="${r.d}" class="${cls}"/>`;
        const c=r.h.filter(x=>x.alt>12);if(c.length){const x=c[Math.floor(c.length*at)],p=P(x.az,x.alt);lab(6,p[0],p[1]-4,cls+'t',label,true);}};
      const every=fn=>Array.from({length:121},(_,i)=>fn(i*3));
      if(DOME.equ)circleLine(every(a=>[a/15,0]),'skeq','天の赤道',.25);
      if(DOME.ecl)circleLine(every(ecl),'skec','黄道',.7);
      const seen={};
      for(const [n,stars,ls] of CONS){
        const q=stars.map(s=>typeof s==='string'?pos[s]:(()=>{const h=hz(s[0],s[1]);return {...h,xy:P(h.az,h.alt),m:s[2]};})());
        if(DOME.line)for(const l of ls)for(let i=1;i<l.length;i++){const a=q[l[i-1]],b=q[l[i]];if(a.alt<-5&&b.alt<-5)continue;g+=`<line x1="${f1(a.xy[0])}" y1="${f1(a.xy[1])}" x2="${f1(b.xy[0])}" y2="${f1(b.xy[1])}" class="skl"/>`;}
        stars.forEach((s,i)=>{const p=q[i];if(typeof s!=='string'&&p.alt>=0)g+=`<circle cx="${f1(p.xy[0])}" cy="${f1(p.xy[1])}" r="${f1(Math.max(.8,3-p.m*.6))}" class="sks"/>`;});
        seen[n]=skyPos(q,stars.map(s=>typeof s==='string'?STARS[s]:s));
        if(DOME.name){const x=q.reduce((a,p)=>a+p.xy[0],0)/q.length,y=q.reduce((a,p)=>a+p.xy[1],0)/q.length;
          if(seen[n].alt>8)lab(3,x,y+13,'skc',n,true,` data-c="${n}"`);}
      }
      if(DOME.deep)for(const [n,ra,dec] of DEEP){const h=hz(ra,dec);if(h.alt<5)continue;const [x,y]=P(h.az,h.alt);
        g+=`<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="4.5" ry="3" class="skdp"/>`;lab(n==='すばる'?4:7,x+6,y+9,'skdpt',n,false,n==='すばる'?' data-c="すばる"':'');}
      {const j=J(d);for(const [m,day,ra,dec,n] of RADIANT){const diff=Math.abs(Date.UTC(j.getUTCFullYear(),j.getUTCMonth(),j.getUTCDate())-Date.UTC(j.getUTCFullYear(),m-1,day))/864e5;
        if(diff>3)continue;const h=hz(ra,dec);if(h.alt<0)continue;const [x,y]=P(h.az,h.alt);
        g+=`<g class="skra">${[0,45,90,135,180,225,270,315].map(a=>{const c=Math.cos(a*RAD),s=Math.sin(a*RAD);return `<line x1="${f1(x+c*5)}" y1="${f1(y+s*5)}" x2="${f1(x+c*11)}" y2="${f1(y+s*11)}"/>`;}).join('')}</g>`;lab(2,x,y-15,'skrat',n+'の放射点',true);}}
      if(DOME.line)for(const [n,ks] of TRI){const ps=ks.map(k=>pos[k]);if(ps.every(p=>p.alt>0)){g+=`<polygon points="${ps.map(p=>p.xy.map(v=>v.toFixed(1)).join(',')).join(' ')}" class="skt"/>`;lab(2.5,ps.reduce((a,p)=>a+p.xy[0],0)/3,ps.reduce((a,p)=>a+p.xy[1],0)/3,'skc t',n,true);}}
      for(const k in pos){const p=pos[k];if(p.alt<0)continue;const r=Math.max(.8,3.4-p.m*.9);g+=`<circle cx="${p.xy[0].toFixed(1)}" cy="${p.xy[1].toFixed(1)}" r="${r.toFixed(1)}" class="sks"/>`;if(p.n&&(p.m<1.4||k==='Polaris'))lab(k==='Polaris'?2.6:5+p.m/10,p.xy[0]+5,p.xy[1]-4,'skn',p.n);}
      const vis=[];
      for(const [b,n,c] of PLANETS){const e=A.Equator(A.Body[b],d,ob,true,true),h=A.Horizon(d,ob,e.ra,e.dec,'normal');if(h.altitude<0)continue;const [x,y]=P(h.azimuth,h.altitude);
        g+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" fill="${c}" class="skp"/>`;dots.push([x-4,y-4,x+4,y+4]);lab(1,x+7,y+4,'skpn',n);vis.push(`${n}（${dir8(h.azimuth)}の空・高さ${Math.round(h.altitude)}°）`);}
      {const e=A.Equator(A.Body.Moon,d,ob,true,true),h=A.Horizon(d,ob,e.ra,e.dec,'normal');if(h.altitude>-1){const [x,y]=P(h.azimuth,Math.max(0,h.altitude)),f=A.Illumination(A.Body.Moon,d).phase_fraction;
        g+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="#2a3346"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="#fff1b8" opacity="${(.25+.75*f).toFixed(2)}"/>`;dots.push([x-9,y-9,x+9,y+9]);lab(0,x+12,y+4,'skpn','月');vis.push(`月（${dir8(h.azimuth)}の空・高さ${Math.round(h.altitude)}°）`);}}
      /* ISSの次の見える通過の通り道 */
      const nx=this.ps&&this.ps.find(p=>p.visible&&p.end.getTime()>Date.now());
      if(nx){const pts=nx.vis.map(p=>P(p.az,p.el));g+=`<polyline points="${pts.map(p=>p.map(v=>v.toFixed(1)).join(',')).join(' ')}" class="ski"/>`;const a=pts[pts.length-1],s=pts[0];
        g+=`<circle cx="${s[0].toFixed(1)}" cy="${s[1].toFixed(1)}" r="3" class="skid"/><circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="5" class="skid"/>`;lab(.5,s[0]+5,s[1]+12,'skin','ISS '+hm(nx.start));}
      g+=`</g>${place()}<circle cx="${cx}" cy="${cy}" r="${R}" class="skh"/>
<text x="${cx}" y="${cy-R-6}" class="skd">北</text><text x="${cx}" y="${cy+R+16}" class="skd">南</text><text x="${cx-R-10}" y="${cy+5}" class="skd">東</text><text x="${cx+R+10}" y="${cy+5}" class="skd">西</text>`;
      $('#scDome').innerHTML=g;
      {const m=DEEP.find(x=>x[0]==='すばる');if(m){const h=hz(m[1],m[2]);seen['すばる']=skyPos([h],[[m[1],m[2]]]);}}
      this.seen=seen;this.seenAt=d;this.consList();
      $('#scSkyVis').textContent=vis.length?'見えるもの：'+vis.join('、'):'この時刻は、明るい惑星や月は地平線の下です。';
    },
    /* 星座の話：空に出ている星座を先に並べる。解説は data/sky-story.json（出典つき） */
    consList(){
      const box=$('#scCons');if(!box||!this.seen)return;
      const all=Object.entries(this.seen),up=all.filter(x=>x[1].alt>8).sort((a,b)=>b[1].alt-a[1].alt),low=all.filter(x=>x[1].alt<=8);
      const bt=([n,p],dir)=>`<button type="button" data-c="${n}">${conName(n)}${dir?`<small>${dir8(p.az)}</small>`:''}</button>`;
      box.innerHTML=`<div class="sccl">${up.map(x=>bt(x,true)).join('')||'<p class="muted">この時刻に高く出ている星座はありません。</p>'}</div>
<details class="sccmore"${this.consMore?' open':''}><summary>いま低い・見えない星座（${low.length}）</summary><div class="sccl">${low.map(x=>bt(x,false)).join('')}</div></details>`;
      box.querySelector('details').ontoggle=e=>{this.consMore=e.target.open;};
    },
    async story(n){
      const p=this.seen&&this.seen[n];if(!p)return;
      let dl=this.dlg;
      if(!dl){dl=this.dlg=document.createElement('dialog');dl.className='mdlg scstd';dl.setAttribute('aria-labelledby','scStT');document.body.append(dl);
        dl.addEventListener('click',e=>{if(e.target===dl||e.target.closest('.dlgx'))dl.close();});}
      let st=null;try{st=(await window.NatureData.load('sky-story')).list[n];}catch(e){}
      const d=this.seenAt,now=p.alt>0?`${dir8(p.az)}の空・高さ${Math.max(1,Math.round(p.alt))}°${p.alt<15?'（低いので、開けた場所で）':''}`:'地平線の下（この時刻は見えません）';
      const season=p.circ?'北海道では一年中、北の空に出ています（季節で高さと向きが変わります）。':`夜8時ごろにいちばん高くなるのは、${p.season}ごろです。`;
      const parts=[['f','特徴'],['m','ギリシャ神話'],['h','見つけ方']];
      dl.innerHTML=`<div class="mdlgh"><div><h2 id="scStT">${esc(st&&st.t||conName(n))}</h2><p class="muted">${md(d)} ${hm(d)}：${now}</p></div><button type="button" class="dlgx" aria-label="閉じる">×</button></div>
<div class="mdlgb">${st?`${st.g?starFig(st.g,st.t||conName(n)):''}${parts.map(([k,l])=>`<section class="scstp"><h3>${l}</h3><p>${esc(st[k])}</p>${k==='h'?`<p class="scstn">${season}</p>`:''}</section>`).join('')}
<p class="mdnote2">出典：<a href="https://ja.wikipedia.org/wiki/${encodeURIComponent(st.w)}" target="_blank" rel="noopener">ウィキペディア「${esc(st.w)}」</a>（CC BY-SA）を短縮${window.NatureQ('神話には、ほかの伝わり方もあります。方角と高さは、星図の時刻と場所で計算した目安です。図は北が上（実際の空では、時刻によって傾いて見えます）。星は表面の温度が高いほど青白く、低いほど赤く見えます。図の色は分かりやすく強めています。位置・色・名前は Wikidata とウィキペディアから。')}</p>`:'<p class="err">解説を読み込めませんでした。通信を確かめて、もう一度押してください。</p>'}</div>`;
      if(!dl.open)dl.showModal();
    },
    async iss(){
      const box=$('#scIss');box.innerHTML='<p class="wait">ISSの軌道を計算しています…</p>';
      const o=this.obs();
      try{const r=await getPasses();this.rec=r.rec;this.ps=r.ps;}catch(e){box.innerHTML='<p class="err">ISSの軌道の情報を取れませんでした。10分ほどあとに開き直してください。</p>';return;}
      if(cur!==this)return;
      const vis=this.ps.filter(p=>p.visible&&p.end.getTime()>Date.now());
      const nx=vis[0];
      box.innerHTML=`${nx?`<div class="sciss"><small>次に見える時刻（${esc(o.n)}）</small><b>${md(nx.start)} ${hm(nx.start)}</b><span id="scIssCd" class="sccd"></span>
<p>${dir8(nx.vis[0].az)}の空から${dir8(nx.vis[nx.vis.length-1].az)}の空へ・最高${Math.round(nx.maxVis.el)}°</p></div>`:'<p>3日以内に見やすい通過はありません</p>'}
${vis.length>1?`<h4>3日間の通過</h4><ul class="sclist">${vis.map(p=>`<li>${md(p.start)} <b>${hm(p.start)}〜${hm(p.end)}</b>　${dir8(p.vis[0].az)}→${dir8(p.vis[p.vis.length-1].az)}・最高${Math.round(p.maxVis.el)}°</li>`).join('')}</ul>`:''}`;
      this.dome();
      /* 地図：ISSのいまの位置と、前後の通り道 */
      if(this.lay)map.removeLayer(this.lay);
      this.lay=L.layerGroup();if(this.view==='iss')this.lay.addTo(map);
      const S=window.satellite,at=d=>{const pv=S.propagate(this.rec,d);const gd=S.eciToGeodetic(pv.position,S.gstime(d));return [S.degreesLat(gd.latitude),S.degreesLong(gd.longitude)];};
      const track=L.layerGroup().addTo(this.lay),mk=L.marker([0,0],{icon:L.divIcon({className:'',html:'<span class="scissm">🛰️</span>',iconSize:[30,30],iconAnchor:[15,15]}),zIndexOffset:9000}).addTo(this.lay);
      L.circleMarker([o.lat,o.lon],{radius:5,color:'#fff',weight:2,fillColor:'#0f3d73',fillOpacity:1}).bindTooltip(o.n).addTo(this.lay);
      const draw=()=>{const now=Date.now(),p=at(new Date(now));mk.setLatLng(p);
        track.clearLayers();let seg=[],prev=null;
        for(let t=now-45*60e3;t<=now+45*60e3;t+=60e3){const q=at(new Date(t));if(prev&&Math.abs(q[1]-prev[1])>180){L.polyline(seg,{color:'#ff9f1c',weight:2,opacity:.8,dashArray:t<now?'4 4':null}).addTo(track);seg=[];}seg.push(q);prev=q;}
        if(seg.length)L.polyline(seg,{color:'#ff9f1c',weight:2,opacity:.8}).addTo(track);
        const lb=$('#scLab1');if(this.view==='iss'){lb.hidden=false;lb.textContent=`ISSのいまの位置　${p[0]>=0?'北緯':'南緯'}${Math.abs(p[0]).toFixed(1)}°・${p[1]>=0?'東経':'西経'}${Math.abs(p[1]).toFixed(1)}°・高さ約420km`;}
        const cd=$('#scIssCd');if(cd&&nx){const s=Math.round((nx.start.getTime()-now)/1000);cd.textContent=s>0?`あと ${s>=3600?Math.floor(s/3600)+'時間':''}${Math.floor(s%3600/60)}分${s<3600?pad(s%60)+'秒':''}`:'いま通過中！';}};
      this.mk=mk;this.tick=draw;draw();if(this.view==='iss')map.setView(mk.getLatLng(),2.5,{animate:false});if(this.timer)clearInterval(this.timer);this.timer=setInterval(()=>{if(cur===this)draw();},3000);
    },
    async aurora(){
      const box=$('#scAur');box.innerHTML='<p class="wait">宇宙天気を読み込んでいます…</p>';
      let kp=null,fc=null;
      try{const a=await once('kp',15*60e3,()=>getJSON('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json'));
        const rows=a.map(r=>Array.isArray(r)?{t:r[0],kp:+r[1]}:{t:r.time_tag,kp:+r.Kp}).filter(r=>isFinite(r.kp));kp=rows[rows.length-1];}catch(e){}
      try{const a=await once('kpf',60*60e3,()=>getJSON('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json'));
        const rows=a.map(r=>Array.isArray(r)?{t:r[0],kp:+r[1],k:r[2]}:{t:r.time_tag,kp:+r.kp,k:r.observed}).filter(r=>isFinite(r.kp)&&r.k!=='observed'&&new Date(r.t+'Z').getTime()>Date.now());
        if(rows.length)fc=rows.reduce((a,b)=>b.kp>a.kp?b:a);}catch(e){}
      if(cur!==this)return;
      if(!kp){box.innerHTML='<p class="err">宇宙天気の情報を取れませんでした。</p>';return;}
      const v=kp.kp,ang=-90+v/9*180,col=v>=7?'var(--badtx)':v>=5?'var(--warntx)':'var(--goodtx)';
      const lv=v>=7?'北海道でも写る可能性があります！':v>=5?'磁気嵐。北海道で見えるのは、もっと強いとき':'おだやか';
      box.innerHTML=`<div class="scaur"><svg viewBox="0 0 200 116" class="scgauge" aria-hidden="true"><path d="M20 100A80 80 0 0 1 180 100" class="g0"/><path d="M20 100A80 80 0 0 1 100 20" class="g1"/><path d="M100 20A80 80 0 0 1 157 43" class="g2"/><path d="M157 43A80 80 0 0 1 180 100" class="g3"/>
<line x1="100" y1="100" x2="100" y2="32" stroke="${col}" stroke-width="5" stroke-linecap="round" transform="rotate(${ang.toFixed(1)} 100 100)"/><circle cx="100" cy="100" r="7" fill="${col}"/>
<text x="16" y="114" class="gl">0</text><text x="96" y="14" class="gl">5</text><text x="178" y="114" class="gl">9</text></svg>
<div><small>いまの Kp</small><b style="color:${col}">${v.toFixed(1)}</b><p>${lv}</p>${fc?`<p class="muted">3日以内の最大 Kp ${fc.kp.toFixed(1)}（${md(new Date(fc.t+'Z'))} ${hm(new Date(fc.t+'Z'))}ごろ）</p>`:''}</div></div>`;
    },
    meteor(){
      const A=window.Astronomy,now=new Date(),j=J(now),y=j.getUTCFullYear();
      const list=[];for(const yy of [y,y+1])for(const m of METEORS){const peak=new Date(`${yy}-${pad(m[1])}-${pad(m[2])}T23:00:00+09:00`);if(peak.getTime()>now.getTime()-864e5)list.push({m,peak});}
      list.sort((a,b)=>a.peak-b.peak);
      $('#scMet').innerHTML=`<ul class="sclist">${list.slice(0,3).map(({m,peak})=>{const f=A.Illumination(A.Body.Moon,peak).phase_fraction,dd=Math.round((jdate(ymd(peak))-jdate(ymd(now)))/864e5);
        return `<li><b>${m[0]}</b>　${m[1]}/${m[2]}ごろ（${dd<=0?'今夜！':`あと${dd}日`}）<br><span class="muted">${m[3]}。その夜の月：${f<.3?'暗くて好条件':f>.7?'明るくて不利':'半月くらい'}</span></li>`;}).join('')}</ul>`;
    },
    panel(){
      $('#scPanel').innerHTML=`
<div class="scrow">
  <div class="scgrp"><h3>地図</h3><div class="scseg" id="scSkyMap"><button type="button" data-v="pct">星が見える％</button><button type="button" data-v="iss">ISSの位置</button></div></div>
  <div class="scgrp" id="scNGrp"><h3>夜</h3><div class="scseg" id="scNS">${['今晩','明日','明後日'].map((l,n)=>`<button type="button" data-n="${n}" aria-pressed="${n===this.nsel}">${l}</button>`).join('')}</div></div>
  <div class="scgrp" id="scHGrp"><h3>時刻</h3><div class="scseg" id="scHS">${SHOURS.map(([k,l])=>`<button type="button" data-h="${k}" aria-pressed="${k===this.hsel}">${l}</button>`).join('')}</div></div>
</div>
<h3 class="sch3">地域ごとの星空${window.NatureQ('気象庁・欧州・米国の3つのモデルの雲の予報（Open-Meteo）の平均で、当たる確率ではありません。3モデルの差が大きい所にだけ「信頼度中・低」と出します（低い地域は地図の枠が点線）。先ほど当たりにくいので3夜先までです。月明かりは％に含めていません。')}</h3><div id="scPct"><p class="wait">雲の予報を読み込んでいます…</p></div>
<div class="scrow" style="margin-top:18px"><div class="scgrp"><h3>星図${window.NatureQ('空を見上げて、上を北に合わせた図です（だから東が左）。オレンジの線は、次に見えるISSの通り道。黄色の点線（黄道）の近くに月や惑星が並びます。流星群の時期には、放射点も出ます。場所を選ぶと、星図とISSの計算もその場所になります。')}</h3><select id="scPlace" aria-label="見る場所">${PLACES.map(p=>`<option value="${p[0]}"${p[0]===this.place?' selected':''}>${p[1]}</option>`).join('')}</select></div></div>
<div class="scsky">
  <div class="scdomew">
    <div class="scdomes" id="scDomeS"><svg viewBox="-20 -20 440 440" id="scDome" class="scdome" role="img" aria-label="今夜の星空の図。上が北、左が東"></svg></div>
    <div class="scdz"><button type="button" id="scDZ" aria-pressed="false">拡大</button></div>
    <div class="scdl" id="scDL">${LAYERS.map(([k,l])=>`<button type="button" data-l="${k}" aria-pressed="${DOME[k]}">${l}</button>`).join('')}</div>
    <div class="scline"><input type="range" id="scSkyT" min="0" max="0" value="0" aria-label="時刻"><b id="scSkyTL"></b></div>
    <p class="note" id="scSkyVis"></p>
    <details class="nfold scch"><summary><h3>星座の話${window.NatureQ('名前を押すと、星座の形・特徴・ギリシャ神話・見つけ方が読めます。星図の星座名を押しても開きます。')}</h3></summary><div id="scCons"></div></details>
  </div>
  <div class="scskyr">
    <h3>今夜の空</h3><div id="scNight"></div>
    <h3>ISS${window.NatureQ('国際宇宙ステーション。空が暗く、ISSに日が当たっているときに、明るい点が動いて見えます。')}</h3><div id="scIss"></div>
    <h3>オーロラ${window.NatureQ('Kp 指数は地磁気の乱れ（0〜9）です。北海道で見える目安は Kp7 以上です。')}</h3><div id="scAur"></div>
    <h3>流星群</h3><div id="scMet"></div>
  </div>
</div>`;
      $('#scPlace').onchange=e=>{this.place=e.target.value;LS.set('nature.scope.place',this.place);this.ps=null;if(window.Astronomy){this.night();this.dome();this.iss();}timeline();};
      $('#scDL').onclick=e=>{const b=e.target.closest('[data-l]');if(!b)return;const k=b.dataset.l;DOME[k]=!DOME[k];b.setAttribute('aria-pressed',String(DOME[k]));LS.set('nature.scope.dome',DOME);if(window.Astronomy&&this.slots)this.dome();};
      $('#scDZ').onclick=()=>{const s=$('#scDomeS'),on=s.classList.toggle('big'),b=$('#scDZ');b.textContent=on?'縮小':'拡大';b.setAttribute('aria-pressed',String(on));if(window.Astronomy&&this.slots)this.dome();if(on){s.scrollLeft=(s.scrollWidth-s.clientWidth)/2;s.scrollTop=(s.scrollHeight-s.clientHeight)/2;}};
      $('#scSkyT').oninput=e=>{this.slot=+e.target.value;this.dome();};
      $('#scDome').onclick=$('#scCons').onclick=e=>{const c=e.target.closest('[data-c]');if(c)this.story(c.dataset.c);};
      $('#scSkyMap').onclick=e=>{const b=e.target.closest('[data-v]');if(b)this.mapView(b.dataset.v);};
      $('#scHS').onclick=e=>{const b=e.target.closest('[data-h]');if(!b)return;this.hsel=b.dataset.h;$('#scHS').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));this.stars();};
      $('#scNS').onclick=e=>{const b=e.target.closest('[data-n]');if(!b)return;this.nsel=+b.dataset.n;this.stars();};
      $('#scPct').onclick=e=>{const al=e.target.closest('[data-all]');if(al){this.pctAll=true;$('#scPct .scstar').classList.add('all');al.remove();return;}const h=e.target.closest('[data-n]');if(h){this.nsel=+h.dataset.n;this.stars();return;}const b=e.target.closest('[data-ll]');if(!b)return;if(this.view!=='pct')this.mapView('pct');const [a,o]=b.dataset.ll.split(',').map(Number);map.flyTo([a,o],8,{duration:1});HR.star(SAREA.findIndex(x=>x[1]===a&&x[2]===o),true);};
    }
  };

  /* =====================================================================
     絶景チャンス：雲海・ダイヤモンドダスト・霧氷・朝焼け・夕焼け・星空
     ===================================================================== */
  const VK={unkai:{t:'雲海',w:'明け方（4〜7時）'},dd:{t:'ダイヤモンドダスト',w:'明け方（5〜8時）'},muhyo:{t:'霧氷',w:'朝（4〜9時）'},asa:{t:'朝焼け',w:'日の出のころ'},yuu:{t:'夕焼け',w:'日の入りのころ'},star:{t:'星空',w:'夜（21〜2時）'}};
  const LVT=['見込み低い','少しある','チャンスあり','チャンス高め'],LVC=['#9aa8b6','#7fb8e0','#3d8fe0','#ff8a1f'];
  async function viewData(){
    const r=await Api.get(Q.view());return {...r,pts:r.list.map(p=>({h:p.hourly,d:p.daily}))};
  }
  /* 指定の時間帯（日本時間の 'YYYY-MM-DDTHH:00'）の行を取り出す */
  const rows=(h,from,to)=>{const o=[];for(let i=0;i<h.time.length;i++){const t=h.time[i];if(t>=from&&t<to)o.push({t,T:h.temperature_2m[i],rh:h.relative_humidity_2m[i],c:h.cloud_cover[i],lo:h.cloud_cover_low[i],mi:h.cloud_cover_mid[i],hi:h.cloud_cover_high[i],w:h.wind_speed_10m[i],vis:h.visibility?h.visibility[i]:null});}return o;};
  const hstr=(day,h)=>{const d=new Date(day+'T00:00:00+09:00');d.setTime(d.getTime()+h*36e5);return ymd(d)+'T'+pad(J(d).getUTCHours())+':00';};
  function judge(k,p,ctx){
    const h=p.h,best=(rs,f)=>{let b={s:0,r:null};for(const r of rs){if(r.T==null)continue;const s=f(r);if(s>b.s||(!b.r&&s>=0))b={s,r};}return b;};
    const mday=ctx.morning;
    if(k==='unkai')return best(rows(h,hstr(mday,4),hstr(mday,8)),r=>{const fog=r.rh>=95||(r.vis!=null&&r.vis<=1000)||r.lo>=70,near=r.rh>=88||r.lo>=40,mh=Math.max(r.mi,r.hi);
      return fog&&r.w<=2.5&&mh<=30?3:(fog||near)&&r.w<=4&&mh<=60?2:near?1:0;});
    if(k==='dd')return best(rows(h,hstr(mday,5),hstr(mday,9)),r=>r.T<=-20&&r.w<=2&&r.c<=30?3:r.T<=-15&&r.w<=3&&r.c<=50?2:(r.T<=-10&&r.w<=2&&r.c<=30)?2:r.T<=-10?1:0);
    if(k==='muhyo')return best(rows(h,hstr(mday,4),hstr(mday,10)),r=>r.T<=-10&&r.rh>=90&&r.w<=5?3:r.T<=-5&&r.rh>=90&&r.w<=5?2:r.T<=-3&&r.rh>=85?1:0);
    if(k==='asa'||k==='yuu'){
      const day=k==='asa'?mday:ctx.evening,di=p.d.time.indexOf(day);if(di<0)return {s:0,r:null};
      const ev=(k==='asa'?p.d.sunrise:p.d.sunset)[di];const hh=+ev.slice(11,13);
      const rs=rows(h,day+'T'+pad(hh-1)+':00',day+'T'+pad(hh+2)+':00');
      const b=best(rs,r=>{const mh=Math.max(r.mi,r.hi);return r.lo<=30&&mh>=30&&mh<=80?3:r.lo<=50&&mh>=15&&mh<=90?2:r.c<=20?1:0;});b.ev=ev.slice(11,16);return b;}
    if(k==='star'){
      const rs=rows(h,hstr(ctx.night,21),hstr(ctx.night,27));if(!rs.length)return {s:0,r:null};
      const avg=rs.reduce((a,r)=>a+r.c,0)/rs.length;let s=avg<=10?3:avg<=25?2:avg<=45?1:0;
      if(ctx.moon>.6&&s>0)s--;return {s,r:{...rs[0],c:Math.round(avg)},moon:ctx.moon};}
    return {s:0,r:null};
  }
  const why=(k,b)=>{const r=b.r;if(!r)return '';const hh=r.t?+r.t.slice(11,13)+'時':'';
    if(k==='unkai')return `${hh} 湿度${r.rh}%・低い雲${r.lo}%・風${f1(r.w)}m/s・上空の雲${Math.max(r.mi,r.hi)}%`;
    if(k==='dd')return `${hh} ${f1(r.T)}℃・風${f1(r.w)}m/s・雲${r.c}%`;
    if(k==='muhyo')return `${hh} ${f1(r.T)}℃・湿度${r.rh}%・風${f1(r.w)}m/s`;
    if(k==='asa'||k==='yuu')return `${k==='asa'?'日の出':'日の入り'} ${b.ev}・低い雲${r.lo}%・中〜上空の雲${Math.max(r.mi,r.hi)}%`;
    if(k==='star')return `夜の雲の量 平均${r.c}%${b.moon>.6?'・月が明るい':''}`;return '';};
  async function viewCalc(){
    const v=await viewData();
    let moon=0;try{await lib('astro');const A=window.Astronomy;moon=A.Illumination(A.Body.Moon,new Date(Date.now()+3*36e5)).phase_fraction;}catch(e){}
    const j=J(new Date()),today=ymd(new Date()),tom=ymd(new Date(Date.now()+864e5)),yes=ymd(new Date(Date.now()-864e5));
    const ctx={morning:j.getUTCHours()<7?today:tom,evening:j.getUTCHours()<18?today:tom,night:j.getUTCHours()<3?yes:today,moon};
    const res={};for(const k in VK)res[k]=[];
    VSP.forEach((s,i)=>{const p=v.pts[i];if(!p)return;for(const k of s.k){const b=judge(k,p,ctx);res[k].push({s,b});}});
    for(const k in res)res[k].sort((a,b)=>b.b.s-a.b.s);
    return {v,ctx,res,today,tom};
  }
  const VIEW={lay:null,
    async on(){
      if(map.getZoom()<5.5)map.fitBounds(HB);
      $('#scLeg').innerHTML=LVT.map((t,i)=>`<span><i class="scdot" style="background:${LVC[i]}"></i>${t}</span>`).join('');
      $('#scPanel').innerHTML='<div id="scView"><p class="wait">予報を読み込んでいます…</p></div><div id="scPano"></div>';window.NatureBlend.pano($('#scPano'));
      let C;try{C=await viewCalc();}catch(e){$('#scView').innerHTML=`<p class="err">予報を取得できませんでした。${esc(window.NatureApi.msg(e))}。</p>`;return;}
      if(cur!==this)return;
      const {v,ctx,res,today,tom}=C;
      const dayLab=d=>d===today?'今日':d===tom?'明日':md(jdate(d));
      const wlab={unkai:dayLab(ctx.morning),dd:dayLab(ctx.morning),muhyo:dayLab(ctx.morning),asa:dayLab(ctx.morning),yuu:dayLab(ctx.evening),star:dayLab(ctx.night)};
      $('#scView').innerHTML=`${Api.note(v)||`<p class="scwhen">${Api.when(v)}</p>`}<div class="scvgrid">${Object.entries(VK).map(([k,V])=>{const top=res[k][0];return `<article class="scvc" style="--lc:${LVC[top?top.b.s:0]}"><h4>${V.t}<small>${wlab[k]}の${V.w}</small></h4>
${res[k].map(x=>`<div class="scvr"><span class="scdot" style="background:${LVC[x.b.s]}"></span><button type="button" data-ll="${x.s.lat},${x.s.lon}">${esc(x.s.n)}</button><b>${LVT[x.b.s]}</b>${x.b.s>=2?`<small>${esc(why(k,x.b))}</small>`:''}</div>`).join('')}</article>`;}).join('')}</div>`;
      $('#scView').onclick=e=>{const b=e.target.closest('[data-ll]');if(!b)return;const [a,o]=b.dataset.ll.split(',').map(Number);map.flyTo([a,o],9,{duration:1});};
      if(this.lay)map.removeLayer(this.lay);this.lay=L.layerGroup().addTo(map);
      VSP.forEach(s=>{const items=Object.keys(VK).map(k=>{const x=res[k].find(y=>y.s===s);return x?{k,b:x.b}:null;}).filter(Boolean);const mx=Math.max(...items.map(x=>x.b.s));
        L.circleMarker([s.lat,s.lon],{radius:9,weight:2,color:'#fff',fillColor:LVC[mx],fillOpacity:1}).bindTooltip(s.n,{direction:'top'})
          .bindPopup(`<div class="scpp"><b>${esc(s.n)}</b>${items.map(x=>`<br>${VK[x.k].t}：<b>${LVT[x.b.s]}</b>`).join('')}</div>`).addTo(this.lay);});
    },
    off(){if(this.lay){map.removeLayer(this.lay);this.lay=null;}}
  };

  /* ---------- 今日のひとこと（いろいろな話題を少しずつ集める） ---------- */
  async function today(){
    const box=$('#scToday'),chips=[],jobs=[];let done=false;
    const put=()=>{box.innerHTML=chips.length?chips.sort((a,b)=>a.o-b.o).map(c=>`<button type="button" class="sctc" data-m="${c.m}">${c.h}</button>`).join(''):`<span class="sctl0">${done?'いまの情報を取得できませんでした。通信を確かめて、再読み込みしてください。':'読み込み中…'}</span>`;};
    const add=(o,m,h)=>{chips.push({o,m,h});put();};
    jobs.push(amedas().then(d=>{const a=d.list.map(s=>({s,v:val(s,'temp')})).filter(x=>x.v!=null).sort((x,y)=>x.v-y.v);
      if(a.length)add(1,'ground',`いま一番寒い <b>${esc(a[0].s.n)} ${f1(a[0].v)}℃</b>`);
      const sn=d.list.map(s=>({s,v:val(s,'snow24h')})).filter(x=>x.v>0).sort((x,y)=>y.v-x.v);if(sn.length)add(2,'ground',`24時間の降雪 <b>${esc(sn[0].s.n)} ${r0(sn[0].v)}cm</b>`);}).catch(()=>{}));
    jobs.push(quakes().then(q=>{const r=q.filter(e=>Date.now()-e.t.getTime()<864e5);if(r.length){const m=r.reduce((a,b)=>b.mag>a.mag?b:a);add(4,'earth',`24時間の地震 <b>${r.length}回</b>（最大 M${m.mag.toFixed(1)} ${esc(m.place)}）`);}}).catch(()=>{}));
    jobs.push(volcanoes().then(v=>{const w=v.filter(x=>x.w);if(w.length)add(5,'earth',`噴火警報 <b>${w.map(x=>esc(x.n)).join('・')}</b>`);}).catch(()=>{}));
    jobs.push(getJSON('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json').then(a=>{const r=a[a.length-1],k=+(Array.isArray(r)?r[1]:r.Kp);if(isFinite(k))add(6,'sky',`オーロラ指数 <b>Kp ${k.toFixed(1)}</b>${k>=7?'（北海道でもチャンス！）':''}`);}).catch(()=>{}));
    try{const {ps}=await getPasses();
      const nx=ps.find(p=>p.visible&&p.end.getTime()>Date.now());
      if(nx)add(3,'sky',`ISSが見える <b>${md(nx.start)} ${hm(nx.start)}</b>（${dir8(nx.vis[0].az)}→${dir8(nx.vis[nx.vis.length-1].az)}）`);
      const A=window.Astronomy,f=A.Illumination(A.Body.Moon,new Date()).phase_fraction;add(7,'sky',`月 <b>輝き${Math.round(f*100)}%</b>${f<.25?'（星空のチャンス）':''}`);
    }catch(e){}
    await Promise.all(jobs);done=true;put();   /* 全部終わっても1つもなければ、取得できなかったと書く */
  }

  /* ---------- これから36時間の見どころ（時間順） ---------- */
  let lineItems=[],lineSeq=0;
  async function timeline(){
    const my=++lineSeq,now=Date.now(),end=now+36*36e5,items=[],o=SKY.obs();
    const add=(t,m,title,sub,lv,ll)=>{const ms=+t;if(ms>now-30*60e3&&ms<end)items.push({t:new Date(ms),m,title,sub,lv,ll});};
    const render=done=>{if(my!==lineSeq)return;
      items.sort((x,y)=>x.t-y.t);lineItems=items;
      const today=ymd(new Date()),tom=ymd(new Date(Date.now()+864e5));
      /* パソコンは2行に収める（列の数＝件数の半分） */
      $('#scLine').style.setProperty('--cols',String(Math.max(4,Math.ceil((items.length+(done?0:1))/2))));
      $('#scLine').innerHTML=items.map((x,i)=>{const d=ymd(x.t);return `<li><button type="button" data-i="${i}" style="--lc:${x.lv<0?'#d9a21b':LVC[x.lv]}"><time>${d===today?'今日':d===tom?'明日':md(x.t)} <b>${hm(x.t)}</b></time><strong>${esc(x.title)}</strong><small>${esc(x.sub)}</small></button></li>`;}).join('')
        +(done?(items.length?'':'<li class="sctl0">この36時間の見どころは出せませんでした。</li>'):'<li class="sctl0">計算中…</li>');};
    try{
      await lib('astro');
      const A=window.Astronomy,ob=new A.Observer(o.lat,o.lon,0);
      for(const [dir,name] of [[-1,'日の入り'],[1,'日の出']]){let from=new Date(now-30*60e3);
        for(let i=0;i<2;i++){const r=A.SearchRiseSet(A.Body.Sun,ob,dir,from,2);if(!r)break;add(r.date,'sky',name,o.n,-1);from=new Date(r.date.getTime()+36e5);}}
      for(const m of METEORS){const y=J(new Date()).getUTCFullYear();for(const yy of [y,y+1]){const p=new Date(`${yy}-${pad(m[1])}-${pad(m[2])}T23:00:00+09:00`);add(p,'sky',m[0]+'のピーク',m[3],3);}}
      render(false);
    }catch(e){}
    await Promise.all([
      getPasses().then(({ps})=>{for(const p of ps)if(p.visible&&p.end.getTime()>now)add(p.start,'sky','ISSが通る',`${dir8(p.vis[0].az)}の空から${dir8(p.vis[p.vis.length-1].az)}へ・最高${Math.round(p.maxVis.el)}°`,p.maxVis.el>=40?3:2);render(false);}).catch(()=>{}),
      viewCalc().then(({v,ctx,res})=>{
        for(const k in VK){const top=res[k][0];if(!top||top.b.s<2)continue;
          let t;
          if(k==='star')t=Math.max(now,+new Date(ctx.night+'T21:00:00+09:00'));
          else if(k==='asa'||k==='yuu')t=new Date((k==='asa'?ctx.morning:ctx.evening)+'T'+top.b.ev+':00+09:00');
          else t=new Date(top.b.r.t+':00+09:00');
          const others=res[k].filter(x=>x!==top&&x.b.s>=2).length;
          add(t,'view',VK[k].t+'のチャンス',`${top.s.n}${others?` ほか${others}`:''}${v.stale?`（${Api.ago(v.at)}の古い予報）`:''}`,top.b.s,[top.s.lat,top.s.lon]);}
        render(false);}).catch(()=>{})
    ]);
    render(true);
  }
  $('#scLine').onclick=e=>{const b=e.target.closest('[data-i]');if(!b)return;const x=lineItems[+b.dataset.i];if(!x)return;
    if(st.mode!==x.m)setMode(x.m);
    $('#scMapW').scrollIntoView({behavior:'smooth',block:'start'});
    if(x.ll)setTimeout(()=>map.flyTo(x.ll,9,{duration:1}),600);};

  /* ---------- 地図の全画面 ---------- */
  let full=false;
  /* スマホ・タブレットでは、指1本はページのスクロールに使う（地図は2本指か全画面で動かす） */
  const touch=window.matchMedia('(pointer:coarse)').matches;
  const dragSet=()=>{for(const m of [map,map2])if(m&&m.dragging){if(touch&&!full)m.dragging.disable();else m.dragging.enable();}};
  function setFull(on){
    if(on===full)return;full=on;
    if(on)window.NatureBack.open('scope',()=>setFull(false));else window.NatureBack.done('scope');
    $('#scMapW').classList.toggle('scfull',on);document.documentElement.classList.toggle('scnoscroll',on);
    const b=$('#scFs');b.textContent=on?'閉じる':'全画面';b.setAttribute('aria-pressed',String(on));
    dragSet();
    setTimeout(resize,60);
  }
  $('#scFs').onclick=()=>setFull(!full);
  /* 長い一覧の「もっと見る」（地震） */
  /* 時間ごとの表を開く・閉じる（地図の吹き出しの中は、押した知らせが外へ届かないので、先に受け取る） */
  el.addEventListener('click',e=>{
    const h=e.target.closest('[data-hr]');if(h){map.closePopup();HR.ground(h.dataset.hr,true);return;}
    if(e.target.closest('[data-x]')){HR.close();$('#scMapW').scrollIntoView({block:'nearest'});return;}
    const n=e.target.closest('[data-sn]');if(n&&HR.sel){SKY.nsel=+n.dataset.sn;SKY.stars();}
  },true);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-old]');if(b){b.previousElementSibling.classList.add('all');b.remove();}});
  $('#scFsM').onclick=e=>{const b=e.target.closest('[data-m]');if(b&&b.dataset.m!==st.mode)setMode(b.dataset.m);};
  document.addEventListener('keydown',e=>{if(!full)return;
    if(e.key==='Escape')setFull(false);
    else if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&!$('#scTb').hidden&&e.target.id!=='scRange'){e.preventDefault();TB.stop();TB.go(TB.i+(e.key==='ArrowLeft'?-1:1));}});

  /* ---------- 発見ノート（この端末の中だけに保存） ---------- */
  const FINDS=[
    ['drift','宇宙','衛星写真で流氷','1〜3月、「雪と氷を強調」でオホーツク海を見る'],
    ['snowjp','宇宙','雪をかぶった北海道','雲の少ない日の衛星写真を探す。日付を動かして晴れの日を見つけよう'],
    ['citylight','宇宙','夜の街の明かり','「夜の明かり」で札幌・旭川・函館を探す'],
    ['stripe','上空','筋になった雪雲','冬型の日に、ひまわりの早回しで日本海を見る'],
    ['cold','地上','−20℃以下の朝','アメダスで−20℃を見つける。現地で体験できたらすごい'],
    ['iss','星空','国際宇宙ステーション','「次に見えるISS」の時刻に空を見上げる'],
    ['meteor','星空','流れ星','流星群の夜、暗い場所で30分は空を見る'],
    ['milky','星空','天の川','月のない晴れた夜、街の明かりから離れる'],
    ['aurora','星空','低緯度オーロラ','Kpが7以上の夜、北の空を写真に撮る（まれ）'],
    ['unkai','絶景','雲海','早朝、峠や展望台へ。風の弱い晴れた朝がねらい目'],
    ['dd','絶景','ダイヤモンドダスト','−10℃以下の晴れた朝、太陽の方向がキラキラ'],
    ['pillar','絶景','サンピラー（太陽柱）','寒い朝夕、太陽から上に伸びる光の柱'],
    ['muhyo','絶景','霧氷','寒くて湿った朝、木の枝に白い氷'],
    ['moru','絶景','赤く染まる雪山','晴れた朝、日の出の直前直後に西の山を見る'],
    ['yuu','絶景','燃えるような夕焼け','高い雲があって西の低い空が空いている夕方'],
    ['volc','大地','火山の噴煙','噴煙が見える山を、遠くの展望の場所から'],
  ];
  const LOGK='nature.scope.log';
  const logGet=()=>LS.get(LOGK)||{};
  function logDraw(){
    const L0=logGet(),n=FINDS.filter(f=>L0[f[0]]).length;
    $('#scLogN').textContent=`${n} / ${FINDS.length}`;
    $('#scLogB').innerHTML=`<div class="scbar" role="img" aria-label="${FINDS.length}個中${n}個"><i style="width:${n/FINDS.length*100}%"></i></div>
<p class="note">自分で見つけたら「見つけた！」を押して、図鑑のように埋めていきます。記録はこの端末の中だけに保存します。</p>
<div class="scfinds">${FINDS.map(([id,cat,name,how])=>{const r=L0[id];return `<article class="scfind${r?' got':''}"><small>${cat}</small><h4>${name}</h4><p>${how}</p>
${r?`<p class="scgot">${esc(r.d)} に発見</p><input type="text" maxlength="40" placeholder="ひとことメモ（場所など）" value="${esc(r.m||'')}" data-memo="${id}" aria-label="${name}のメモ"><button type="button" class="scundo" data-undo="${id}">取り消す</button>`:`<button type="button" class="btn primary" data-got="${id}">見つけた！</button>`}</article>`;}).join('')}</div>`;
  }
  $('#scLog').addEventListener('click',e=>{
    const g=e.target.closest('[data-got]'),u=e.target.closest('[data-undo]');
    if(!g&&!u)return;
    const L0=logGet();
    if(g){const j=J(new Date());L0[g.dataset.got]={d:`${j.getUTCFullYear()}/${j.getUTCMonth()+1}/${j.getUTCDate()}`,m:''};}
    else delete L0[u.dataset.undo];
    LS.set(LOGK,L0);logDraw();
  });
  $('#scLog').addEventListener('change',e=>{const i=e.target.closest('[data-memo]');if(!i)return;const L0=logGet();if(L0[i.dataset.memo]){L0[i.dataset.memo].m=i.value;LS.set(LOGK,L0);}});

  /* ---------- 切り替え ---------- */
  const M={sat:SAT,cloud:CLD,ground:GRD,earth:ERT,sky:SKY,view:VIEW};
  let cur=null;
  function setMode(k){
    if(cur&&cur.off)cur.off();
    HR.close();
    st.mode=k;LS.set('nature.scope.mode',k);
    el.querySelectorAll('.scmode').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.m===k)));
    el.querySelectorAll('#scFsM button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.m===k)));
    msg('');$('#scLab1').hidden=true;
    if(k!=='sat')map.addLayer(base);
    $('#scMapW').classList.toggle('sclight',['ground','earth','view'].includes(k));
    cur=M[k];cur.on();
  }
  el.querySelector('.scmodes').onclick=e=>{const b=e.target.closest('[data-m]');if(b&&b.dataset.m!==st.mode)setMode(b.dataset.m);};
  $('#scToday').onclick=e=>{const b=e.target.closest('[data-m]');if(b){if(b.dataset.m!==st.mode)setMode(b.dataset.m);$('#scMapW').scrollIntoView({behavior:'smooth',block:'start'});}};
  map.addLayer(base);
  map.on('zoomend',()=>GRD.thin());
  window.NatureBand.set('scope',{STARS,CONS});
  setMode(st.mode);
  logDraw();
  dragSet();
  setTimeout(()=>{today();timeline();},600);
  let lineAt=Date.now();
  el._show=()=>{setTimeout(resize,60);if(Date.now()-lineAt>30*60e3){lineAt=Date.now();timeline();}};
}
window.NaturePages.scope={mount,show(){const s=document.getElementById('pg-scope');if(s&&s._show)s._show();}};
})();
