/* Nature FORECAST の中身：データの取得 → 数値の解析 → 文章づくり。画面は js/forecast.js。
   ブラウザでも Node（tools/build-forecast.mjs・tools/test-forecast.mjs）でも、同じこのファイルを使う。
   - 取得：fetchSyn（天気図用の格子・海面水温・モデルの計算時刻・気象庁の天気概況と天気図の一覧）
           fetchArea（エリアの複数地点 × 4つの予報モデル）、fetchObs（アメダスの実況）、fetchClim（過去10年）
   - 解析：synSteps（気圧配置）、analyzeArea（地点・日ごと・3時間ごとの数値。モデルごと＋中央値・範囲）
   - 文章：report（選んだ期間・テーマのレポート）。取得した数値から規則で組み立てる。AIは使わず、
           データにないことは書かない（足りない項目は「判断できません」と出す）。 */
(function(root){'use strict';
const JMA='https://www.jma.go.jp/bosai/';
const MODELS=[{id:'jma_seamless',sh:'気象庁'},{id:'ecmwf_ifs025',sh:'ECMWF'},{id:'gfs_seamless',sh:'GFS'},{id:'icon_seamless',sh:'ICON'}];
const RUNS=[['jma_msm','気象庁 MSM（日本周辺・約4日先まで）'],['jma_gsm','気象庁 GSM（全球）'],['ecmwf_ifs025','ECMWF IFS'],['ncep_gfs013','GFS'],['dwd_icon','ICON']];
const OFFICES={'011000':'宗谷地方','012000':'上川・留萌地方','013000':'網走・北見・紋別地方','014100':'釧路・根室・十勝地方','015000':'胆振・日高地方','016000':'石狩・空知・後志地方','017000':'渡島・檜山地方'};
const D16=['北','北北東','北東','東北東','東','東南東','南東','南南東','南','南南西','南西','西南西','西','西北西','北西','北北西'];
const D8=['北','北東','東','南東','南','南西','西','北西'];
const WD='日月火水木金土',RAD=Math.PI/180,DEG=180/Math.PI;
const dir16=d=>d==null?'—':D16[Math.round(((d%360)+360)%360/22.5)%16];
const dir8=d=>d==null?'—':D8[Math.round(((d%360)+360)%360/45)%8];

/* ---------- エリア ----------
   地点：[名前, 緯度, 経度, 標高m, 向き, 種類]。向き J=日本海側 P=太平洋側 O=オホーツク海側 I=内陸。種類 base=ふもと（なし＝山頂）
   位置・標高は data/mountains.json（国土地理院）と同じ値。ふもとは代表的な温泉・町の目安 */
const FACE={J:'日本海側',P:'太平洋側',O:'オホーツク海側',I:'内陸'};
/* 風上・風下の目安（風が吹いてくる方角の度数、北=0）。一般的な傾向で、個々の谷や尾根の効果は入れていない */
const FACE_RULE={
  J:{ww:[[235,15]],lee:[[60,200]],sea:'japan'},
  P:{ww:[[80,215]],lee:[[260,350]],sea:'pacific'},
  O:{ww:[[320,90]],lee:[[150,260]],sea:'okhotsk'},
  I:{ww:[[250,340]],lee:[],sea:'japan',weak:true},
};
const SEAS={japan:{n:'日本海（積丹半島の西）',lat:43.5,lon:139.5},okhotsk:{n:'オホーツク海（紋別の沖）',lat:44.8,lon:144.5},pacific:{n:'太平洋（襟裳岬の東）',lat:41.8,lon:143.5}};
const AREAS=[
  {id:'sapporo',name:'道央・札幌近郊',off:['016000'],
    geo:'札幌の西〜南に広がる山域です。余市岳・無意根山・手稲山は石狩湾や日本海に近く、北西の季節風の雪雲がかかりやすい位置にあります。漁岳・空沼岳など南側の山は支笏湖寄りで、冬型のときは西側の山より雪雲が弱まって届くことが多い地形です。',
    pts:[['余市岳',43.03274,141.01982,1488,'J'],['無意根山',42.93064,141.04068,1464,'J'],['漁岳',42.82114,141.23551,1318,'I'],['手稲山',43.07673,141.19262,1023,'J'],['定山渓（ふもと）',42.9668,141.1667,300,'I','base']]},
  {id:'niseko',name:'積丹・ニセコ・羊蹄山',off:['016000'],
    geo:'日本海に突き出た積丹半島と、ニセコ連峰・羊蹄山の山域です。北西の季節風が日本海から直接当たる位置にあり、道内でも雪の多い地域です。羊蹄山は周りに高い山のない独立峰で、山頂付近は風を遮るものがありません。',
    pts:[['ニセコアンヌプリ',42.875,140.65886,1308,'J'],['羊蹄山',42.8267,140.8114,1898,'J'],['積丹岳',43.27062,140.48039,1255,'J'],['倶知安（ふもと）',42.9017,140.7586,176,'J','base']]},
  {id:'shikotsu',name:'支笏・洞爺・樽前',off:['015000','016000'],
    geo:'支笏湖・洞爺湖のまわりの火山の山域です。太平洋に近く、冬型の北西風のときは風下側になって雪雲が弱まりやすい一方、太平洋側を進む低気圧のときは南〜東の湿った風で雪や雨が多くなりやすい位置です。',
    pts:[['恵庭岳',42.79323,141.28551,1320,'I'],['樽前山',42.69047,141.37677,1041,'P'],['徳舜瞥山',42.6341,141.13127,1309,'P'],['支笏湖温泉（ふもと）',42.7793,141.385,248,'I','base']]},
  {id:'mashike',name:'増毛・樺戸',off:['012000','016000'],
    geo:'日本海に面した増毛山地（暑寒別岳）と、石狩平野の北にある樺戸山地（ピンネシリ・樺戸山）です。北西〜北の季節風が日本海から直接当たり、雪の非常に多い山域です。',
    pts:[['暑寒別岳',43.71586,141.52295,1492,'J'],['ピンネシリ',43.49181,141.70674,1100,'J'],['暑寒荘（ふもと）',43.771,141.5087,316,'J','base']]},
  {id:'north',name:'道北・利尻',off:['011000','012000'],
    geo:'日本海に浮かぶ利尻島の利尻山と、名寄・下川〜北大雪北部の山です。利尻山は海に囲まれた独立峰で、どの方角の風も遮られずに当たります。内陸のピヤシリ山・天塩岳とは条件が大きく違うため、地点ごとに見てください。',
    pts:[['利尻山',45.18042,141.24138,1721,'J'],['ピヤシリ山',44.43367,142.58405,987,'I'],['天塩岳',43.96438,142.88799,1558,'I']]},
  {id:'daisetsu',name:'大雪山',off:['012000'],
    geo:'旭岳（北海道の最高峰）を中心とする広い高原状の山域です。標高1,500m付近から上は風を遮る木がほとんどありません。日本海からは離れていますが、北西の季節風の雪雲は石狩川に沿って上川盆地側から入ることがあります。',
    pts:[['旭岳',43.66354,142.85413,2291,'I'],['黒岳',43.69746,142.92027,1984,'I'],['トムラウシ山',43.52714,142.84858,2141,'I'],['石狩岳',43.54656,143.02226,1967,'I'],['層雲峡（ふもと）',43.7224,142.9475,670,'I','base']]},
  {id:'tokachi',name:'十勝岳連峰・東大雪',off:['012000','014100'],
    geo:'富良野盆地の東に連なる十勝岳連峰と、十勝側のニペソツ山の山域です。十勝岳連峰は西（富良野・美瑛側）から季節風を受け、ニペソツ山は十勝側にあるため、太平洋側を進む低気圧の影響も受けます。',
    pts:[['十勝岳',43.41784,142.6863,2077,'I'],['美瑛岳',43.43993,142.70643,2052,'I'],['富良野岳',43.39374,142.63493,1912,'I'],['ニペソツ山',43.45593,143.0322,2013,'P'],['白金温泉（ふもと）',43.4787,142.6427,650,'I','base']]},
  {id:'yubari',name:'夕張山地',off:['016000','012000'],
    geo:'空知と富良野の間に南北に連なる山地（芦別岳・夕張岳）です。西側の空知平野は石狩湾からの雪雲が入りやすい地域で、山地はその東の端にあたります。',
    pts:[['芦別岳',43.23571,142.28354,1726,'I'],['夕張岳',43.09971,142.25103,1668,'I'],['富良野（ふもと）',43.342,142.383,174,'I','base']]},
  {id:'hidaka',name:'日高山脈',off:['015000','014100'],
    geo:'北海道の中央を南北に走る山脈です。西側（日高側）と東側（十勝側）で天気が分かれやすく、太平洋側を進む低気圧のときは南〜東の湿った風で大雪や大雨になりやすい山域です。冬型のときは山脈の東の十勝側が晴れやすい傾向があります。',
    pts:[['幌尻岳',42.71936,142.68286,2052,'I'],['カムイエクウチカウシ山',42.62511,142.7664,1979,'P'],['ペテガリ岳',42.49936,142.8709,1736,'P'],['アポイ岳',42.10789,143.02571,810,'P']]},
  {id:'akan',name:'道東・阿寒',off:['014100'],
    geo:'道東の火山の山域（雌阿寒岳・雄阿寒岳）です。冬型のときは大雪山や日高山脈の風下になって晴れて乾きやすく、冷え込みが厳しい地域です。雪が多くなるのは、太平洋側を低気圧が通るときが中心です。',
    pts:[['雌阿寒岳',43.3865,144.00909,1499,'P'],['雄阿寒岳',43.45399,144.16469,1370,'P'],['西別岳',43.55354,144.58175,800,'P'],['阿寒湖温泉（ふもと）',43.4346,144.1005,420,'P','base']]},
  {id:'shiretoko',name:'知床・斜里',off:['013000','014100'],
    geo:'オホーツク海に突き出た知床半島と斜里岳です。北〜北東の風のときはオホーツク海からの雪雲がかかりやすく、低気圧が発達しながら千島方面へ進むときは非常に強い風が吹きやすい山域です。流氷が接岸すると海からの雪雲は弱まります（このページでは海面水温で判断します）。',
    pts:[['羅臼岳',44.07568,145.12224,1661,'O'],['硫黄山',44.13325,145.16136,1562,'O'],['斜里岳',43.76567,144.71776,1547,'O'],['ウトロ（ふもと）',44.0697,144.9895,10,'O','base']]},
  {id:'donan',name:'道南・渡島半島',off:['017000','016000'],
    geo:'日本海側の狩場山・遊楽部岳・大千軒岳と、噴火湾側の北海道駒ヶ岳です。北西の季節風のときは日本海側の山に雪雲がかかり、駒ヶ岳側は弱まることが多い地形です。道内では気温が高めで、雨と雪の境目になりやすい山域です。',
    pts:[['狩場山',42.61326,139.9406,1520,'J'],['遊楽部岳',42.219,140.01037,1277,'J'],['大千軒岳',41.57924,140.16088,1072,'J'],['北海道駒ヶ岳',42.0634,140.6771,1131,'P']]},
].map(a=>({...a,pts:a.pts.map(p=>({n:p[0],lat:p[1],lon:p[2],e:p[3],f:p[4],base:p[5]==='base',ar:a.name,arId:a.id}))}));
/* 北海道全域：各エリアの代表の山（いちばん上に書いた山）を1つずつ並べて比べる */
AREAS.unshift({id:'hokkaido',name:'北海道全域',all:true,off:['016000','012000','011000','013000','014100','015000','017000'],
  geo:'北海道は、日本海・オホーツク海・太平洋の3つの海に囲まれ、中央に大雪山・日高山脈などの高い山が連なります。冬型のときは日本海側とオホーツク海側の一部で雪、山に遮られた太平洋側・道東は晴れやすく、太平洋側を低気圧が進むときはその逆になりやすいなど、同じ日でもエリアによって天気が大きく分かれます。',
  pts:AREAS.map(a=>({...a.pts[0]}))});
const AREA_BY=Object.fromEntries(AREAS.map(a=>[a.id,a]));

/* ---------- 通信 ---------- */
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
/* 予報（Open-Meteo）の取得。ブラウザでは js/api.js（保存・使い回し・上限の判断つき）、Node では tools/build-forecast.mjs が setApi で入れたものを使う */
let OM=null;
const om=r=>{const a=OM||root.NatureApi;if(!a)throw new Error('予報の取得の部品がありません');return a.get(r);};
const H=3600e3;
/* ここから下の getJSON は、気象庁のデータ用 */
async function getJSON(url,ms,text){
  for(let a=0;a<2;a++){
    const ac=new AbortController(),t=setTimeout(()=>ac.abort(),ms||30000);
    try{
      const r=await fetch(url,{signal:ac.signal});
      if(text){if(!r.ok)throw Object.assign(new Error('HTTP '+r.status),{http:r.status});return await r.text();}
      const j=await r.json().catch(()=>null);
      if(!r.ok){throw Object.assign(new Error((j&&j.reason)||('HTTP '+r.status)),{http:r.status});}
      if(j==null)throw new Error('データの形が正しくありません');
      return j;
    }catch(e){
      const x=ac.signal.aborted?new Error('応答がなく、時間切れになりました'):e.name==='TypeError'?new Error('通信できませんでした'):e;
      if(a||(e.http&&e.http<500)||(typeof navigator!=='undefined'&&navigator.onLine===false))throw x;
      await sleep(1500);
    }finally{clearTimeout(t);}
  }
}
const arr=x=>Array.isArray(x)?x:[x];
const rd1=v=>v==null||!isFinite(v)?null:Math.round(v*10)/10;
const rd0=v=>v==null||!isFinite(v)?null:Math.round(v);

/* 天気図用の格子（ECMWF、6時間ごと、2.5度ごと）。API の消費を抑えるため2段階で取る。
   - 標準：北緯32.5〜57.5度・東経117.5〜160度＝198地点。北海道のまわりの図と解説に使う。低気圧は24時間前の位置までさかのぼって発達を見るので、大陸側まで少し広めに取る
   - 広域：北緯25〜60度・東経115〜165度＝315地点。地図を縮小したときだけ、足りない117地点を追加で取る（fetchWide） */
const GLAT=[],GLON=[];for(let a=25;a<=60.01;a+=2.5)GLAT.push(a);for(let o=115;o<=165.01;o+=2.5)GLON.push(o);
const CLAT=GLAT.filter(a=>a>=32.5&&a<=57.5),CLON=GLON.filter(o=>o>=117.5&&o<=160);
const GKEYS=['p','t8','t5','w8','d8'];
const reqPts=(la,lo)=>({pts:la.map((a,i)=>({lat:a,lon:lo[i]})),hourly:['pressure_msl','temperature_850hPa','temperature_500hPa','wind_speed_850hPa','wind_direction_850hPa'],models:['ecmwf_ifs025'],q:{timezone:'Asia/Tokyo',forecast_days:11,temporal_resolution:'hourly_6',wind_speed_unit:'ms'},keep:6*H,align:true});
async function fetchPts(la,lo,o){
  const R=await om({...reqPts(la,lo),...o}),j=R.list;
  if(j.length!==la.length||!j[0].hourly)throw new Error('天気図のデータが足りません');
  const pick=(k,f)=>j.map(x=>(x.hourly[k]||[]).map(f||rd1));
  return {at:R.at,stale:R.stale,why:R.why,net:R.net,time:j[0].hourly.time,p:pick('pressure_msl'),t8:pick('temperature_850hPa'),t5:pick('temperature_500hPa'),w8:pick('wind_speed_850hPa'),d8:pick('wind_direction_850hPa',rd0)};
}
async function fetchGrid(o){
  const la=[],lo=[];for(const a of CLAT)for(const o of CLON){la.push(a);lo.push(o);}
  return {lat:CLAT,lon:CLON,...await fetchPts(la,lo,o)};
}
const isWide=G=>G.lat[0]<=GLAT[0]+.1;
/* 標準の格子に、外側の地点を足して広域の格子を作る。時刻は標準の格子に合わせ、ない時刻は空欄にする */
async function fetchWide(G){
  if(isWide(G))return G;
  const la=[],lo=[];for(const a of GLAT)for(const o of GLON)if(!(G.lat.includes(a)&&G.lon.includes(o))){la.push(a);lo.push(o);}
  const x=await fetchPts(la,lo),ti=G.time.map(t=>x.time.indexOf(t));
  const out={lat:GLAT,lon:GLON,time:G.time};
  for(const key of GKEYS){let n=0;const v=[];
    for(const a of GLAT)for(const o of GLON){const r=G.lat.indexOf(a),c=G.lon.indexOf(o);
      if(r>=0&&c>=0)v.push(G[key][r*G.lon.length+c]);else{const s=x[key][n++];v.push(ti.map(i=>i<0?null:s[i]??null));}}
    out[key]=v;}
  return out;
}
async function fetchSST(o0){
  const ks=Object.keys(SEAS);
  const j=(await om({base:'sea',pts:ks.map(k=>({lat:SEAS[k].lat,lon:SEAS[k].lon})),hourly:['sea_surface_temperature'],q:{timezone:'Asia/Tokyo',forecast_days:2},keep:6*H,...o0})).list;
  const o={};ks.forEach((k,i)=>{const v=((j[i]&&j[i].hourly&&j[i].hourly.sea_surface_temperature)||[]).filter(x=>x!=null);o[k]=v.length?rd1(v.reduce((a,b)=>a+b,0)/v.length):null;});
  return o;
}
async function fetchRuns(){
  return Promise.all(RUNS.map(async([id,n])=>{try{return {id,n,...await (OM||root.NatureApi).meta(id)};}catch(e){return {id,n,init:null};}}));
}
async function fetchOverview(){
  const o={};
  await Promise.all(Object.keys(OFFICES).map(async c=>{try{const j=await getJSON(`${JMA}forecast/data/overview_forecast/${c}.json`,15000);o[c]={area:j.targetArea,office:j.publishingOffice,at:j.reportDatetime,head:j.headlineText||'',text:j.text||''};}catch(e){}}));
  return o;
}
/* 気象庁の天気図（画像）。ファイル名の中の時刻は世界時。実況は「その時刻」、予想は「初期時刻＋24・48時間」 */
async function fetchCharts(){
  const l=await getJSON(JMA+'weather_map/data/list.json',15000),n=l.near||{};
  const one=(name,add)=>{if(!name)return null;const m=name.match(/_C_\d+_(\d{4})(\d\d)(\d\d)(\d\d)/);const t=m?Date.UTC(+m[1],+m[2]-1,+m[3],+m[4])+add*3600e3:null;return {url:JMA+'weather_map/data/png/'+name,valid:t};};
  const last=a=>(a||[])[a&&a.length?a.length-1:0];
  return {now:one(last(n.now),0),ft24:one(last(n.ft24),24),ft48:one(last(n.ft48),48)};
}
/* 北海道全体の情報。格子が取れないときは失敗にする（天気図・気圧配置の解析ができないため） */
async function fetchSyn(opt){
  if(opt&&opt.only)await fetchGrid(opt);   /* 保存したものだけを見るとき：天気図の格子がなければ、ほかは取りに行かない */
  const [g,s,r,o,c]=await Promise.allSettled([fetchGrid(opt),fetchSST(opt&&opt.only?opt:null),fetchRuns(),fetchOverview(),fetchCharts()]);
  if(g.status!=='fulfilled')throw g.reason;
  const v=x=>x.status==='fulfilled'?x.value:null;
  const {at,stale,why,net,...grid}=g.value;
  return {kind:'syn',at,stale,why,net,grid,sst:v(s),runs:v(r),ov:v(o),charts:v(c)};
}

/* エリアの地点 × 4モデル。山頂の気温は、指定した標高に合わせてOpen-Meteoが補正した値 */
const PLV=[925,850,700];  /* 約750m・1,500m・3,000m。北海道の山（最高2,291m）の稜線の風はこの3つで足りる */
const PV=['temperature_2m','precipitation','weather_code','cloud_cover','wind_speed_10m','wind_direction_10m','wind_gusts_10m','pressure_msl','snow_depth','temperature_850hPa','relative_humidity_850hPa','relative_humidity_700hPa',...PLV.flatMap(p=>[`wind_speed_${p}hPa`,`wind_direction_${p}hPa`,`geopotential_height_${p}hPa`])];
/* 稜線の風。js/ridge.js の at と同じ式。片方を変えたら両方を直す */
function interp(p,e,w10){if(!p.length)return null;if(e<=p[0][0])return w10!=null?w10:p[0][1];
  for(let k=1;k<p.length;k++){if(e<=p[k][0]){const [z0,w0]=p[k-1],[z1,w1]=p[k];return w0+(w1-w0)*(e-z0)/((z1-z0)||1);}}return p[p.length-1][1];}
/* 1地点・1モデルの1時間ごとの値を、使う項目だけに絞る。稜線の風は、上空の風をその山の標高に合わせて計算（Nature WEATHER と同じ方法） */
function reducePoint(h,m,e){
  const g=k=>h[k+'_'+m]||[];
  const T=g('temperature_2m');if(!T.some(v=>v!=null))return null;
  const P=g('precipitation'),C=g('weather_code'),CC=g('cloud_cover'),W=g('wind_speed_10m'),WD=g('wind_direction_10m'),G=g('wind_gusts_10m'),MS=g('pressure_msl'),SD=g('snow_depth'),T8=g('temperature_850hPa'),RH8=g('relative_humidity_850hPa'),RH7=g('relative_humidity_700hPa');
  const L=PLV.map(p=>[g(`geopotential_height_${p}hPa`),g(`wind_speed_${p}hPa`),g(`wind_direction_${p}hPa`)]);
  const o={t:[],p:[],c:[],cc:[],w:[],g:[],ms:[],sd:[],rw:[],rd:[],t8:[],w8:[],d8:[],rh:[]};
  for(let i=0;i<T.length;i++){
    const w10=W[i]??null;
    const pts=L.map(([z,w,d])=>[z[i],w[i],d[i]]).filter(q=>q[0]!=null&&q[1]!=null).sort((a,b)=>a[0]-b[0]);
    let rw=null,rdir=null;
    if(pts.length){rw=interp(pts,e,w10);if(e>=pts[0][0]){let b=pts[0];for(const q of pts)if(Math.abs(q[0]-e)<Math.abs(b[0]-e))b=q;rdir=b[2];}else rdir=WD[i]??null;}
    /* 山の高さの湿度：850hPa（約1,500m）と700hPa（約3,000m）の間を高さで按分 */
    const z8=L[1][0][i],z7=L[2][0][i];let rh=null;
    /* ふもと（標高600m未満）は、上空の湿度では判断できないので出さない */
    if(e<600)rh=null;
    else if(RH8[i]!=null&&RH7[i]!=null&&z8!=null&&z7!=null)rh=e<=z8?RH8[i]:e>=z7?RH7[i]:RH8[i]+(RH7[i]-RH8[i])*(e-z8)/((z7-z8)||1);
    else rh=RH8[i]??null;
    o.t.push(rd1(T[i]));o.p.push(rd1(P[i]));o.c.push(C[i]??null);o.cc.push(rd0(CC[i]));o.w.push(rd1(w10));o.g.push(rd1(G[i]));o.ms.push(rd1(MS[i]));
    o.sd.push(SD[i]==null?null:rd0(SD[i]*100));o.rw.push(rd1(rw));o.rd.push(rd0(rdir));o.t8.push(rd1(T8[i]));o.w8.push(rd1(L[1][1][i]));o.d8.push(rd0(L[1][2][i]));o.rh.push(rd0(rh));
  }
  return o;
}
const reqArea=pts=>({pts:pts.map(p=>({lat:p.lat,lon:p.lon,elev:p.e})),hourly:PV,models:MODELS.map(m=>m.id),q:{timezone:'Asia/Tokyo',past_days:1,forecast_days:11,wind_speed_unit:'ms'},keep:3*H,align:true});
async function fetchArea(id,opt){
  const a=AREA_BY[id];if(!a)throw new Error('エリアが見つかりません');
  const R=await om({...reqArea(a.pts),...opt}),j=R.list;
  if(j.length!==a.pts.length||!j[0].hourly)throw new Error('予報のデータが足りません');
  return {kind:'area',id,at:R.at,stale:R.stale,why:R.why,net:R.net,time:j[0].hourly.time,pts:a.pts.map((p,i)=>({...p,m:Object.fromEntries(MODELS.map(m=>[m.id,reducePoint(j[i].hourly,m.id,p.e)]))}))};
}
/* アメダスの実況（ふもとの観測）。エリアの地点から25km以内で、積雪計のある所を優先 */
async function fetchObs(id){
  const a=AREA_BY[id],AM=JMA+'amedas/';
  const [tbl,lt]=await Promise.all([getJSON(AM+'const/amedastable.json',20000),getJSON(AM+'data/latest_time.txt',15000,true)]);
  const m=String(lt).trim().match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d)/);if(!m)throw new Error('時刻');
  const data=await getJSON(`${AM}data/map/${m[1]}${m[2]}${m[3]}${m[4]}0000.json`,20000);
  const out=[];
  for(const [k,v] of Object.entries(data)){
    const t=tbl[k];if(!t||!t.lat||!v)continue;const la=t.lat[0]+t.lat[1]/60,lo=t.lon[0]+t.lon[1]/60;
    const dk=Math.min(...a.pts.map(p=>dist(p.lat,p.lon,la,lo)));if(dk>25)continue;
    const g=x=>v[x]&&v[x][0]!=null?v[x][0]:null;
    out.push({n:t.kjName,alt:t.alt,dk,temp:g('temp'),wind:g('wind'),wdir:g('windDirection'),sd:g('snow'),s24:g('snow24h')});
  }
  out.sort((p,q)=>((q.sd!=null)-(p.sd!=null))||p.dk-q.dk);
  return {at:Date.UTC(+m[1],+m[2]-1,+m[3],+m[4])-9*3600e3,list:out.slice(0,4)};
}
/* 過去10年の同じ時期（ERA5 再解析・Open-Meteo）。代表の山の標高で */
async function fetchClim(id,start,n,pi){
  const a=AREA_BY[id],p=a.pts[pi|0]||a.pts[0],y0=+start.slice(0,4);
  const res=await Promise.all(Array.from({length:10},(_,k)=>y0-10+k).map(async y=>{
    const s=new Date(Date.UTC(y,+start.slice(5,7)-1,+start.slice(8,10))),e=new Date(s.getTime()+(n-1)*864e5),f=d=>d.toISOString().slice(0,10);
    try{const j=(await om({base:'arch',pts:[{lat:p.lat,lon:p.lon,elev:p.e}],daily:'temperature_2m_mean,precipitation_sum,snowfall_sum',q:{start_date:f(s),end_date:f(e),timezone:'Asia/Tokyo'},keep:24*H})).list[0].daily;
      const m=x=>{const v=(j[x]||[]).filter(z=>z!=null);return v.length?v:null;};
      const T=m('temperature_2m_mean'),P=m('precipitation_sum');if(!T||!P)return null;
      return {y,t:T.reduce((a,b)=>a+b,0)/T.length,p:P.reduce((a,b)=>a+b,0)};}catch(e){return null;}}));
  const ok=res.filter(Boolean);if(ok.length<6)throw new Error('過去のデータが足りません');
  return {pt:p.n,n,years:ok.map(r=>r.y),t:ok.reduce((a,r)=>a+r.t,0)/ok.length,p:ok.reduce((a,r)=>a+r.p,0)/ok.length,pMin:Math.min(...ok.map(r=>r.p)),pMax:Math.max(...ok.map(r=>r.p))};
}

