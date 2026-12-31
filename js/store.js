/* データ置き場（data フォルダ）から読む共通部品と、ページ共通の小さな道具。
   どのページからも NatureData.load('mountains') のように呼ぶ。
   - 同じデータは1回だけ読み込み、他のページと使い回す（通信も表示も軽くなる）
   - データのファイルは data/名前.json に置く（例：data/mountains.json）
   - ファイルを直したら index.html の NV を変えて、古いデータが残らないようにする */
window.NatureData=(()=>{
  const V=window.NV?'?v='+window.NV:'';
  const cache={};
  function load(name){
    if(!cache[name])cache[name]=fetch('data/'+name+'.json'+V).then(r=>{
      if(!r.ok)throw new Error(name+' '+r.status);return r.json();
    }).catch(e=>{delete cache[name];throw e;});
    return cache[name];
  }
  return {load};
})();

window.NatureUtil=(()=>{
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtE=n=>n==null?'—':Math.round(n).toLocaleString('ja-JP');
  /* 雪で降った水1mmが、積もって何cmになるか（気温で変える）。2026年12月25〜30日の道内アメダス114地点の24時間降雪に合わせた値。
     FORECAST の fcore.js にも同じ式がある（Node でも使うため）。片方を変えたら両方を直す */
  const snowRate=t=>t>=-4?1.2:t<=-10?1.7:1.2+(-4-t)/6*.5;
  /* 本州などにも同じ名前の山がある山は、検索に「北海道」を足す */
  const AMBIG=new Set(['赤岳','黒岳','緑岳','神威岳','白雲岳','愛別岳','手稲山','北海道駒ヶ岳']);
  const yamapURL=name=>'https://yamap.com/search/activities?keyword='+encodeURIComponent(AMBIG.has(name)?(name==='北海道駒ヶ岳'?'駒ヶ岳':name)+' 北海道':name);
  /* YAMAPの「山の情報」（コース・登山口・みんなの記録のまとめ）の検索 */
  const yamapMtURL=name=>'https://yamap.com/search/mountains?keyword='+encodeURIComponent(AMBIG.has(name)?(name==='北海道駒ヶ岳'?'駒ヶ岳':name)+' 北海道':name);
  const mapURL=(lat,lon)=>'https://maps.gsi.go.jp/#13/'+(+lat).toFixed(5)+'/'+(+lon).toFixed(5)+'/';
  /* Googleマップで、その場所まで車で行く道案内を開く（今いる場所からのルート） */
  const gmapNavURL=(lat,lon)=>'https://www.google.com/maps/dir/?api=1&destination='+(+lat).toFixed(6)+','+(+lon).toFixed(6)+'&travelmode=driving';
  /* 分 → 「約2時間30分」（5分単位に丸める） */
  const fmtMin=m=>{const t=Math.max(5,Math.round(m/5)*5),h=Math.floor(t/60),r=t%60;return '約'+(h?h+'時間':'')+(r||!h?r+'分':'');};
  /* 名前で探すときの、表記のゆれをそろえる（カタカナ・ひらがな、全角・半角、大文字・小文字、「ヶ」と「ケ」、空白） */
  const fold=s=>String(s==null?'':s).normalize('NFKC').toLowerCase().replace(/[\s・･]/g,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/ゖ/g,'け');
  return {fold,snowRate,esc,fmtE,yamapURL,yamapMtURL,mapURL,gmapNavURL,fmtMin};
})();

/* 隠しポップアップ（小窓）。見た目はそのままの文字や札に data-tip="名前" を付けると、押したときに小窓が出る。
   中身は NatureTip.reg('名前', 要素=>HTML) で登録しておく（HTMLを返す関数。null なら出さない）。
   閉じる：小窓の外を触る・スクロール（縦も横も）・画面の大きさが変わる・Esc・同じ所をもう一度押す。 */
