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
  return {esc,fmtE,yamapURL,yamapMtURL,mapURL,gmapNavURL,fmtMin};
})();

/* 出発地。初めは「秀岳荘 白石店」（お店の位置）。
   変えた場所は、この端末のブラウザの中（localStorage）にだけ、約1km四方に丸めて保存する。公開ファイルには入れない。
   Nature SPOTS と Nature Mt.DATA が同じ出発地を使う。 */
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
  const URBAN_KMH=25;   /* 札幌市内の平均の速さ(km/h)。選べない固定の設定（少し時間がかかる） */
  const SAP={lat:43.0687,lon:141.3508,r:9};
  let st={key:'',map:new Map()},detour=1.4;
  const dest=m=>{const t=(m.th||[]).find(x=>x.kind==='t')||(m.th||[])[0];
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
  const SK=k=>'nature.drive3.'+k;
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
    /* 移動時間 = 道のり÷45km/h + 札幌市内を通る分の上乗せ（設定で変わる） */
    const ex=extraPerKm();
    drive.forEach(v=>{v.min=v.km/KMH*60+Math.min(v.ukm||0,v.km)*ex;});
    /* 道のり÷直線距離の中央値（SPOTS の地図の輪の大きさに使う） */
    const rs=[];for(const m of list){const v=drive.get(m.id),d=dest(m);if(v&&!v.approx){const s=hav(home.lat,home.lon,d.lat,d.lon);if(s>5)rs.push(v.km/s);}}
    if(rs.length>=8){rs.sort((a,b)=>a-b);detour=Math.min(2,Math.max(1.1,rs[rs.length>>1]));}else detour=1.4;
    return drive;
  }
  return {KMH,URBAN_KMH,dest,hav,ensure,detour:()=>detour,
    key:()=>{const h=window.NatureHome.get();return h.lat+','+h.lon;}};
})();