/* ---------- 計算の道具 ---------- */
function dist(a,b,c,d){const R=6371,x=Math.sin((c-a)*RAD/2)**2+Math.cos(a*RAD)*Math.cos(c*RAD)*Math.sin((d-b)*RAD/2)**2;return 2*R*Math.asin(Math.sqrt(x));}
function bearing(a,b,c,d){const y=Math.sin((d-b)*RAD)*Math.cos(c*RAD),x=Math.cos(a*RAD)*Math.sin(c*RAD)-Math.sin(a*RAD)*Math.cos(c*RAD)*Math.cos((d-b)*RAD);return (Math.atan2(y,x)*DEG+360)%360;}
function agg(a){const v=a.filter(x=>x!=null&&isFinite(x)).sort((x,y)=>x-y);if(!v.length)return null;const k=v.length;return {med:k%2?v[(k-1)/2]:(v[k/2-1]+v[k/2])/2,min:v[0],max:v[k-1],n:k};}
/* 風向きの平均（風速で重みをつける） */
function vdir(list){let x=0,y=0;for(const [v,d] of list){if(v==null||d==null)continue;x+=v*Math.sin(d*RAD);y+=v*Math.cos(d*RAD);}return x||y?(Math.atan2(x,y)*DEG+360)%360:null;}
const inS=(d,[a,b])=>a<=b?d>=a&&d<=b:(d>=a||d<=b);
function expo(f,d){if(d==null)return null;const r=FACE_RULE[f];if(r.ww.some(s=>inS(d,s)))return r.weak?'wwW':'ww';if(r.lee.some(s=>inS(d,s)))return 'lee';return 'mid';}
function chill(t,v){if(t==null)return null;if(v==null)return t;const V=v*3.6;if(t>10||V<4.8)return t;const q=V**0.16;return 13.12+0.6215*t-11.37*q+0.3965*t*q;}
const nowJST=()=>new Date(Date.now()+9*3600e3).toISOString().slice(0,13)+':00';
const isWinter=d=>{const m=+d.slice(5,7);return m>=11||m<=4;};
function mdw(d){const [y,m,dd]=d.split('-').map(Number);return `${m}/${dd}(${WD[new Date(Date.UTC(y,m-1,dd)).getUTCDay()]})`;}

/* ---------- 気圧配置の解析（天気図） ---------- */
const HOK={la:43.5,lo:142.8};
function whereOf(la,lo){
  if(la>=41.5&&la<=45.6&&lo>=139.3&&lo<=146)return '北海道付近';
  if(la>45.6&&lo>=139&&lo<150)return 'オホーツク海';
  if(la>44&&lo>=150)return '千島列島付近';
  if(lo<139.3&&la>=36&&la<=46)return '日本海';
  if(lo<139.3&&la>46)return '沿海州・サハリン方面';
  if(la<41.5&&lo>=139.3&&lo<146)return la<38?'本州の南〜東の海上':'三陸沖〜北海道の南';
  if(lo>=146&&la<=44)return '北海道の南東の海上';
  return `北海道の${dir8(bearing(HOK.la,HOK.lo,la,lo))}`;
}
function synSteps(G){
  if(!G||!G.time)return [];
  const R=G.lat.length,C=G.lon.length,K=G.time.length,out=[];
  const at=(a,r,c,k)=>{const x=a[r*C+c];return x?x[k]:null;};
  const box=(a,la0,la1,lo0,lo1,k)=>{let s=0,n=0;for(let r=0;r<R;r++){const la=G.lat[r];if(la<la0-1e-6||la>la1+1e-6)continue;for(let c=0;c<C;c++){const lo=G.lon[c];if(lo<lo0-1e-6||lo>lo1+1e-6)continue;const v=at(a,r,c,k);if(v!=null){s+=v;n++;}}}return n?s/n:null;};
  let prev=[],tid=0;
  for(let k=0;k<K;k++){
    const hok=box(G.p,42.5,45,140,145,k);
    if(hok==null){out.push(null);prev=[];continue;}
    const west=box(G.p,40,47.5,127.5,132.5,k),east=box(G.p,40,47.5,150,155,k);
    const pW=box(G.p,42.5,45,140,140,k),pE=box(G.p,42.5,45,145,145,k),pS=box(G.p,42.5,42.5,140,145,k),pN=box(G.p,45,45,140,145,k);
    const px=(pE-pW)/(5*111.32*Math.cos(43.75*RAD))*100,py=(pN-pS)/(2.5*111.2)*100;
    const grad=Math.hypot(px,py);
    /* 地衡風の向き：u=-∂p/∂y, v=∂p/∂x（北半球。低い方を左に見て吹く）→ 吹いてくる方角 */
    const gd=(Math.atan2(-py,px)*DEG+180+360)%360;
    let uu=0,vv=0,nn=0;for(let r=0;r<R;r++)for(let c=0;c<C;c++){const la=G.lat[r],lo=G.lon[c];if(la<42.5||la>45||lo<140||lo>145)continue;const w=at(G.w8,r,c,k),d=at(G.d8,r,c,k);if(w==null||d==null)continue;uu+=w*Math.sin(d*RAD);vv+=w*Math.cos(d*RAD);nn++;}
    const w8=nn?Math.hypot(uu,vv)/nn:null,d8=nn?(Math.atan2(uu,vv)*DEG+360)%360:null;
    /* 高気圧・低気圧：周りの8つの格子より高い・低いところ。位置は放物線で少しだけ補正 */
    const lows=[],highs=[];
    for(let r=1;r<R-1;r++)for(let c=1;c<C-1;c++){
      const v=at(G.p,r,c,k);if(v==null)continue;let lo=true,hi=true;
      for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){if(!dr&&!dc)continue;const w=at(G.p,r+dr,c+dc,k);if(w==null){lo=hi=false;continue;}if(w<=v)lo=false;if(w>=v)hi=false;}
      if(!lo&&!hi)continue;
      /* 浅いくぼみ・ふくらみは除く（低気圧は1016hPa以下、高気圧は1020hPa以上で、まわりの平均と1hPa以上の差） */
      let sm=0;for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if(dr||dc)sm+=at(G.p,r+dr,c+dc,k);sm/=8;
      if(lo&&(v>1016||sm-v<1))continue;
      if(hi&&(v<1020||v-sm<1))continue;
      const fx=(a,b)=>{const d=a-2*v+b;return d?Math.max(-.5,Math.min(.5,(a-b)/(2*d))):0;};
      const la=G.lat[r]+fx(at(G.p,r-1,c,k),at(G.p,r+1,c,k))*2.5,lon=G.lon[c]+fx(at(G.p,r,c-1,k),at(G.p,r,c+1,k))*2.5;
      const o={la,lo:lon,p:v,dk:dist(HOK.la,HOK.lo,la,lon)};(lo?lows:highs).push(o);
    }
    /* 低気圧を前の時刻と結びつけて、進む向きと発達（24時間の気圧の変化）を見る */
    for(const l of lows){let b=null;for(const q of prev){const d=dist(q.la,q.lo,l.la,l.lo);if(d<=700&&(!b||d<b.d))b={q,d};}l.ts=G.time[k];l.id=b?b.q.id:++tid;l.from=b?b.q:null;}
    for(const l of lows){let q=l,s=0;while(q.from&&s<4){q=q.from;s++;}l.dp24=s===4?l.p-q.p:null;l.p24=s===4?q.p:null;l.ts24=s===4?q.ts:null;l.mv=l.from?bearing(l.from.la,l.from.lo,l.la,l.lo):null;l.spd=l.from?dist(l.from.la,l.from.lo,l.la,l.lo)/6:null;}
    const near=lows.filter(l=>l.dk<=900).sort((a,b)=>a.dk-b.dk)[0]||null;
    const dWE=west!=null&&east!=null?west-east:null;
    /* 冬型：大陸側が高く東の海上が低い（8hPa以上）、北海道付近で東ほど気圧が低い、上空1,500mの風が西〜北寄り（大陸から寒気が吹き出す） */
    const winter=dWE!=null&&dWE>=8&&px<-0.3&&d8!=null&&inS(d8,[240,20]);
    let pat;
    if(near&&(near.dk<=500||!winter))pat='low';
    else if(winter)pat='winter';
    else if(highs.some(h=>h.dk<=900&&h.p>=1018)&&grad<1.2)pat='high';
    else if(west!=null&&east!=null&&hok<Math.min(west,east)-2)pat='trough';
    else if(grad<0.8)pat='flat';
    else pat='other';
    const orient=Math.abs(px)>2*Math.abs(py)?'南北':Math.abs(py)>2*Math.abs(px)?'東西':'斜め';
    out.push({k,ts:G.time[k],d:G.time[k].slice(0,10),h:+G.time[k].slice(11,13),pat,hok,west,east,dWE,px,py,grad,gd,vg:grad*7.9,orient,
      t8:box(G.t8,42.5,45,140,145,k),t5:box(G.t5,42.5,45,140,145,k),w8,d8,lows,highs,near,nearH:highs.filter(h=>h.dk<=900).sort((a,b)=>a.dk-b.dk)[0]||null});
    prev=lows;
  }
  return out;
}
const PAT_RANK={low:5,winter:4,trough:3,other:2,high:1,flat:0};
function synDay(steps,d){
  const s=steps.filter(x=>x&&x.d===d);if(!s.length)return null;
  const cnt={};for(const x of s)cnt[x.pat]=(cnt[x.pat]||0)+1;
  const main=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]||PAT_RANK[b]-PAT_RANK[a])[0];
  const mx=(k,f)=>{const v=s.map(f||(x=>x[k])).filter(v=>v!=null);return v.length?Math.max(...v):null;};
  const mn=k=>{const v=s.map(x=>x[k]).filter(v=>v!=null);return v.length?Math.min(...v):null;};
  const lowS=s.filter(x=>x.near).sort((a,b)=>a.near.dk-b.near.dk)[0]||null;
  /* 高気圧の日：中心が北海道の近く（450km以内）にある時刻が半分を超えれば「覆われる」、そうでなければ「高気圧の縁」 */
  const hs=s.filter(x=>x.pat==='high'&&x.nearH),hcov=hs.length>0&&hs.filter(x=>x.nearH.dk<=450).length*2>hs.length;
  const hmid=hs.slice().sort((a,b)=>Math.abs(a.h-12)-Math.abs(b.h-12))[0];
  return {d,steps:s,main,hcov,hloc:hmid?whereOf(hmid.nearH.la,hmid.nearH.lo):null,seq:s.map(x=>x.pat),dWE:mx(null,x=>x.pat==='winter'?x.dWE:null),wgrad:mx(null,x=>x.pat==='winter'?x.grad:null),grad:mx('grad'),vg:mx('vg'),t8:mn('t8'),t8avg:avg(s.map(x=>x.t8)),t5:mn('t5'),
    w8:mx('w8'),d8:vdir(s.map(x=>[x.w8,x.d8])),gd:vdir(s.map(x=>[x.grad,x.gd])),low:lowS?lowS.near:null,lowAt:lowS?lowS.h:null,high:(s.find(x=>x.nearH)||{}).nearH||null,orient:(s.find(x=>x.pat==='winter')||s[0]).orient};
}
function avg(a){const v=a.filter(x=>x!=null&&isFinite(x));return v.length?v.reduce((p,q)=>p+q,0)/v.length:null;}