window.NatureTip=(()=>{
  const fns={};let box=null,anc=null;
  function el(){
    if(box)return box;
    box=document.createElement('div');box.className='ntip';box.id='ntip';box.setAttribute('role','dialog');box.hidden=true;
    document.body.append(box);return box;
  }
  function place(){
    if(!box||box.hidden||!anc)return;
    const r=anc.getBoundingClientRect(),vw=document.documentElement.clientWidth,vh=window.innerHeight,m=8;
    box.style.left='0px';box.style.top='0px';box.style.maxHeight='';
    const w=box.offsetWidth;let h=box.offsetHeight;
    const below=vh-r.bottom-m*2,above=r.top-m*2,up=h>below&&above>below;
    const room=Math.max(140,up?above:below);if(h>room){box.style.maxHeight=room+'px';h=room;}
    box.style.left=Math.max(m,Math.min(r.left,vw-w-m))+'px';
    box.style.top=(up?r.top-h-6:r.bottom+6)+'px';
  }
  function close(){if(!box||box.hidden)return;box.hidden=true;if(anc)anc.setAttribute('aria-expanded','false');anc=null;}
  function open(a,html){
    const b=el();if(anc&&anc!==a)anc.setAttribute('aria-expanded','false');
    /* ポップアップ（dialog）や全画面の中から開いたときは、その中に置く（外に置くと後ろに隠れるため） */
    const host=a.closest('dialog[open]')||(document.fullscreenElement&&document.fullscreenElement.contains(a)?document.fullscreenElement:document.body);if(b.parentNode!==host)host.append(b);
    anc=a;b.innerHTML=html;b.hidden=false;b.scrollTop=0;a.setAttribute('aria-expanded','true');
    if(a.getAttribute('aria-label'))b.setAttribute('aria-label',a.getAttribute('aria-label'));else b.setAttribute('aria-label',a.textContent.trim().slice(0,40));
    place();
  }
  function toggle(a){
    if(anc===a&&box&&!box.hidden){close();return;}
    const f=fns[a.dataset.tip];if(!f)return;
    let h=null;try{h=f(a);}catch(e){h=null;}
    if(h)open(a,h);else close();
  }
  const inBox=t=>box&&t&&t.nodeType===1&&box.contains(t);
  document.addEventListener('click',e=>{
    const a=e.target.closest&&e.target.closest('[data-tip]');
    /* 先に受け取って止める（カードやマスの「押すと開く」動きより、小窓を優先する） */
    if(a&&!inBox(a)&&fns[a.dataset.tip]){e.preventDefault();e.stopPropagation();toggle(a);return;}
    /* 小窓の中のボタンに data-tipx を付けると、押したあと小窓を閉じる */
    if(inBox(e.target)&&e.target.closest('[data-tipx]'))setTimeout(close,0);
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&box&&!box.hidden){const a=anc;close();if(a&&a.focus)a.focus();return;}
    if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('[data-tip]:not(button):not(a)')){e.preventDefault();toggle(e.target);}
  });
  document.addEventListener('pointerdown',e=>{if(box&&!box.hidden&&!inBox(e.target)&&!(anc&&anc.contains(e.target)))close();},true);
  document.addEventListener('scroll',e=>{if(box&&!box.hidden&&!inBox(e.target))close();},true);
  document.addEventListener('touchmove',e=>{if(box&&!box.hidden&&!inBox(e.target))close();},{capture:true,passive:true});
  window.addEventListener('resize',close);
  /* 見た目を変えずに、押せる（キーボードでも選べる）ようにする */
  function mark(a,key){if(!a)return;a.dataset.tip=key;if(!/^(BUTTON|A)$/.test(a.tagName))a.tabIndex=0;a.setAttribute('aria-expanded','false');}
  /* 中身を後から差し替える（データの読み込みを待ったときなど）。その要素の小窓が開いたままのときだけ */
  function refresh(a){if(anc===a&&box&&!box.hidden){const f=fns[a.dataset.tip];let h=null;try{h=f&&f(a);}catch(e){}if(h){box.innerHTML=h;place();}}}
  return {reg:(k,f)=>{fns[k]=f;},mark,close,open,refresh,isOpen:()=>!!box&&!box.hidden};
})();