/* ---------- エリアの解析 ---------- */
/* 1時間ごとの値に、雨と雪の分け方（Nature WEATHER と同じ：0℃以下は雪、2℃以上は雨、その間は混ざる。雪は1mm＝1.2〜1.7cm）を足す。sw＝雪で降った水の量(mm) */
/* 雪で降った水1mmが、積もって何cmになるか（気温で変える）。2026年12月25〜30日の道内アメダス114地点の24時間降雪に合わせた値。
   Nature WEATHER・SKI RESORT（store.js の snowRate）と同じ式。片方を変えたら両方を直す */
const snowRate=t=>t>=-4?1.2:t<=-10?1.7:1.2+(-4-t)/6*.5;
function hourVals(o,i){
  const t=o.t[i],p=o.p[i];const sf=t==null?0:t<=0?1:t>=2?0:(2-t)/2;
  return {t,p,rain:p==null?null:p*(1-sf),sw:p==null?null:p*sf,sn:p==null?null:t==null?0:p*sf*snowRate(t),c:o.c[i],cc:o.cc[i],w:o.w[i],g:o.g[i],ms:o.ms[i],sd:o.sd[i],rw:o.rw[i],rd:o.rd[i],t8:o.t8[i],w8:o.w8[i],d8:o.d8[i],rh:o.rh[i]};
}
/* ある時間帯（時刻の番号 is）の数値。データが半分未満なら null（推測で埋めない） */
function met(o,time,is){
  const H=is.map(i=>({...hourVals(o,i),hr:+time[i].slice(11,13)}));
  const ok=H.filter(h=>h.t!=null&&h.p!=null);if(!ok.length||ok.length<H.length*0.75)return null;
  const day=H.filter(h=>h.hr>=6&&h.hr<=17);
  const s=k=>{let x=0,n=0;for(const h of H)if(h[k]!=null){x+=h[k];n++;}return n?x:null;};
  const mx=(a,k)=>{let m=null;for(const h of a)if(h[k]!=null&&(m==null||h[k]>m))m=h[k];return m;};
  const mn=(a,k)=>{let m=null;for(const h of a)if(h[k]!=null&&(m==null||h[k]<m))m=h[k];return m;};
  const dayOr=day.length?day:H;
  let tw=0,tn=0;for(const h of H)if(h.sn>0.05&&h.t!=null){tw+=h.t*h.sn;tn+=h.sn;}
  return {tmax:mx(H,'t'),tmin:mn(H,'t'),tavg:avg(H.map(h=>h.t)),pr:s('p'),rain:s('rain'),sn:s('sn'),snH:mx(H,'sn'),rw:mx(H,'rw'),rwDay:mx(dayOr,'rw'),rwNt:day.length?mx(H.filter(h=>h.hr>=18),'rw'):null,rwDn:day.length?mx(H.filter(h=>h.hr<6),'rw'):null,
    rd:vdir(dayOr.map(h=>[h.rw,h.rd])),g:mx(H,'g'),t8:avg(H.map(h=>h.t8)),t8min:mn(H,'t8'),d8:vdir(H.map(h=>[h.w8,h.d8])),w8:mx(H,'w8'),
    cloudH:dayOr.filter(h=>h.rh!=null&&h.rh>=95&&(h.cc==null||h.cc>=80)).length,whiteH:dayOr.filter(h=>h.sw!=null&&h.sw>=0.43&&h.rw!=null&&h.rw>=10).length,
    feel:mn(dayOr.map(h=>({f:chill(h.t,h.rw)})),'f'),cc:avg(dayOr.map(h=>h.cc)),thunder:H.some(h=>h.c!=null&&h.c>=95),snT:tn>0.5?tw/tn:null,
    sd:H.length?H[H.length-1].sd:null,ms:avg(H.map(h=>h.ms)),msMin:mn(H,'ms'),pkSn:pk(H,'sn'),pkRw:pk(H,'rw'),hours:H.length};
}
/* いちばん多い・強い時刻（3時間の合計・最大で） */
function pk(H,k){let b=null,bv=0;for(let i=0;i<H.length;i+=3){const a=H.slice(i,i+3);const v=k==='sn'?a.reduce((x,h)=>x+(h.sn||0),0):Math.max(...a.map(h=>h[k]??0));if(v>bv){bv=v;b=a[0].hr;}}return b==null?null:{hr:b,v:bv};}
const AGG_K=['tmax','tmin','tavg','pr','rain','sn','snH','rw','rwDay','rwNt','rwDn','g','t8','t8min','w8','cloudH','whiteH','feel','cc','sd','ms','msMin'];
function aggMet(list){
  const ok=list.filter(x=>x.v);if(!ok.length)return null;
  const o={n:ok.length,by:ok};for(const k of AGG_K)o[k]=agg(ok.map(x=>x.v[k]));
  o.rd=vdir(ok.map(x=>[x.v.rwDay,x.v.rd]));o.d8=vdir(ok.map(x=>[x.v.w8,x.v.d8]));
  o.thunder=ok.filter(x=>x.v.thunder).length;o.snT=avg(ok.map(x=>x.v.snT));
  const pks=ok.map(x=>x.v.pkSn).filter(p=>p&&p.v>=0.5);o.pkSn=pks.length?{hr:Math.round(avg(pks.map(p=>p.hr))),spread:Math.max(...pks.map(p=>p.hr))-Math.min(...pks.map(p=>p.hr))}:null;
  const pw=ok.map(x=>x.v.pkRw).filter(p=>p&&p.v>=10);o.pkRw=pw.length?{hr:Math.round(avg(pw.map(p=>p.hr)))}:null;
  return o;
}
function analyzeArea(A,now){
  const time=A.time,today=now.slice(0,10);
  let ni=time.indexOf(now);if(ni<0)ni=time.findIndex(t=>t>now);if(ni<0)ni=time.length;
  const dates=[...new Set(time.map(t=>t.slice(0,10)))].filter(d=>d>=today).slice(0,10);
  const days=dates.map((d,di)=>{const is=[];time.forEach((t,i)=>{if(t.slice(0,10)===d&&(di>0||i>=ni))is.push(i);});return {d,md:mdw(d),is,partial:di===0,left:is.length,dayH:is.some(i=>{const h=+time[i].slice(11,13);return h>=6&&h<=17;})};});
  const past=[];for(let i=Math.max(0,ni-24);i<ni;i++)past.push(i);
  const pts=A.pts.map(p=>{
    const md=MODELS.map(m=>({m,o:p.m[m.id]}));
    const dayA=days.map(dy=>aggMet(md.map(x=>({m:x.m,v:x.o&&dy.is.length?met(x.o,time,dy.is):null}))));
    const blocks=days.map(dy=>{const out=[];for(let i=0;i<dy.is.length;i+=3){const is=dy.is.slice(i,i+3);out.push({hr:+time[is[0]].slice(11,13),a:aggMet(md.map(x=>({m:x.m,v:x.o?met(x.o,time,is):null})))});}return out;});
    const pastA=past.length>=12?aggMet(md.map(x=>({m:x.m,v:x.o?met(x.o,time,past):null}))):null;
    const lastDay={};for(const x of md){if(!x.o){lastDay[x.m.id]=-1;continue;}let L=-1;dayA.forEach((a,di)=>{if(a&&a.by.some(b=>b.m.id===x.m.id))L=di;});lastDay[x.m.id]=L;}
    return {...p,m:undefined,days:dayA,blocks,past:pastA,lastDay};
  });
  return {now,ni,days,pts};
}

/* ---------- 文章の部品 ---------- */
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iT=v=>{const r=Math.round(v);return (r<0?'−'+Math.abs(r):String(r));};
const fT=v=>v==null?'—':iT(v)+'℃';
const fW=v=>v==null?'—':Math.round(v)+'m/s';
const fCm=v=>v==null?'—':v<0.5?'0cm':Math.round(v)+'cm';
const fMm=v=>v==null?'—':v<0.5?'0mm':Math.round(v)+'mm';
/* 中央値と、モデルの範囲（差が thr 以上のときだけ範囲を出す） */
function rg(a,f,thr,unit){if(!a)return '—';if(a.n>1&&a.max-a.min>=thr)return `${f(a.med)}（${f(a.min).replace(unit,'')}〜${f(a.max)}）`;return f(a.med);}
const rT=a=>rg(a,fT,3,'℃'),rW=a=>rg(a,fW,5,'m/s'),rCm=a=>rg(a,fCm,5,'cm'),rMm=a=>rg(a,fMm,4,'mm');
const hrTxt=h=>h==null?'':h<3?'未明':h<6?'明け方':h<9?'朝':h<12?'昼前':h<15?'昼過ぎ':h<18?'夕方':h<21?'夜のはじめごろ':'夜遅く';
const ul=a=>a.length?'<ul>'+a.map(x=>`<li>${x}</li>`).join('')+'</ul>':'';
const P=s=>`<p>${s}</p>`;
const note=s=>`<p class="frn">${s}</p>`;
const join=a=>a.filter(Boolean).join('、');

/* 冬型の強さ：北海道付近の等圧線の混み具合（気圧の傾き hPa/100km）で決める */
const wStr=g=>g==null?'—':g>=2.5?'強い':g>=1.5?'やや強い':'弱い';
function patName(sd){
  if(!sd)return '—';
  switch(sd.main){
    case 'winter':return `西高東低の冬型（${wStr(sd.wgrad)}）`;
    case 'low':return sd.low?`低気圧が${whereOf(sd.low.la,sd.low.lo)}を${sd.low.dk<=400?'通過':'進む'}`:'低気圧が接近';
    case 'high':return sd.hcov===false?'高気圧の縁（気圧の傾きが小さい）':'高気圧に覆われる';
    case 'trough':return '気圧の谷';
    case 'flat':return '気圧の傾きが小さい';
    default:return `${dir8(sd.gd)}寄りの風の気圧配置`;
  }
}
/* 日時の書き方。低気圧の気圧の変化は、表示した数字どうしの差にそろえる */
const mdh=t=>`${+t.slice(5,7)}/${+t.slice(8,10)}の${+t.slice(11,13)}時`;
const dpR=l=>l&&l.p24!=null?Math.round(l.p)-Math.round(l.p24):null;
/* 日中（6〜17時）より、夜や明け方の稜線の風のほうが強い日の書き添え。目安の◎△×は日中の風で決めるので、ここでは文字で知らせるだけ */
function nightW(a){
  if(!a||!a.rwDay)return null;const d=Math.round(a.rwDay.med),c=[['夜',a.rwNt,1],['明け方まで',a.rwDn,3]].filter(x=>x[1]&&Math.round(x[1].med)>=d+x[2]).sort((x,y)=>y[1].med-x[1].med)[0];
  return c?{t:c[0],v:c[1].med}:null;
}
function lowTxt(l,withP){
  if(!l)return '';
  const deep=l.dp24!=null&&l.dp24<=-8;
  /* 前の時刻の位置が分からないときは、動きを書かない（「動かない」と決めつけない） */
  const mv=l.mv==null||l.spd==null?'ある見込み':l.spd>8?`${dir8(l.mv)}へ進む見込み`:'ほとんど動かない見込み';
  return `低気圧の中心が${whereOf(l.la,l.lo)}${l.dk<=300?'（北海道のすぐ近く）':`（北海道の中央から約${Math.round(l.dk/50)*50}km）`}${l.mv==null||l.spd==null?'に':'にあり、'}${deep?'発達しながら':''}${mv}${withP?`。格子で見た中心付近の気圧は${mdh(l.ts)}に約${Math.round(l.p)}hPa${l.p24!=null?`（24時間前の${mdh(l.ts24)}は約${Math.round(l.p24)}hPaで、${dpR(l)===0?'ほぼ同じ':`差は${dpR(l)>0?'+':'−'}${Math.abs(dpR(l))}hPa`}）`:''}`:''}`;
}
/* 天気図の1時刻の解説（画面の天気図の下に出す） */
function stepText(s){
  if(!s)return 'この時刻のデータがありません。';
  const out=[];
  if(s.pat==='winter')out.push(`西高東低の冬型の気圧配置です。大陸側（北緯40〜47.5度・東経127.5〜132.5度の平均）は北海道の東の海上（東経150〜155度）より約${Math.round(s.dWE)}hPa高く、北海道付近の等圧線は${s.orient}に走っています。北海道付近の等圧線の混み具合から見ると、冬型としては${wStr(s.grad)}部類です。`);
  else if(s.pat==='low')out.push(lowTxt(s.near,true)+'です。');
  else if(s.pat==='high')out.push(`高気圧（格子で約${Math.round(s.nearH.p)}hPa）が${whereOf(s.nearH.la,s.nearH.lo)}にあり、北海道付近は気圧の傾きが小さくなっています。`);
  else if(s.pat==='trough')out.push('北海道付近は、まわりより気圧の低い「気圧の谷」になっています。');
  else if(s.pat==='flat')out.push('北海道付近は気圧の傾きが小さく、はっきりした高気圧・低気圧の影響は小さい配置です。');
  else out.push(`北海道付近は${dir8(s.gd)}寄りの風が吹く気圧配置です。`);
  out.push(`北海道付近の気圧の傾きは${s.grad.toFixed(1)}hPa/100km（地衡風にして約${Math.round(s.vg)}m/s、${dir8(s.gd)}寄り）。`);
  if(s.w8!=null)out.push(`上空約1,500m（850hPa）の風は${dir16(s.d8)} ${Math.round(s.w8)}m/s、気温は${fT(s.t8)}${s.t5!=null?`、上空約5,500m（500hPa）の気温は${fT(s.t5)}`:''}です。`);
  if(s.t8!=null&&s.t8<=-12)out.push('上空1,500mで−12℃以下は強い寒気です。');
  else if(s.t8!=null&&s.t8<=-6)out.push('上空1,500mで−6℃以下は、平地でも雪になりやすい目安です。');
  if(s.pat!=='low'&&s.near)out.push(lowTxt(s.near,true)+'。');
  return out.join('');
}

/* ---------- レポート ---------- */
const PERIODS={d2:{n:2,t:'今日・明日'},d3:{n:3,t:'今後3日間'},d7:{n:7,t:'今後7日間'},d10:{n:10,t:'今後10日間の傾向'}};
const THEMES={all:'総合コンディション',syn:'気圧配置・寒気・風',snow:'降雪・積雪・雪質の傾向',risk:'登山リスク・行動上の注意点'};
/* 1日の目安（Nature WEATHER と同じ基準。雪山の季節は稜線の風 10〜20m/s で△、21m/s 以上で×。降水1mmで△、10mmで×、雷は×） */
function dayLv(a,d){
  if(!a)return null;const w=isWinter(d),rw=a.rwDay&&a.rwDay.med,pr=a.pr&&a.pr.med;let lv=0;
  if(rw!=null){if(w?Math.round(rw)>20:rw>=15)lv=2;else if(rw>=10)lv=Math.max(lv,1);}
  if(pr!=null){if(pr>=10)lv=2;else if(pr>=1)lv=Math.max(lv,1);}
  if(a.thunder>=2)lv=2;
  return lv;
}
/* 「目安」は風と降水だけの判定（寒さ・視界は E の札で別に出す）ので、名前もそれがわかるように */
/* 目安が△・×になった理由（dayLv と同じ基準で、当てはまるものを並べる） */
function lvWhy(a,d){
  if(!a)return '';const w=isWinter(d),rw=a.rwDay&&a.rwDay.med,pr=a.pr&&a.pr.med,o=[];
  if(rw!=null&&rw>=10)o.push(`稜線の風 ${fW(rw)}`+((w?Math.round(rw)>20:rw>=15)?'（×の基準以上）':''));
  if(pr!=null&&pr>=1)o.push(`降水 水にして${fMm(pr)}`+(pr>=10?'（×の基準以上）':''));
  if(a.thunder>=2)o.push('雷の予想');
  return o.join('・');
}
const LVN=['風・降水は穏やか','風・降水に注意','風・降水が厳しい'],LVS=['◎','△','×'];
/* その日に山で影響する要素（危険の重さ 1〜3 つき） */
function hazards(a,d,prev2){
  const z=[];if(!a)return z;
  /* 表示する数字（四捨五入）と判定の境目がずれないよう、丸めてから比べる */
  const rnd=v=>v==null?null:Math.round(v);
  const rw=rnd(a.rwDay&&a.rwDay.med),fe=rnd(a.feel&&a.feel.med),sn=a.sn&&a.sn.med||0,rn=a.rain&&a.rain.med||0;
  if(rw!=null){if(rw>=25)z.push([3,'wind',`稜線で${fW(rw)}前後の非常に強い風。体を支えるのが難しく、森林限界より上での行動は困難な強さです`]);
    else if(rw>=20)z.push([3,'wind',`稜線で${fW(rw)}前後の強い風。歩行が難しくなる強さで、稜線・山頂付近での長い行動は避けたい条件です`]);
    else if(rw>=15)z.push([2,'wind',`稜線で${fW(rw)}前後の強風。体があおられ、体感温度が大きく下がります`]);
    else if(rw>=10)z.push([1,'wind',`稜線でやや強い風（${fW(rw)}前後）`]);}
  if(fe!=null){if(fe<=-30)z.push([3,'cold',`風を考えた体感温度は${fT(fe)}前後。短時間でも凍傷になるおそれがある寒さです`]);
    else if(fe<=-20)z.push([2,'cold',`体感温度は${fT(fe)}前後。顔・指先の凍傷に注意が必要です`]);
    else if(fe<=-12)z.push([1,'cold',`体感温度は${fT(fe)}前後`]);}
  const wh=a.whiteH&&a.whiteH.med,cl=a.cloudH&&a.cloudH.med;
  if(wh!=null&&wh>=3)z.push([2,'vis',`日中に雪と強い風が重なる時間が約${Math.round(wh)}時間。ホワイトアウト（地形の見分けがつかない状態）になるおそれ`]);
  else if(cl!=null&&cl>=6)z.push([1,'vis',`日中の多くの時間（約${Math.round(cl)}時間）、山の高さが雲（ガス）の中に入る予想。視界が悪くなりやすい`]);
  if(sn>=30)z.push([3,'snow',`降雪${fCm(sn)}前後の大雪。深いラッセル、踏み跡の消失、下山・帰りの道路への影響`]);
  else if(sn>=15)z.push([2,'snow',`降雪${fCm(sn)}前後のまとまった雪。ラッセルで行動時間が延びる`]);
  if(rn>=1&&isWinter(d))z.push([rn>=10?3:2,'rain',`山の高さでも雨（${fMm(rn)}前後）。ぬれによる低体温、雪が重く湿る`]);
  if(a.thunder>=2)z.push([3,'thunder',`${a.thunder}つのモデルが雷を予想`]);
  if(isWinter(d)&&a.tmax&&a.tmax.med>=1)z.push([1,'warm',`山の高さでも最高気温が${fT(a.tmax.med)}前後まで上がる。雪がゆるみ、踏み抜き・湿った雪の雪崩の要因になる`]);
  if(prev2!=null&&prev2+sn>=10&&rw!=null&&rw>=10&&a.rd!=null)z.push([2,'slab',`前日からの新雪（約${fCm(prev2+sn)}）が${dir16(a.rd)}寄りの風で運ばれ、風下にあたる${dir8((a.rd+180)%360)}向きの斜面などに吹きだまりができやすい条件`]);
  return z.sort((x,y)=>y[0]-x[0]);
}
function agree(a){
  if(!a||a.n<2)return {lv:null,t:'比べられるモデルが1つ以下'};
  const dp=a.pr?a.pr.max-a.pr.min:0,dw=a.rwDay?a.rwDay.max-a.rwDay.min:0,dt=a.t8?a.t8.max-a.t8.min:0;
  const lv=dp>=10||dw>=8||dt>=5?2:dp>=3||dw>=4||dt>=2.5?1:0;
  return {lv,dp,dw,dt};
}
const AGN=['高い','ふつう','低い'];
/* 期間のうち、条件がよい日と、もっとも厳しい日（日の番号の並び）。ix＝比べる日、sev＝影響の点数の合計、lv＝目安（0◎ 1△ 2×）。
   点数が同じ日は、すべて返す。もっとも点数の高い日が◎だけのときは、×の日があればそれを、なければ「大きな差はない」（same）とする */
function bestWorst(ix,sev,lv){
  const L=i=>lv[i]??3,lo=Math.min(...ix.map(i=>sev[i])),hi=Math.max(...ix.map(i=>sev[i]));
  let worst=ix.filter(i=>sev[i]===hi&&lv[i]!==0);
  if(!worst.length){const x=ix.filter(i=>lv[i]===2),m=Math.max(...x.map(i=>sev[i]));worst=x.filter(i=>sev[i]===m);}
  const b0=ix.filter(i=>sev[i]===lo),bl=Math.min(...b0.map(L)),best=b0.filter(i=>L(i)===bl);
  if(!worst.length)return {best,worst,same:true};
  /* 全部の日が同じ点数で、目安も同じなら、差はない。目安だけ違うときは、書き分けない */
  if(hi===lo)return {best,worst:[],same:ix.every(i=>L(i)===L(ix[0]))};
  return {best,worst:worst.filter(i=>!best.includes(i)),same:false};
}