/* 見出しの横の「?」。押すと説明が小窓で出る（説明は画面に出しっぱなしにしない）。NatureQ('説明のHTML') をそのまま画面のHTMLに入れて使う */
window.NatureQ=(html,label='説明')=>`<button type="button" class="tq" data-tip="q" aria-label="${label}" aria-expanded="false">?</button><template>${html}</template>`;
window.NatureTip.reg('q',a=>{const t=a.nextElementSibling;return t&&t.tagName==='TEMPLATE'?`<div class="tqb">${t.innerHTML}</div>`:null;});

/* 出発地。初めは「秀岳荘 白石店」（お店の位置）。
   変えた場所は、この端末のブラウザの中（localStorage）にだけ、約1km四方に丸めて保存する。公開ファイルには入れない。
   Nature Mt.DATA が使う（変更も Mt.DATA のページで行う）。 */
window.NatureHome=(()=>{
  const K='nature.home.v1';
  const DEFAULT={lat:43.05198,lon:141.40424,label:'秀岳荘 白石店（札幌市白石区）'};
  const rd=v=>Math.round(v*100)/100;
  let saved=null;
  try{const s=JSON.parse(localStorage.getItem(K));if(s&&isFinite(s.lat)&&isFinite(s.lon))saved=s;}catch(e){}
  return {
    DEFAULT,
    get(){return saved||DEFAULT;},
    isCustom(){return !!saved;},
    set(h){saved={lat:rd(h.lat),lon:rd(h.lon),label:h.label};try{localStorage.setItem(K,JSON.stringify(saved));}catch(e){}return saved;},
    reset(){saved=null;try{localStorage.removeItem(K);}catch(e){}return DEFAULT;}
  };
})();

/* 出発地から各山の登山口までの「下道の移動時間」の目安。
   道案内の無料サービス（OSRM）で道のりを出し、平均 45km/h で割る。使えないときは「直線×1.4」の概算。
   札幌市の中心部（札幌駅から半径9km）を通る分は、時速25kmで走る前提で、一律に時間を足す（選択式ではない）。
   結果は、そのタブの中（sessionStorage）に出発地ごとに覚える。 */