function report(S,A,opt,ext){
  opt=opt||{};ext=ext||{};
  const area=AREA_BY[A.id],per=PERIODS[opt.period]||PERIODS.d3,theme=THEMES[opt.theme]?opt.theme:'all';
  const now=opt.now||nowJST(),an=analyzeArea(A,now),steps=S&&S.grid?synSteps(S.grid):[];
  const peaks=an.pts.filter(p=>!p.base),base=an.pts.find(p=>p.base)||null;
  const mi=Math.min(Math.max(0,opt.pt|0),an.pts.length-1),main=an.pts[mi].base?peaks[0]:an.pts[mi];
  /* 使える日：代表の山で2つ以上のモデルがそろう日（1つだけの日は「参考」） */
  const okDays=an.days.map((d,i)=>main.days[i]&&main.days[i].n>=1?i:-1).filter(i=>i>=0);
  const nd=Math.min(per.n,okDays.length?okDays[okDays.length-1]+1:0);
  const warn=[];
  if(!nd)return {ok:false,warn:['この地点・期間の予報データがありません。'],secs:[],sum:[]};
  if(nd<per.n)warn.push(`選んだ期間は${per.n}日ですが、予報データがあるのは${nd}日目までです。それより先は表示しません。`);
  if(an.days[0].left<3)warn.push('今日は残りの時間がわずかなため、今日の数値は数時間分だけです。');
  const days=an.days.slice(0,nd).map((d,i)=>({...d,i,sd:synDay(steps,d.d),a:main.days[i]}));
  const long=per.n>=10,mid=per.n>=7,deep=k=>theme===k||theme==='all';
  const winter=isWinter(days[0].d);
  const sum=[],secs=[];
  /* 期間の合計など */
  const tot=(p,k)=>{let s=0,n=0,lo=0,hi=0;for(let i=0;i<nd;i++){const a=p.days[i];if(!a||!a[k])continue;s+=a[k].med;lo+=a[k].min;hi+=a[k].max;n++;}return n?{med:s,min:lo,max:hi,n:2}:null;};
  const mxD=(p,k)=>{let b=null;for(let i=0;i<nd;i++){const a=p.days[i];if(a&&a[k]&&(b==null||a[k].med>b.v))b={v:a[k].med,i};}return b;};
  const mnD=(p,k)=>{let b=null;for(let i=0;i<nd;i++){const a=p.days[i];if(a&&a[k]&&(b==null||a[k].med<b.v))b={v:a[k].med,i};}return b;};
  const lvs=days.map(d=>dayLv(d.a,d.d));
  const hz=days.map((d,i)=>hazards(d.a,d.d,i>0&&days[i-1].a&&days[i-1].a.sn?days[i-1].a.sn.med:(i===0&&main.past&&main.past.sn?main.past.sn.med:null)));
  const sev=hz.map(z=>z.reduce((s,x)=>s+x[0],0));

  /* ===== A. 気象概況 ===== */
  {
    const h=[],sds=days.map(d=>d.sd);
    if(!steps.length||sds.every(x=>!x))h.push(P('天気図（気圧配置）のデータを取得できなかったため、北海道全体の気圧配置は判断できません。'));
    else{
      /* 同じ気圧配置が続く日をまとめる */
      const grp=[];for(const d of days){const g=grp[grp.length-1];if(d.sd&&g&&g.k===d.sd.main&&d.sd.main!=='low'&&g.ds[0].sd.hcov===d.sd.hcov)g.ds.push(d);else grp.push({k:d.sd?d.sd.main:null,ds:[d]});}
      const li=[];
      for(const g of grp){
        const s0=g.ds[0].sd,lab=g.ds.length>1?`${g.ds[0].md}〜${g.ds[g.ds.length-1].md}`:g.ds[0].md;
        if(!s0){li.push(`<b>${lab}</b>：データなし`);continue;}
        const sd=g.ds.map(d=>d.sd);
        const dWE=Math.max(...sd.map(x=>x.dWE??-99)),t8=Math.min(...sd.map(x=>x.t8??99)),grad=Math.max(...sd.map(x=>x.grad??0));
        let t='';
        if(g.k==='winter'){const wg=Math.max(...sd.map(x=>x.wgrad??0));t=`西高東低の冬型の気圧配置（${wStr(wg)}冬型）。大陸側は北海道の東の海上より最大約${Math.round(dWE)}hPa高く、北海道付近の等圧線は${s0.orient}に走り、混み具合は最大${wg.toFixed(1)}hPa/100kmの見込みです。上空約1,500mの風は${dir16(vdir(sd.map(x=>[x.w8,x.d8])))}寄り`;}
        else if(g.k==='low'){const l=s0.low;t=l?lowTxt(l,deep('syn')):'低気圧が近づく見込み';const seq=s0.seq;if(seq[seq.length-1]==='winter')t+='。通過後は冬型の気圧配置に変わっていきます';}
        else if(g.k==='high')t=s0.hcov?`高気圧に覆われ、気圧の傾きが小さい（北海道付近で最大${grad.toFixed(1)}hPa/100km）見込みです`:`高気圧の中心は${s0.hloc||'北海道から離れた所'}にあり、北海道付近はその縁で気圧の傾きが小さい（最大${grad.toFixed(1)}hPa/100km）見込みです${(()=>{const sn=g.ds.map(d=>main.days[d.i]&&main.days[d.i].sn?main.days[d.i].sn.med:0).reduce((p,q)=>p+q,0);return sn>=1?`。高気圧の中心から離れていて、${main.n}では降雪${fCm(sn)}の予想です`:'';})()}`;
        else if(g.k==='trough')t='北海道付近は気圧の谷となる見込みです';
        else if(g.k==='flat')t='気圧の傾きが小さく、はっきりした高気圧・低気圧の影響が小さい見込みです';
        else t=`北海道付近は${dir8(s0.gd)}寄りの風が吹く気圧配置の見込みです`;
        if(t8<99)t+=`。上空約1,500mの気温は${fT(t8)}まで下がる予想`;
        li.push(`<b>${lab}</b>：${t}。`+(g.ds.some(d=>d.i>=7)?'<small>（7日より先は不確かさが大きい）</small>':''));
      }
      h.push(ul(li));
      /* 寒気 */
      const t8a=days.map(d=>d.sd&&d.sd.t8),t5a=days.map(d=>d.sd&&d.sd.t5);
      const t8m=Math.min(...t8a.filter(v=>v!=null)),t8i=t8a.indexOf(t8m),t5m=Math.min(...t5a.filter(v=>v!=null)),t5i=t5a.indexOf(t5m);
      const cold=[];
      if(isFinite(t8m)){cold.push(`北海道付近の上空約1,500m（850hPa）の気温は、期間中${days[t8i].md}に${fT(t8m)}まで下がる予想です（ECMWFの格子の平均）。${t8m<=-18?'非常に強い寒気です。':t8m<=-12?'強い寒気です。':t8m<=-6?'平地でも雪になりやすい目安（−6℃）を下回ります。':'寒気は強くありません。'}`);
        for(let i=1;i<days.length;i++){const a=days[i-1].sd,b=days[i].sd;if(!a||!b||a.t8avg==null||b.t8avg==null)continue;const dd=b.t8avg-a.t8avg;if(dd<=-5)cold.push(`${days[i].md}は前日より上空の気温が約${Math.round(-dd)}℃下がり、寒気が流れ込みます。`);else if(dd>=5)cold.push(`${days[i].md}は前日より上空の気温が約${Math.round(dd)}℃上がり、暖かい空気が入ります。`);}}
      if(isFinite(t5m)&&t5m<=-30)cold.push(`上空約5,500m（500hPa）も${days[t5i].md}に${fT(t5m)}と${t5m<=-36?'非常に強い':'強い'}寒気で、大気の状態が不安定になりやすい（雪雲が背高く発達しやすい）目安です。`);
      if(cold.length)h.push(`<h4>寒気</h4>`+P(cold.join('')));
      if(deep('syn')){
        const wl=days.filter(d=>d.sd).map(d=>`${d.md} ${dir16(d.sd.d8)} 最大${Math.round(d.sd.w8)}m/s・気圧の傾き最大${d.sd.grad.toFixed(1)}hPa/100km`);
        h.push(`<h4>上空の風（北海道付近・850hPa）</h4>`+ul(wl));
      }
    }
    /* 気象庁の天気概況（公式・原文） */
    const ov=S&&S.ov?area.off.map(c=>S.ov[c]).filter(Boolean):[];
    if(ov.length)h.push(`<details class="frov"><summary>気象庁の天気概況（公式の発表・原文）</summary>${ov.map(o=>`<blockquote><p class="frov-h">${esc(o.office)}　${esc(o.area)}　${esc(fmtAt(Date.parse(o.at)))}発表</p>${esc(o.text).replace(/\n+/g,'<br>')}</blockquote>`).join('')}<p class="frn">このページの解析とは別の、気象庁の公式の文章です。</p></details>`);
    secs.push({id:'A',t:'A. 気象概況（北海道全体）',html:h.join('')});
  }

  /* ===== B. エリア別コンディション ===== */
  {
    const h=[];
    h.push(P(esc(area.geo))+note('地形の説明は一般的な特徴です。実際の雪や風は、予報の数値で判断してください。'));
    if(!area.all)h.push(`<p class="frpts">${an.pts.map(p=>`<span>${esc(p.n)} <small>${p.e.toLocaleString('ja-JP')}m・${p.base?'ふもと':FACE[p.f]}</small></span>`).join('')}</p>`);
    /* 上空の風向きと、地点ごとの風上・風下 */
    const d8=vdir(days.map(d=>{const a=main.days[d.i];return a&&a.w8?[a.w8.med,a.d8]:[null,null];}));
    if(d8!=null){
      const ex={ww:[],wwW:[],lee:[],mid:[]};for(const p of peaks){const e=expo(p.f,d8);if(e)ex[e].push(p.n);}
      const t=[`期間中、このエリアの上空約1,500mの風は主に<b>${dir16(d8)}</b>寄りの予想です。`];
      if(ex.ww.length)t.push(`${ex.ww.join('・')}は、この風向きでは海からの雪雲を受ける風上側にあたります。`);
      if(ex.wwW.length)t.push(`${ex.wwW.join('・')}は内陸のため、雪雲は海沿いより弱まって届くことが多い位置です。`);
      if(ex.lee.length)t.push(`${ex.lee.join('・')}は風下側にあたり、雪雲は弱まりやすい一方、山を越えた風は強いことがあります。`);
      h.push(P(t.join('')));
    }
    /* 地点ごとの比較 */
    const rows=an.pts.map(p=>{const s=tot(p,'sn'),r=tot(p,'rain'),w=mxD(p,'rwDay'),tm=mnD(p,'tmin'),tx=mxD(p,'tmax');
      return {p,s,r,w,tm,tx,cl:avg(days.map(d=>p.days[d.i]&&p.days[d.i].cloudH?p.days[d.i].cloudH.med:null))};});
    h.push(`<div class="scroll"><table class="frt"><thead><tr><th>地点</th><th>標高</th><th>降雪の合計</th><th>雨の合計</th><th>稜線の風<small>日中の最大</small></th><th>最低気温</th><th>最高気温</th></tr></thead><tbody>${rows.map(x=>`<tr${x.p===main?' class="on"':''}><th>${esc(x.p.n)}${area.all?`<small>${esc(x.p.ar)}</small>`:''}</th><td>${x.p.e.toLocaleString('ja-JP')}m</td><td>${x.s?fCm(x.s.med):'—'}</td><td>${x.r?fMm(x.r.med):'—'}</td><td>${x.w?(x.p.base?'—':fW(x.w.v)):'—'}</td><td>${x.tm?fT(x.tm.v):'—'}</td><td>${x.tx?fT(x.tx.v):'—'}</td></tr>`).join('')}</tbody></table></div>`+note(`${per.t}（${days[0].md}〜${days[nd-1].md}）の合計・最大・最低。4つのモデルの中央値です。ふもとの「稜線の風」は出しません。今日の分は、これからの時間だけの値です。`));
    const sp=rows.filter(x=>!x.p.base&&x.s).sort((a,b)=>b.s.med-a.s.med);
    const tx=[];
    if(sp.length>1&&sp[0].s.med>=3){const hi=sp[0],lo=sp[sp.length-1];tx.push(`降雪がいちばん多い予想は${hi.p.n}（${fCm(hi.s.med)}）、少ないのは${lo.p.n}（${fCm(lo.s.med)}）です。`);
      if(d8!=null){const eh=expo(hi.p.f,d8),el=expo(lo.p.f,d8);if(eh==='ww'&&(el==='lee'||el==='wwW'||el==='mid'))tx.push('風上・風下の位置関係と合う分布です。');}}
    else if(sp.length&&sp[0].s.med<3)tx.push('期間中、どの地点もまとまった降雪の予想はありません。');
    if(base){const bs=rows.find(x=>x.p===base),pk=rows.find(x=>x.p===main);if(bs&&bs.r&&bs.r.med>=1&&pk&&pk.s&&pk.s.med>=1&&(!pk.r||pk.r.med<bs.r.med/2))tx.push(`ふもと（${base.n}・${base.e}m）では雨の時間があり、山の上は雪の予想です。雨と雪の境目が山の途中にある日があります。`);}
    const ws=rows.filter(x=>!x.p.base&&x.w).sort((a,b)=>b.w.v-a.w.v);
    if(ws.length)tx.push(`稜線の風がいちばん強いのは${ws[0].p.n}（${days[ws[0].w.i].md}に${fW(ws[0].w.v)}前後）の予想です。`);
    const cl=rows.find(x=>x.p===main);if(cl&&cl.cl!=null)tx.push(`${main.n}の山頂付近は、日中の平均で約${Math.round(cl.cl)}時間、雲（ガス）の中に入る予想です。`);
    if(tx.length)h.push(P(tx.join('')));
    if(main.past&&main.past.sn&&deep('snow'))h.push(note(`直近24時間の${main.n}の降雪は、モデルの計算で${rCm(main.past.sn)}（実測ではありません）。`));
    /* 実況（アメダス） */
    if(ext.obs&&ext.obs.list&&ext.obs.list.length)h.push(`<div class="frobs"><h4>実況：近くのアメダス（${esc(fmtAt(ext.obs.at))}の観測・ふもとの値）</h4><ul>${ext.obs.list.map(o=>`<li><b>${esc(o.n)}</b>（${o.alt}m）：気温${o.temp==null?'—':fT(o.temp)}・風${o.wind==null?'—':o.wind+'m/s'}${o.sd!=null?`・積雪${o.sd}cm`:''}${o.s24!=null?`・24時間の降雪${o.s24}cm`:''}</li>`).join('')}</ul>${note('山の上の実際の状況を観測した値ではありません。ここより上は、積雪も風も多い・強いのがふつうです。')}</div>`);
    else if(ext.obs===false)h.push(note('アメダスの実況を取得できませんでした。'));
    secs.push({id:'B',t:`B. エリア別コンディション：${area.name}`,html:h.join('')});
  }

  /* ===== C. 日別の予報 ===== */
  {
    const h=[];
    const wxOf=a=>{if(!a)return '—';if(a.thunder>=2)return '雷';const p=a.pr?a.pr.med:0,s=a.sn?a.sn.med:0,r=a.rain?a.rain.med:0;
      if(p>=1)return s/0.7>r?(s>=20?'大雪':'雪'):(s>0.5?'雨か雪':'雨');if(p>=0.2)return s/0.7>r?'小雪':'小雨';const c=a.cc?a.cc.med:null;return c==null?'—':c>=80?'くもり':c>=40?'晴れ時々くもり':'晴れ';};
    h.push(note(`数値は<b>${esc(main.n)}（${main.e.toLocaleString('ja-JP')}m）</b>の予報。中央値（かっこ内は4つのモデルの範囲。差が小さいときは省略）。上の「表の地点」で変えられます。`));
    const li=[];
    for(const d of days){
      const a=d.a;if(!a){li.push(`<li><b>${d.md}</b>：この日のデータがありません。</li>`);continue;}
      /* 1日の文章：気圧配置 → 天気・気温 → 風 → 雨・雪 → 視界 → 前日からの変化 → 雪質。どれも数値があるときだけ書く */
      const t=[],pv=d.i>0?days[d.i-1].a:null,M=v=>v&&v.med;
      if(d.sd)t.push(`${patName(d.sd)}。${d.sd.t8!=null?`北海道付近の上空1,500mの気温は${fT(d.sd.t8)}前後まで下がります。`:''}`);
      const lw=lvWhy(a,d.d);if(lw)t.push(`<small>（目安が「${LVS[lvs[d.i]]}」の理由：${lw}）</small>`);
      t.push(`天気は${wxOf(a)}。${main.n}の山頂付近の気温は${d.partial?'、これからの':''}最低${rT(a.tmin)}・最高${rT(a.tmax)}${a.feel?`、風を考えた体感温度は最低${fT(a.feel.med)}前後`:''}。`);
      const rw=M(a.rwDay);
      if(rw!=null){const ww=rw>=25?'非常に強い':rw>=20?'強い':rw>=15?'やや強い〜強い':rw>=10?'やや強い':'比較的弱い';
        t.push(`稜線では${dir16(a.rd)}の${ww}風で、${d.dayH?'日中の':'これからの'}最大は${rW(a.rwDay)}${(w=>w?`。${w.t==='夜'?'夜は':'明け方までは'}${fW(w.v)}と、日中より強い予想です。`:(a.pkRw&&rw>=12&&!d.partial?`、強まるのは${hrTxt(a.pkRw.hr).replace(/ごろ$/,'')}ごろ`:'')+'。')(nightW(a))}`);}
      const sn=M(a.sn)||0,rn=M(a.rain)||0;
      if(sn>=0.5||rn>=0.5){const p=[];if(sn>=0.5)p.push(`降雪${rCm(a.sn)}`);if(rn>=0.5)p.push(`雨${rMm(a.rain)}`);
        t.push(`${p.join('、')}の予想${a.pkSn&&sn>=3&&!d.partial?`で、多く降るのは${hrTxt(a.pkSn.hr)}${a.pkSn.spread>=9?'（モデルによって半日近くずれる）':''}`:''}。`);
        if(a.snH&&a.snH.med>=2)t.push(`1時間に${Math.round(a.snH.med)}cm前後の強い降り方になる時間があります。`);}
      else if(M(a.pr)!=null)t.push('まとまった雨や雪は予想されていません。');
      const wh=M(a.whiteH),cl=M(a.cloudH),cc=M(a.cc);
      if(wh!=null&&wh>=3)t.push(`雪と強い風が重なる時間が日中に約${Math.round(wh)}時間あり、ホワイトアウトのおそれがあります。`);
      else if(cl!=null&&cl>=6)t.push(`日中の多くの時間（約${Math.round(cl)}時間）、山頂付近は雲（ガス）の中で、視界が悪くなりやすい見込みです。`);
      else if(cl!=null&&cl>=2)t.push(`日中に数時間、山頂付近がガスに包まれる時間があります。`);
      else if(cc!=null&&cc<40&&sn<0.5&&rn<0.5)t.push('雲は少なく、視界はよい見込みです。');
      if(pv){const c=[],dt=M(a.tmin)!=null&&M(pv.tmin)!=null?Math.round(M(a.tmin))-Math.round(M(pv.tmin)):null,dw=rw!=null&&M(pv.rwDay)!=null?rw-M(pv.rwDay):null;
        if(dt!=null&&Math.abs(dt)>=4)c.push(`最低気温は約${Math.abs(dt)}℃${dt<0?'低く':'高く'}なります。`);
        if(dw!=null&&Math.abs(dw)>=5)c.push(`稜線の風は${dw>0?'強まります':'弱まります'}。`);
        const ps=(M(pv.pr)||0)>=1,ns=(M(a.pr)||0)>=1;
        if(!ps&&ns)c.push(`${sn/0.7>rn?'雪':'雨'}が降り出します。`);else if(ps&&!ns)c.push('雨や雪は止む見込みです。');
        if(c.length&&!d.partial)t.push((days[d.i-1].partial?'前日（これからの時間）':'前日')+'と比べると、'+c.join(''));}
      if(a.snT!=null&&sn>=1)t.push(`降るときの気温は${fT(a.snT)}前後で、${a.snT<=-8?'軽く乾いた雪':a.snT<=-3?'ふつうの雪':'湿った重い雪'}の傾向${rw!=null&&rw>=10?'（風で締まりやすい）':''}です。`);
      const lv=lvs[d.i];
      li.push(`<li><b>${d.md}${d.partial?'（今日・これから）':''}</b>${lv!=null?` <span class="frlv l${lv}">${LVS[lv]} ${LVN[lv]}</span>`:''}${d.i>=7?' <span class="frref">参考</span>':''}<br>${t.join('')}</li>`);
    }
    h.push(`<ul class="frdays">${li.join('')}</ul>`);
    h.push(`<div class="scroll"><table class="frt frday"><thead><tr><th>日付</th><th>天気</th><th>最高/最低</th><th>稜線の風<small>日中の最大</small></th><th>降雪</th><th>降水</th><th>上空1,500m</th><th>ガス・視界</th><th>目安</th></tr></thead><tbody>${days.map(d=>{const a=d.a;if(!a)return `<tr><th>${d.md}</th><td colspan="8">データなし</td></tr>`;const lv=lvs[d.i];
      return `<tr><th>${d.md}${d.partial?'<small>これから</small>':d.i>=7?'<small>参考</small>':''}</th><td>${wxOf(a)}</td><td>${fT(a.tmax&&a.tmax.med)} / ${fT(a.tmin&&a.tmin.med)}</td><td>${dir8(a.rd)} ${fW(a.rwDay&&a.rwDay.med)}${(w=>w?`<small>${w.t} ${fW(w.v)}</small>`:'')(nightW(a))}</td><td>${fCm(a.sn&&a.sn.med)}</td><td>${fMm(a.pr&&a.pr.med)}</td><td>${fT(a.t8&&a.t8.med)}</td><td>${a.whiteH&&a.whiteH.med>=3?'視界不良':a.cloudH&&a.cloudH.med>=6?'ガス多い':a.cloudH&&a.cloudH.med>=2?'ガスあり':'—'}</td><td>${lv==null?'—':`<span class="frlv l${lv}">${LVS[lv]}</span>`}</td></tr>`;}).join('')}</tbody></table></div>`
      +note(`「目安」は Nature WEATHER と同じ基準（${winter?'雪山：稜線の風 10〜20m/sで△・21m/s以上で×':'無雪期：稜線の風 10m/sで△・15m/sで×'}、降水1mmで△・10mmで×、雷は×）。雪崩の気象要因は入っていません。「ガス」＝山の高さの湿度95%以上・雲量80%以上の時間（日中）、「視界不良」＝雪と10m/s以上の風が重なる時間が3時間以上。`));
    /* 3時間ごと（短い期間だけ） */
    if(per.n<=3){
      const bl=days.map(d=>{const B=main.blocks[d.i].filter(b=>b.a);if(!B.length)return '';
        return `<h4>${d.md}　3時間ごと</h4><div class="scroll"><table class="frt frblk"><thead><tr><th>時刻</th>${B.map(b=>`<th>${b.hr}時</th>`).join('')}</tr></thead><tbody>
<tr><th>天気</th>${B.map(b=>`<td>${wxOf(b.a)}</td>`).join('')}</tr>
<tr><th>気温</th>${B.map(b=>`<td>${fT(b.a.tavg&&b.a.tavg.med)}</td>`).join('')}</tr>
<tr><th>稜線の風</th>${B.map(b=>`<td>${dir8(b.a.rd)}<br>${b.a.rw?Math.round(b.a.rw.med):'—'}</td>`).join('')}</tr>
<tr><th>降雪cm</th>${B.map(b=>`<td>${b.a.sn&&b.a.sn.med>=0.5?Math.round(b.a.sn.med):b.a.sn&&b.a.sn.med>=0.1?'少し':'—'}</td>`).join('')}</tr>
<tr><th>雨mm</th>${B.map(b=>`<td>${b.a.rain&&b.a.rain.med>=0.5?Math.round(b.a.rain.med):'—'}</td>`).join('')}</tr>
<tr><th>ガス</th>${B.map(b=>`<td>${b.a.cloudH&&b.a.cloudH.med>=2?'●':''}</td>`).join('')}</tr>
<tr><th>体感</th>${B.map(b=>`<td>${fT(b.a.feel&&b.a.feel.med)}</td>`).join('')}</tr></tbody></table></div>`;}).join('');
      h.push(bl+note('時刻はその3時間の始まり。風はm/s。ガスの●は、6〜18時の間で山の高さが雲の中に入る予想の時間帯（夜は判定しません）。'));
    }
    if(long)h.push(note('8〜10日目は、数値よりも「寒くなる・暖かくなる」「降りやすい」などの傾向として見てください。'));
    secs.push({id:'C',t:'C. 日別の予報',html:h.join('')});
  }

  /* ===== D. 気象現象の解説 ===== */
  {
    const h=[],ex=[];
    const sds=days.map(d=>d.sd).filter(Boolean);
    const wdays=days.filter(d=>d.sd&&d.sd.main==='winter'),ldays=days.filter(d=>d.sd&&d.sd.main==='low');
    const sst=S&&S.sst||{};
    /* 1. 冬型と海からの雪雲 */
    if(wdays.length){
      const t8=Math.min(...wdays.map(d=>d.sd.t8).filter(v=>v!=null)),fac=[...new Set(peaks.map(p=>FACE_RULE[p.f].sea))];
      const seaK=fac.includes('japan')?'japan':fac[0],ss=sst[seaK];
      const t=[`${wdays.map(d=>d.md).join('・')}は冬型の気圧配置で、北海道には大陸から冷たく乾いた北西〜北寄りの風が吹き出します。`];
      if(ss!=null&&isFinite(t8)){const dd=ss-t8;
        t.push(`この空気は${SEAS[seaK].n}を渡る間に、海面（海面水温 約${ss.toFixed(1)}℃）から熱と水蒸気を受け取ります。上空約1,500mの気温は${fT(t8)}まで下がる予想で、海面との温度差は約${Math.round(dd)}℃。`);
        t.push(dd>=20?'差がとても大きく、雪雲（筋状の雲）が背高く発達しやすい条件です。':dd>=13?'雪雲が発達しやすいとされる目安（約13℃以上）を上回ります。':'雪雲が発達しやすいとされる目安（約13℃以上）には届かず、雪雲の発達は控えめの見込みです。');
        if(seaK==='okhotsk'&&ss<0)t.push('海面水温が0℃を下回っており、流氷や冷たい海面の影響で、海からの雪雲は弱まりやすい状態です。');}
      else t.push('海面水温のデータがないため、海からの雪雲の発達の度合いは判断できません。');
      const ww=peaks.filter(p=>{const d=vdir(wdays.map(x=>{const a=p.days[x.i];return a&&a.w8?[a.w8.med,a.d8]:[null,null];}));return expo(p.f,d)==='ww';});
      if(ww.length)t.push(`雪雲は風に流されて、風上側の${ww.map(p=>p.n).join('・')}の斜面にぶつかり、持ち上げられてさらに雪を降らせます（地形による強まり）。`);
      else t.push('このエリアの山は、この風向きでは風上の海から離れているか風下側にあたり、雪雲は弱まって届く配置です。');
      /* 条件と、モデルが実際に予想する雪の量を突き合わせる（食い違うときは、その理由になりうる数値を書く） */
      const wsn=Math.max(0,...wdays.map(x=>Math.max(0,...peaks.map(p=>p.days[x.i]&&p.days[x.i].sn?p.days[x.i].sn.med:0))));
      const wg=Math.max(...wdays.map(x=>x.sd.wgrad??0)),w8=Math.max(...wdays.map(x=>x.sd.w8??0));
      if(wsn<5)t.push(`ただし、モデルが予想するこのエリアの山の降雪は、冬型の日でも1日あたり最大${fCm(wsn)}と多くありません。${wg<1.5||w8<10?`冬型が弱く（等圧線の混み具合 最大${wg.toFixed(1)}hPa/100km、上空1,500mの風 最大${Math.round(w8)}m/s）、雪雲を陸へ運ぶ風が弱いことが一因と考えられます。`:''}`);
      else t.push(`モデルの予想でも、冬型の日に1日あたり最大${fCm(wsn)}の降雪があります。`);
      ex.push(['冬型の気圧配置と、海から生まれる雪雲',t.join('')]);
    }
    /* 2. 低気圧の通過 */
    if(ldays.length){
      const d=ldays[0],l=d.sd.low;
      const t=[`${d.md}は${lowTxt(l,false)}です。`];
      const before=main.days[Math.max(0,d.i-1)],now=main.days[d.i],after=main.days[Math.min(nd-1,d.i+1)];
      if(l&&l.la<HOK.la&&l.lo<HOK.lo+3)t.push('低気圧が北海道の南〜西側にある間は、北海道には南〜東寄りの湿った風が入り、太平洋側やその斜面で雪（気温が高ければ雨）が強まりやすくなります。');
      else if(l&&l.la>=HOK.la)t.push('低気圧が北海道の北側を通るときは、南西寄りの暖かい風が入りやすく、気温が上がって標高の低い所では雨になることがあります。');
      if(now&&after&&now.d8!=null&&after.d8!=null&&d.i+1<nd){const turn=Math.abs(((after.d8-now.d8+540)%360)-180);
        t.push(turn>=45?`${main.n}付近の上空の風は、${d.md}の${dir8(now.d8)}寄りから、翌日は${dir8(after.d8)}寄りに変わる予想です。`:`${main.n}付近の上空の風は、${d.md}から翌日にかけて${dir8(after.d8)}寄りが続く予想です。`);
        if(now.t8&&after.t8&&after.t8.med-now.t8.med<=-3)t.push(`通過後は上空の気温が約${Math.round(now.t8.med)-Math.round(after.t8.med)}℃下がり、寒気が流れ込みます。`);}
      if(l&&l.dp24!=null&&l.dp24<=-10)t.push(`低気圧は、${mdh(l.ts24)}から${mdh(l.ts)}までの24時間で約${-dpR(l)}hPa（格子の値）気圧が下がる発達を見込んでいて、等圧線が混み合い、風が強まります。`);
      ex.push(['低気圧の接近・通過',t.join('')]);
    }
    /* 3. 上空の強い寒気（不安定） */
    const t5=Math.min(...sds.map(s=>s.t5??99));
    if(t5<=-30){const th=days.filter(d=>d.a&&d.a.thunder>=1).map(d=>d.md);
      ex.push(['上空の強い寒気と、大気の不安定',`上空約5,500mの気温が${fT(t5)}まで下がる予想です。地上付近との温度差が大きくなると大気の状態が不安定になり、雪雲が高く発達して、短時間に強く降る雪や、あられ・突風・雷が起きやすくなります。${th.length?`モデルの中には${th.join('・')}に雷を予想しているものがあります。`:'このエリアの地点では、雷を予想しているモデルはありません。'}`]);}
    /* 4. 稜線の強い風と等圧線 */
    const gmx=sds.length?Math.max(...sds.map(s=>s.grad)):null,wmx=mxD(main,'rwDay');
    if(gmx!=null&&wmx&&wmx.v>=12){const sd=days[wmx.i].sd;
      ex.push(['稜線の強い風',`風の強さは、天気図の等圧線の混み具合（気圧の傾き）で決まります。${days[wmx.i].md}の北海道付近の気圧の傾きは最大${sd?sd.grad.toFixed(1):'—'}hPa/100kmで、これは地面の摩擦がないときの風（地衡風）にして約${sd?Math.round(sd.vg):'—'}m/sに相当します。地面付近は摩擦で弱まりますが、稜線や山頂は上空の風に近い強さになり、${main.n}では${fW(wmx.v)}前後の予想です。${winter?'雪があるときは、風で雪が運ばれて地吹雪や吹きだまりの原因にもなります。':''}`]);}
    /* 5. 暖気・雨雪の境目 */
    const fl=freezeLevel(an.pts,days);
    if(fl.length)ex.push(['雨と雪の境目',fl.join('')]);
    /* 6. 高気圧・放射冷却 */
    /* 高気圧の中心が近く（hcov）、表の地点で雪が降らない日だけ */
    const hd=days.filter(d=>d.sd&&d.sd.main==='high'&&d.sd.hcov&&!(main.days[d.i]&&main.days[d.i].sn&&main.days[d.i].sn.med>=1));
    if(hd.length){const t=[`${hd.map(d=>d.md).join('・')}は高気圧に覆われ、風が弱く、雲が少ないと夜に地面の熱が逃げて（放射冷却）冷え込みが強まります。`];
      if(base){const inv=hd.filter(d=>{const b=base.days[d.i],p=main.days[d.i];return b&&p&&b.tmin&&p.tmin&&b.tmin.med<p.tmin.med;});
        if(inv.length)t.push(`${inv.map(d=>d.md).join('・')}は、ふもと（${base.n}）の最低気温が${main.n}より低い予想で、冷えた空気が盆地や谷にたまる「逆転層」ができやすい状態です。`);}
      ex.push(['高気圧と放射冷却',t.join('')]);}
    /* 過去10年との比較 */
    if(ext.clim){const c=ext.clim,ft=avg(days.map(d=>main.days[d.i]&&main.days[d.i].tavg?main.days[d.i].tavg.med:null)),fp=tot(main,'pr');
      if(ft!=null&&main.n===c.pt&&c.n===nd){const dt=Math.round(ft)-Math.round(c.t);
        ex.push(['過去10年の同じ時期との比較（目安）',`${c.pt}の標高で、${c.years[0]}〜${c.years[c.years.length-1]}年の同じ日付（${nd}日間）の平均気温は${fT(c.t)}、降水量の合計は平均${fMm(c.p)}（年によって${fMm(c.pMin)}〜${fMm(c.pMax)}）でした。今回の予報は平均気温${fT(ft)}で、${Math.abs(dt)<=1?'過去10年の平均に近い':`過去10年の平均より約${Math.abs(dt)}℃${dt<0?'低い':'高い'}`}見込み、降水量は${fp?fMm(fp.med):'—'}の予想です。<small>過去の値は再解析データ（ERA5）、予報は4モデルの中央値で、作り方の違う数値の比較です。</small>`]);}}
    else if(ext.clim===false)h.push(note('過去10年のデータを取得できなかったため、平年との比較はしていません。'));
    if(!ex.length)h.push(P('この期間は、特に目立つ気象現象の予想はありません。'));
    h.unshift(ex.map(([t,b])=>`<h4>${t}</h4>${P(b)}`).join(''));
    secs.push({id:'D',t:'D. 気象現象の解説',html:h.join('')});
  }

  /* ===== E. 登山者向けの考察 ===== */
  {
    const h=[];
    const li=days.map((d,i)=>{const z=hz[i];const lv=lvs[i];
      return `<li><b>${d.md}</b>${lv!=null?` <span class="frlv l${lv}">${LVS[lv]} ${LVN[lv]}</span>`:''}${z.length?ul(z.slice(0,deep('risk')?6:3).map(x=>`<span class="frh h${x[0]}">${['','注意','警戒','危険'][x[0]]}</span>${x[2]}`)):'<br>大きな影響のある要素は予想されていません。'}</li>`;});
    h.push(`<ul class="frdays">${li.join('')}</ul>`);
    const okI=days.map((d,i)=>d.a?i:-1).filter(i=>i>=0&&!(days[i].partial&&days[i].left<6));
    if(okI.length>1){const {best,worst,same}=bestWorst(okI,sev,lvs),D=a=>a.map(i=>days[i].md).join('・');
      if(same)h.push(P(`期間中、${main.n}付近の条件に、日による大きな差はありません。`));
      else if(worst.length)h.push(P(`期間中、${main.n}付近で比較的条件がよいのは<b>${D(best)}</b>、もっとも厳しいのは<b>${D(worst)}</b>の予想です。${best.some(i=>i>=5)?'5日以上先の日は、予報が変わる可能性が高くなります。':''}`));}
    /* 確認すること */
    const kinds=new Set(hz.flat().map(x=>x[1]));
    const chk=[];
    if(kinds.has('wind'))chk.push('稜線・山頂での強風：引き返す風の強さ・時刻をあらかじめ決める。樹林帯で行動できる計画も用意する');
    if(kinds.has('vis'))chk.push('視界不良：GPS・地図アプリのオフライン地図、来た道を戻れる記録（トラック）、目印のない広い斜面や台地での道迷い');
    if(kinds.has('cold'))chk.push('低温：顔を覆う装備・予備の手袋・ゴーグル。休憩中の冷え');
    if(kinds.has('snow'))chk.push('降雪：ラッセルの時間、踏み跡の消失、登山口までの道路（除雪・通行止め）と帰りの道');
    if(kinds.has('rain'))chk.push('雨：防水の装備、ぬれた後の冷え、湿った雪の重さ');
    if(kinds.has('warm')||kinds.has('rain')||kinds.has('slab')||kinds.has('snow'))chk.push('雪崩：下の「雪崩について」を読んで、公式の情報を確認');
    if(kinds.has('thunder'))chk.push('雷：稜線・山頂から早めに離れる');
    if(chk.length)h.push(`<h4>出発前に確かめること</h4>`+ul(chk));
    if(winter){
      const av=[];days.forEach((d,i)=>{const a=d.a;if(!a)return;const f=[];if(a.sn&&a.sn.med>=20)f.push('短い時間の多い降雪');if(hz[i].some(x=>x[1]==='slab'))f.push('風による吹きだまり');if(a.rain&&a.rain.med>=1)f.push('雨');if(hz[i].some(x=>x[1]==='warm'))f.push('気温の上昇');if(f.length)av.push(`${d.md}：${f.join('・')}`);});
      h.push(`<div class="frav"><h4>雪崩について</h4>${av.length?P('予報の気象のうち、雪崩につながることがある要素：')+ul(av):P('予報の気象には、雪崩につながる目立った要素（多い降雪・強い風と新雪・雨・気温の上昇）はありません。')}<p><b>このページでは雪崩の危険度は判定しません。</b>新雪の量や気温だけでは判断できず、積雪の中の弱い層や、すでに起きている雪崩は気象データからはわかりません。山に入る前に、<a href="https://data.nadare.jp/avalanche_informations" target="_blank" rel="noopener">日本雪崩ネットワーク（JAN）の雪崩情報</a>と、気象庁のなだれ注意報を必ず確認してください。</p></div>`);
    }
    h.push(`<p class="frofc">公式の情報（このページの解析とは別）：<a href="https://www.jma.go.jp/bosai/warning/${area.all?'':`#area_type=offices&area_code=${area.off[0]}`}" target="_blank" rel="noopener">気象庁の警報・注意報</a>・<a href="https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=${area.off[0]}" target="_blank" rel="noopener">気象庁の天気予報</a>${winter?'・<a href="https://data.nadare.jp/avalanche_informations" target="_blank" rel="noopener">JAN 雪崩情報</a>':''}</p>`);
    h.push(note('ここに書いた内容は予報の数値からの考察で、現地の山の状況を確認したものではありません。'));
    secs.push({id:'E',t:'E. 登山者向けの考察',html:h.join('')});
  }

  /* ===== F. 予報の信頼性 ===== */
  {
    const h=[];const ag=days.map(d=>agree(d.a));
    h.push(`<div class="scroll"><table class="frt"><thead><tr><th>日付</th><th>使えたモデル</th><th>一致度</th><th>降水量</th><th>稜線の風<small>日中の最大</small></th><th>上空1,500mの気温</th></tr></thead><tbody>${days.map((d,i)=>{const a=d.a,g=ag[i];if(!a)return `<tr><th>${d.md}</th><td colspan="5">データなし</td></tr>`;
      const by=k=>a.by.map(b=>`${b.m.sh} ${k==='pr'?fMm(b.v.pr):k==='rw'?fW(b.v.rwDay):fT(b.v.t8)}`).join('<br>');
      return `<tr><th>${d.md}</th><td>${a.n}</td><td>${g.lv==null?'—':`<span class="frag a${g.lv}">${AGN[g.lv]}</span>`}</td><td>${by('pr')}</td><td>${by('rw')}</td><td>${by('t8')}</td></tr>`;}).join('')}</tbody></table></div>`);
    const lo=days.filter((d,i)=>ag[i].lv===2),hi=days.filter((d,i)=>ag[i].lv===0);
    const t=[];
    if(hi.length)t.push(`${hi.map(d=>d.md).join('・')}は4つのモデルの予想がよくそろっています。`);
    for(const d of lo){const a=d.a,g=ag[d.i],why=[];
      const mm=k=>{const s=a.by.filter(b=>b.v[k]!=null).sort((x,y)=>x.v[k]-y.v[k]);return s.length>1?[s[0],s[s.length-1]]:null;};
      if(g.dp>=10){const m=mm('pr');why.push(`降水量（${m[1].m.sh} ${fMm(m[1].v.pr)}、${m[0].m.sh} ${fMm(m[0].v.pr)}）`);}
      if(g.dw>=8){const m=mm('rwDay');why.push(`稜線の風（${m[1].m.sh} ${fW(m[1].v.rwDay)}、${m[0].m.sh} ${fW(m[0].v.rwDay)}）`);}
      if(g.dt>=5){const m=mm('t8');why.push(`上空の気温（${m[1].m.sh} ${fT(m[1].v.t8)}、${m[0].m.sh} ${fT(m[0].v.t8)}）`);}
      const ms=a.msMin&&a.msMin.n>1?a.msMin.max-a.msMin.min:0;
      t.push(`${d.md}は${why.join('・')}でモデルの見解が分かれています。${ms>=6?`地上の気圧の最低値にも約${Math.round(ms)}hPaの差があり、低気圧の位置や強さの予想が定まっていません。`:''}`);}
    if(days.some(d=>d.a&&d.a.pkSn&&d.a.pkSn.spread>=9&&d.a.sn&&d.a.sn.med>=3))t.push('雪の降り始め・ピークの時刻は、モデルによって半日近くずれる日があります。');
    const lastD=MODELS.map(m=>{const L=main.lastDay[m.id];return L>=0&&L<nd-1?`${m.sh}は${days[L].md}まで`:L<0?`${m.sh}はデータなし`:null;}).filter(Boolean);
    if(lastD.length)t.push(`予報の長さの違い：${lastD.join('、')}。それより先は残りのモデルだけで見ています。`);
    if(mid)t.push('一般に、5日より先はモデルの差が広がりやすく、7日より先は気圧配置の大きな流れ（寒気が来るか、低気圧が通るか）を見る程度にとどめるのが安全です。');
    t.push('一致度は「当たる確率」ではありません。すべてのモデルがそろって外れることもあります。');
    h.push(P(t.join('')));
    secs.push({id:'F',t:'F. 予報の信頼性',html:h.join('')});
  }

  /* ===== R. エリアの比較（北海道全域だけ） ===== */
  let cmp=null;
  if(area.all){
    const KS={wind:'強風',cold:'低温',vis:'視界不良',snow:'大雪',rain:'山で雨',thunder:'雷',warm:'気温上昇',slab:'吹きだまり'};
    const skip=i=>days[i].partial&&days[i].left<6;
    const rows=peaks.map(p=>{
      const per=days.map((d,i)=>{const a=p.days[i];if(!a)return null;const prev=i>0&&p.days[i-1]&&p.days[i-1].sn?p.days[i-1].sn.med:(i===0&&p.past&&p.past.sn?p.past.sn.med:null);
        const z=hazards(a,d.d,prev),lv=dayLv(a,d.d);return {a,z,lv,sc:z.reduce((s,x)=>s+x[0],0)+(lv||0)*2};});
      const ok=per.filter((x,i)=>x&&!skip(i));
      return {p,per,avg:ok.length?avg(ok.map(x=>x.sc)):null,mx:ok.length?Math.max(...ok.map(x=>x.sc)):null,sn:tot(p,'sn'),w:mxD(p,'rwDay'),fe:mnD(p,'feel')};
    }).filter(r=>r.avg!=null);
    const why=list=>{const k=[...new Set(list.flatMap(x=>x?x.z.filter(z=>z[0]>=2).map(z=>KS[z[1]]):[]))];return k.length?k.join('・'):'大きな影響の要素なし';};
    const lab=r=>`${r.p.ar}（${r.p.n}）`;
    const nums=r=>`稜線の風 最大${r.w?fW(r.w.v):'—'}・降雪${r.sn?fCm(r.sn.med):'—'}・体感${r.fe?fT(r.fe.v):'—'}`;
    const h=[];
    if(rows.length>=3){
      const good=rows.slice().sort((a,b)=>a.avg-b.avg||(a.w?a.w.v:0)-(b.w?b.w.v:0)).slice(0,3);
      const hard=rows.slice().sort((a,b)=>b.avg-a.avg||b.mx-a.mx).slice(0,3);
      cmp={good,hard};
      h.push(`<h4>期間を通して</h4>`+ul([
        `<b>比較的条件がよいエリア</b>：${good.map(r=>`${lab(r)}<small>（${nums(r)}）</small>`).join('、')}`,
        `<b>厳しい条件が多いエリア</b>：${hard.map(r=>`${lab(r)}<small>（${why(r.per)}。${nums(r)}）</small>`).join('、')}`,
        (()=>{const s=rows.filter(r=>r.sn&&r.sn.med>=3).sort((a,b)=>b.sn.med-a.sn.med).slice(0,3);return s.length?`<b>降雪が多い予想のエリア</b>：${s.map(r=>`${lab(r)} ${fCm(r.sn.med)}`).join('、')}`:'<b>降雪</b>：期間中、まとまった降雪が予想されるエリアはありません';})()]));
      /* 気圧配置と、海側ごとの雪の量（データで確かめられるときだけ書く） */
      const grpSn=(ds,fs)=>{const v=[];for(const r of rows){if(!fs.includes(r.p.f))continue;let s=0;for(const d of ds){const a=r.p.days[d.i];if(a&&a.sn)s+=a.sn.med;}v.push(s);}return v.length?{v:avg(v),n:v.length}:null;};
      const nm=fs=>rows.filter(r=>fs.includes(r.p.f)).map(r=>r.p.ar).join('、');
      const ex=[];
      const wd=days.filter(d=>d.sd&&d.sd.main==='winter'),ld=days.filter(d=>d.sd&&d.sd.main==='low');
      if(wd.length){const j=grpSn(wd,['J']),o=grpSn(wd,['P','I']);
        if(j&&o){ex.push(`冬型の日（${wd.map(d=>d.md).join('・')}）の降雪の合計は、日本海側のエリア（${nm(['J'])}）が平均${fCm(j.v)}、内陸・太平洋側のエリア（${nm(['P','I'])}）が平均${fCm(o.v)}の予想です。`
          +(j.v>=3&&j.v>o.v*1.8?'日本海側に雪が多い、冬型らしい分布です。':j.v<3?'冬型ですが、日本海側でも雪は少なめの予想です。':'今回は、日本海側とそれ以外の差があまり大きくない予想です。'));}}
      if(ld.length){const p=grpSn(ld,['P']),j=grpSn(ld,['J']);
        if(p&&j)ex.push(`低気圧の日（${ld.map(d=>d.md).join('・')}）の降雪の合計は、太平洋側のエリア（${nm(['P'])}）が平均${fCm(p.v)}、日本海側のエリアが平均${fCm(j.v)}の予想です。${p.v>=3&&p.v>j.v*1.5?'太平洋側に雪が多い、低気圧らしい分布です。':''}`);}
      if(ex.length)h.push(`<h4>気圧配置とエリアの違い</h4>`+P(ex.join('')));
      /* 日ごと */
      const dl=days.map((d,i)=>{if(skip(i))return null;const r=rows.filter(x=>x.per[i]);if(r.length<3)return null;
        const s=r.slice().sort((a,b)=>a.per[i].sc-b.per[i].sc);const g=s.slice(0,2),b=s.slice(-2).reverse().filter(x=>x.per[i].sc>=3);
        const one=(x,bad)=>{const a=x.per[i].a;return `${x.p.ar}<small>（${bad?why([x.per[i]])+'。':''}風${a.rwDay?Math.round(a.rwDay.med):'—'}m/s・降雪${fCm(a.sn&&a.sn.med)}）</small>`;};
        return `<b>${d.md}</b>${d.sd?`　<small>${patName(d.sd)}</small>`:''}<br>よい：${g.map(x=>one(x,false)).join('、')}${b.length?`<br>厳しい：${b.map(x=>one(x,true)).join('、')}`:'<br>厳しい：目立って厳しいエリアはありません'}`;}).filter(Boolean);
      h.push(`<h4>日ごと</h4><ul class="frdays">${dl.map(x=>`<li>${x}</li>`).join('')}</ul>`);
      /* 一覧表 */
      h.push(`<div class="scroll"><table class="frt frcmp"><thead><tr><th>エリア（代表の山）</th>${days.map(d=>`<th>${d.md}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr><th>${esc(r.p.ar)}<small>${esc(r.p.n)} ${r.p.e.toLocaleString('ja-JP')}m</small></th>${r.per.map((x,i)=>{if(!x)return '<td>—</td>';const a=x.a;
        return `<td class="s${x.sc>=6?2:x.sc>=3?1:0}">${x.lv==null?'':`<span class="frlv l${x.lv}">${LVS[x.lv]}</span>`}<small>風${a.rwDay?Math.round(a.rwDay.med):'—'} 雪${a.sn&&a.sn.med>=0.5?Math.round(a.sn.med):0}<br>体感${a.feel?iT(a.feel.med):'—'}</small></td>`;}).join('')}</tr>`).join('')}</tbody></table></div>`
        +note('◎△×は風と降水の目安（Nature WEATHER と同じ基準）。マスの色は、「考察」の札（強風・低温・視界・大雪など）の重さも足した厳しさ（色が濃いほど厳しい）。風は稜線の風の最大（m/s）、雪は降雪（cm）、体感は日中の最低の体感温度（℃）。'));
      h.push(note(`比べているのは各エリアの代表の山1つずつで、標高が${Math.min(...rows.map(r=>r.p.e)).toLocaleString('ja-JP')}〜${Math.max(...rows.map(r=>r.p.e)).toLocaleString('ja-JP')}mと違います。高い山のエリアほど風・寒さが厳しく出やすいので、同じ山域の中でも低い山や樹林帯では条件が違います。くわしくは各エリアを選んでください。`));
    }else h.push(P('比べられるエリアのデータが足りないため、エリアの比較はできません。'));
    secs.push({id:'R',t:'エリアの比較（厳しいエリア・条件のよいエリア）',html:h.join('')});
  }

  /* ===== G. データ情報 ===== */
  {
    const runs=S&&S.runs?S.runs.filter(r=>r.init).map(r=>`${r.n}：${fmtAt(r.init)}の計算`):[];
    secs.push({id:'G',t:'G. データ情報',html:ul([
      `予報の対象期間：${days[0].d.replace(/-/g,'/')}（今日のこれから）〜${days[nd-1].d.replace(/-/g,'/')}（${nd}日間）`,
      `取得した時刻：エリア ${fmtAt(A.at)}・天気図 ${S?fmtAt(S.at):'—'}${opt.src?`（${opt.src}）`:''}`,
      `予報モデル：気象庁・ECMWF・GFS・ICON（<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>、CC BY 4.0）。天気図と北海道全体の気圧配置・寒気は ECMWF（2.5度ごと・6時間ごと）`,
      runs.length?`各モデルの計算時刻：${runs.join('／')}`:'各モデルの計算時刻：確認できませんでした',
      `使った地点：${an.pts.map(p=>`${p.n}（${p.e}m）`).join('、')}。気温は各地点の標高に合わせて補正した値、稜線の風は上空の風をその標高に合わせた計算値`,
      '雨と雪：気温から推定（0℃以下は雪、2℃以上は雨、その間は混ざる）。雪の量は降水量1mm＝1.2〜1.7cm（寒いほど多い）の目安で、雪質で大きく変わります',
      S&&S.sst?`海面水温：${Object.keys(SEAS).map(k=>`${SEAS[k].n} ${S.sst[k]==null?'—':S.sst[k]+'℃'}`).join('、')}（Open-Meteo 海洋予報）`:'海面水温：取得できませんでした',
      '天気図の画像・天気概況：気象庁ホームページ。実況：気象庁アメダス。過去10年：ERA5 再解析（Open-Meteo）',
      '数値は4つのモデルの中央値。Nature WEATHER の一覧は「おまかせ」1本の値なので、同じ山・同じ日でも数字が違うことがあります',
      '文章は、取得した数値から決まった規則で作っています（AIは使っていません）'])});
  }

  /* ===== 要点 ===== */
  {
    const s0=days.map(d=>d.sd).filter(Boolean);
    if(s0.length){const cnt={};for(const s of s0)cnt[s.main]=(cnt[s.main]||0)+1;const m=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0];
      const dd=days.filter(d=>d.sd&&d.sd.main===m).map(d=>d.md);
      sum.push(`北海道付近は${dd.length===days.length?'期間を通して':dd.slice(0,3).join('・')+(dd.length>3?'など':'')+'に'}「${patName(s0.find(s=>s.main===m))}」の予想。`);}
    /* 期間の流れ：気圧配置が変わるところを、日付つきで1文に */
    const fl=[];for(const d of days){if(!d.sd)continue;const nm=patName(d.sd).replace(/（.*?）/,'');if(!fl.length||fl[fl.length-1].nm!==nm)fl.push({nm,md:d.md});}
    if(fl.length>1)sum.push(`期間の流れ：${fl.slice(0,5).map(x=>`${x.md}〜 ${x.nm}`).join(' → ')}。`);
    const s=tot(main,'sn'),w=mxD(main,'rwDay'),tm=mnD(main,'tmin');
    sum.push(`${main.n}（${main.e}m）：${s&&s.med>=1?`降雪の合計 ${fCm(s.med)}・`:''}稜線の風は日中の最大${w?fW(w.v)+`（${days[w.i].md}）`:'—'}・最低気温${tm?fT(tm.v)+(days[tm.i].partial?'（今日のこれから）':''):'—'}。`);
    /* 厳しい日＝目安が×の日。注意が必要な日＝△の日と、◎でも寒さ・視界などの影響が大きい日 */
    const hv=days.filter((d,i)=>lvs[i]===2).map(d=>d.md),cv=days.filter((d,i)=>lvs[i]===1||lvs[i]===0&&sev[i]>=3).map(d=>d.md),wh=area.all?main.n+'の':'';
    if(hv.length)sum.push(`${wh}山の上で厳しい条件が予想される日：${hv.join('・')}。`);
    if(cv.length)sum.push(`${hv.length?'':wh+'山の上で'}注意が必要な日：${cv.join('・')}。`);
    if(cmp)sum.push(`条件がよいエリア：${cmp.good.map(r=>'「'+r.p.ar+'」').join('、')}。厳しいエリア：${cmp.hard.map(r=>'「'+r.p.ar+'」').join('、')}。`);
    const ag=days.map(d=>agree(d.a)).filter(g=>g.lv!=null);
    if(ag.length){const hi=ag.filter(g=>g.lv===0).length,lo=ag.filter(g=>g.lv===2).length,mid=ag.length-hi-lo;
      const p=[hi?`${hi}日が高い`:'',mid?`${mid}日がふつう`:'',lo?`${lo}日が低い`:''].filter(Boolean);
      if(p.length)sum.push(`${area.all?main.n+'の':''}モデルの一致度：${p.join('、')}。`);}
  }
  /* テーマで、セクションの順番と量を変える */
  /* 北海道全域は、エリアの比較（R）を A のすぐあとに（登山リスクのテーマでは先頭に） */
  let ORDER={all:'ABCDEFG',syn:'ADBCFEG',snow:'BCDAEFG',risk:'ECBADFG'}[theme];
  if(area.all)ORDER=theme==='risk'?'R'+ORDER:ORDER.replace('A','AR');
  const sorted=ORDER.split('').map(id=>secs.find(x=>x.id===id)).filter(Boolean);
  return {ok:true,warn,sum,secs:sorted,area,days:days.map(d=>({d:d.d,md:d.md})),main:main.n,nd,period:per,theme:THEMES[theme]};
}
/* 0℃の高さ（地点の予想気温から見積もる。地点の高さの範囲の中だけ） */
function freezeLevel(pts,days){
  const out=[];
  for(const d of days){
    const pr=pts.map(p=>({e:p.e,a:p.days[d.i]})).filter(x=>x.a&&x.a.tmax&&x.a.pr);if(pr.length<2)continue;
    const wet=pr.some(x=>x.a.pr.med>=1);if(!wet)continue;
    const rainP=pr.filter(x=>x.a.rain&&x.a.rain.med>=1).map(x=>x.e),snowP=pr.filter(x=>x.a.sn&&x.a.sn.med>=1&&(!x.a.rain||x.a.rain.med<0.5)).map(x=>x.e);
    if(rainP.length&&snowP.length){out.push(`${d.md}は、${Math.max(...rainP)}m以下の地点で雨、${Math.min(...snowP)}m以上の地点で雪の予想で、雨と雪の境目が山の途中にあります。境目の近くでは、ぬれた雪や、みぞれで体が冷えやすくなります。`);}
    else if(rainP.length&&!snowP.length&&Math.max(...pr.map(x=>x.e))>=1000)out.push(`${d.md}は、標高${Math.max(...rainP)}mの地点でも雨の予想です。暖かい空気が入り、山の上でも雨になる見込みです。`);
  }
  return out;
}
function fmtAt(ms){if(!ms||!isFinite(ms))return '—';const t=new Date(ms+9*3600e3);return `${t.getUTCMonth()+1}/${t.getUTCDate()} ${t.getUTCHours()}:${String(t.getUTCMinutes()).padStart(2,'0')}`;}