window.NatureDrive=(()=>{
  const KMH=45,OSRM='https://router.project-osrm.org/table/v1/driving/';
  const WINTER=1.3;     /* 11〜4月は雪道のぶん、所要時間を約1.3倍にする */
  const winter=()=>{const m=new Date(Date.now()+9*36e5).getUTCMonth()+1;return m>=11||m<=4;};
  const roadNote=()=>winter()?'冬道の目安':'下道の目安';
  const URBAN_KMH=25;   /* 札幌市内の平均の速さ(km/h)。選べない固定の設定（少し時間がかかる） */
  const SAP={lat:43.0687,lon:141.3508,r:9};
  let st={key:'',map:new Map()},detour=1.4;
  /* 車で行く先：登山口（t）→ 車で行ける最寄りの拠点（b）→ なければ山に近い道路。歩いてしか行けない山小屋（foot）は使わない */
  const road=m=>{const L=(m.th||[]).filter(x=>!x.foot);return L.find(x=>x.kind==='t')||L[0]||null;};
  const toTh=m=>!!(m.th||[]).some(x=>x.kind==='t');   /* 登山口の位置を確かめてある山か */
  const toLabel=m=>toTh(m)?'登山口まで':'近くの道路まで';
  const dest=m=>{const t=road(m);
    return t?{lat:t.lat,lon:t.lon,label:t.name,kind:t.kind}:{lat:m.lat,lon:m.lon,label:'山の近くの道路',kind:'p'};};
  const hav=(a,b,c,d)=>{const R=6371,x=Math.PI/180,dl=(c-a)*x,dn=(d-b)*x,q=Math.sin(dl/2)**2+Math.cos(a*x)*Math.cos(c*x)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(q));};
  /* 出発地→登山口の直線が、札幌中心部の円を通る長さ(km)×1.3（道のり換算） */
  function chord(a,b,c,d){
    const kx=111.32*Math.cos(SAP.lat*Math.PI/180),ky=111;
    const x1=(b-SAP.lon)*kx,y1=(a-SAP.lat)*ky,x2=(d-SAP.lon)*kx,y2=(c-SAP.lat)*ky,dx=x2-x1,dy=y2-y1,A=dx*dx+dy*dy;
    if(A<1e-9)return 0;
    const B=2*(x1*dx+y1*dy),C=x1*x1+y1*y1-SAP.r*SAP.r,D=B*B-4*A*C;if(D<=0)return 0;
    const s=Math.sqrt(D),lo=Math.max(0,(-B-s)/(2*A)),hi=Math.min(1,(-B+s)/(2*A));
    return hi>lo?(hi-lo)*Math.sqrt(A)*1.3:0;
  }
  const extraPerKm=()=>60/URBAN_KMH-60/KMH;   /* 市内1kmあたりに足す分（分） */
  const SK=k=>'nature.drive4.'+k;
  async function ensure(list){
    const home=window.NatureHome.get(),key=home.lat+','+home.lon;
    if(st.key!==key){const c=(()=>{try{return JSON.parse(sessionStorage.getItem(SK(key)))||{};}catch(e){return {};}})();st={key,map:new Map(Object.entries(c))};}
    const cur=st,drive=cur.map;
    const need=list.filter(m=>!drive.has(m.id));
    for(let i=0;i<need.length;i+=90){
      const part=need.slice(i,i+90),ds=part.map(dest);
      let km=null;
      try{
        const u=OSRM+[home.lon+','+home.lat,...ds.map(d=>d.lon+','+d.lat)].join(';')+'?sources=0&annotations=distance';
        const ac=new AbortController(),t=setTimeout(()=>ac.abort(),20000);
        try{const j=await fetch(u,{signal:ac.signal}).then(r=>r.json());if(j.code==='Ok'&&j.distances&&j.distances[0])km=j.distances[0].slice(1).map(v=>v==null?null:v/1000);}finally{clearTimeout(t);}
      }catch(e){km=null;}
      part.forEach((m,k)=>{
        const d=ds[k];let v=km&&km[k]!=null?km[k]:null,approx=false;
        if(v==null){v=hav(home.lat,home.lon,d.lat,d.lon)*1.4;approx=true;}
        drive.set(m.id,{km:v,approx,ukm:chord(home.lat,home.lon,d.lat,d.lon)});
      });
    }
    try{const o={};drive.forEach((v,k)=>o[k]={km:v.km,approx:v.approx,ukm:v.ukm});sessionStorage.setItem(SK(cur.key),JSON.stringify(o));}catch(e){}
    /* 移動時間 =（道のり÷45km/h + 札幌市内を通る分の上乗せ）×（11〜4月は1.3） */
    const ex=extraPerKm();
    const wx=winter()?WINTER:1;
    drive.forEach(v=>{v.min=(v.km/KMH*60+Math.min(v.ukm||0,v.km)*ex)*wx;});
    /* 道のり÷直線距離の中央値（SPOTS の地図の輪の大きさに使う） */
    const rs=[];for(const m of list){const v=drive.get(m.id),d=dest(m);if(v&&!v.approx){const s=hav(home.lat,home.lon,d.lat,d.lon);if(s>5)rs.push(v.km/s);}}
    if(rs.length>=8){rs.sort((a,b)=>a-b);detour=Math.min(2,Math.max(1.1,rs[rs.length>>1]));}else detour=1.4;
    return drive;
  }
  return {KMH,URBAN_KMH,winter,roadNote,dest,road,toTh,toLabel,hav,ensure,detour:()=>detour,
    key:()=>{const h=window.NatureHome.get();return h.lat+','+h.lon;}};
})();