/* ---------- 用語の説明（画面で、レポートの言葉を押すと小窓で出す） ----------
   w：文章の中で探す言い方（長いものから先に探す）、t：見出し、d：説明、n：このページでの扱い（あれば） */
const GLOSS=[
  {k:'winter',w:['西高東低の冬型','冬型の気圧配置','冬型'],t:'西高東低の冬型',d:'西（大陸）に高気圧、東（北海道の東の海上）に低気圧がある気圧配置。冬にいちばん多い形で、大陸から冷たい北西の季節風が吹き出し、日本海側の山は雪、太平洋側は晴れやすくなります。等圧線が南北に混み合うほど風が強く、雪も多くなりやすい形です。',n:'このページでは、大陸側が東の海上より8hPa以上高く、北海道付近で東ほど気圧が低く、上空1,500mの風が西〜北寄りのときに「冬型」とします。強さは北海道付近の等圧線の混み具合で、1.5hPa/100km未満＝弱い、1.5以上＝やや強い、2.5以上＝強い。'},
  {k:'geo',w:['地衡風'],t:'地衡風（ちこうふう）',d:'地面の摩擦がない上空で、等圧線に沿って吹く理論上の風。北半球では、低気圧を左手に見る向きに吹きます。等圧線の間隔がせまいほど強くなります。地上の風は摩擦で弱まり、少し低気圧の側へ向きを変えます。',n:'このページでは、北海道付近の気圧の傾きから計算しています（1hPa/100kmで約8m/s）。稜線の風は、地上より地衡風に近い強さになりがちです。'},
  {k:'grad',w:['等圧線の混み具合','気圧の傾き','hPa/100km'],t:'気圧の傾き（等圧線の混み具合）',d:'100kmの間で気圧がどれだけ変わるか。天気図では等圧線の間隔のせまさにあたり、大きいほど風が強くなります。',n:'北海道付近の目安：1未満＝風は弱め、1.5以上＝やや強い、2.5以上＝強い冬型や発達した低気圧なみ。'},
  {k:'isobar',w:['等圧線'],t:'等圧線',d:'天気図で、気圧が同じ所を結んだ線。ふつう4hPaごとに引き、20hPaごとに太くします。線が丸く閉じて中が低い所が低気圧、高い所が高気圧です。'},
  {k:'hpa',w:['hPa'],t:'hPa（ヘクトパスカル）',d:'気圧の単位。海面の平均はおよそ1013hPa。低気圧の中心は1000hPa前後より低く、発達すると980hPa以下になることもあります。'},
  {k:'trough',w:['気圧の谷'],t:'気圧の谷',d:'まわりより気圧が低く、谷のように細長くのびた所。空気が集まって上昇しやすく、雲ができて天気が崩れやすくなります。'},
  {k:'low',w:['低気圧'],t:'低気圧',d:'まわりより気圧が低い所。空気が集まって上昇するため雲ができ、雨や雪、強い風をもたらします。北半球では反時計回りに風が吹き込みます。',n:'このページの天気図の「低」は、格子の値で1016hPa以下、まわりより1hPa以上低い所です。'},
  {k:'high',w:['高気圧'],t:'高気圧',d:'まわりより気圧が高い所。空気が下りてくるため雲ができにくく、晴れて風が弱くなりやすい。冬の大陸の高気圧（シベリア高気圧）は、冷たい空気のかたまりです。'},
  {k:'deep',w:['発達しながら','気圧が下がる発達'],t:'低気圧の発達',d:'低気圧の中心の気圧が下がり、強くなること。等圧線が混み合って風が強まり、雨や雪の量も増えやすくなります。24時間で20hPa前後も下がる急な発達は「爆弾低気圧」と呼ばれることがあります。'},
  {k:'t850',w:['上空約1,500m（850hPa）','上空約1,500m','上空1,500m','850hPa'],t:'上空約1,500m（850hPa）の気温',d:'気圧が850hPaになる高さ（およそ1,500m）の気温。地面の影響を受けにくいので、流れ込む寒気・暖気の強さの目安に使います。',n:'目安：−6℃以下＝平地でも雪になりやすい、−12℃以下＝強い寒気（日本海側で大雪の目安とされる）、−18℃以下＝非常に強い寒気。'},
  {k:'t500',w:['上空約5,500m（500hPa）','上空約5,500m','500hPa'],t:'上空約5,500m（500hPa）の気温',d:'気圧が500hPaになる高さ（およそ5,500m）の気温。ここが冷たいと地上との温度差が大きくなり、大気の状態が不安定になります。',n:'目安：−30℃以下＝強い寒気、−36℃以下＝非常に強い寒気（大雪・雷の目安とされる）。'},
  {k:'cold',w:['寒気'],t:'寒気',d:'北から流れ込む冷たい空気のかたまり。上空の気温で強さを見ます。強い寒気が入ると、雪雲が発達しやすく、山の上は厳しい寒さになります。'},
  {k:'monsoon',w:['季節風'],t:'季節風',d:'季節によって向きが決まって吹く風。北海道の冬は、大陸から北西の季節風が吹き、日本海を渡る間に雪雲を作ります。'},
  {k:'streak',w:['筋状の雲','雪雲'],t:'雪雲・筋状の雲',d:'冬型のとき、冷たく乾いた空気が日本海を渡る間に、海から熱と水蒸気をもらってできる雲。衛星画像では海の上に筋のように並んで見えます。風に流されて陸に上がり、山にぶつかると雪を強めます。'},
  {k:'sst',w:['海面との温度差','海面水温'],t:'海面水温と上空の気温の差',d:'海面の水温と、上空約1,500mの気温の差。差が大きいほど、海から空気へ熱と水蒸気が多く渡り、雪雲が高く発達しやすくなります。',n:'一般に、差が約13℃以上で雪雲が発達しやすい目安とされます。ただし、雪を陸へ運ぶ風が弱いと、実際の雪は少ないこともあります。'},
  {k:'oro',w:['地形による強まり','持ち上げられて'],t:'地形による雪の強まり',d:'湿った空気が山の斜面にぶつかって持ち上げられると、冷えて雲が厚くなり、雪や雨が強まります。風上側の斜面ほど降りやすく、山を越えた風下側では弱まります。'},
  {k:'ww',w:['風上側','風上'],t:'風上（かざかみ）',d:'風が吹いてくる側。冬型のときの日本海側の山は、海からの雪雲を受ける風上にあたり、雪が多くなりやすい位置です。',n:'このページでは、上空1,500mの風向きと、地点が日本海側・太平洋側・オホーツク海側・内陸のどれかで決めた一般的な目安です。谷や尾根ごとの細かい違いは入っていません。'},
  {k:'lee',w:['風下側','風下'],t:'風下（かざしも）',d:'風が吹いていく側。山を越えた風下では雲が消えやすく晴れやすい一方、風が強いことがあります。雪は、風下側の斜面に運ばれて吹きだまりになりやすくなります。'},
  {k:'unst',w:['大気の状態が不安定','不安定'],t:'大気の状態が不安定',d:'上空が冷たく地上が比較的暖かいと、暖かい空気が上へ上へと昇りやすくなります。この状態を「不安定」といい、雲が高く発達して、強い雪・あられ・突風・雷が起きやすくなります。'},
  {k:'rad',w:['放射冷却'],t:'放射冷却',d:'晴れて風が弱い夜に、地面の熱が宇宙へ逃げて、地面近くが強く冷える現象。雲があると毛布のように熱が逃げにくくなります。'},
  {k:'inv',w:['逆転層'],t:'逆転層',d:'ふつうは高い所ほど気温が低いのに、ある高さの範囲で逆に上の方が暖かくなっている層。放射冷却の朝、冷えた空気が盆地や谷にたまってでき、ふもとが山の中腹より寒くなります。雲海ができることもあります。'},
  {k:'white',w:['ホワイトアウト'],t:'ホワイトアウト',d:'雪と雲・地吹雪で周り一面が白くなり、地面と空の境目や、斜面の起伏が見分けられなくなる状態。道迷いや、雪庇・崖からの転落の原因になります。'},
  {k:'slab',w:['吹きだまり'],t:'吹きだまり',d:'風で運ばれた雪が、風下側の斜面や尾根の陰にたまったもの。深いラッセルになるだけでなく、固まった雪の板（ウインドスラブ）は雪崩の原因になることがあります。'},
  {k:'feel',w:['体感温度'],t:'体感温度',d:'風があると、体の熱が奪われて実際の気温より寒く感じます。その寒さを気温に置きかえた値です。',n:'このページでは、山の高さの気温と稜線の風から計算した値（風冷指数）です。−20℃前後から凍傷に注意、−30℃前後以下では短時間で凍傷になるおそれがあります。'},
  {k:'ridge',w:['稜線の風'],t:'稜線の風',d:'尾根や山頂の高さで吹く風。地面の摩擦が小さいので、ふもとより強いのがふつうです。',n:'このページでは、上空（約750m・1,500m・3,000m）の風を、その山の標高に合わせて計算した目安です。地形で強まる風（尾根の鞍部や山頂の吹き抜け）は入っていません。'},
  {k:'gas',w:['ガス'],t:'ガス（山の霧）',d:'山が雲の中に入って、霧に包まれた状態。視界が悪くなり、道迷いや体のぬれ・冷えにつながります。',n:'このページでは、山の高さの湿度が95%以上で雲量が80%以上の時間（日中）を「ガス」としています。'},
  {k:'tl',w:['森林限界'],t:'森林限界',d:'これより高い所では高い木が育たなくなる境目。北海道では標高1,000〜1,500m前後と低めです。上は風を遮るものがなく、強風・視界不良の影響をまともに受けます。'},
  {k:'russell',w:['ラッセル'],t:'ラッセル',d:'深い雪をかき分け、踏み固めながら進むこと。新しい雪が多いほど体力と時間を使います。'},
  {k:'weak',w:['弱い層'],t:'積雪の中の弱い層（弱層）',d:'積もった雪の中にある、結びつきの弱い層。この上の雪が板のようにずれ落ちるのが「表層雪崩」です。気象のデータからは見えず、現地の積雪の観察や、雪崩の専門家の情報でしか判断できません。'},
  {k:'model',w:['予報モデル','4つのモデル'],t:'予報モデル',d:'大気の動きを物理の式で計算して、先の天気を予想するコンピューターのプログラム。国や機関ごとに作り方が違い、予想も少しずつ違います。',n:'このページは、気象庁・ECMWF・GFS・ICON の4つを Open-Meteo から取得して比べています。'},
  {k:'ecmwf',w:['ECMWF'],t:'ECMWF（ヨーロッパ中期予報センター）',d:'ヨーロッパの国々が共同で運営する予報機関のモデル。数日〜2週間先の予報の精度が高いことで知られています。',n:'このページの天気図と、北海道全体の気圧配置・寒気の解析は、このモデルの値です。'},
  {k:'gfs',w:['GFS'],t:'GFS',d:'アメリカ海洋大気庁（NOAA）の全球予報モデル。2週間以上先まで計算しています。'},
  {k:'icon',w:['ICON'],t:'ICON',d:'ドイツ気象局のモデル。このページで使う全球の予報は約7日先までです。'},
  {k:'jma',w:['気象庁 MSM','気象庁 GSM'],t:'気象庁のモデル（MSM・GSM）',d:'MSMは日本付近を細かく計算する約4日先までのモデル、GSMは地球全体を計算する約11日先までのモデル。Open-Meteo では、この2つをつないだ予報を使っています。'},
  {k:'med',w:['中央値'],t:'中央値',d:'数値を小さい順に並べたとき、真ん中にくる値。4つのモデルのうち1つだけが大きく外れていても、引きずられにくい代表値です（4つのときは真ん中の2つの平均）。'},
  {k:'agree',w:['一致度'],t:'モデルの一致度',d:'4つの予報モデルの予想が、どれだけそろっているか。そろっているほど予報の流れは安定していますが、「当たる確率」ではありません。全部がそろって外れることもあります。',n:'このページでは、降水量の差（3mm・10mm）、稜線の風の差（4m/s・8m/s）、上空1,500mの気温の差（2.5℃・5℃）で、高い・ふつう・低いを決めています。'},
  {k:'grid',w:['格子'],t:'格子（こうし）',d:'予報モデルは、地球を碁盤の目のように区切った点ごとに計算しています。その点（マス）のことです。',n:'このページの天気図は2.5度（約200〜280km）ごとの格子から描いているため、前線や小さな低気圧は表せません。'},
  {k:'era5',w:['再解析データ（ERA5）','再解析','ERA5'],t:'再解析データ（ERA5）',d:'過去の観測データを、今の予報モデルでまとめ直して作った「過去の天気の再現」。観測所のない山の上の過去の値も推定できます。',n:'このページの「過去10年の比較」に使っています。予報モデルとは作り方が違うので、比べるのは目安です。'},
  {k:'obs',w:['実況'],t:'実況',d:'実際に観測された、いまの値。このページの「予報」（これからの予想）とは別のものです。',n:'このページの実況はアメダス（ふもとの観測所）の値で、山の上の様子ではありません。'},
  {k:'amedas',w:['アメダス'],t:'アメダス',d:'気象庁の自動の観測所。全国約1,300か所で気温・風・雨などを測り、雪の多い地域では積雪も測っています。ほとんどがふもとや町にあります。'},
  {k:'snowq',w:['軽く乾いた雪','湿った重い雪','雪質'],t:'雪質',d:'降るときの気温でおおよそ変わります。寒いほど軽く乾いた雪（パウダー）、0℃に近いほど水分の多い重い雪になります。風が強いと雪が砕かれて締まります。',n:'このページの目安：降るときの気温が−8℃以下＝軽く乾いた雪、−3℃以下＝ふつう、それより高い＝湿った重い雪。'},
  {k:'freeze',w:['雨と雪の境目'],t:'雨と雪の境目',d:'気温が0℃前後になる高さ。これより下では雨やみぞれ、上では雪になります。境目の近くは、ぬれた雪で体が冷えやすく、雪も重くなります。',n:'このページでは、気温0℃以下を雪、2℃以上を雨、その間を混ざるとして推定しています。'},
  {k:'drift',w:['流氷'],t:'流氷',d:'冬にオホーツク海を南へ流れてくる海の氷。海面を覆うと、海からの熱と水蒸気が届きにくくなり、海からの雪雲が弱まります。北海道の沿岸には、例年1月下旬〜2月ごろに来ます。'},
];

/* 用語の小さな図解（SVG）。色は画面の色の変数を使い、明るい・暗い画面のどちらでも見えるようにする */
const FIG=(()=>{
  const ink='fill:var(--ink)',sub='fill:var(--ink2)',blu='var(--pri)',red='var(--bad)',gry='var(--ink2)';
  const T=(x,y,s,st,sz,anc)=>`<text x="${x}" y="${y}" font-size="${sz||11}" text-anchor="${anc||'middle'}" style="${st||ink}">${s}</text>`;
  const D=`<defs>${[['A','var(--ink)'],['B',blu],['R',red]].map(([k,c])=>`<marker id="gf${k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0L10,5L0,10z" style="fill:${c}"/></marker>`).join('')}</defs>`;
  /* 線。m があれば終わりに矢じり（マーカーは画面によって出ないことがあるので、三角形を自分で描く） */
  const L=(d,c,w,m,da)=>{w=w||1.5;let head='';
    if(m){const n=d.match(/-?\d+(\.\d+)?/g).map(Number),x1=n[n.length-2],y1=n[n.length-1],x0=n[n.length-4],y0=n[n.length-3],a=Math.atan2(y1-y0,x1-x0),s=3+w*1.6;
      const p=(r,k)=>`${(x1+Math.cos(a+r)*k).toFixed(1)},${(y1+Math.sin(a+r)*k).toFixed(1)}`;
      head=`<path d="M${x1},${y1}L${p(Math.PI*0.85,s)}L${p(-Math.PI*0.85,s)}z" style="fill:${m==='B'?blu:m==='R'?red:'var(--ink)'}"/>`;}
    return `<path d="${d}" fill="none" style="stroke:${c||gry}" stroke-width="${w}"${da?` stroke-dasharray="${da}"`:''} stroke-linecap="round"/>${head}`;};
  const S=b=>`<svg viewBox="0 0 240 120" class="gfig" role="img" aria-hidden="true">${D}${b}</svg>`;
  const cloud=(x,y,s)=>`<path d="M${x-12*s} ${y}a${7*s} ${7*s} 0 0 1 ${6*s}-${8*s}a${8*s} ${8*s} 0 0 1 ${15*s} ${1*s}a${6*s} ${6*s} 0 0 1 ${3*s} ${7*s}z" style="fill:var(--axis)"/>`;
  const flakes=(x,y,n)=>Array.from({length:n},(_,i)=>`<circle cx="${x+i*7}" cy="${y+(i%2)*5}" r="1.8" style="fill:${blu}"/>`).join('');
  const mtn=(x,y,w,h)=>`<path d="M${x} ${y}L${x+w/2} ${y-h}L${x+w} ${y}z" style="fill:var(--line);stroke:${gry}" stroke-width="1"/>`;
  return {
    winter:S(`${[78,100,122,144,166].map(x=>L(`M${x} 8Q${x-10} 60 ${x+4} 112`)).join('')}${T(32,58,'高','fill:'+blu,22)}${T(32,76,'大陸',sub,10)}${T(212,58,'低','fill:'+red,22)}${T(212,76,'東の海上',sub,10)}
      <ellipse cx="132" cy="58" rx="13" ry="9" style="fill:var(--sel);stroke:${gry}" stroke-width="1"/>${T(132,62,'北海道',sub,8)}${L('M92 22L118 46',blu,2.4,'B')}${T(96,16,'北西の季節風','fill:'+blu,10)}${flakes(100,86,3)}${T(62,108,'日本海側：雪',sub,10)}${T(186,108,'太平洋側：晴れ',sub,10)}`),
    geo:S(`${L('M10 28H230')}${L('M10 60H230')}${L('M10 92H230')}${T(222,22,'1000hPa（低い）',sub,10,'end')}${T(222,110,'1008hPa（高い）',sub,10,'end')}
      ${L('M70 60L70 30',red,2.2,'R')}${T(74,40,'気圧の差の力',`fill:${red}`,10,'start')}${L('M70 60L70 88',blu,2.2,'B')}${T(74,84,'地球の自転の力',`fill:${blu}`,10,'start')}${L('M140 60L205 60','var(--ink)',3,'A')}${T(172,52,'地衡風',ink,12)}${T(172,76,'等圧線に沿って吹く',sub,9)}`),
    grad:S(`${[20,30,40,50,60,70].map(y=>L(`M10 ${y+20}H110`)).join('')}${L('M25 64L95 64','var(--ink)',3.2,'A')}${T(60,112,'間隔がせまい＝強い風',ink,10)}
      ${[30,60,90].map(y=>L(`M130 ${y+6}H230`)).join('')}${L('M160 64L200 64','var(--ink)',1.6,'A')}${T(180,112,'間隔が広い＝弱い風',ink,10)}`),
    isobar:S(`${[[28,16],[48,30],[70,44],[92,56]].map(([a,b])=>`<ellipse cx="120" cy="60" rx="${a*1.15}" ry="${b}" fill="none" style="stroke:${gry}" stroke-width="1.5"/>`).join('')}${T(120,66,'低','fill:'+red,18)}${T(181,58,'1000',sub,8)}${T(204,66,'1004',sub,8)}${T(226,72,'1008',sub,8)}${T(200,112,'4hPaごとの線',sub,10)}`),
    trough:S(`${[30,55,80].map(y=>L(`M10 ${y}Q120 ${y+60} 230 ${y}`)).join('')}${L('M120 20V110',red,1.6,null,'5 4')}${T(170,112,'気圧の谷',`fill:${red}`,11)}${cloud(120,40,1.2)}${T(46,20,'高め',sub,10)}${T(196,20,'高め',sub,10)}`),
    low:S(`${[20,36,52].map(r=>`<circle cx="70" cy="60" r="${r}" fill="none" style="stroke:${gry}" stroke-width="1.3"/>`).join('')}${T(70,66,'低','fill:'+red,18)}
      ${L('M70 4Q30 14 30 44','var(--ink)',2,'A')}${L('M126 60Q118 22 92 16','var(--ink)',2,'A')}${L('M70 116Q110 106 112 78','var(--ink)',2,'A')}${L('M14 60Q22 98 48 104','var(--ink)',2,'A')}
      ${T(185,40,'反時計回りに吹き込む',ink,10)}${T(185,60,'→ 空気が上昇',sub,10)}${T(185,80,'→ 雲・雨・雪',sub,10)}`),
    high:S(`${[20,36,52].map(r=>`<circle cx="70" cy="60" r="${r}" fill="none" style="stroke:${gry}" stroke-width="1.3"/>`).join('')}${T(70,66,'高','fill:'+blu,18)}
      ${L('M70 24Q100 26 108 46','var(--ink)',2,'A')}${L('M106 60Q104 92 84 98','var(--ink)',2,'A')}${L('M70 96Q40 94 32 74','var(--ink)',2,'A')}${L('M34 60Q36 28 56 22','var(--ink)',2,'A')}
      ${T(185,40,'時計回りに吹き出す',ink,10)}${T(185,60,'→ 空気が下降',sub,10)}${T(185,80,'→ 晴れ・風が弱い',sub,10)}`),
    t850:S(`${L('M10 108H150','var(--ink)',2)}${mtn(40,108,70,44)}${T(75,102,'旭岳 2,291m',sub,8)}${L('M10 80H150',blu,1.4,null,'5 3')}${T(154,83,'850hPa 約1,500m',`fill:${blu}`,10,'start')}${L('M10 22H150',red,1.4,null,'5 3')}${T(154,25,'500hPa 約5,500m',`fill:${red}`,10,'start')}${T(154,46,'地上の影響が',sub,9,'start')}${T(154,58,'小さい高さで',sub,9,'start')}${T(154,70,'寒気の強さを見る',sub,9,'start')}`),
    t500:null,
    streak:S(`<rect x="0" y="70" width="150" height="50" style="fill:var(--sel)"/>${T(60,112,'日本海',sub,10)}${mtn(160,110,60,46)}${mtn(195,110,45,30)}
      ${L('M8 18L40 18',blu,2.2,'B')}${T(26,12,'冷たい風',`fill:${blu}`,9)}${[0,1,2,3].map(i=>[0,1,2].map(j=>cloud(60+i*24+j*6,30+j*14,0.55)).join('')).join('')}${flakes(160,58,4)}${T(196,24,'山で雪',ink,10)}`),
    sst:S(`<rect x="0" y="86" width="240" height="34" style="fill:var(--sel)"/>${T(120,112,'海面 約7℃（暖かい）',sub,10)}${[40,90,140,190].map(x=>L(`M${x} 84L${x} 60`,red,1.8,'R')).join('')}${T(65,74,'熱と水蒸気',`fill:${red}`,9)}
      ${L('M10 22L90 22',blu,2.4,'B')}${T(50,14,'上空 −15℃（冷たい）',`fill:${blu}`,10)}${cloud(160,30,1.1)}${cloud(200,24,1.3)}${T(180,56,'差が大きいほど雪雲が育つ',ink,9)}`),
    oro:S(`<path d="M20 110L120 30L220 110z" style="fill:var(--line);stroke:${gry}" stroke-width="1"/>${L('M6 100Q50 92 92 52','var(--ink)',2.2,'A')}${cloud(78,34,1.3)}${flakes(64,56,3)}${L('M140 46Q180 70 228 76',gry,1.8,'A')}
      ${T(4,14,'風上：空気が持ち上げられ',ink,9,'start')}${T(4,26,'雲ができて雪',ink,9,'start')}${T(196,30,'風下：雲が消え',sub,9)}${T(196,42,'晴れやすい',sub,9)}`),
    unst:S(`${L('M10 108H230','var(--ink)',2)}${T(120,118,'地上は比較的暖かい',sub,9)}<path d="M90 100Q80 70 98 56Q96 26 124 22Q150 18 156 44Q176 58 160 100z" style="fill:var(--axis)"/>${L('M122 100L122 36','var(--ink)',1.8,'A')}
      <path d="M128 70l-8 14h7l-5 12 12-16h-7l5-10z" style="fill:#f2a600"/>${T(200,24,'上空が冷たい',`fill:${blu}`,10)}${T(46,40,'雲が背高く',ink,10)}${T(46,54,'発達',ink,10)}`),
    rad:S(`${L('M10 100H230','var(--ink)',2)}<circle cx="200" cy="22" r="10" style="fill:#f2c14e"/>${[50,100,150].map(x=>L(`M${x} 96Q${x-6} 70 ${x} 46`,red,1.8,'R')).join('')}${T(100,36,'晴れた夜は地面の熱が宇宙へ逃げる',ink,9)}<rect x="10" y="86" width="220" height="12" style="fill:${blu};opacity:.25"/>${T(120,114,'地面近くが強く冷える',`fill:${blu}`,10)}`),
    inv:S(`<path d="M0 110L60 40L110 96H140L190 36L240 110z" style="fill:var(--line);stroke:${gry}" stroke-width="1"/><path d="M84 110L104 88H148L166 110z" style="fill:${blu};opacity:.35"/>${T(126,104,'−15℃',`fill:${blu}`,10)}${T(126,80,'冷えた空気がたまる',`fill:${blu}`,9)}${T(52,30,'中腹 −8℃',ink,10)}${T(168,14,'上の方が暖かい＝逆転層',ink,10)}`),
    slab:S(`<path d="M10 110L120 40L230 110z" style="fill:var(--line);stroke:${gry}" stroke-width="1"/>${L('M10 40L70 40','var(--ink)',2.2,'A')}${L('M30 56L80 56','var(--ink)',2.2,'A')}${T(40,28,'風',ink,11)}${flakes(80,44,4)}
      <path d="M118 42Q150 50 162 72L150 80Q136 60 118 48z" style="fill:${blu};opacity:.6"/>${T(206,40,'風下側に',`fill:${blu}`,10)}${T(206,52,'雪がたまる',`fill:${blu}`,10)}`),
    tl:S(`<path d="M10 112L120 14L230 112z" style="fill:var(--line);stroke:${gry}" stroke-width="1"/>${[[40,104],[60,100],[180,104],[160,98],[80,96],[140,94],[100,104]].map(([x,y])=>`<path d="M${x} ${y}l6-14l6 14z" style="fill:var(--good)"/>`).join('')}${L('M40 76H200',red,1.4,null,'5 3')}${T(214,72,'森林限界',`fill:${red}`,10)}${T(120,44,'風を遮るものがない',ink,9)}`),
    freeze:S(`<path d="M10 112L120 18L230 112z" style="fill:var(--line);stroke:${gry}" stroke-width="1"/>${L('M10 70H230',red,1.4,null,'5 3')}${T(206,64,'0℃の高さ',`fill:${red}`,10)}${flakes(100,40,4)}${T(56,40,'上：雪',`fill:${blu}`,10)}${[70,90,150,170].map(x=>`<path d="M${x} 86l-2 7" style="stroke:${blu}" stroke-width="2"/>`).join('')}${T(56,100,'下：雨・みぞれ',ink,10)}`),
    grid:S(`${Array.from({length:6},(_,i)=>Array.from({length:10},(_,j)=>`<circle cx="${20+j*22}" cy="${14+i*19}" r="2" style="fill:${gry}"/>`).join('')).join('')}<path d="M70 110Q80 70 120 60Q150 40 170 50Q190 30 200 12" fill="none" style="stroke:${blu}" stroke-width="2"/>${T(120,30,'点（格子）ごとに計算',ink,10)}${T(70,96,'点の間の細かい所は表せない',sub,9)}`),
  };
})();
FIG.t500=FIG.t850;FIG.ww=FIG.oro;FIG.lee=FIG.oro;FIG.model=FIG.grid;FIG.monsoon=FIG.winter;FIG.cold=FIG.t850;
for(const g of GLOSS)if(FIG[g.k])g.fig=FIG[g.k];

const API={setApi:a=>{OM=a;},reqPts,reqArea,CLAT,CLON,snowRate,GLOSS,MODELS,AREAS,AREA_BY,PERIODS,THEMES,SEAS,fetchSyn,fetchWide,fetchArea,fetchObs,fetchClim,synSteps,stepText,analyzeArea,report,fmtAt,nowJST,mdw,dir16};
if(typeof module!=='undefined'&&module.exports)module.exports=API;
root.NatureFcst=API;
})(typeof window!=='undefined'?window:globalThis);
