(()=>{'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>(v==null||v===''||!isFinite(v))?null:+v;
/* 手で入れた数字を読む。全角は半角に直し、3けた区切りのカンマだけ外す。それでも数字だけでなければ null（「43度」「141.3abc」は受け付けない） */
const readNum=v=>{let t=String(v==null?'':v).normalize('NFKC').trim().replace(/−/g,'-');
  if(/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t))t=t.replace(/,/g,'');
  return /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(t)?+t:null;};
const r0=v=>v==null?'—':String(Math.round(v)+0);
const r1=v=>v==null?'—':String(Math.round(v*10)/10+0);
const fmtE=v=>v==null?'—':Math.round(v).toLocaleString('ja-JP');
const WD='日月火水木金土';
const snowRate=window.NatureUtil.snowRate;   /* 雪の水1mm→積もる深さcm（store.js） */
const dlabel=d=>{const [y,m,dd]=d.split('-').map(Number);const wi=new Date(y,m-1,dd).getDay();return {md:`${m}/${dd}`,w:WD[wi],wi};};
const sumN=(a,k)=>{let t=0,c=0;for(const h of a){if(h[k]!=null){t+=h[k];c++;}}return c?t:null;};
const maxN=(a,k)=>{let m=null;for(const h of a){if(h[k]!=null&&(m==null||h[k]>m))m=h[k];}return m;};
const minN=(a,k)=>{let m=null;for(const h of a){if(h[k]!=null&&(m==null||h[k]<m))m=h[k];}return m;};
const arr=x=>Array.isArray(x)?x:[x];

const ACT={
  mtn:{label:'登山',win:[5,15]},
  camp:{label:'キャンプ',win:[12,32]},
  kayak:{label:'カヤック',win:[6,16]},
  town:{label:'街',win:[9,18]},
};
const WATER={sea:'海',lake:'湖',river:'川'};
const WAVE={warn:0.5,bad:1.0};  /* 海の波：0.5m以上で△、1.0m以上で× */
const pad2=n=>String(n).padStart(2,'0');
const todayStr=()=>{const t=new Date();return `${t.getFullYear()}-${pad2(t.getMonth()+1)}-${pad2(t.getDate())}`;};
const isWinter=d=>{const m=+String(d||todayStr()).slice(5,7);return m>=11||m<=4;};
const actLabel=(s,d)=>s.act==='mtn'?(isWinter(d)?'雪山（登山・BC）':'登山'):s.act==='kayak'?`カヤック（${WATER[s.water]||'海'}）`:ACT[s.act].label;
const thrOf=s=>s.act==='mtn'?{v:10,k:'稜線'}:(s.act==='camp'||s.act==='town')?{v:10,k:'瞬間'}:s.water==='river'?{v:7,k:'平均'}:{v:4,k:'平均'};
function riverURL(u){try{const x=new URL(String(u||'').trim());if(!/^(www\.)?river\.go\.jp$/.test(x.hostname)||!/^https?:$/.test(x.protocol))return null;return 'https://www.river.go.jp'+x.pathname+x.search;}catch(e){return null;}}
const riverMapURL=(lat,lon)=>lat!=null&&lon!=null&&isFinite(lat)&&isFinite(lon)?`https://www.river.go.jp/kawabou/mb?zm=13&clat=${(+lat).toFixed(4)}&clon=${(+lon).toFixed(4)}`:'https://www.river.go.jp/index';
const MODELS=[
  {id:'best_match',label:'おまかせ（おすすめ）'},
  {id:'jma_seamless',label:'気象庁',sh:'気象庁',sub:'日本'},
  {id:'ecmwf_ifs025',label:'ECMWF（ヨーロッパ）',sh:'ECMWF',sub:'ヨーロッパ'},
  {id:'gfs_seamless',label:'GFS（アメリカ）',sh:'GFS',sub:'アメリカ'},
  {id:'icon_seamless',label:'ICON（ドイツ）',sh:'ICON',sub:'ドイツ'},
];
/* 標準で入っている山（北海道） */
const {PRESETS,PRESET_TH,PL,PLV,BASEV,Q}=window.NatureSet,Api=window.NatureApi;   /* 標準の場所と、予報の頼み方は js/fset.js、通信と保存は js/api.js */
/* 追加画面の地図に出す北海道の主な場所。[種類,名前,緯度,経度,標高,登山口] 種類 m=山 s=海 l=湖 r=川 c=キャンプ場 */
const AKIND={m:{label:'山',act:'mtn'},s:{label:'海',act:'kayak',water:'sea'},l:{label:'湖',act:'kayak',water:'lake'},r:{label:'川',act:'kayak',water:'river'},c:{label:'キャンプ',act:'camp'}};
const AICON={
  m:'<path d="M2.5 15.5L8 5l3 5 2-3 4.5 8.5z" style="fill:#fff;stroke-width:1.2"/>',
  s:'<path d="M2.5 8q2.5-3 5 0t5 0 5 0M2.5 13.5q2.5-3 5 0t5 0 5 0"/>',
  l:'<path d="M10 3.5C7.2 7.4 5.2 9.8 5.2 12.3a4.8 4.8 0 0 0 9.6 0C14.8 9.8 12.8 7.4 10 3.5z" style="fill:#fff;stroke-width:1"/>',
  r:'<path d="M7 2.5c5 3.5-3 6.5 1 9.5 2.5 2 3 3.5 2 5.5M12.5 2.5c4 3.5-2.5 6 .5 9 2.2 2.2 2.7 3.8 1.8 6"/>',
  c:'<path d="M2.5 16L10 4l7.5 12zM10 10.5L7 16M10 10.5l3 5.5"/>',
};
const aicon=k=>`<span class="ai k${k}"><svg viewBox="0 0 20 20" aria-hidden="true">${AICON[k]}</svg></span>`;
const AREAS=[
  ['m','利尻山',45.1804,141.2414,1721],['m','礼文岳',45.3725,141.0158,490],['m','天塩岳',43.9642,142.8878,1558],
  ['m','羅臼岳',44.0757,145.1222,1661],['m','斜里岳',43.7657,144.7178,1547],['m','雌阿寒岳',43.3865,144.0091,1499],
  ['m','黒岳',43.6975,142.9203,1984],['m','旭岳',43.6635,142.8541,2291,'d3'],['m','ニペソツ山',43.4559,143.0322,2013],
  ['m','トムラウシ山',43.5271,142.8486,2141],['m','十勝岳',43.4178,142.6863,2077,'d4'],['m','富良野岳',43.3937,142.6349,1912],
  ['m','芦別岳',43.2357,142.2835,1726],['m','夕張岳',43.0997,142.251,1668],['m','幌尻岳',42.7194,142.6829,2052],
  ['m','アポイ岳',42.1079,143.0257,810],['m','暑寒別岳',43.7159,141.5229,1492,'d6'],['m','積丹岳',43.2706,140.4804,1255],
  ['m','余市岳',43.0327,141.0198,1488,'d2'],['m','手稲山',43.0767,141.1926,1023,'d8'],['m','藻岩山',43.0222,141.3221,531,'d7'],
  ['m','空沼岳',42.865,141.2538,1251],['m','恵庭岳',42.7932,141.2855,1320],['m','漁岳',42.8211,141.2355,1318],
  ['m','樽前山',42.6905,141.3768,1041],['m','白老岳',42.6835,141.183,968],['m','羊蹄山',42.8267,140.8114,1898,'d1'],
  ['m','ニセコアンヌプリ',42.875,140.6589,1308,'d10'],['m','狩場山',42.6133,139.9406,1520],['m','北海道駒ヶ岳',42.0634,140.6771,1131],
  ['m','大千軒岳',41.5792,140.1609,1072],
  ['s','知床ウトロ',44.0763,144.9915,0],['s','雄冬岬',43.7185,141.328,0],['s','小樽祝津',43.2421,141.0109,0],
  ['s','美国',43.2995,140.604,0],['s','積丹岬',43.3722,140.4622,0],['s','神威岬',43.3338,140.3463,0],
  ['s','雷電岬',42.9226,140.3915,0],['s','室蘭 地球岬',42.3013,141.0022,0],
  ['l','朱鞠内湖',44.2891,142.1606,282],['l','サロマ湖',44.0996,143.8238,0],['l','屈斜路湖（和琴半島）',43.5838,144.3132,121],
  ['l','阿寒湖',43.4346,144.1005,420],['l','然別湖',43.2738,143.1041,810],['l','糠平湖',43.3724,143.2001,541],
  ['l','かなやま湖',43.1479,142.4881,335],['l','支笏湖温泉',42.7793,141.385,248],['l','洞爺湖温泉',42.5636,140.8178,84],
  ['l','大沼',41.981,140.67,130],
  ['r','天塩川（美深）',44.481,142.3431,75],['r','空知川（南富良野）',43.1667,142.5667,349],['r','鵡川（占冠）',42.9799,142.3984,333],
  ['r','尻別川（ニセコ）',42.8089,140.687,108],['r','釧路川（塘路）',43.1483,144.506,40],['r','十勝川（帯広・音更）',42.9343,143.2223,34],
  ['c','朱鞠内湖畔キャンプ場',44.3064,142.1808,300],['c','星に手のとどく丘キャンプ場',43.386,142.5338,437],
  ['c','美笛キャンプ場',42.7315,141.264,250],['c','モラップキャンプ場',42.7444,141.4087,250],['c','仲洞爺キャンプ場',42.6118,140.9177,87],
].map(a=>({k:a[0],name:a[1],lat:a[2],lon:a[3],elev:a[4],th:a[5]?PRESET_TH[a[5]]:null}));
/* 一覧の種類：登山＝山、水辺＝カヤック・キャンプ、街 */
const GRPS={mtn:'登山',water:'水辺',town:'街'};
const grpOf=s=>s.act==='mtn'?'mtn':s.act==='town'?'town':'water';
const isDefault=s=>/^d\d+$/.test(s.id);
const LV=['行きやすい','注意','厳しい'],SYM=['◎','△','×'];
/* 風向き：風が吹いてくる方角。矢印は風が吹いていく向き */
const D16=['北','北北東','北東','東北東','東','東南東','南東','南南東','南','南南西','南西','西南西','西','西北西','北西','北北西'];
const D8=['北','北東','東','南東','南','南西','西','北西'];
const dir16=d=>d==null?'':D16[Math.round(((d%360)+360)%360/22.5)%16];
const dir8=d=>d==null?'':D8[Math.round(((d%360)+360)%360/45)%8];
const arw=d=>d==null?'':`<span class="wa" style="transform:rotate(${Math.round(d)}deg)" aria-hidden="true">↓</span>`;
/* 時間帯の代表的な風向き（風速で重みをつけた平均） */
function domDir(a,kv,kd){let x=0,y=0;for(const h of a){const v=h[kv],d=h[kd];if(v==null||d==null)continue;const r=d*Math.PI/180;x+=v*Math.sin(r);y+=v*Math.cos(r);}
  if(!x&&!y)return null;return (Math.atan2(x,y)*180/Math.PI+360)%360;}
const RAMP=['#dde9ee','#b6d1de','#86b2ca','#5590b1','#2b688d','#154460'];
const KEY='owb.spots.v1',KSEL='owb.sel.v1';

/* ---------- 保存 ---------- */
const inRange=s=>isFinite(s.lat)&&isFinite(s.lon)&&s.lat>=-90&&s.lat<=90&&s.lon>=-180&&s.lon<=180&&isFinite(s.elev)&&s.elev>=-50&&s.elev<=9000;
/* 古いデータの読み替え：スキー→登山、カヤックには水の種類を付ける */
const isKey=(o,k)=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k);
function normSpot(x){
  if(!x||typeof x!=='object')return null;
  if(x.act==='ski')x.act='mtn';
  if(typeof x.name!=='string'||!isKey(ACT,x.act)||!inRange(x))return null;
  if(x.act==='kayak'){if(!isKey(WATER,x.water))x.water=x.elev<=5?'sea':'lake';const r=x.water==='river'?riverURL(x.river):null;if(r)x.river=r;else delete x.river;}
  else{delete x.water;delete x.river;}
  delete x.season;  /* 夏・冬の設定は使わなくなった */
  /* 登山口：{n,lat,lon,elev}。0は「消した」の印 */
  if(x.act==='mtn'&&x.th&&typeof x.th==='object'&&inRange(x.th))x.th={n:String(x.th.n||'登山口').slice(0,40),lat:+x.th.lat,lon:+x.th.lon,elev:+x.th.elev};
  else if(!(x.act==='mtn'&&x.th===0))delete x.th;
  return x;
}
/* 登山口：登録がなければ、標準の山は代表的な登山口を使う（山の位置が変わっていないときだけ） */
function thOf(s){
  if(!s||s.act!=='mtn'||s.th===0)return null;
  if(s.th)return s.th;
  const p=PRESETS.find(p=>p.id===s.id),t=PRESET_TH[s.id];
  return p&&t&&Math.abs(p.lat-s.lat)<0.01&&Math.abs(p.lon-s.lon)<0.01?t:null;
}
const KDEF='owb.def.v2';
let needSave=false;
function loadSpots(){
  let list=null,merged=[];
  try{const s=JSON.parse(localStorage.getItem(KEY));if(Array.isArray(s))list=s.map(normSpot).filter(Boolean);}catch(e){}
  /* KDEF には、すでに追加したことのある標準の山のidを記録（'1' は最初の9山を追加済みという古い記録） */
  try{const v=localStorage.getItem(KDEF)||'';merged=v==='1'?['d1','d2','d3','d4','d5','d6','d7','d8','d9']:v.split(',').filter(Boolean);}catch(e){}
  /* まだ保存がない人・前のサンプルだけの人 → 標準の山。自分の場所がある人 → まだ追加していない標準の山を一度だけ追加（消した山は戻さない） */
  if(!list||(list.length&&list.every(s=>/^p\d$/.test(s.id))))return PRESETS.map(p=>({...p}));
  for(const p of PRESETS){if(merged.includes(p.id))continue;if(!list.some(s=>s.name===p.name))list.push({...p});needSave=true;}
  return list;
}
/* 地図で選んだ地点（一覧には入れずに詳しい予報を見る） */
let tmpSpot=null;
const isTmp=id=>!!tmpSpot&&id===tmpSpot.id;
const spotById=id=>isTmp(id)?tmpSpot:spots.find(x=>x.id===id);
function save(){try{localStorage.setItem(KEY,JSON.stringify(spots));localStorage.setItem(KDEF,PRESETS.map(p=>p.id).join(','));if(!isTmp(sel)){if(sel)localStorage.setItem(KSEL,sel);else localStorage.removeItem(KSEL);}}catch(e){}}
let spots=loadSpots();
/* 種類の切り替え（登山・水辺・街・全て）。選んだものを覚えておく */
const KVIEW='owb.view.v1';
let view=(()=>{let v=null;try{v=localStorage.getItem(KVIEW);}catch(e){}return GRPS[v]?v:'all';})();
const visible=()=>spots.filter(s=>view==='all'||grpOf(s)===view);
let sel=(()=>{let v=null;try{v=localStorage.getItem(KSEL);}catch(e){}const vs=visible();return vs.some(s=>s.id===v)?v:(vs[0]?vs[0].id:null);})();
if(needSave)save();
/* 並び順：mine＝自分の順番、good0〜good6＝その日の条件がいい順、
   snowP／snowN／rainP／rainN＝いまから24時間前まで／24時間先までの降雪量・降雨量が多い順（prep の nowSum を使う） */
const AMT_SORT={snowP:{t:'これまで24時間の降雪量が多い順',k:'ps'},snowN:{t:'これから24時間の降雪量が多い順',k:'ns'},rainP:{t:'これまで24時間の降雨量が多い順',k:'pr'},rainN:{t:'これから24時間の降雨量が多い順',k:'nr'}};
const KSORT='owb.sort.v1';
let sortMode=(()=>{let v=null;try{v=localStorage.getItem(KSORT);}catch(e){}return v==='mine'||!v?'mine':(AMT_SORT[v]?v:'good0');})();
let reorder=false;
/* 表示中のスポットに選択を合わせる */
function fixSel(){if(isTmp(sel))return false;const vs=visible();if(!vs.some(s=>s.id===sel)){sel=vs[0]?vs[0].id:null;return true;}return false;}
const newId=()=>'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);

/* ---------- 通信 ---------- */
async function getJSON(url,ms){
  const ac=new AbortController();const t=setTimeout(()=>ac.abort(),ms||25000);
  try{const r=await fetch(url,{signal:ac.signal});const j=await r.json().catch(()=>null);if(!r.ok){throw new Error((j&&j.reason)||('HTTP '+r.status));}return j;}
  catch(x){
    /* ブラウザの英語のエラーは、日本語の理由に置きかえる */
    if(ac.signal.aborted||x.name==='TypeError'){throw new Error(ac.signal.aborted?'応答がなく、時間切れになりました':'通信できませんでした');}
    throw x;
  }finally{clearTimeout(t);}
}
/* 予報（Open-Meteo）は、すべて NatureApi（js/api.js）で取る。ここの getJSON は気象庁・国土地理院用 */
async function fetchMarine(list,fd,force){const ks=list.filter(s=>s.act==='kayak'&&s.water==='sea');const m=new Map();if(!ks.length)return m;
  try{const r=await Api.get({...Q.sea(ks,fd),force});m.stale=r.stale;
    ks.forEach((s,i)=>{const h=r.list[i]&&r.list[i].hourly;if(h&&h.wave_height&&h.wave_height.some(v=>v!=null))m.set(s.id,h);});}catch(e){}
  return m;}

/* ---------- 計算 ---------- */
const interp=window.NatureRidge.at;   /* 稜線の風（js/ridge.js。SKI RESORT と同じ計算） */
function chill(t,v){if(v==null)return t;const V=v*3.6;if(t>10||V<4.8)return t;const q=V**0.16;return 13.12+0.6215*t-11.37*q+0.3965*t*q;}
function hoursOf(h,m,s,wv){
  const g=k=>h[m?k+'_'+m:k]||[];
  const T=g('temperature_2m'),P=g('precipitation'),W=g('wind_speed_10m'),WD=g('wind_direction_10m'),G=g('wind_gusts_10m'),C=g('weather_code'),PP=g('precipitation_probability'),FL=g('freezing_level_height');
  /* 雲量・湿度は週間一覧の星空指数だけで使う（一覧の取得にだけ入れている） */
  const CC=g('cloud_cover'),RH=g('relative_humidity_2m');
  const L=s.act==='mtn'?PL.map(p=>[g(`geopotential_height_${p}hPa`),g(`wind_speed_${p}hPa`),g(`wind_direction_${p}hPa`)]):[];
  const wm=wv&&wv.time?new Map(wv.time.map((t,i)=>[t,num(wv.wave_height[i])])):null;
  /* 積雪深（m→cm）。選んだモデルに無いときは「おまかせ」の値を使い、sdAlt で区別する */
  let SD=g('snow_depth'),sdAlt=false;
  if(m&&m!=='best_match'&&!SD.some(v=>v!=null)){SD=h.snow_depth_best_match||[];sdAlt=true;}
  return (h.time||[]).map((ts,i)=>{
    const temp=num(T[i]),pr=num(P[i]),wind=num(W[i]),wdir=num(WD[i]),sd=num(SD[i]);
    const sf=temp==null?0:temp<=0?1:temp>=2?0:(2-temp)/2;
    let ridge=null,rdir=null;
    if(L.length){const pts=L.map(([z,w,dd])=>[num(z[i]),num(w[i]),num(dd[i])]).filter(q=>q[0]!=null&&q[1]!=null).sort((a,b)=>a[0]-b[0]);ridge=interp(pts,s.elev,wind);
      rdir=pts.length?window.NatureRidge.dir(pts,s.elev,wdir):wdir;}
    return {ts,d:ts.slice(0,10),hr:+ts.slice(11,13),temp,pr,rain:pr==null?null:pr*(1-sf),snowW:pr==null?null:pr*sf,snowCm:pr==null?null:temp==null?0:pr*sf*snowRate(temp),
      wind,wdir,gust:num(G[i]),ridge,rdir,code:num(C[i]),pp:num(PP[i]),fl:num(FL[i]),feel:temp==null?null:chill(temp,s.act==='mtn'?ridge:wind),
      depth:sd==null?null:sd*100,depthAlt:sdAlt,wave:wm?(wm.get(ts)??null):null,cloud:num(CC[i]),rh:num(RH[i])};
  });
}
/* s：スポット、w：判定する時間帯、x：{winter 雪山の季節か, av 雪崩の気象要因, rain48 前2日の雨mm} */
function judge(s,w,x){
  if(!w.length||w.every(h=>h.temp==null&&h.pr==null))return {lv:null,why:[]};
  /* l：重さ（1=△ 2=×）、t：くわしい理由、c：理由の種類、k：週間一覧に出す短い言葉 */
  let lv=0;const why=[];const up=(l,t,c,k)=>{if(l>lv)lv=l;why.push({l,t,c,k});};
  const act=s.act,pr=sumN(w,'pr')||0,rain=sumN(w,'rain')||0,snw=sumN(w,'snowCm')||0;
  if(w.some(h=>h.code!=null&&h.code>=95))up(2,'雷のおそれ','thunder','雷');
  /* 風の言葉：×、または15m/s以上なら「強風」（雪山は20m/sまで△のため） */
  /* 週間一覧の札は1行に収めるため短く：△＝「風」、×（または15m/s以上）＝「強風」 */
  const wind=(l,t,v)=>up(l,t,'wind',l>1||Math.round(v)>=15?'強風':'風');
  /* 雪のほうが多い日は「雪」と出す */
  const snowy=pr-rain>rain,wetW=snowy?'雪':'雨';
  const wet=(l,t)=>up(l,t,snowy?'snow':'rain',l>1?'大'+wetW:wetW);
  if(act==='mtn'){
    /* 稜線の風：無雪期は15m/s以上で×。雪山は20m/sまで△、21m/s以上で× */
    const rw=maxN(w,'ridge');if(rw!=null){const bad=x.winter?Math.round(rw)>20:rw>=15;if(bad)wind(2,`稜線の風 ${r0(rw)}m/s`,rw);else if(rw>=10)wind(1,`稜線の風 ${r0(rw)}m/s`,rw);}
    /* 登山は気温・体感温度では判定しない（表示だけ） */
    if(x.winter){
      if(pr>=10)up(2,`降水 ${r0(pr)}mm（荒天）`,'rain',pr-rain>rain?'大雪':'大雨');
      else if(rain>=1)wet(1,`雨 ${r1(rain)}mm（ぬれ・雪崩に注意）`);
      else if(pr>=1)up(1,`雪 ${Math.max(1,Math.round(snw))}cm（視界に注意）`,'snow','雪');
      /* 雪崩：「雪」の表示と同じ気象要因を使う。やや多いで△、多いで× */
      if(x.av&&x.av.lv>=2){const k=x.av.f.slice(0,2).map(z=>z.k).join('・');up(x.av.lv>=3?2:1,`雪崩の気象要因が${AV_LV[x.av.lv]}${k?`（${k}）`:''}`,'aval','雪崩要因');}
    }else{
      if(pr>=10)wet(2,`降水 ${r0(pr)}mm`);else if(pr>=1)wet(1,`降水 ${r1(pr)}mm`);
    }
  }else if(act==='camp'||act==='town'){
    const g=maxN(w,'gust')??maxN(w,'wind');
    const wt=v=>snowy?`雪（水にして${v}mm）`:`雨 ${v}mm`;
    if(pr>=10)wet(2,wt(r0(pr)));else if(pr>=1)wet(1,wt(r1(pr)));
    if(g!=null){if(g>=15)wind(2,`強風 ${r0(g)}m/s`,g);else if(g>=10)wind(1,`風 ${r0(g)}m/s`,g);}
    if(act==='camp'){const tm=minN(w,'temp');if(tm!=null&&tm<=0)up(1,`最低 ${r0(tm)}℃`,'cold','氷点下');}
  }else if(act==='kayak'&&s.water==='river'){
    const ws=maxN(w,'wind');
    if(ws!=null){if(ws>=10)wind(2,`風 ${r0(ws)}m/s`,ws);else if(ws>=7)wind(1,`風 ${r0(ws)}m/s`,ws);}
    if(pr>=30)up(2,`雨 ${r0(pr)}mm（増水）`,'flood','増水');else if(pr>=10)up(1,`雨 ${r0(pr)}mm（増水に注意）`,'flood','増水');
    if(x.rain48!=null){if(x.rain48>=80)up(2,`前の2日の雨 ${r0(x.rain48)}mm（増水のおそれ）`,'flood','増水');else if(x.rain48>=30)up(1,`前の2日の雨 ${r0(x.rain48)}mm（増水に注意）`,'flood','増水');}
  }else if(act==='kayak'){
    const ws=maxN(w,'wind'),g=maxN(w,'gust'),wv=maxN(w,'wave');
    if(ws!=null){if(ws>=7)wind(2,`風 ${r0(ws)}m/s`,ws);else if(ws>=4)wind(1,`風 ${r0(ws)}m/s`,ws);}
    if(g!=null){if(g>=12)up(2,`瞬間 ${r0(g)}m/s`,'wind','突風');else if(g>=8)up(1,`瞬間 ${r0(g)}m/s`,'wind','突風');}
    if(wv!=null){const wr=Math.round(wv*10)/10;if(wr>=WAVE.bad)up(2,`波 ${r1(wv)}m`,'wave','高波');else if(wr>=WAVE.warn)up(1,`波 ${r1(wv)}m`,'wave','波');}
    if(pr>=1)wet(1,snowy?`雪（水にして${r1(pr)}mm）`:`雨 ${r1(pr)}mm`);
  }
  why.sort((a,b)=>b.l-a.l);
  return {lv,why};
}
const WX={sun:{k:'sun',t:'晴れ'},partly:{k:'partly',t:'晴れ時々曇り'},cloud:{k:'cloud',t:'曇り'},fog:{k:'fog',t:'霧'},rain:{k:'rain',t:'雨'},snow:{k:'snow',t:'雪'},thunder:{k:'thunder',t:'雷雨'}};
function dayWx(a){
  if(!a.length||a.every(h=>h.code==null&&h.pr==null))return {k:'cloud',t:'—'};
  if(a.some(h=>h.code!=null&&h.code>=95))return WX.thunder;
  const ra=sumN(a,'rain')||0,sn=sumN(a,'snowW')||0,p=ra+sn;
  if(p>=1)return sn>ra?WX.snow:WX.rain;
  if(p>=0.2)return sn>ra?{k:'snow',t:'小雪'}:{k:'rain',t:'小雨'};
  const c=x=>a.filter(h=>x(h.code)).length;
  if(c(v=>v===45||v===48)>=4)return WX.fog;
  const s=c(v=>v!=null&&v<=1),pc=c(v=>v===2),cl=c(v=>v!=null&&v>=3);
  return s>=pc&&s>=cl?WX.sun:pc>=cl?WX.partly:WX.cloud;
}
function hourWx(h){const c=h.code;if(c==null)return '';if(c>=95)return '雷雨';const p=(h.rain||0)+(h.snowW||0);
  if(p>=0.1)return h.snowW>h.rain?'雪':'雨';if(c===45||c===48)return '霧';if(c<=1)return '晴れ';if(c===2)return '晴れ時々曇り';return '曇り';}
function daysOf(all,start,s,nd){
  const A=ACT[s.act],out=[];
  for(let k=0;k<(nd||7);k++){
    const i0=start+k*24;if(i0>=all.length)break;const d=all[i0].d;
    const day=all.slice(i0,i0+24),dt=all.slice(i0+6,i0+18),win=all.slice(i0+A.win[0],i0+A.win[1]+1);
    const winter=s.act==='mtn'&&isWinter(d);
    /* 雪崩の気象要因（冬の山だけ）・新雪（朝9時までの24・48時間）。川の増水：その日の6時までの48時間の雨 */
    const av=avOf(all,i0,s,d),pw=i0-38>=0?powOf(all.slice(i0-14,i0+10),all.slice(i0-38,i0+10),s):null;
    const rain48=s.act==='kayak'&&s.water==='river'&&i0-42>=0?sumN(all.slice(i0-42,i0+6),'pr'):null;
    const j=judge(s,win,{winter,av,rain48});
    out.push({d,...dlabel(d),winter,wx:dayWx(dt),tmax:maxN(day,'temp'),tmin:minN(day,'temp'),rain:sumN(day,'rain'),snow:sumN(day,'snowCm'),pr:sumN(day,'pr'),
      wind:maxN(day,'wind'),gust:maxN(day,'gust'),ridge:maxN(win,'ridge'),gwind:maxN(win,'wind'),rdir:domDir(win,'ridge','rdir'),wdir:domDir(win,'wind','wdir'),pp:maxN(day,'pp'),fl:minN(dt,'fl'),feel:minN(win,'feel'),wave:maxN(win,'wave'),av,pw,rain48,j});
  }
  return out;
}
function prep(j,s,m,wv,nd){
  const off=j.utc_offset_seconds||0,nowL=new Date(Date.now()+off*1000).toISOString(),today=nowL.slice(0,10);
  const all=hoursOf(j.hourly||{},m,s,wv);
  const i0=all.findIndex(h=>h.d===today),start=i0<0?0:i0;
  const days=daysOf(all,start,s,nd);
  const H=all.slice(start,start+days.length*24);
  const dl=j.daily||{},pick=p=>dl[p]||dl[Object.keys(dl).find(k=>k.startsWith(p))]||[];
  const sr=pick('sunrise'),ss=pick('sunset'),fh=t=>t?(+t.slice(11,13))+(+t.slice(14,16))/60:null,sun={};
  (dl.time||[]).forEach((d,k)=>{sun[d]=[fh(sr[k])??6,fh(ss[k])??17];});
  /* 星空指数（雲量のデータがあるときだけ）：その日の夜（日の入り1.5時間後〜翌朝の日の出1.5時間前） */
  if(all.some(h=>h.cloud!=null))days.forEach((d,k)=>{const sn=sun[d.d]||[6,17],nx=days[k+1]&&sun[days[k+1].d]||sn;
    const a=start+k*24+Math.ceil(sn[1]+1.5),b=start+k*24+24+Math.floor(nx[0]-1.5);d.star=starOf(all.slice(a,b+1),d.d);});
  /* いま（この時刻）を基準にした降雪・降雨の合計。並び順「これまで24時間／これから24時間」に使う */
  const ni=all.findIndex(h=>h.ts.slice(0,13)===nowL.slice(0,13));
  const nowSum=ni<0?null:{ps:sumN(all.slice(Math.max(0,ni-23),ni+1),'snowCm'),ns:sumN(all.slice(ni+1,ni+25),'snowCm'),pr:sumN(all.slice(Math.max(0,ni-23),ni+1),'rain'),nr:sumN(all.slice(ni+1,ni+25),'rain')};
  return {H,days,sun,nowSum,nowI:i0<0?null:(+nowL.slice(11,13))+(+nowL.slice(14,16))/60};
}

/* ---------- 星空指数 ----------
   0〜100。夜の時間の「晴れている割合（100−雲量）」を、いちばん晴れる3時間（6割）と夜全体の平均（4割）で見る。
   降水がある時間は0。月が明るいほど最大4割下げ、湿度が高い（もや・かすみ）と少し下げる。月の出・入りは考えない目安 */
const SYN=29.530588853;
/* その日の夜中（翌日0時・日本時間）の月齢と、明るさ（0＝新月〜1＝満月） */
function moonOf(d){const [y,m,dd]=d.split('-').map(Number),jd=(Date.UTC(y,m-1,dd+1)-9*3600e3)/864e5+2440587.5;
  const age=((jd-2451550.1)%SYN+SYN)%SYN;return {age,f:(1-Math.cos(2*Math.PI*age/SYN))/2};}
const STAR_LV=['よく見える','まあまあ','見えにくい'];
function starOf(hs,d){
  const c=hs.map(h=>h.cloud==null?null:(h.pr||0)>=0.1?0:100-h.cloud),ok=c.filter(v=>v!=null);
  if(ok.length<3)return null;
  let best=-1,bi=0;for(let i=0;i+2<c.length;i++){const w=c.slice(i,i+3);if(w.some(v=>v==null))continue;const v=(w[0]+w[1]+w[2])/3;if(v>best){best=v;bi=i;}}
  if(best<0)return null;
  const avg=ok.reduce((x,y)=>x+y,0)/ok.length,mo=moonOf(d);
  const rhs=hs.map(h=>h.rh).filter(v=>v!=null),rh=rhs.length?rhs.reduce((x,y)=>x+y,0)/rhs.length:0;
  const v=Math.max(0,Math.min(100,Math.round((best*0.6+avg*0.4)*(1-0.4*mo.f)-(rh>=95?15:rh>=85?8:0))));
  return {v,lv:v>=70?0:v>=40?1:2,cl:Math.round(100-best),from:hs[bi].hr,age:mo.age,f:mo.f};
}
/* ---------- 新雪（パウダー） ----------
   パウダーを滑る前提なので「多いほど良い」。朝9時までの24時間の新雪に、その前の24時間の分を半分足した量（cm）で比べる。
   ◎＝15cm以上、△＝5cm以上。雨がまじったときだけ1段下げる（重く湿った雪になるため）。気温・風は参考に表示するだけ */
const POW_LV=['いい雪','まあまあ','少ない'];
function powOf(w24,w48,s){
  if(w24.length<24||w24.every(h=>h.pr==null))return null;
  const n24=sumN(w24,'snowCm')||0,n48=sumN(w48,'snowCm')||0,rain=sumN(w24,'rain')||0;
  /* 雪が降っていた時間の平均気温（降った量で重み）。降っていなければ夜〜朝の平均 */
  const sh=w24.filter(h=>(h.snowCm||0)>=0.1&&h.temp!=null),tw=sh.reduce((x,h)=>x+h.snowCm,0);
  const tq=sh.length?sh.reduce((x,h)=>x+h.temp*h.snowCm,0)/tw:(()=>{const t=w24.filter(h=>h.temp!=null);return t.length?t.reduce((x,h)=>x+h.temp,0)/t.length:null;})();
  const wind=maxN(w24,s.act==='mtn'?'ridge':'wind');
  const v=Math.round(n24+Math.max(0,n48-n24)/2);
  let lv=v>=15?0:v>=5?1:2;if(rain>=1)lv=Math.min(2,lv+1);
  const q=tq==null?null:tq<=-8?'軽い':tq<=-3?'ふつう':'重い';
  return {v,lv,n24,n48,tq,q,wind,rain};
}
/* ---------- 雪崩の気象要因 ----------
   予報の気象から「雪崩につながる要因がどれくらい重なっているか」を数えたもの。雪崩の危険度ではない。
   日本雪崩ネットワーク（JAN）の雪崩危険度と混同しないように、名前・段階の数・色・マークはJANと別にしている。
   要因ごとに点数を足す：大雪（24時間の新雪）、72時間の積もり方、風による吹きだまり、強い降り方、雨、気温の急な上昇 */
const AV_LV=['なし','少ない','やや多い','多い'],AV_SHORT=['なし','少','中','多'],
  /* 4段階の意味（早見の「雪崩要因」を押すと出る短い説明） */
  AV_DESC=['予報の気象には要因が見当たらない（0点）。安全という意味ではありません。',
    '要因が少しある（1〜2点）。',
    '要因が重なっている（3〜4点）。天気の判定は△。',
    '要因がいくつも重なっている（5点以上）。天気の判定は×。'];
function avOf(all,i,s,d){
  if(s.act!=='mtn'||!isWinter(d))return null;
  const sl=(a,b)=>all.slice(Math.max(0,i+a),Math.max(0,i+b));
  const w24=sl(-14,10),w48=sl(-38,10),w72=sl(-62,10);if(w24.length<24||w24.every(h=>h.pr==null))return null;
  const n24=sumN(w24,'snowCm')||0,n48=sumN(w48,'snowCm')||0,n72=sumN(w72,'snowCm')||0;
  const wind=maxN(w48,'ridge')??maxN(w48,'wind'),rate=maxN(w24,'snowCm')||0;
  const rain=sumN(sl(-14,16),'rain')||0,tmax=maxN(sl(9,16),'temp'),tprev=maxN(sl(-15,-8),'temp');
  const f=[];const add=(p,k,t)=>f.push({p,k,t});
  if(n24>=30)add(3,'大雪',`24時間で${r0(n24)}cm の大雪`);else if(n24>=20)add(2,'大雪',`24時間で${r0(n24)}cm の降雪`);else if(n24>=10)add(1,'降雪',`24時間で${r0(n24)}cm の降雪`);
  if(n72>=50)add(2,'積雪増',`72時間で${r0(n72)}cm`);else if(n48>=30)add(1,'積雪増',`48時間で${r0(n48)}cm`);
  if(wind!=null&&n48>=5){if(wind>=15&&n48>=10)add(2,'吹溜',`強い風（${r0(wind)}m/s）で雪が運ばれ吹きだまり`);else if(wind>=10)add(1,'吹溜',`風（${r0(wind)}m/s）で雪が運ばれる`);}
  if(rate>=3)add(1,'強雪',`1時間に${r0(rate)}cm の強い降り方`);
  if(rain>=10)add(2,'雨',`雨 ${r0(rain)}mm（雪が重く崩れやすい）`);else if(rain>=1)add(1,'雨',`雨 ${r1(rain)}mm`);
  if(tmax!=null){if(tmax>=5)add(2,'昇温',`日中 ${r0(tmax)}℃ まで上がる（湿った雪崩）`);else if(tmax>=0&&tprev!=null&&tmax-tprev>=6)add(1,'昇温',`前日より ${r0(tmax-tprev)}℃ 高い急な昇温`);}
  const p=f.reduce((x,y)=>x+y.p,0);
  const lv=p>=5?3:p>=3?2:p>=1?1:0;
  f.sort((a,b)=>b.p-a.p);
  return {lv,v:p,f,n24,n72,wind,rain,tmax};
}
/* 雪崩の気象要因のマーク：3本の棒の、色のついた本数で段階を表す */
function avIcon(lv,cls){
  const bar=[[7,19,7],[13.5,13,13],[20,7,19]].map(([x,y,h],k)=>`<rect x="${x}" y="${y}" width="5" height="${h}" rx="1.5" fill="${k<lv?'#6a4fc4':'#d3cfe4'}"/>`).join('');
  return `<svg class="${cls||'avi'}" viewBox="0 0 32 32" aria-hidden="true"><rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#fff" stroke="#6a4fc4" stroke-width="1.6"/>${bar}</svg>`;
}
/* ---------- 一覧 ---------- */
let ovData=new Map(),ovState='loading',ovSeq=0,loadedAt=0,checkedAt=0,ovRes=null;   /* loadedAt＝いま出している予報の時刻、checkedAt＝最後に見直した時刻 */
/* 週間一覧の表示：期間（7日／14日）と、中身（天気／星空）。選んだものを覚えておく */
const KSPAN='owb.span.v1',KMODE='owb.mode.v1';
let span=(()=>{try{return localStorage.getItem(KSPAN)==='14'?14:7;}catch(e){return 7;}})();
/* 天気以外の表示：k＝日ごとのデータの名前、sort＝並び順の言葉、q＝早見の言葉（◎・△のとき）、none＝どこも△以上でないとき */
const OVM={star:{k:'star',sort:'星空がいい順',q:['星がよく見える','まあまあ見える'],none:'見えやすい場所はありません',night:true},
  pow:{k:'pw',sort:'いい雪の順',q:['いい雪','まあまあ'],none:'いい雪の場所はありません'}};
/* 「雪崩」だけの表示は「雪」（新雪と雪崩を1つのマスに）にまとめた。前に雪崩を選んでいた人も「雪」になる */
let ovMode=(()=>{try{const v=localStorage.getItem(KMODE);return v==='av'?'pow':OVM[v]?v:'wx';}catch(e){return 'wx';}})();
let ovSpan=0;/* いま持っている予報の日数 */
const modeVal=x=>x&&OVM[ovMode]?x[OVM[ovMode].k]:null;
const lvOf=x=>!x?null:OVM[ovMode]?(modeVal(x)?modeVal(x).lv:null):x.j.lv;
const badge=lv=>lv==null?'':`<span class="bd b${lv}" title="${LV[lv]}">${SYM[lv]}</span>`;
const actShort=s=>s.act==='mtn'?(isWinter()?'雪山':'登山'):s.act==='kayak'?`カヤック${WATER[s.water]||'海'}`:ACT[s.act].label;
/* モデル間の一致度：4つのモデルの予報の差（最大−最小）で 0=高い 1=ふつう 2=低い。
   当たる確率ではない。4モデルのどれかにデータの欠けがある日は、一致度を出さず、幅だけを見せる */
const AGL=['高い','ふつう','低い'],RELS=['高','中','低'];
const SPREAD={pr:[3,10],wind:[3,6]};
const gradeOf=(sp,[a,b])=>sp<a?0:sp<b?1:2;
function rangeOf(vals,total){const v=vals.filter(x=>x!=null);return v.length?{lo:Math.min(...v),hi:Math.max(...v),n:v.length,full:v.length===total}:{lo:null,hi:null,n:0,full:false};}
/* 1つのモデルの、日ごとの値。必要な時間がそろっていない日は null（欠測） */
function modelDays(j,s,m){
  const P=prep(j,s,m,null),A=ACT[s.act],wk=s.act==='mtn'?'ridge':'wind',out=new Map();
  P.days.forEach((d,k)=>{
    const day=P.H.slice(k*24,k*24+24),win=P.H.slice(k*24+A.win[0],k*24+A.win[1]+1);
    const all=(a,key,miss)=>a.length&&a.filter(h=>h[key]==null).length<=(miss||0);
    const okP=all(day,'pr',1),okW=all(win,wk,1),okT=all(day,'temp',1);
    out.set(d.d,{pr:okP?d.pr:null,snow:okP?d.snow:null,wind:okW?(s.act==='mtn'?d.ridge:d.gwind):null,tmax:okT?d.tmax:null,tmin:okT?d.tmin:null});
  });
  return out;
}
function relOf(j,s){
  const ms=MODELS.slice(1),per=ms.map(m=>modelDays(j,s,m.id)),n=ms.length;
  const out=new Map(),dates=prep(j,s,ms[0].id,null).days.map(d=>d.d);
  dates.forEach((d,i)=>{
    const get=k=>per.map(m=>{const x=m.get(d);return x?num(x[k]):null;});
    const pr=rangeOf(get('pr'),n),wind=rangeOf(get('wind'),n),snow=rangeOf(get('snow'),n),tmax=rangeOf(get('tmax'),n);
    if(!pr.n&&!wind.n)return;
    const miss=ms.filter((m,k)=>{const x=per[k].get(d);return !x||x.pr==null||x.wind==null;}).map(m=>m.sh);
    const p=pr.full?gradeOf(pr.hi-pr.lo,SPREAD.pr):null,w=wind.full?gradeOf(wind.hi-wind.lo,SPREAD.wind):null;
    const lv=p==null||w==null?null:Math.max(p,w);
    let why;
    if(lv==null)why=`${miss.join('・')}のデータが欠けているため、一致度は出しません`;
    else if(!lv)why='4つのモデルの差は小さめです';
    else why=[w===lv?'風':'',p===lv?'雨・雪の量':''].filter(Boolean).join('と')+(lv===2?'は、モデル間の差が大きいです':'は、モデル間で少し差があります');
    out.set(d,{lv,p,w,pr,wind,snow,tmax,miss,why,far:i>=5,mtn:s.act==='mtn'});
  });
  return out;
}
const rng=(r,f,u)=>{if(!r||r.lo==null)return '—';const a=f(r.lo),b=f(r.hi);return (a===b?a:`${a}〜${b}`)+u;};
const f0=v=>v<0.5&&v>-0.5?'0':r0(v),f1p=v=>v<0.05?'0':v<10?r1(v):r0(v);
/* 「風 8〜14m/s」「降水 0〜12mm」などの文字 */
function relRanges(x){
  const a=[{k:'w',t:`${x.mtn?'稜線の風':'風'} ${rng(x.wind,r0,'m/s')}`,g:x.w},{k:'p',t:`降水 ${rng(x.pr,f1p,'mm')}`,g:x.p}];
  if(x.snow.hi>=0.5)a.push({k:'s',t:`雪 ${rng(x.snow,f0,'cm')}`,g:null});
  a.push({k:'t',t:`最高気温 ${rng(x.tmax,r0,'℃')}`,g:null});
  return a;
}
const relText=x=>x?(x.lv==null?x.why:`モデル間の一致度 ${AGL[x.lv]}`)+'（'+relRanges(x).slice(0,2).map(r=>r.t).join('、')+'）':'';
let relData=new Map();
/* 週間一覧用：4つの予報をまとめて取得（一覧の表示を待たせないよう、あとから足す） */
async function loadRel(list,my,stale){
  try{
    const r=await Api.getBy(window.NatureSet.groups(list),Q.rel);
    if(my!==ovSeq||(r.stale&&!stale))return;const m=new Map();
    for(const s of list)if(r.map.has(s.id))m.set(s.id,relOf(r.map.get(s.id),s));
    relData=m;renderOverview();
  }catch(e){/* 信頼度が取れないときは表示しないだけ */}
}
/* 週間一覧の1マス。理由は重い順に2つまで（同じ種類は1つ） */
function shortWhy(why){const seen=new Set();return why.filter(w=>{if(w.l<1||seen.has(w.c))return false;seen.add(w.c);return true;});}
/* 札が1行に入らない長さか（スマホのマスは約74px。1文字12px＋すき間＋「+数」）。入らない場所の行だけ、札を2行にする */
function longWhy(x){const a=shortWhy(x.j.why);return a.length>1&&(a[0].k.length+a[1].k.length)*12+4+(a.length>2?13:0)>72;}
function cellHtml(s,x,attrs,rel){
  const why=(x.j.why.map(w=>w.t).join('、')||'')+(rel?`。${relText(rel)}`:''),rs=shortWhy(x.j.why);
  const rv=rel&&rel.lv!=null?`<span class="rv" aria-hidden="true"><i class="rd${rel.lv}"></i><span class="rvt">${RELS[rel.lv]}</span></span>`:'<span class="rv"></span>';
  /* 理由は2段まで。3つ以上あるときは2段目に「+数」を付ける */
  const rsn=`<span class="rsn">${rs.slice(0,2).map((w,i)=>`<span class="r${w.l}">${w.k}${i===1&&rs.length>2?`<small>+${rs.length-2}</small>`:''}</span>`).join('')}</span>`;
  return `<button type="button" class="cell lv${x.j.lv??'n'}" ${attrs} data-d="${x.d}" title="${esc(x.wx.t+'：'+why)}" aria-label="${esc(`${s.name} ${x.md}(${x.w}) ${x.wx.t} ${x.j.lv==null?'':LV[x.j.lv]}：${why}`)}"><span class="top-row"><svg class="wi" aria-hidden="true"><use href="#i-${x.wx.k}"/></svg>${badge(x.j.lv)}${rv}</span>${rsn}${cellNums(s,x)}</button>`;
}
/* 新雪・雪崩の1マス：雪のマーク・新雪の判定・要因のマーク → 24時間の新雪 → 48時間の新雪 → 要因の多さ → 主な要因（なければ雪の質） */
function powCell(s,x,attrs){
  const t=x.pw,a=x.av;
  if(!t)return `<button type="button" class="cell" ${attrs} data-d="${x.d}" aria-label="${esc(`${s.name} ${x.md}(${x.w}) 雪：データなし`)}"><span class="top-row"><svg class="wi" aria-hidden="true"><use href="#i-snow"/></svg></span><span class="rsn"></span><span class="vl vp z">データなし</span></button>`;
  const cm=v=>v<0.5?'0':r0(Math.max(1,v)),wet=t.rain>=1;
  const qt=wet?'雨まじり':t.q?`${t.q} ${r0(t.tq)}°`:'—';
  const avTxt=a?`雪崩の気象要因：${AV_LV[a.lv]}${a.f.length?'（'+a.f.map(z=>z.t).join('、')+'）':''}`:'雪崩の気象要因は対象外';
  const lab=`${s.name} ${x.md}(${x.w}) 朝9時までの降雪 24時間${cm(t.n24)}cm・48時間${cm(t.n48)}cm・${qt}・風${t.wind==null?'—':r0(t.wind)}m/s（${POW_LV[t.lv]}）・${avTxt}`;
  /* 4段目：要因の多さ。5段目：主な要因（2つまで）。要因がない・対象外のときは雪の質 */
  const r4=a?`<span class="vl avl">要因<span class="avn av${a.lv}">${AV_SHORT[a.lv]}</span></span>`:'<span class="vl vp z">要因 —</span>';
  const r5=a&&a.f.length?`<span class="vl avf">${a.f.slice(0,2).map(z=>z.k).join('・')}</span>`:`<span class="vl${wet?' mb':''}">${wet?'<b>雨まじり</b>':t.q?`<b>${t.q}</b>${r0(t.tq)}°`:'—'}</span>`;
  return `<button type="button" class="cell sc lv${t.lv}" ${attrs} data-d="${x.d}" title="${esc(lab)}" aria-label="${esc(lab)}"><span class="top-row"><svg class="wi" aria-hidden="true"><use href="#i-${t.n24>=0.5?'snow':'cloud'}"/></svg>${badge(t.lv)}${a?avIcon(a.lv,'avi sm'):''}</span><span class="sx">降雪<b>${cm(t.n24)}</b><i>cm</i></span><span class="vl">48h<b>${cm(t.n48)}</b><i>cm</i></span>${r4}${r5}</button>`;
}
/* 星空表示の1マス：夜の空のマーク・判定 → 指数 → 雲量 → 月齢 → いちばん晴れる時刻 */
function starCell(s,x,attrs){
  const t=x.star;
  if(!t)return `<button type="button" class="cell" ${attrs} data-d="${x.d}" aria-label="${esc(`${s.name} ${x.md}(${x.w}) 星空指数：データなし`)}"><span class="top-row"><svg class="wi" aria-hidden="true"><use href="#i-cloud"/></svg></span><span class="rsn"></span><span class="vl vp z">データなし</span></button>`;
  const sy=t.cl<=30?'star':t.cl<=70?'nightc':'cloud';
  const lab=`${s.name} ${x.md}(${x.w}) の夜 星空指数${t.v}（${STAR_LV[t.lv]}）・雲${t.cl}%・月齢${Math.round(t.age)}・${t.from}時ごろから`;
  return `<button type="button" class="cell sc lv${t.lv}" ${attrs} data-d="${x.d}" title="${esc(lab)}" aria-label="${esc(lab)}"><span class="top-row"><svg class="wi" aria-hidden="true"><use href="#i-${sy}"/></svg>${badge(t.lv)}</span><span class="sx sx${t.lv}">指数<b>${t.v}</b></span><span class="vl">雲<b>${t.cl}</b><i>%</i></span><span class="vl${t.f>=0.6?' mb':''}">月齢<b>${Math.round(t.age)}</b></span><span class="vl">${t.from}<i>時〜</i></span></button>`;
}
/* マスの数字は、どのマスも同じ段：気温 → 風 → 雨・雪 →（海だけ）波 */
function cellNums(s,d){
  const mt=s.act==='mtn',sea=s.act==='kayak'&&s.water==='sea';
  const w=mt?d.ridge:d.wind,wd=mt?d.rdir:d.wdir,strong=w!=null&&Math.round(w)>=(mt||s.water==='river'?thrOf(s).v:s.act==='kayak'?4:10);
  const sn=d.snow||0,ra=d.rain||0;
  let p,pc='z';
  if(d.pr==null)p='—';
  else if(sn>=0.5&&sn/0.7>=ra){p=`雪<b>${r0(Math.max(1,sn))}</b><i>cm</i>${ra>=1?'<i>+雨</i>':''}`;pc='s';}
  else if(ra>=0.5){p=`雨<b>${ra<10?r1(ra):r0(ra)}</b><i>mm</i>${sn>=1?'<i>+雪</i>':''}`;pc='r';}
  else p='降水<b>0</b>';
  return `<span class="vl vt">${r0(d.tmax)}<i>/</i>${r0(d.tmin)}°</span><span class="vl vw${strong?' hi':''}">${w==null?'—':`${arw(wd)}<b>${r0(w)}</b><i>m/s</i>`}</span><span class="vl vp ${pc}">${p}</span>${sea?`<span class="vl vx">${d.wave==null?'波<b>—</b>':`波<b>${r1(d.wave)}</b><i>m</i>`}</span>`:''}`;
}
/* ---------- 曜日・祝日の見分け ---------- */
const holCache=new Map();
function holidays(y){
  if(holCache.has(y))return holCache.get(y);
  const set=new Set(),add=(m,d)=>set.add(`${y}-${pad2(m)}-${pad2(d)}`);
  const mon=(m,n)=>{const w=new Date(y,m-1,1).getDay();add(m,1+((8-w)%7)+(n-1)*7);};
  add(1,1);mon(1,2);add(2,11);add(2,23);add(3,Math.floor(20.8431+0.242194*(y-1980)-Math.floor((y-1980)/4)));
  add(4,29);add(5,3);add(5,4);add(5,5);mon(7,3);add(8,11);mon(9,3);add(9,Math.floor(23.2488+0.242194*(y-1980)-Math.floor((y-1980)/4)));mon(10,2);add(11,3);add(11,23);
  const iso=t=>`${t.getFullYear()}-${pad2(t.getMonth()+1)}-${pad2(t.getDate())}`,day=(s,k)=>{const [a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c+k);};
  /* 振替休日：日曜の祝日は、次の平日が休み。祝日にはさまれた日も休み */
  for(const h of [...set].sort())if(day(h,0).getDay()===0){let k=1;while(set.has(iso(day(h,k))))k++;set.add(iso(day(h,k)));}
  for(const h of [...set])if(set.has(iso(day(h,2)))&&!set.has(iso(day(h,1)))&&day(h,1).getDay()!==0)set.add(iso(day(h,1)));
  holCache.set(y,set);return set;
}
function dayInfo(d){
  const L=dlabel(d),hol=holidays(+d.slice(0,4)).has(d),t=new Date(),tm=new Date(t.getFullYear(),t.getMonth(),t.getDate()+1);
  const today=d===todayStr(),tomo=d===`${tm.getFullYear()}-${pad2(tm.getMonth()+1)}-${pad2(tm.getDate())}`;
  const w=hol?0:L.wi;
  return {...L,hol,today,tomo,off:hol||L.wi===0||L.wi===6,wc:w,cls:`${w===6?'c6':w===0?'c0':''}${today?' cT':''}`,
    tag:today?'今日':tomo?'明日':hol?'祝日':L.wi===6?'土曜':L.wi===0?'日曜':''};
}
/* 表の見出し：「今日」「明日」「土曜」などの札＋日付 */
function dayHead(d,short){const I=dayInfo(d);return `${I.tag?`<em class="dtag${I.today?' now':''}">${short?I.tag.slice(0,2):I.tag}</em>`:'<em class="dtag none">&nbsp;</em>'}<b>${I.md}</b><span>(${I.w}${I.hol?'・祝':''})</span>`;}
/* 降雪・降雨の量で並べているときは、その量を名前の下に出す */
function amtTag(s){
  const a=AMT_SORT[sortMode];if(!a||reorder)return '';
  const P=ovData.get(s.id),v=P&&P.nowSum?P.nowSum[a.k]:null,snow=a.k==='ps'||a.k==='ns';
  const t=v==null?'—':v<0.5?'0':(snow?Math.max(1,Math.round(v))+'cm':(v<10?(Math.round(v*10)/10):Math.round(v))+'mm');
  return `<small class="amt${v>=0.5?' on':''}">${a.k[0]==='p'?'過去':'今後'}24時間の${snow?'雪':'雨'} <b>${t}</b></small>`;
}
function renderOverview(){
  const tb=$('#ovTable'),vs=sortedVisible();
  {const ds=ovDates(),ss=$('#sortSel');
    ss.innerHTML='<option value="mine">自分の並び順</option>'+Object.entries(AMT_SORT).map(([k,a])=>`<option value="${k}">${a.t}</option>`).join('')+(ds.length?ds:[null]).map((d,i)=>{const L=d?dlabel(d):null;return `<option value="good${i}">${OVM[ovMode]?OVM[ovMode].sort:'条件がいい順'}：${L?`${L.md}(${L.w})`:'今日'}${i===0&&L?' 今日':''}</option>`;}).join('');
    document.querySelectorAll('#spanSeg button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.n===span)));
    document.querySelectorAll('#modeSeg button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.m===ovMode)));
    tb.classList.toggle('d14',span===14&&ovSpan===14);
    ss.value=reorder?'mine':sortMode;if(ss.value!==(reorder?'mine':sortMode))ss.value='mine';ss.disabled=reorder;
    const rb=$('#btnReorder');rb.textContent=reorder?'完了':'並び替え・削除';rb.setAttribute('aria-pressed',String(reorder));rb.classList.toggle('primary',reorder);
    $('#reorderNote').hidden=!reorder;tb.classList.toggle('re',reorder);}
  document.querySelectorAll('#viewSeg button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===view)));
  const nOther=spots.length-vs.length;
  $('#ovEmpty').hidden=vs.length>0;
  $('#ovEmpty').textContent=spots.length?`「${GRPS[view]||''}」のスポットはまだありません。「全て」を押すか、「＋ 追加」で登録してください。`:'スポットがありません。「＋ 追加」から登録してください。';
  $('#viewNote').textContent=`${vs.length}件`;
  renderOvMap();renderRidge();
  if(!vs.length){tb.innerHTML='';$('#quick').hidden=true;$('#ovRange').textContent='';renderOvBar();return;}
  const has=ovDates(),dates=has.length?has:planDates();
  $('#ovRange').innerHTML=rangeText(dates);
  if(focusDay&&!dates.includes(focusDay))focusDay=null;
  renderQuick(has,vs);
  const fc=d=>dayInfo(d).cls+(d===focusDay?' cF':'');
  let h='<thead><tr><th class="sp" scope="col">スポット</th>'+(dates.length?dates.map(d=>`<th scope="col" class="w${dayInfo(d).wc} ${fc(d)}" data-col="${d}">${dayHead(d)}</th>`).join(''):'<th scope="col"></th>')+'</tr></thead><tbody>';
  for(const s of vs){
    const P=ovData.get(s.id),dm=new Map((P?P.days:[]).map(d=>[d.d,d]));
    const mv=reorder?`<span class="mv"><button type="button" data-mv="-1" data-id="${esc(s.id)}" aria-label="${esc(s.name)}を上へ"${s===vs[0]?' disabled':''}>▲</button><button type="button" data-mv="1" data-id="${esc(s.id)}" aria-label="${esc(s.name)}を下へ"${s===vs[vs.length-1]?' disabled':''}>▼</button></span>`:'';
    const del=reorder?`<button type="button" class="delb" data-del="${esc(s.id)}" aria-label="${esc(s.name)}を削除">削除</button>`:'';
    h+=`<tr class="${s.id===sel?'on':''}${P&&ovMode==='wx'&&P.days.some(d=>dates.includes(d.d)&&longWhy(d))?' rs2':''}"><th class="sp" scope="row"><div class="spw">${mv}<button type="button" class="spb" data-id="${esc(s.id)}"><span class="nm">${esc(s.name)}</span><small><span class="el"><b>${fmtE(s.elev)}</b>m</span> <span class="al">${esc(actLabel(s))}</span><span class="as">${esc(actShort(s))}</span></small>${amtTag(s)}</button>${del}</div></th>`;
    /* 取得中は日付だけ先に出して、マスは空の線。失敗したときは古い値を出さず、理由は表の上に1回だけ書く */
    if(!P){h+=dates.map(d=>`<td class="${fc(d)}"><span class="skel${ovState==='loading'?'':' ng'}">${ovState==='loading'?'<i></i><i></i><i></i>':'—'}</span></td>`).join('')+'</tr>';continue;}
    for(const d of dates){
      const x=dm.get(d);if(!x){h+=`<td class="msg ${fc(d)}">—</td>`;continue;}
      const R=relData.get(s.id),at=`data-id="${esc(s.id)}"`;
      h+=`<td class="${fc(d)}">${ovMode==='star'?starCell(s,x,at):ovMode==='pow'?powCell(s,x,at):cellHtml(s,x,at,R&&R.get(x.d))}</td>`;
    }
    h+='</tr>';
  }
  tb.innerHTML=h+'</tbody>';
  renderOvBar();
}
/* 予報が届く前に見出しへ出す日付（今日から） */
function planDates(){return Array.from({length:span},(_,k)=>addDays(todayStr(),k));}
function rangeText(ds){
  if(!ds.length)return '';const a=dlabel(ds[0]),b=dlabel(ds[ds.length-1]),f=L=>`<b>${L.md}</b><small>(${L.w})</small>`;
  return `${f(a)}<i>—</i>${f(b)}`;
}
/* ---------- 表の日付を、下へ読み進めても上に残す ---------- */
function renderOvBar(){
  const bar=$('#ovBar'),tb=$('#ovTable'),th=[...tb.querySelectorAll('thead th')];
  if(!bar||th.length<2){if(bar)bar.classList.remove('show');return;}
  bar.firstElementChild.innerHTML=th.map((x,i)=>i?`<span class="${x.className}" style="width:${x.offsetWidth}px">${x.innerHTML}</span>`:`<span class="sp" style="width:${x.offsetWidth}px">${{wx:'天気',star:'星空',pow:'雪'}[ovMode]}</span>`).join('');
  syncOvBar();
}
function syncOvBar(){
  const bar=$('#ovBar'),sc=$('#ovTable').parentElement,hd=$('#ovTable').tHead;if(!bar||!hd)return;
  const a=hd.getBoundingClientRect(),b=$('#ovTable').getBoundingClientRect();
  bar.classList.toggle('show',a.bottom<0&&b.bottom>120);
  bar.firstElementChild.style.transform=`translateX(${-sc.scrollLeft}px)`;bar.style.setProperty('--sx',sc.scrollLeft+'px');
}
/* ---------- 上の山並み：登録スポットの実際の標高を、西から東へ ---------- */
function renderRidge(){
  const box=$('#ridge');if(!box)return;
  const W=box.clientWidth,H=box.clientHeight;if(!W||!H)return;
  const a=spots.filter(s=>s.elev!=null&&isFinite(s.lon)).slice().sort((p,q)=>p.lon-q.lon);
  if(!a.length){box.innerHTML='';return;}
  const pad=Math.max(16,(W-1240)/2,W*.04),n=a.length,l0=+a[0].lon,l1=+a[n-1].lon,top=Math.max(1200,...a.map(s=>+s.elev));
  /* 横の位置は、実際の経度と等間隔の中間（近い山どうしが重ならないように） */
  const X=(s,i)=>{const e=n>1?i/(n-1):.5,g=l1>l0?(s.lon-l0)/(l1-l0):.5;return pad+(W-pad*2)*(.04+.92*(.72*e+.28*g));};
  const lift=H*.1,Y=e=>H-lift-(H-lift-40)*Math.max(0,e)/top;
  const rnd=k=>{const v=Math.sin(k*127.1+3.7)*43758.5453;return v-Math.floor(v);};
  const P=a.map((s,i)=>({x:X(s,i),e:+s.elev,s}));
  /* 峰と峰の間に谷を1つ、斜面の途中に肩を1つずつ置く */
  const pts=[[0,P[0].e*.35]];
  P.forEach((p,i)=>{
    const q=P[i-1]||{x:0,e:P[0].e*.5};const v=Math.min(p.e,q.e)*(.42+.2*rnd(i)),vx=q.x+(p.x-q.x)*(.42+.16*rnd(i+50));
    if(i)pts.push([q.x+(vx-q.x)*.5,q.e+(v-q.e)*(.62-.2*rnd(i+9))]);
    pts.push([vx,v],[vx+(p.x-vx)*.55,v+(p.e-v)*(.4+.2*rnd(i+20))],[p.x,p.e]);
  });
  const z=P[n-1];pts.push([z.x+(W-z.x)*.45,z.e*.5],[W,z.e*.3]);
  /* 長い斜面には、小さな起伏を足す（標高の点そのものは動かさない） */
  const fine=[];pts.forEach((p,i)=>{if(i){const q=pts[i-1],g=p[0]-q[0],m=Math.min(3,Math.floor(g/26));for(let k=1;k<=m;k++){const t=k/(m+1);fine.push([q[0]+g*t,Math.max(0,q[1]+(p[1]-q[1])*t+(rnd(i*7+k)-.5)*Math.min(150,60+Math.abs(p[1]-q[1])*.14))]);}}fine.push(p);});
  const line=fine.map(([x,e],i)=>(i?'L':'M')+x.toFixed(1)+' '+Y(e).toFixed(1)).join('');
  const at=x=>{for(let i=1;i<fine.length;i++)if(fine[i][0]>=x){const a=fine[i-1],b=fine[i],g=b[0]-a[0];return g>0?a[1]+(b[1]-a[1])*(x-a[0])/g:b[1];}return 0;};
  /* 名前は高い山から順に、重ならないものだけ */
  const d=ovDates()[0],used=[];let lab='';
  for(const p of P.slice().sort((q,r)=>r.e-q.e)){
    if(p.e<300)continue;
    const R=ovData.get(p.s.id),x=R&&R.days.find(k=>k.d===d),sy=x&&x.j.lv!=null?SYM[x.j.lv]+' ':'',nm=p.s.name.replace(/（.*$/,'');
    const w=Math.max(nm.length*12+15,48),y=Y(p.e),r=[Math.max(4,p.x-w/2),y-34,Math.min(W-4,p.x+w/2),y];
    if(p.x-w/2<2||p.x+w/2>W-2||used.some(u=>r[0]<u[2]+8&&r[2]>u[0]-8&&r[1]<u[3]&&r[3]>u[1]))continue;
    /* 字がとなりの斜面に重ならないか、名前の左右の端で線の高さを確かめる */
    if([p.x-w/2-3,p.x-w/4,p.x+w/4,p.x+w/2+3].some(q=>Y(at(q))<y-5))continue;
    used.push(r);lab+=`<text x="${p.x.toFixed(1)}" y="${(y-20).toFixed(1)}"><tspan class="rs">${sy}</tspan>${esc(nm)}</text><text class="re" x="${p.x.toFixed(1)}" y="${(y-7).toFixed(1)}">${fmtE(p.e)}</text>`;
  }
  box.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path class="land" d="${line}V${H+2}H0Z"/><path class="edge" d="${line}"/>${lab}</svg>`;
}
{let w0=0,t=0;
  addEventListener('resize',()=>{clearTimeout(t);t=setTimeout(()=>{if(innerWidth===w0||$('#pg-weather').hidden)return;w0=innerWidth;renderRidge();renderOvBar();},120);});
  addEventListener('scroll',syncOvBar,{passive:true});$('#ovTable').parentElement.addEventListener('scroll',syncOvBar,{passive:true});}
function ovDates(){let first=null;for(const s of spots){const P=ovData.get(s.id);if(P&&(!first||P.days.length>first.days.length))first=P;}return first?first.days.slice(0,span).map(d=>d.d):[];}
/* ---------- 日を選んで早見（今日・明日・土日祝） ---------- */
let focusDay=null;
/* 今日の判定に使う時間帯（登山は5〜15時）がもう終わったか。終わっていれば、早見は明日から見せる（判定そのものは変えない）。星空はその夜が本番なので、今日のまま */
function dayDone(dates,vs){
  if(dates.length<2||dates[0]!==todayStr()||!vs.length)return false;
  const w=vs.some(s=>s.act==='mtn')?ACT.mtn.win[1]:Math.max(...vs.map(s=>ACT[s.act].win[1]));
  return new Date(Date.now()+9*36e5).getUTCHours()>w;
}
function renderQuick(dates,vs){
  const box=$('#quick');
  if(!dates.length||!ovData.size){box.hidden=true;return;}
  /* 選んだ日（なければ今日）の、◎△×の数と、条件がいい場所 */
  const M=OVM[ovMode];/* 天気以外の表示のとき */
  const so=/^good(\d)/.exec(sortMode);
  const d=focusDay||(so&&dates[+so[1]])||dates[!(M&&M.night)&&dayDone(dates,vs)?1:0],I=dayInfo(d),g=[[],[],[]];
  /* 新雪・雪崩：気象要因の4段階ごとの数と、「やや多い」以上の場所を2行目に出す */
  let avRow='';
  if(ovMode==='pow'){
    const c=[0,0,0,0],hi=[];
    for(const s of vs){const P=ovData.get(s.id),x=P&&P.days.find(z=>z.d===d);if(x&&x.av){c[x.av.lv]++;if(x.av.lv>=2)hi.push({s,x});}}
    hi.sort((a,b)=>b.x.av.v-a.x.av.v);
    /* 「4段階の意味」ボタン：5段階の説明を小窓で出す（NatureTip の 'avlv'） */
    if(c.some(Boolean))avRow=`<div class="qsum qav"><span class="avhd"><b data-tip="avlv" tabindex="0">雪崩の気象要因</b> <span class="cnt" data-tip="avlv" tabindex="0">${c.map((n,k)=>n?`${avIcon(k,'avi sm')}${AV_LV[k]} ${n}`:'').join(' ')}</span><button type="button" class="avq" data-tip="avlv" aria-expanded="false" aria-label="雪崩の気象要因 4段階の意味">?</button></span><div class="qlist">${hi.length?`${hi.slice(0,6).map(o=>`<button type="button" class="qs" data-id="${esc(o.s.id)}" data-d="${d}">${avIcon(o.x.av.lv,'avi sm')} ${esc(o.s.name)}</button>`).join('')}${hi.length>6?`<span class="note">ほか${hi.length-6}件</span>`:''}`:'<span class="note">「やや多い」以上はなし（安全という意味ではありません）</span>'}</div></div>`;
  }
  for(const s of vs){const P=ovData.get(s.id),x=P&&P.days.find(z=>z.d===d),lv=lvOf(x);if(lv!=null)g[lv].push({s,x});}
  const sev=o=>M?-modeVal(o.x).v:o.x.j.why.reduce((t,w)=>t+Math.max(0,w.l),0)*100+(o.x.pr||0);
  const best=g[0].length?0:g[1].length?1:null;
  const list=best==null?[]:g[best].slice().sort((a,b)=>sev(a)-sev(b)).slice(0,6);
  const head=`<b>${I.tag||''} ${I.md}(${I.w})${M&&M.night?'の夜':''}</b> <span class="cnt" data-tip="judge" tabindex="0" aria-label="判定の意味">${badge(0)}${g[0].length} ${badge(1)}${g[1].length} ${badge(2)}${g[2].length}</span>`;
  const body=best==null?`<span class="note">${M?M.none:'すべて「厳しい」判定です'}</span>`
    :`${list.map(o=>`<button type="button" class="qs" data-id="${esc(o.s.id)}" data-d="${d}">${badge(best)} ${esc(o.s.name)}${M?` <small>${ovMode==='pow'?r0(o.x.pw.n24)+'cm':modeVal(o.x).v}</small>`:''}</button>`).join('')}${g[best].length>list.length?`<span class="note">ほか${g[best].length-list.length}件</span>`:''}`;
  /* 今日・明日・土日の切り替えボタンは出さない（土日の優先度が低いため）。集計は、並び順で選んだ日（なければ今日）。 */
  box.innerHTML=`<div class="qsum">${head}<div class="qlist">${body}</div></div>${avRow}`;
  box.hidden=false;
}
function pickDay(d){
  const dates=ovDates(),i=dates.indexOf(d);if(i<0)return;
  focusDay=focusDay===d?null:d;
  if(!reorder)sortMode=focusDay?'good'+i:'mine';
  mapDay=focusDay?i:0;renderOverview();
  const th=document.querySelector(`#ovTable th[data-col="${d}"]`),sc=$('#ovTable').parentElement,sp=document.querySelector('#ovTable th.sp');
  if(th&&focusDay)sc.scrollTo({left:Math.max(0,th.offsetLeft-sp.offsetWidth-4),behavior:'smooth'});
  const b=document.querySelector(`#quick [data-q="${d}"]`);if(b)b.focus({preventScroll:true});
}
/* 条件がいい順：判定（◎→△→×）、注意点の重さ、降水、風（注意の目安に対する割合）の順に比べる */
function sortedVisible(){
  const vs=visible();
  if(sortMode==='mine'||reorder)return vs;
  if(AMT_SORT[sortMode]){
    const k=AMT_SORT[sortMode].k,val=s=>{const P=ovData.get(s.id),v=P&&P.nowSum?P.nowSum[k]:null;return v==null?-1:v;};
    const m=new Map(vs.map(s=>[s.id,val(s)]));
    return vs.slice().sort((a,b)=>m.get(b.id)-m.get(a.id));
  }
  const d=ovDates()[+sortMode.slice(4)||0];if(!d)return vs;
  if(OVM[ovMode]){const v=s=>{const P=ovData.get(s.id),x=P&&P.days.find(z=>z.d===d),y=modeVal(x);return y?y.v:-1;};
    const m=new Map(vs.map(s=>[s.id,v(s)]));return vs.slice().sort((a,b)=>m.get(b.id)-m.get(a.id));}
  const sc=s=>{const P=ovData.get(s.id),x=P&&P.days.find(z=>z.d===d);if(!x||x.j.lv==null)return [9,0,0,0];
    const sev=x.j.why.reduce((t,w)=>t+Math.max(0,w.l),0),wv=(s.act==='mtn'?x.ridge:x.wind)||0;
    return [x.j.lv,sev,x.pr||0,wv/thrOf(s).v];};
  const m=new Map(vs.map(s=>[s.id,sc(s)]));
  return vs.slice().sort((a,b)=>{const A=m.get(a.id),B=m.get(b.id);for(let i=0;i<4;i++)if(A[i]!==B[i])return A[i]-B[i];return 0;});
}
function moveSpot(id,dir){
  const vs=visible(),i=vs.findIndex(s=>s.id===id),j=i+dir;if(i<0||j<0||j>=vs.length)return;
  const a=spots.indexOf(vs[i]),b=spots.indexOf(vs[j]);[spots[a],spots[b]]=[spots[b],spots[a]];
  save();renderOverview();
  const btn=document.querySelector(`#ovTable [data-mv="${dir}"][data-id="${CSS.escape(id)}"]`)||document.querySelector(`#ovTable [data-mv="${-dir}"][data-id="${CSS.escape(id)}"]`);if(btn)btn.focus();
}
/* スポットを消す。少しの間「元に戻す」で戻せる */
function delSpot(id){
  const i=spots.findIndex(s=>s.id===id);if(i<0)return;
  const vi=visible().findIndex(s=>s.id===id),s=spots[i];
  spots.splice(i,1);
  const ch=fixSel();save();renderOverview();if(ch)loadDetail();
  const bs=document.querySelectorAll('#ovTable [data-del]');const nb=bs[Math.min(vi,bs.length-1)];if(nb)nb.focus({preventScroll:true});
  toast(`「${s.name}」を削除しました`,null,{label:'元に戻す',fn:()=>{
    if(spots.some(x=>x.id===s.id))return;
    spots.splice(Math.min(i,spots.length),0,s);
    const g=grpOf(s);if(view!=='all'&&g!==view){view=g;try{localStorage.setItem(KVIEW,view);}catch(e){}}
    const ch2=!sel;if(ch2)sel=s.id;
    save();renderOverview();if(!ovData.has(s.id))loadOverview();if(ch2)loadDetail();
    toast(`「${s.name}」を元に戻しました`);}});
}

/* ---------- 地図で一覧 ---------- */
const GSI_STD='https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png',GSI_ATTR='<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>';
let ovMap=null,ovLayer=null,ovFit='',mapDay=0;
function popupHtml(s,x){
  let h=`<div class="pp"><b>${esc(s.name)}</b><div class="muted">${esc(actLabel(s,x&&x.d))}・${fmtE(s.elev)}m</div>`;
  const R=relData.get(s.id),rel=x&&R&&R.get(x.d);
  if(x)h+=`<div class="ppd">${x.md}(${x.w})　${x.wx.t}　${r0(x.tmax)}/${r0(x.tmin)}℃</div><div class="ppd">${x.j.lv==null?'判定なし':badge(x.j.lv)+' '+LV[x.j.lv]}</div><div class="muted">${esc(x.j.why.map(w=>w.t).join('、')||'')}</div>${rel?relHtml(rel,'ppd'):''}`;
  return h+`<button type="button" class="btn ppb" data-go="${esc(s.id)}"${x?` data-d="${x.d}"`:''}>詳しい予報を見る</button><a class="cl" href="${windyCam(s.lat,s.lon,10)}" target="_blank" rel="noopener">近くのライブカメラ（Windy）</a><a class="cl" href="${roadURL(s.lat,s.lon,30)}" target="_blank" rel="noopener">周りの道路の画像（国の道路情報）</a></div>`;
}
/* ---------- ライブカメラ（外部の公開ページを開く） ---------- */
const windyCam=(lat,lon,z)=>`https://www.windy.com/-Webcams/webcams?${(+lat).toFixed(3)},${(+lon).toFixed(3)},${z}`;
const JMACAM='https://www.data.jma.go.jp/vois/data/obs/volcam/volcam.php';
/* 気象庁の火山監視カメラ。[山,緯度,経度,[[カメラ名,番号]]] */
const VCAMS=[
  ['アトサヌプリ',43.6101,144.4386,[['北東山麓',10401],['硫黄山駐車場北',10402],['屈斜路湖南',10403]]],
  ['雌阿寒岳',43.3865,144.0091,[['上徹別',10501],['阿寒富士北',10502]]],
  ['大雪山（旭岳）',43.6635,142.8541,[['忠別湖東',10701],['旭岳姿見2',10702]]],
  ['十勝岳',43.4178,142.6863,[['白金模範牧場',10801],['避難小屋南東',10802],['西山麓',10803]]],
  ['樽前山',42.6905,141.3768,[['別々川',10901]]],
  ['倶多楽（登別）',42.4975,141.1475,[['414m山',11101],['地獄谷',11102]]],
  ['有珠山',42.5440,140.8390,[['東湖畔',11201],['月浦',11202]]],
  ['北海道駒ヶ岳',42.0634,140.6771,[['鹿部公園南東',11301],['赤井川2',11302],['剣ヶ峯',11303]]],
  ['恵山',41.8047,141.1662,[['高岱',11401],['火口原',11402]]],
];
const CAMSVG='<span class="cam"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 6.5h3.2L7 4.5h6l1.3 2h3.2v9h-15z"/><circle cx="10" cy="11" r="2.8"/></svg></span>';
/* スキー場・ロープウェイの公式ページ。[名前,緯度,経度,URL] */
const SKICAMS=[
  ['大雪山旭岳ロープウェイ',43.6528,142.7962,'https://asahidake.hokkaido.jp/ja/'],
  ['層雲峡・黒岳ロープウェイ',43.7256,142.9457,'https://www.rinyu.co.jp/kurodake/'],
  ['もいわ山ロープウェイ',43.0225,141.3221,'https://mt-moiwa.jp/live-camera/'],
  ['サッポロテイネ',43.0868,141.1925,'https://sapporo-teine.com/snow/'],
  ['札幌国際スキー場',43.0747,141.1064,'https://www.sapporo-kokusai.jp/live.php'],
  ['キロロリゾート',43.0742,140.9830,'https://www.kiroro.co.jp/ja/livecamera/'],
  ['ニセコ グラン・ヒラフ',42.8625,140.6988,'https://www.grand-hirafu.jp/livecam/'],
  ['ニセコビレッジ',42.8420,140.6780,'https://www.niseko-village.com/ja/nisekovillage/webcam/'],
  ['ニセコアンヌプリ国際',42.8470,140.6580,'https://annupuri.info/winter/'],
  ['ニセコモイワ',42.8570,140.6400,'https://niseko-moiwa.jp/'],
  ['ルスツリゾート',42.7480,140.9040,'https://rusutsu.com/live-mountain-cams/'],
];
/* 町・港・湖の近くのカメラ（ウェザーニュース）。[名前,緯度,経度,地域,番号] */
const WNCAMS=[
  ['稚内市',45.385,141.712,'douhoku','410003018'],['羽幌町',44.369,141.712,'douhoku','7CDDE907ABC2'],['留萌市港町',43.943,141.637,'douhoku','7CDDE907A38A'],
  ['石狩市浜益',43.601,141.387,'douou','410002286'],['石狩市厚田',43.399,141.434,'douou','410002285'],['小樽市',43.205,140.968,'douou','7CDDE906428E'],
  ['小樽市塩谷',43.208,140.931,'douou','7CDDE9068743'],['余市町',43.183,140.795,'douou','7CDDE9081831'],['泊村（積丹半島）',43.056,140.502,'douou','7CDDE905CF59'],
  ['岩内港',42.984,140.511,'douou','7CDDE90685E5'],['倶知安町',42.896,140.753,'douou','7CDDE9068774'],['喜茂別町（中山峠の南）',42.856,141.097,'douou','410000012'],
  ['千歳市',42.830,141.668,'douou','7CDDE907B0FC'],['夕張市',42.986,142.007,'douou','7CDDE908B6B7'],
  ['上川町',43.866,142.807,'douhoku','410003019'],['東川町',43.711,142.486,'douhoku','7CDDE905CBAF'],['美瑛町',43.587,142.468,'douhoku','7CDDE906EEC2'],['富良野市',43.347,142.403,'douhoku','7CDDE9068968'],
  ['壮瞥町（洞爺湖の近く）',42.550,140.884,'dounan','7CDDE906B6A0'],['室蘭市（西向き）',42.334,141.011,'dounan','410003022'],['苫小牧市',42.680,141.697,'dounan','7CDDE907B89A'],
  ['浦河町',42.167,142.796,'dounan','7CDDE90683E1'],['函館市（東向き）',41.761,140.718,'dounan','410003023'],
  ['紋別市',44.357,143.347,'doutou','7CDDE9080B29'],['斜里町',43.893,144.649,'doutou','7CDDE906F81A'],['標津町',43.659,145.122,'doutou','7CDDE907C110'],
  ['弟子屈町川湯（藻琴山向き）',43.643,144.466,'doutou','7CDDE908C7B1'],['阿寒湖畔スキー場',43.424,144.084,'doutou','7CDDE9085DED'],
  ['鹿追町',43.109,142.988,'doutou','7CDDE90686CA'],['釧路市',43.001,144.380,'doutou','7CDDE90689DC'],
];
/* 山・湖・湿原の自然カメラ（環境省インターネット自然研究所）。[名前,緯度,経度,番号] 画像が止まっていた地点は入れていない */
const NCAMS=[
  ['大雪山旭岳（姿見駅から）',43.6628,142.8315,108],
  ['摩周湖（第一展望台）',43.5536,144.5050,107],
  ['屈斜路湖（美幌峠から）',43.6490,144.2495,118],
  ['濤沸湖と斜里岳',43.9290,144.4090,113],
  ['釧路湿原のタンチョウ（鶴居村）',43.2000,144.3250,73],
  ['サロベツ湿原（幌延）',45.0320,141.7060,78],
  ['クッチャロ湖（浜頓別）',45.1270,142.3450,88],
];
/* 主な峠・海沿いの道。位置は国土地理院の地名検索。[名前,緯度,経度,道路] */
const PASSES=[
  ['中山峠',42.8571,141.0978,'国道230号'],['稲穂峠',43.0551,140.6864,'国道5号'],['美笛峠',42.7083,141.1880,'国道276号'],
  ['日勝峠',42.9713,142.7526,'国道274号'],['狩勝峠',43.1350,142.7651,'国道38号'],['三国峠',43.5772,143.1265,'国道273号'],
  ['石北峠',43.6545,143.1643,'国道39号'],['北見峠',43.8820,143.0213,'国道333号'],['美幌峠',43.6485,144.2481,'国道243号'],
  ['釧北峠',43.4627,144.0141,'国道240号'],['知床峠',44.0551,145.1048,'国道334号'],['根北峠',43.7630,144.7963,'国道244号'],
  ['塩狩峠',43.9669,142.4486,'国道40号'],['霧立峠',44.2005,142.0588,'国道239号'],['雄冬岬（海沿い）',43.7185,141.3280,'国道231号'],
];
/* 国の「道路情報提供システム」を、場所を指定して開く。page 30=道路の画像、10=現在の通行規制 */
const roadURL=(lat,lon,page,z)=>`https://www.road-info-prvs.mlit.go.jp/roadinfo/content.php?mode=${matchMedia('(max-width:640px)').matches?'sp':'pc'}&lang=jp&area=00&page=${page}&table=0&zoom=${z||11}&ido=${(+lat).toFixed(4)}&keido=${(+lon).toFixed(4)}`;
const STVCAM='https://www.stv.jp/webcam/live/hokkaido.html';
const CAMKIND={r:'道路・峠（国の道路情報）',v:'火山（気象庁）',n:'山・湖・湿原（環境省）',k:'スキー場・ロープウェイ',t:'町・港・湖（ウェザーニュース）'};
const ALLCAMS=[
  ...PASSES.map(p=>({k:'r',n:`${p[0]}　${p[3]}`,lat:p[1],lon:p[2],links:[['道路の画像',roadURL(p[1],p[2],30)],['通行規制',roadURL(p[1],p[2],10)]]})),
  ...NCAMS.map(c=>({k:'n',n:c[0],lat:c[1],lon:c[2],links:[['画像を開く',`https://www.sizenken.biodic.go.jp/view_new.php?no=${c[3]}`]]})),
  ...VCAMS.map(v=>({k:'v',n:v[0],lat:v[1],lon:v[2],links:v[3].map(c=>[c[0],`${JMACAM}?VC=${c[1]}`])})),
  ...SKICAMS.map(c=>({k:'k',n:c[0],lat:c[1],lon:c[2],links:[['公式ページを開く',c[3]]]})),
  ...WNCAMS.map(c=>({k:'t',n:c[0],lat:c[1],lon:c[2],links:[['画像を開く',`https://weathernews.jp/onebox/livecam/hokkaido/${c[3]}/${c[4]}/`]]})),
];
let camOn=false,camLayer=null;const camShow={r:true,v:true,n:true,k:true,t:true};
const camLinks=c=>c.links.map(l=>`<a class="cl" href="${l[1]}" target="_blank" rel="noopener">${l[0]}${c.k==='v'?' の画像を開く':''}</a>`).join('');
function camPopup(c){return `<div class="pp"><b>${c.n}</b><div class="muted">${c.k==='r'?'国の道路情報。開いた地図のカメラのマークを押すと、路面の画像が出ます':`${CAMKIND[c.k]}のカメラ${c.k==='t'?'（位置はおおよそ）':''}`}</div>${camLinks(c)}</div>`;}
/* 詳しい予報の下：道路の情報 */
function roadBlock(s){
  const near=PASSES.map(p=>({p,km:distKm(+s.lat,+s.lon,p[1],p[2])})).filter(o=>o.km<=70).sort((a,b)=>a.km-b.km).slice(0,3);
  const row=(title,sub,lat,lon,z)=>`<li><span class="ck ckr">道路</span><b>${title}</b><small>${sub}</small><span class="ncl"><a class="cl" href="${roadURL(lat,lon,30,z)}" target="_blank" rel="noopener">画像</a><a class="cl" href="${roadURL(lat,lon,10,z)}" target="_blank" rel="noopener">通行規制</a></span></li>`;
  return `<h4>道路</h4>
    <ul class="nc">${row('この場所の周り','',s.lat,s.lon,11)}${near.map(({p,km})=>row(p[0],`${p[3]}・約${r0(km)}km`,p[1],p[2],11)).join('')}</ul>`;
}
/* 詳しい予報の下：道路の情報と、近いカメラを距離順に */
function renderNearCam(s){
  const list=ALLCAMS.filter(c=>c.k!=='r').map(c=>({c,km:distKm(+s.lat,+s.lon,c.lat,c.lon)})).filter(o=>o.km<=50).sort((a,b)=>a.km-b.km).slice(0,8);
  $('#nearCam').innerHTML=`${roadBlock(s)}<h4>カメラ（50km以内）</h4>${list.length?`<ul class="nc">${list.map(({c,km})=>`<li><span class="ck ck${c.k}">${CAMKIND[c.k].replace(/（.*/,'')}</span><b>${c.n}</b><small>約${km<10?r1(km):r0(km)}km</small><span class="ncl">${camLinks(c)}</span></li>`).join('')}</ul>`:'<p class="note">ありません</p>'}
    <div class="ptbtns"><a class="btn" href="${windyCam(s.lat,s.lon,11)}" target="_blank" rel="noopener">Windyで探す</a><button type="button" class="btn" data-cammap="1">地図で見る</button></div>`;
}
function renderCamBox(){
  const box=$('#camBox');if(!camOn||!ovMap){box.hidden=true;return;}
  const c=ovMap.getCenter(),z=Math.min(12,Math.max(7,Math.round(ovMap.getZoom())));
  box.innerHTML=`<p>地図のカメラのマークを押すと開けます（全${ALLCAMS.length}か所）。表示する種類：</p>
    <div class="camkeys">${Object.entries(CAMKIND).map(([k,n])=>`<button type="button" class="akey" data-camk="${k}" aria-pressed="${camShow[k]}"><i class="cdot ck${k}"></i>${n.replace(/（.*/,'')} ${ALLCAMS.filter(x=>x.k===k).length}</button>`).join('')}</div>
    <div class="camlinks">
      <a class="btn" href="${roadURL(c.lat,c.lng,30,z)}" target="_blank" rel="noopener">地図の周りの道路画像</a>
      <a class="btn" href="${roadURL(c.lat,c.lng,10,z)}" target="_blank" rel="noopener">地図の周りの通行規制</a>
      <a class="btn" href="https://www.driveplaza.com/traffic/camera/hokkaido.html" target="_blank" rel="noopener">高速道路（ドラぷら）</a>
      <a class="btn" href="https://northern-road.ceri.go.jp/navi/touge/index_touge.htm" target="_blank" rel="noopener">峠（北の道ナビ）</a>
      <a class="btn" href="${windyCam(c.lat,c.lng,z)}" target="_blank" rel="noopener">地図の周り（Windy）</a>
      <a class="btn" href="${STVCAM}" target="_blank" rel="noopener">道内の街（STV）</a>
      <a class="btn" href="${riverMapURL(c.lat,c.lng)}" target="_blank" rel="noopener">川（防災情報の地図）</a>
    </div>`;
  box.hidden=false;
}
function drawCams(){
  if(!ovMap)return;
  if(!camLayer)camLayer=L.layerGroup();
  camLayer.clearLayers();
  for(const c of ALLCAMS){if(!camShow[c.k])continue;L.marker([c.lat,c.lon],{icon:L.divIcon({className:'campin',html:CAMSVG.replace('class="cam"',`class="cam ck${c.k}"`),iconSize:[30,30],iconAnchor:[15,34],popupAnchor:[0,-34]}),title:c.n+' のライブカメラ',zIndexOffset:c.k==='t'?900:1000}).bindPopup(camPopup(c),{maxWidth:240,autoPanPaddingTopLeft:[54,10]}).addTo(camLayer);}
  if(camOn)camLayer.addTo(ovMap);else camLayer.remove();
  renderCamBox();
}
function toggleCam(){
  camOn=!camOn;$('#btnCam').setAttribute('aria-pressed',String(camOn));drawCams();
  setTimeout(()=>ovMap&&ovMap.invalidateSize(),50);
}
/* ---------- 地図の全画面表示 ---------- */
let mapFull=false;
function setFull(on){
  if(on===mapFull)return;mapFull=on;
  if(on)window.NatureBack.open('wxmap',()=>setFull(false));else window.NatureBack.done('wxmap');
  $('#mapWrap').classList.toggle('full',on);document.body.classList.toggle('mapfull',on);
  const b=$('#btnFull');b.textContent=on?'× 閉じる':'全画面';b.setAttribute('aria-pressed',String(on));
  if(ovMap){const touch=matchMedia('(pointer:coarse)').matches;if(touch)ovMap.dragging[on?'enable':'disable']();
    setTimeout(()=>{ovMap.invalidateSize();},60);}
  if(!on)$('#mapWrap').scrollIntoView({block:'nearest'});
}
const HOKKAIDO=[[41.4,139.5],[45.5,145.6]];
function renderOvMap(){
  const sec=$('#mapSec'),vs=visible();
  if(!window.L){sec.hidden=true;return;}
  sec.hidden=false;
  const dates=ovDates(),ds=$('#mapDay');
  if(mapDay>=dates.length)mapDay=0;
  ds.innerHTML=dates.length?dates.map((d,i)=>{const L=dayInfo(d);return `<option value="${i}"${i===mapDay?' selected':''}>${L.tomo?'明日 ':L.hol?'祝 ':''}${L.md}(${L.w})${i===0?' 今日':''}</option>`;}).join(''):'<option>—</option>';
  ds.disabled=!dates.length;
  if(!ovMap){
    /* スマホでは指1本でページをスクロールできるよう、地図の移動は2本指だけにする */
    const touch=matchMedia('(pointer:coarse)').matches;
    ovMap=L.map('ovMap',{scrollWheelZoom:false,dragging:!touch});
    L.tileLayer(GSI_STD,{maxZoom:18,attribution:GSI_ATTR}).addTo(ovMap);
    /* 広い範囲を見ているときは名前を隠して、マークだけにする（重なり防止） */
    ovMap.on('zoomend',()=>$('#ovMap').classList.toggle('nolbl',ovMap.getZoom()<9));
    ovLayer=L.layerGroup().addTo(ovMap);
    /* マークのない場所を押したら、その地点の天気。吹き出しを閉じるだけのタップは除く */
    let popOpen=false;
    ovMap.on('popupopen',()=>{popOpen=true;});
    ovMap.on('popupclose',()=>{setTimeout(()=>{popOpen=false;},50);});
    ovMap.on('click',e=>{if(!popOpen)pickPoint(e.latlng.lat,e.latlng.lng);});
    ovMap.on('moveend',()=>{if(camOn)renderCamBox();});
    /* 先に北海道全体を出しておく（表示位置が決まる前にカメラのボタンを押してもエラーにならない） */
    ovMap.fitBounds(HOKKAIDO);
  }
  ovLayer.clearLayers();
  const d=dates[mapDay];
  for(const s of vs){
    const P=ovData.get(s.id),x=P&&d?P.days.find(z=>z.d===d):null,lv=x?x.j.lv:null;
    const icon=L.divIcon({className:'pin',html:`<span class="bd ${lv==null?'bn':'b'+lv}">${lv==null?'…':SYM[lv]}</span><span class="pn">${esc(s.name)}</span>`,iconSize:null,iconAnchor:[13,11],popupAnchor:[0,-10]});
    L.marker([+s.lat,+s.lon],{icon,title:s.name,riseOnHover:true}).bindPopup(popupHtml(s,x),{maxWidth:260}).addTo(ovLayer);
  }
  const fk=vs.map(s=>s.id+':'+s.lat+','+s.lon).join('|');
  if(fk!==ovFit){ovFit=fk;
    requestAnimationFrame(()=>{ovMap.invalidateSize();if(!vs.length){ovMap.fitBounds(HOKKAIDO);return;}const b=L.latLngBounds(vs.map(s=>[+s.lat,+s.lon]));
      if(vs.length===1)ovMap.setView(b.getCenter(),10);else ovMap.fitBounds(b,{padding:[40,40],maxZoom:11});});}
}
/* ---------- 地図で選んだ地点 ---------- */
const PTK={mtn:['登山',{act:'mtn'}],sea:['カヤック（海）',{act:'kayak',water:'sea'}],lake:['カヤック（湖）',{act:'kayak',water:'lake'}],river:['カヤック（川）',{act:'kayak',water:'river'}],camp:['キャンプ',{act:'camp'}],town:['街',{act:'town'}]};
let pt=null,ptSeq=0,ptMk=null;
const ptSpot=()=>({id:pt.id,name:pt.name,lat:pt.lat,lon:pt.lon,elev:pt.elev,...PTK[pt.kind][1]});
async function placeName(lat,lon){
  try{const j=await getJSON(`https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress?lat=${lat}&lon=${lon}`),r=j&&j.results;if(!r)return null;
    const mu=await loadMuni(),m=(mu.get(String(+r.muniCd))||mu.get(String(r.muniCd))||'').replace(/^北海道/,''),az=String(r.lv01Nm||'').replace(/^[－-]$/,'');
    return (m+az).slice(0,34)||null;}catch(e){return null;}
}
function closePt(){ptSeq++;pt=null;if(ptMk){ptMk.remove();ptMk=null;}$('#pt').hidden=true;}
async function pickPoint(lat,lon){
  const my=++ptSeq,la=+lat.toFixed(4),lo=+(((lon+540)%360)-180).toFixed(4),box=$('#pt');
  if(ptMk)ptMk.setLatLng([la,lo]);else ptMk=L.circleMarker([la,lo],{radius:9,weight:3,color:'#ffffff',fillColor:'#1f6fd6',fillOpacity:1,interactive:false}).addTo(ovMap);
  pt=null;box.hidden=false;box.innerHTML='<p class="wait">選んだ地点を調べています…</p>';box.scrollIntoView({block:'nearest'});
  const [e,nm]=await Promise.all([elevOf(la,lo),placeName(la,lo)]);
  if(my!==ptSeq)return;
  const elev=Math.max(0,Math.round(e??0));
  pt={id:'tmp-'+Date.now(),lat:la,lon:lo,elev,name:nm?`${nm} 付近`:(elev<=1?'海の地点':'地図の地点'),kind:elev<=1?'sea':elev>=400?'mtn':'town',data:null,err:null};
  renderPt();
  try{
    const s=ptSpot();
    const [r,wm]=await Promise.all([Api.get(Q.point(s)),elev<=1?fetchMarine([{...s,act:'kayak',water:'sea'}]):new Map()]);
    if(my!==ptSeq)return;pt.data={j:r.list[0],wv:wm.get(s.id)||null,note:Api.note(r)};
  }catch(x){if(my!==ptSeq)return;pt.err=window.NatureApi.msg(x);}
  renderPt();box.scrollIntoView({block:'nearest'});
}
function renderPt(){
  const box=$('#pt');if(!pt){box.hidden=true;return;}
  const s=ptSpot();
  let body;
  if(pt.data){
    const P=prep(pt.data.j,s,null,s.act==='kayak'&&s.water==='sea'?pt.data.wv:null);
    body=`${pt.data.note}<div class="ptdays">${P.days.map(d=>{const I=dayInfo(d.d);return `<div class="ptd ${I.cls}"><span class="h w${I.wc}">${I.today?'今日':I.tomo?'明日':d.md}(${d.w})</span>${cellHtml(s,d,'data-pt="open"')}</div>`;}).join('')}</div>
      ${s.act==='kayak'&&s.water==='sea'&&!pt.data.wv?'<p class="note">この地点は波の予報がありません。</p>':''}`;
  }else body=pt.err?`<p class="err">この地点の予報を取得できませんでした（${esc(pt.err)}）。もう一度地図を押してください。</p>`:'<p class="wait">予報を取得中…</p>';
  box.innerHTML=`<div class="pth"><div><h3>${esc(pt.name)}</h3><p class="note">約${fmtE(pt.elev)}m</p></div>
    <label>判定の種類（変えられます）<select id="ptKind">${Object.entries(PTK).map(([k,v])=>`<option value="${k}"${k===pt.kind?' selected':''}>${v[0]}</option>`).join('')}</select></label></div>${body}
    <div class="ptbtns">${pt.data?'<button type="button" class="btn primary" data-pt="open">詳しい予報（グラフ）を見る</button>':''}<button type="button" class="btn" data-pt="add">一覧に追加</button><a class="btn" href="${windyCam(pt.lat,pt.lon,11)}" target="_blank" rel="noopener">近くのライブカメラ</a><a class="btn" href="${roadURL(pt.lat,pt.lon,30)}" target="_blank" rel="noopener">周りの道路の画像</a><a class="btn" href="${roadURL(pt.lat,pt.lon,10)}" target="_blank" rel="noopener">周りの通行規制</a><button type="button" class="btn" data-pt="close">閉じる</button></div>`;
  box.hidden=false;
}
function setView(v){
  view=GRPS[v]?v:'all';try{localStorage.setItem(KVIEW,view);}catch(e){}
  if(fixSel()){save();loadDetail();}
  renderOverview();
}
/* スポットを選ぶ。d（日付）があれば、その日の1時間ごとの表まで開く */
function selectSpot(id,d){
  if(ovMap)ovMap.closePopup();
  setFull(false);
  selDay=d||null;
  const toDay=()=>{const c=d&&document.querySelector(`.day[data-d="${d}"]`);if(c)c.scrollIntoView({block:'start',inline:'center'});};
  $('#detail').scrollIntoView({block:'start'});
  if(id!==sel){sel=id;save();renderOverview();loadDetail().then(toDay);}
  else{if(cur)renderDays();toDay();}
}

function setStatus(t,err){const p=$('#status');p.textContent=t;p.classList.toggle('err',!!err);p.classList.toggle('wait',!!t&&!err);}
/* 取り直せなかった場所は、今日この画面で出していた12時間以内の予報を残す（7日→14日の切り替えで上限に当たったときなどに、見えていた予報を消さないため）。
   場所の位置・標高・種類を変えたときは使わない */
const spKey=s=>[s.lat,s.lon,s.elev,s.act,s.water].join();
let ovKept={day:'',key:new Map()};
async function loadOverview(force){
  const my=++ovSeq;checkedAt=Date.now();
  const old=ovData,oldAt=loadedAt,oldRes=ovRes,oldOk=s=>ovKept.day===todayStr()&&oldAt&&Date.now()-oldAt<Api.PRE_OK&&old.has(s.id)&&ovKept.key.get(s.id)===spKey(s);
  if(!spots.length){ovData=new Map();renderOverview();setStatus('');return;}
  ovState='loading';setStatus('予報を取得中…');renderOverview();
  try{
    /* 14日表示のときは15日分（14日目の夜の星空のため1日多く）取る */
    const list=spots.slice(),nd=span,fd=nd===14?15:8;
    const [r,wm]=await Promise.all([Api.getBy(window.NatureSet.groups(list),l=>Q.ov(l,nd),force),fetchMarine(list,fd,force)]);
    if(my!==ovSeq)return;
    const m=new Map();
    let kept=0;for(const s of list)if(r.map.has(s.id))m.set(s.id,prep(r.map.get(s.id),s,null,wm.get(s.id)||null,nd));else if(oldOk(s)){m.set(s.id,old.get(s.id));kept++;}
    ovKept={day:todayStr(),key:new Map(list.map(s=>[s.id,spKey(s)]))};
    ovData=m;if(!kept)ovSpan=nd;ovState='ok';ovRes=r;loadedAt=kept?Math.min(r.at,oldAt):r.at;loadRel(list,my,r.stale);loadRuns(r.stale?r.runs||[]:r.runs);   /* 古い予報のときは、いまの計算時刻を出さない */
    /* 取得時刻は週間一覧の上（#updInfo）に出すので、ここは空にする */
    setStatus('');if(r.stale)$('#status').innerHTML=Api.note(r);
    else if(r.why){const ng=list.filter(s=>!r.map.has(s.id));setStatus(`${ng.length>4?ng.length+'か所':ng.map(s=>s.name).join('・')}の予報を取得できませんでした。${r.why}。${kept?'前に取得した分を表示しています。':''}`,true);}
    renderOverview();return r;
  }catch(e){if(my!==ovSeq)return;
    if(spots.length&&spots.every(oldOk)){ovState='ok';ovData=old;ovRes=oldRes;loadedAt=oldAt;setStatus(`新しい予報を取得できませんでした。${window.NatureApi.msg(e)}。前に取得した分を表示しています。`,true);renderOverview();return;}
    ovState='error';ovData=new Map();ovRes=null;loadedAt=0;$('#updInfo').hidden=true;setStatus(`予報を取得できませんでした。${window.NatureApi.msg(e)}。`,true);}
  renderOverview();
}

/* ---------- 詳細 ---------- */
let model='best_match',cmpM='pr',det=null,cur=null,geo=null;const detCache=new Map();
function setDState(t,err){const p=$('#dState');p.textContent=t;p.classList.toggle('err',!!err);p.classList.toggle('wait',!!t&&!err);}
function renderHead(s){
  const tmp=isTmp(s.id);
  $('#dAct').textContent=(tmp?'未登録の地点・':'')+(s.act==='mtn'?(isWinter()?'雪山':'登山'):actLabel(s));$('#dTitle').textContent=s.name;
  $('#dEdit').innerHTML=tmp?'<span class="lg">この地点を</span>一覧に追加':'編集<span class="lg">・削除</span>';
  $('#dMeta').innerHTML=`<span class="del"><b>${fmtE(s.elev)}</b>m</span>`;
  $('#dWindy').href=`https://www.windy.com/?${(+s.lat).toFixed(3)},${(+s.lon).toFixed(3)},11`;
  const isR=s.act==='kayak'&&s.water==='river';
  $('#dRiver').hidden=!(isR&&s.river);if(isR&&s.river)$('#dRiver').href=s.river;
  $('#dRiverMap').hidden=!isR;$('#dRiverMap').href=riverMapURL(s.lat,s.lon);
  $('#dRiverNote').hidden=!isR||!!s.river;
  $('#dRiverNote').textContent='水位観測所は未登録です（「編集」で登録できます）。';
}
let detSeq=0;
async function loadDetail(force){
  const s=spotById(sel);
  if(!s){$('#detail').hidden=true;cur=null;return;}
  $('#detail').hidden=false;renderHead(s);
  const key=[s.id,s.lat,s.lon,s.elev,s.act,s.water].join('|'),my=++detSeq;
  let D=force?null:detCache.get(key);if(D&&(D.stale||Date.now()-D.t>60*60e3))D=null;
  if(!D){
    setDState('予報を取得中…');
    if(!det||det.s.id!==s.id){$('#days').innerHTML='';$('#mg').innerHTML='';$('#cmp').innerHTML='';$('#snowNow').hidden=true;$('#thSec').hidden=true;thSeq++;cur=null;}
    try{
      const [r,wm]=await Promise.all([Api.get({...Q.detail(s),force}),fetchMarine([s],8,force)]);
      D={j:r.list[0],wv:wm.get(s.id)||null,at:r.at,t:Date.now(),stale:r.stale,pre:r.pre,net:r.net,runs:r.runs,note:Api.note(r)};detCache.set(key,D);
    }catch(e){if(my===detSeq){det=null;setDState(`詳しい予報を取得できませんでした。${window.NatureApi.msg(e)}。`,true);}return;}
  }
  if(my!==detSeq)return;
  setDState('');det={s,D};$('#dUpd').textContent=!D.stale&&Date.now()-D.at>30*60e3?Api.when(D):'';renderDetail();renderSnow();
  resetPast(s);renderNearCam(s);skillOpen();loadRuns(D.stale?D.runs||[]:D.runs||undefined);return D;
}
/* ---------- 各モデルが、いつ計算した予報か ---------- */
const RUNS=[['jma_msm','気象庁（日本周辺・数日先まで）'],['jma_gsm','気象庁（全世界）'],['ecmwf_ifs025','ECMWF'],['ncep_gfs013','GFS'],['dwd_icon','ICON']];
let runs=null,runsAt=0;
async function loadRuns(pre){
  /* 事前に作ったデータを出しているときは、そのデータを作った時の計算時刻を出す（いまの最新ではないため） */
  if(pre!==undefined)runs=null;if(pre){runs=RUNS.map(([id,n])=>({n,init:null,...(pre.find(x=>x.id===id)||{}),n}));runsAt=Infinity;renderRuns();return;}
  if(runs&&(runsAt===Infinity||Date.now()-runsAt<10*60e3)){renderRuns();return;}
  runsAt=Date.now();
  runs=await Promise.all(RUNS.map(async([id,n])=>{try{return {n,...await Api.meta(id)};}catch(e){return {n,init:null};}}));renderRuns();
}
function renderRuns(){
  if(!runs)return;
  const ok=runs.filter(r=>r.init),jst=ms=>{const t=new Date(ms+9*3600e3);return `${t.getUTCMonth()+1}/${t.getUTCDate()} ${t.getUTCHours()}時`;};
  const full=runs.map(r=>`<li><span>${r.n}</span><b>${r.init?jst(r.init)+' 開始':'確認できません'}</b>${r.avail?`<small>${jst(r.avail)}ごろ公開</small>`:''}</li>`).join('');
  $('#runInfo').innerHTML=`<details class="runs"><summary>計算時刻</summary><ul>${full}</ul></details>`;
  const u=$('#updInfo');
  u.innerHTML=ovRes?`<b>${Api.stamp(ovRes.at)}</b> ${ovRes.pre?'作成':'取得'}・おまかせの値`:'';u.dataset.run=ok.length?jst(Math.max(...ok.map(r=>r.init))):'';
  u.hidden=!loadedAt||ovRes.stale;
}

/* ---------- いまの積雪 ---------- */
const AMD='https://www.jma.go.jp/bosai/amedas/';
let amd=null;
async function loadAmedas(){
  if(amd&&Date.now()-amd.at<10*60e3)return amd;
  const tbl=amd?amd.tbl:await getJSON(AMD+'const/amedastable.json');
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),15000);
  let lt;try{lt=(await (await fetch(AMD+'data/latest_time.txt',{signal:ac.signal})).text()).trim();}finally{clearTimeout(tm);}
  const m=lt.match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d)/);if(!m)throw new Error('time');
  /* 積雪は毎正時（ちょうど0分）のデータに入っている */
  const data=await getJSON(`${AMD}data/map/${m[1]}${m[2]}${m[3]}${m[4]}0000.json`);
  amd={tbl,data,hour:+m[4],at:Date.now()};return amd;
}
function distKm(a,b,c,d){const R=6371,r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 2*R*Math.asin(Math.sqrt(x));}
function nearSnow(a,lat,lon){
  const out=[];
  for(const [k,v] of Object.entries(a.data)){
    if(!v||!v.snow||v.snow[0]==null)continue;const t=a.tbl[k];if(!t||!t.lat)continue;
    const la=t.lat[0]+t.lat[1]/60,lo=t.lon[0]+t.lon[1]/60,dk=distKm(lat,lon,la,lo);
    const g=x=>v[x]&&v[x][0]!=null?v[x][0]:null;
    if(dk<=40)out.push({n:t.kjName,alt:t.alt,dk,sd:v.snow[0],s6:g('snow6h'),s12:g('snow12h'),s24:g('snow24h')});
  }
  return out.sort((p,q)=>p.dk-q.dk).slice(0,2);
}
/* 予報モデルから、この場所の標高での降雪（cm）を「これまで」「これから」6・12・24時間で合計 */
function snowSums(j,s,m){
  const h=j&&j.hourly;if(!h||!h.time)return null;
  const off=j.utc_offset_seconds||0,t=new Date(Date.now()+off*1000).toISOString().slice(0,13)+':00',i=h.time.indexOf(t);if(i<0)return null;
  const A=hoursOf(h,m,s,null);
  const sum=(a,b)=>{let x=0,c=0;for(let k=Math.max(0,a);k<=Math.min(A.length-1,b);k++){const v=A[k].snowCm;if(v!=null){x+=v;c++;}}return c?x:null;};
  /* 積雪の深さ：いまから48・72時間後の予想（選んだモデル）。モデルに値がなければ null */
  const dp=k=>{const v=A[i+k]&&A[i+k].depth;return v==null?null:v;};
  return {p:[sum(i-5,i),sum(i-11,i),sum(i-23,i)],n:[sum(i+1,i+6),sum(i+1,i+12),sum(i+1,i+24),sum(i+1,i+48),sum(i+1,i+72)],dn:[dp(48),dp(72)]};
}
function modelSnowNow(j){
  const h=j&&j.hourly;if(!h||!h.time)return null;
  const off=j.utc_offset_seconds||0,t=new Date(Date.now()+off*1000).toISOString().slice(0,13)+':00',i=h.time.indexOf(t);if(i<0)return null;
  const v=MODELS.map(m=>{const a=h['snow_depth_'+m.id];return a&&a[i]!=null?a[i]*100:null;});
  const others=v.slice(1).filter(x=>x!=null);
  return v[0]==null?null:{best:v[0],lo:others.length?Math.min(...others):null,hi:others.length?Math.max(...others):null};
}
let snowSeq=0,snowObs=null;
/* 積雪の表が出ていないときは、目次の「積雪」も出さない */
new MutationObserver(()=>{document.querySelector('#jump [data-j="snowNow"]').hidden=$('#snowNow').hidden;}).observe($('#snowNow'),{attributes:true,attributeFilter:['hidden']});
async function renderSnow(){
  const box=$('#snowNow');if(!det){box.hidden=true;return;}
  const s=det.s,my=++snowSeq,ms=modelSnowNow(det.D.j),sm=snowSums(det.D.j,s,model);
  let obs=[],hour=null;
  try{const a=await loadAmedas();obs=nearSnow(a,+s.lat,+s.lon);hour=a.hour;}catch(e){}
  if(my!==snowSeq||!det||det.s.id!==s.id)return;
  /* 雪のグラフにも、いちばん近いアメダスの実測を出す */
  snowObs={id:s.id,o:obs.find(o=>o.s24!=null)||null};if(cur)drawMG();
  const any=obs.some(o=>o.sd>0||o.s24>0)||(ms&&ms.best>=1)||(sm&&[...sm.p,...sm.n].some(v=>v>=0.5))||(sm&&sm.dn.some(v=>v>=1));
  if(!(s.act==='mtn'||any)||(!obs.length&&!ms&&!sm)){box.hidden=true;return;}
  const cm=v=>v==null?'—':v<0.5?'0':r0(v);
  const cmU=v=>v==null?'—':`${cm(v)}<small>cm</small>`;
  /* スマホでも収まるよう、行＝時間、列＝場所（左が推定＝この場所、右がふもとのアメダス）。降雪は量で色分け（濃いほど多い） */
  const fall=v=>v==null?'<td class="na">—</td>':`<td${tint(v,SNOW_STEPS)}>${cmU(v)}</td>`;
  const dep=v=>v==null?'<td class="na">—</td>':`<td>${cmU(v)}</td>`;
  const N5=[null,null,null,null,null];
  const cols=[];
  if(ms||sm)cols.push({chip:'推定',n:s.act==='mtn'?'山頂付近':'この場所',sub:`${fmtE(s.elev)}m`,sd:ms?ms.best:null,p:sm?sm.p:[null,null,null],n5:sm?sm.n:N5,dn:sm?sm.dn:[null,null],est:true});
  for(const o of obs)cols.push({chip:'実測',n:esc(o.n),sub:`${fmtE(o.alt)}m・${r0(o.dk)}km`,sd:o.sd,p:[o.s6,o.s12,o.s24],n5:N5,dn:[null,null]});
  const nObs=obs.length,hasF=!!sm,C=cols.length+1;
  const gh=t=>`<tr class="gh"><th scope="rowgroup" colspan="${C}">${t}</th></tr>`;
  /* 予報の行：アメダスの列は予報がないので、まとめて1つの空きマスにする */
  const frow=(lab,i,cell,vals,k,len)=>`<tr><th scope="row">${lab}</th>${cols.filter(c=>c.est).map(c=>cell(vals(c)[i])).join('')}${nObs&&k===0?`<td class="nx" rowspan="${len}" colspan="${nObs}" aria-label="観測のみ"></td>`:''}</tr>`;
  let rows=`<tr class="now"><th scope="row">いまの<br>積雪</th>${cols.map(c=>c.sd==null?'<td class="na">—</td>':`<td>${cmU(c.sd)}</td>`).join('')}</tr>`;
  rows+=gh('これまでの降雪');
  rows+=['6時間','12時間','24時間'].map((l,i)=>`<tr><th scope="row">${l}</th>${cols.map(c=>fall(c.p[i])).join('')}</tr>`).join('');
  if(hasF){
    rows+=gh('これからの降雪');
    rows+=['6時間','12時間','24時間','48時間','72時間'].map((l,i)=>frow(l,i,fall,c=>c.n5,i,5)).join('');
    rows+=gh('積雪の予想');
    rows+=['48時間後','72時間後'].map((l,i)=>frow(l,i,dep,c=>c.dn,i,2)).join('');
  }
  const ml=(MODELS.find(m=>m.id===model)||MODELS[0]).sh||'おまかせ';
  const head=cols.map(c=>`<th scope="col"${c.est?' class="est"':''}><span class="chip">${c.chip}</span><b>${c.n}</b><small>${c.sub}</small></th>`).join('');
  const snq=`${nObs?`実測＝${s.act==='mtn'?'ふもと':'近く'}のアメダス（${hour}時）。`:''}推定＝予報モデル（${esc(ml)}）${ms&&ms.lo!=null?`。モデルごとの差 ${cm(ms.lo)}〜${cm(ms.hi)}cm`:''}`;
  let h=`<h3 data-tip="help" data-t="積雪と降雪" data-h="いまの積雪と降雪|いまの積雪：" tabindex="0">積雪と降雪${window.NatureQ(snq)}</h3><table class="snt"><colgroup><col class="lb">${cols.map(()=>'<col>').join('')}</colgroup><thead><tr><th scope="col" class="pl"></th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
  box.innerHTML=h;box.hidden=false;
}
/* 量の色分け（比較表と同じ青の濃さ）。steps＝色が変わる境目 */
const SNOW_STEPS=[0.5,2,5,10,20,40];
function tint(v,steps){if(v==null)return '';const ix=steps.filter(t=>v>=t).length-1;return ix<0?'':` style="background:${RAMP[ix]};color:${ix>=4?'#fff':'#191919'}"`;}
function rampLegend(label,steps,unit,word){
  /* 色の見本（いまはページ下の「画面の見方」で使う）。雪は0.5cm以上を「1cm」と表示しているので、見本も1にそろえる */
  const lab=t=>unit==='cm'&&t<1?'1':String(t);
  return `<div class="rleg"><span class="rl">${label}（${unit}）：</span>${steps.map((t,i)=>`<span class="rs" style="background:${RAMP[i]};color:${i>=4?'#fff':'#191919'}">${lab(t)}</span>`).join('')}<span class="rt">以上・濃いほど${word||'多い'}</span></div>`;
}
function renderDetail(){
  if(!det)return;const s=det.s;
  cur={...prep(det.D.j,s,model,det.D.wv),spot:s};
  if(!cur.H.length||cur.H.every(h=>h.temp==null)){setDState('この予報モデルには、この場所のデータがありません。別のモデルを選んでください。',true);}
  else{setDState('');if(det.D.stale)$('#dState').innerHTML=det.D.note;}
  renderDays();drawMG();renderCmp();renderTh();
}
/* ---------- 山頂と登山口の比較 ---------- */
let thDay='',thFor='',thSeq=0;
const thCache=new Map();let thForce=false;
async function renderTh(){
  const sec=$('#thSec'),body=$('#thBody'),my=++thSeq;
  const jb=document.querySelector('#jump [data-j="thSec"]');
  if(!cur||cur.spot.act!=='mtn'){sec.hidden=true;jb.hidden=true;return;}
  sec.hidden=false;jb.hidden=false;
  const s=cur.spot,t=thOf(s);
  if(thFor!==s.id){thFor=s.id;thDay='';}
  if(!t){body.innerHTML='<div class="ptbtns"><button type="button" class="btn" data-th="set">登山口を登録</button></div>';return;}
  const key=[t.lat,t.lon,t.elev].join('|');
  let j=thCache.get(key);
  if(!j){
    body.innerHTML='<p class="wait">登山口の予報を取得中…</p>';
    try{const r=await Api.get({...Q.th(t,s.id),force:thForce});j=r.list[0];j.note=Api.note(r);if(!r.stale)thCache.set(key,j);}
    catch(e){if(my===thSeq)body.innerHTML=`<p class="err">登山口の予報を取得できませんでした。${esc(window.NatureApi.msg(e))}。</p>`;return;}
    if(my!==thSeq)return;
  }
  drawTh(s,t,j);
}
function drawTh(s,t,j){
  const T=prep(j,{...t,act:'town'},model,null),tm=new Map(T.H.map(h=>[h.ts,h])),[w0,w1]=ACT.mtn.win;
  if(thDay&&!cur.days.some(d=>d.d===thDay))thDay='';
  /* その日の行動時間の、山頂と登山口の1時間ごとの値 */
  const pairs=k=>{const a=cur.H.slice(k*24+w0,k*24+w1+1);return [a,a.map(h=>tm.get(h.ts)||{})];};
  const diff=(a,b)=>a==null||b==null?null:Math.round(a)-Math.round(b);
  const sg=v=>v==null?'—':(v>0?'+':v<0?'−':'±')+Math.abs(v);
  const wc=(v,dd,cls)=>`<td class="${cls}${v!=null&&v>=10?' hi':''}">${v==null?'—':arw(dd)+r0(v)}</td>`;
  const row=(label,cls,a,b,w,wd,v,vd)=>`<tr><th scope="row" class="${cls}">${label}</th><td class="bl">${r0(a)}</td><td>${r0(b)}</td><td class="sm">${sg(diff(a,b))}</td>${wc(w,wd,'bl')}${wc(v,vd,'')}<td class="sm">${sg(diff(w,v))}</td></tr>`;
  const k=thDay?cur.days.findIndex(d=>d.d===thDay):0,d=cur.days[k];
  let rows;
  if(!thDay)rows=cur.days.map((d,i)=>{const [a,b]=pairs(i),I=dayInfo(d.d);return row(`${I.today?'今日 ':''}${d.md}(${d.w})`,'w'+I.wc,minN(a,'temp'),minN(b,'temp'),maxN(a,'ridge'),domDir(a,'ridge','rdir'),maxN(b,'wind'),domDir(b,'wind','wdir'));}).join('');
  else{const [a,b]=pairs(k);rows=a.map((h,i)=>row(`${h.hr}時`,'',h.temp,b[i].temp,h.ridge,h.rdir,b[i].wind,b[i].wdir)).join('');}
  /* ひとことまとめ */
  let sum='';
  {const [a,b]=pairs(k),ds=a.map((h,i)=>h.temp!=null&&b[i].temp!=null?h.temp-b[i].temp:null).filter(v=>v!=null),wa=maxN(a,'ridge'),wb=maxN(b,'wind');
    if(ds.length){const dt=Math.round(ds.reduce((x,y)=>x+y,0)/ds.length),dw=diff(wa,wb);
      sum=`${d.md}(${d.w})：山頂は${dt<0?`${-dt}℃低い`:dt>0?`${dt}℃高い`:'気温ほぼ同じ'}${dw==null?'':dw>0?`・風は${dw}m/s強い`:dw<0?`・風は${-dw}m/s弱い`:'・風ほぼ同じ'}`;}}
  $('#thBody').innerHTML=`${j.note||''}<p class="note"><b>${esc(t.n)}</b> ${fmtE(t.elev)}m（標高差 ${fmtE(s.elev-t.elev)}m）</p>
    <div class="thtop"><select id="thSel" aria-label="表示する日"><option value="">7日間</option>${cur.days.map(d=>`<option value="${d.d}"${d.d===thDay?' selected':''}>${d.md}(${d.w})</option>`).join('')}</select><button type="button" class="btn" data-th="set">変える</button></div>
    ${sum?`<p class="thsum">${sum}</p>`:''}
    <div class="scroll"><table class="tht"><thead><tr><th scope="col" rowspan="2">${thDay?'時刻':'日付'}</th><th scope="colgroup" colspan="3" class="grp bl">気温（℃）</th><th scope="colgroup" colspan="3" class="grp bl">風（m/s）</th></tr><tr><th scope="col" class="bl">山頂</th><th scope="col">登山口</th><th scope="col" class="sm">差</th><th scope="col" class="bl">山頂</th><th scope="col">登山口</th><th scope="col" class="sm">差</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="snote">${thDay?'':`${w0}〜${w1}時の最低気温・最大風速。`}赤字＝10m/s以上</p>`;
}
function renderDays(){
  const s=cur.spot,mt=s.act==='mtn',ky=s.act==='kayak',rv=ky&&s.water==='river';
  const R=det?relOf(det.D.j,s):new Map(),relRow=d=>{const x=R.get(d);return x?relHtml(x,'relr'):'';};
  $('#days').innerHTML=cur.days.map(d=>{
    const rows=[['雨',d.rain==null?'—':(d.rain<0.05?'0':r1(d.rain))+'mm'],['雪',d.snow==null?'—':(d.snow<0.5?'0':r0(d.snow))+'cm']];
    if(d.pp!=null)rows.push(['降水確率',r0(d.pp)+'%']);
    const wd=(v,dd)=>`${dd!=null?`<span class="nw">${arw(dd)}${dir8(dd)}</span> `:''}<span class="nw">${r0(v)}m/s</span>`;
    if(mt){rows.push(['稜線の風',wd(d.ridge,d.rdir)]);if(d.gwind!=null)rows.push(['地上の風',wd(d.gwind,d.wdir)]);}
    else{rows.push(['最大風速',wd(d.wind,d.wdir)]);if(d.gust!=null)rows.push(['最大瞬間',r0(d.gust)+'m/s']);}
    /* 体感温度・0℃高度は1時間ごとの詳細で見る */
    /* 冬の山は「雪」の表示と同じ、朝9時までの24時間の新雪と雪崩の気象要因 */
    if(mt&&d.winter&&d.pw)rows.push(['新雪（朝まで）',(d.pw.n24<0.5?'0':r0(Math.max(1,d.pw.n24)))+'cm']);
    if(d.av)rows.push(['雪崩要因',`<span data-tip="avlv" tabindex="0" aria-label="雪崩の気象要因 4段階の意味"><span class="avn av${d.av.lv}">${AV_LV[d.av.lv]}</span></span>`]);
    if(rv&&d.rain48!=null)rows.push(['前の2日の雨',r0(d.rain48)+'mm']);
    if(ky&&d.wave!=null)rows.push(['波（最大）',r1(d.wave)+'m']);
    const lv=d.j.lv,on=d.d===selDay;
    const I=dayInfo(d.d);
    return `<article class="day ${I.cls}${on?' on':''}" data-d="${d.d}" role="button" tabindex="0" aria-expanded="${on}" aria-controls="dayDet" aria-label="${d.md}(${d.w}) の1時間ごとの予報を${on?'閉じる':'見る'}"><div class="dd w${I.wc}"><span class="dd2">${I.tag?`<em class="dtag${I.today?' now':''}">${I.tag}</em>`:'<em class="dtag none">&nbsp;</em>'}<span>${d.md}(${d.w}${I.hol?'・祝':''})</span></span><span class="more">${on?'▲':'▼'}</span></div>
      <div class="wxr"><svg class="wi" aria-hidden="true"><use href="#i-${d.wx.k}"/></svg><span>${d.wx.t}</span></div>
      <div class="tmp"><b>${r0(d.tmax)}</b> / ${r0(d.tmin)}°</div>
      <dl>${rows.map(([a,b])=>`<div class="r"><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
      <div class="jd">${lv==null?'判定なし':badge(lv)+' '+LV[lv]}</div>
      ${mt&&d.winter!==isWinter()?`<div class="sz">${d.winter?'雪山':'登山（無雪期）'}の基準で判定</div>`:''}
      ${d.j.why.length?`<ul class="why">${d.j.why.map(w=>`<li class="${w.l<0?'lm':''}">${esc(w.t)}</li>`).join('')}</ul>`:''}
      ${relRow(d.d)}
    </article>`;
  }).join('');
  renderDayDet();
}
/* 時刻（小数の時間）→「6:45」 */
const hm=h=>{const m=Math.round(h*60);return `${Math.floor(m/60)}:${pad2(m%60)}`;};
/* ---------- 1日の詳細（1時間ごとの表） ---------- */
let selDay=null;
const WXK={'晴れ':'sun','晴れ時々曇り':'partly','曇り':'cloud','霧':'fog','雨':'rain','雪':'snow','雷雨':'thunder'};
function renderDayDet(){
  const box=$('#dayDet');
  const k=cur&&selDay?cur.days.findIndex(d=>d.d===selDay):-1;
  if(k<0){box.hidden=true;box.innerHTML='';return;}
  const d=cur.days[k],s=cur.spot,A=ACT[s.act],H=cur.H.slice(k*24,k*24+24),mt=s.act==='mtn',ky=s.act==='kayak',TH=thrOf(s);
  const v0=x=>x==null?'—':x<0.05?'0':r1(x);
  /* 列の順番：大事なもの（判定に使うもの）を左に。スマホでは右の列は横にスクロール */
  const hot=(v,t)=>v!=null&&v>=t?` class="hi"`:'';
  const wc=(v,dd)=>v==null?'—':`<span class="wdc">${arw(dd)}<span class="wdn">${dir16(dd)}</span><b>${r0(v)}</b></span>`;
  const cT=['時刻',h=>`${h.hr}時`,'th'],
    cW=['天気',h=>{const t=hourWx(h);return t?`<span class="hw" title="${t}"><svg class="wi" aria-hidden="true"><use href="#i-${WXK[t]||'cloud'}"/></svg><span class="hwt">${t}</span></span>`:'—';}],
    cTe=['気温<br><small>℃</small>',h=>r1(h.temp)],
    cF=['体感<br><small>℃</small>',h=>r0(h.feel)],
    cR=['雨<br><small>mm</small>',h=>v0(h.rain)],
    cS=['雪<br><small>cm</small>',h=>v0(h.snowCm)],
    cP=['降水<br>確率',h=>h.pp==null?'—':r0(h.pp)+'%'];
  let C;
  if(mt)C=[cT,cW,['稜線の風<br><small>向き・m/s</small>',h=>wc(h.ridge,h.rdir),null,h=>hot(h.ridge,TH.v)],cS,cR,cTe,cF,['地上の風<br><small>向き・m/s</small>',h=>wc(h.wind,h.wdir)],cP,['0℃高度<br><small>m</small>',h=>h.fl==null?'—':fmtE(Math.round(h.fl/10)*10)]];
  else{
    const cWd=['風<br><small>向き・m/s</small>',h=>wc(h.wind,h.wdir),null,h=>TH.k==='平均'?hot(h.wind,TH.v):''],cG=['瞬間<br><small>m/s</small>',h=>r0(h.gust),null,h=>TH.k==='瞬間'?hot(h.gust,TH.v):''];
    const cWv=ky&&H.some(h=>h.wave!=null)?['波<br><small>m</small>',h=>h.wave==null?'—':r1(h.wave),null,h=>hot(h.wave==null?null:Math.round(h.wave*10)/10,WAVE.warn)]:null;
    C=(s.act==='camp'||s.act==='town')?[cT,cW,cR,cTe,cWd,cG,cS,cP]:[cT,cW,cWd,cG,cWv,cR,cTe,cS,cP].filter(Boolean);
  }
  const inWin=hr=>hr>=A.win[0]&&hr<=A.win[1];
  let t=`<thead><tr>${C.map(c=>`<th scope="col">${c[0]}</th>`).join('')}</tr></thead><tbody>`;
  for(const h of H){t+=`<tr class="${inWin(h.hr)?'win':''}">`+C.map(c=>c[2]==='th'?`<th scope="row">${c[1](h)}</th>`:`<td${c[3]?c[3](h):''}>${c[1](h)}</td>`).join('')+'</tr>';}
  t+='</tbody>';
  const lv=d.j.lv,wh=A.win[1]>23?`${A.win[0]}時〜翌朝${A.win[1]-24}時`:`${A.win[0]}〜${A.win[1]}時`;
  box.innerHTML=`<div class="ddh"><h4>${esc(s.name)}　${d.md}(${d.w}) の1時間ごと</h4><button type="button" class="btn" id="ddClose">閉じる</button></div>
    <p class="ddj">${lv==null?'判定なし':badge(lv)+' <b>'+LV[lv]+'</b>'}　${esc(d.j.why.map(w=>w.t).join('、')||'')}</p>
    ${(()=>{const x=det&&relOf(det.D.j,s).get(d.d);return x?relHtml(x,'ddr'):'';})()}
    ${skillLine(s,k)}
    ${vrfLine(s,d,k)}
    ${cur.sun[d.d]?`<p class="ddj">日の出 <b>${hm(cur.sun[d.d][0])}</b>　日の入り <b>${hm(cur.sun[d.d][1])}</b></p>`:''}
    <p class="snote">色つき＝判定の時間帯。赤字＝風${TH.v}m/s以上${ky&&s.water==='sea'?`・波${WAVE.warn}m以上`:''}</p>
    <div class="scroll"><table class="hrs">${t}</table></div>`;
  box.hidden=false;
  $('#ddClose').onclick=()=>{const c=document.querySelector(`.day[data-d="${selDay}"]`);selDay=null;renderDays();if(c){const n=document.querySelector(`.day[data-d="${c.dataset.d}"]`);if(n)n.focus();}};
}
function toggleDay(dd){
  selDay=selDay===dd?null:dd;renderDays();if(selDay&&!vrf)loadVrf().then(()=>{if(selDay)renderDayDet();});
  const c=document.querySelector(`.day[data-d="${dd}"]`);if(c)c.focus({preventScroll:true});
  if(selDay)requestAnimationFrame(()=>$('#dayDet').scrollIntoView({block:'nearest'}));
}
function nice(lo,hi,cnt){if(hi-lo<1e-9)hi=lo+1;const raw=(hi-lo)/cnt,p=10**Math.floor(Math.log10(raw)),st=[1,2,2.5,5,10].map(m=>m*p).find(x=>x>=raw-1e-12);
  const a=Math.floor(lo/st)*st,b=Math.ceil(hi/st)*st,t=[];for(let v=a;v<=b+st/1e6;v+=st)t.push(Math.round(v*1e6)/1e6);return {lo:a,hi:b,t};}
function drawMG(){
  const box=$('#mg');if(!cur||!cur.H.length){box.innerHTML='';geo=null;return;}
  const H=cur.H,n=H.length,s=cur.spot,TH=thrOf(s),nd=cur.days.length;
  /* 積雪があるときは、右側に積雪の深さの目盛りを置くので、全部のグラフの右余白を広げる（時間の位置をそろえるため） */
  const dMax=Math.max(0,...H.map(h=>h.depth||0)),showD=dMax>=0.5;
  const W=Math.max(280,box.clientWidth),ml=40,mr=showD?34:10,iw=W-ml-mr,bw=iw/n,pt=8,pb=6;
  const X=i=>ml+i*bw,XC=i=>ml+(i+.5)*bw,f1=v=>(+v).toFixed(1);
  geo={ml,bw,n,XC};
  const nights=[];cur.days.forEach((d,k)=>{const z=cur.sun[d.d]||[6,17];nights.push([k*24,k*24+z[0]],[k*24+z[1],k*24+24]);});
  const nowOk=cur.nowI!=null&&cur.nowI<n;
  const frame=(h,yS,ticks)=>{let o='';
    for(const [a,b] of nights){const x0=X(Math.max(0,a)),x1=X(Math.min(n,b));if(x1>x0)o+=`<rect x="${f1(x0)}" y="${pt}" width="${f1(x1-x0)}" height="${h-pt-pb}" class="night"/>`;}
    for(const t of ticks){const y=f1(yS(t));o+=`<line x1="${ml}" x2="${W-mr}" y1="${y}" y2="${y}" class="${t===0?'base':'grid'}"/><text x="${ml-6}" y="${f1(yS(t)+4)}" text-anchor="end" class="tick">${t}</text>`;}
    for(let k=1;k<nd;k++)o+=`<line x1="${f1(X(k*24))}" x2="${f1(X(k*24))}" y1="${pt}" y2="${h-pb}" class="dayl"/>`;
    if(nowOk)o+=`<line x1="${f1(X(cur.nowI))}" x2="${f1(X(cur.nowI))}" y1="${pt}" y2="${h-pb}" class="now"/>`;
    return o;};
  const line=(k,yS)=>{let d='',on=false;H.forEach((h,i)=>{const v=h[k];if(v==null){on=false;return;}d+=(on?'L':'M')+f1(XC(i))+' '+f1(yS(v));on=true;});return d;};
  const svg=(h,body,label)=>`<svg width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" role="img" aria-label="${label}">${body}<line class="xh" x1="0" x2="0" y1="${pt}" y2="${h-pb}" visibility="hidden"/></svg>`;
  const chart=(title,leg,sv)=>`<div class="ch"><div class="chh"><h4>${title}</h4>${leg||''}</div>${sv}</div>`;
  const key=(cls,t)=>`<span class="key"><i class="sw ${cls}"></i>${t}</span>`;
  const thr=(yS,v)=>{const y=f1(yS(v));return `<line x1="${ml}" x2="${W-mr}" y1="${y}" y2="${y}" class="thr"/>`;};
  let out='';
  {let o='';const wide=bw*24>=80;
    cur.days.forEach((d,k)=>{const I=dayInfo(d.d);if(I.off)o+=`<rect x="${f1(X(k*24)+1)}" y="1" width="${f1(bw*24-2)}" height="22" rx="4" class="offbg${I.wc===6?' sat':''}"/>`;o+=`<text x="${f1(X(k*24+12))}" y="16" text-anchor="middle" class="dl w${I.wc}">${wide?`${I.today&&bw*24>=110?'今日 ':''}${d.md}(${d.w})`:I.today?'今日':`${d.md.split('/')[1]}(${d.w})`}</text>`;if(k)o+=`<line x1="${f1(X(k*24))}" x2="${f1(X(k*24))}" y1="2" y2="24" class="dayl"/>`;});
    out+=`<svg class="strip" width="${W}" height="24" viewBox="0 0 ${W} 24" aria-hidden="true">${o}</svg>`;}
  {const v=H.map(h=>h.temp).filter(x=>x!=null);
    if(v.length){let lo=Math.min(...v),hi=Math.max(...v);if(lo>0&&lo<5)lo=0;if(hi<0&&hi>-5)hi=0;
      const k=nice(lo-1,hi+1,4),h=150,yS=x=>pt+(h-pt-pb)*(1-(x-k.lo)/(k.hi-k.lo));
      out+=chart('気温（℃）','',svg(h,frame(h,yS,k.t)+`<path d="${line('temp',yS)}" class="ln tmp"/>`,'時間ごとの気温'));}}
  {/* 雨（mm）と雪（cm）は単位が違うので、別々のグラフにする */
    const B=bw<4?3:1,bins=[],per=B===3?'3時間':'時間';
    for(let i=0;i<n;i+=B){let r=0,sn=0;for(let j=i;j<Math.min(n,i+B);j++){r+=H[j].rain||0;sn+=H[j].snowCm||0;}bins.push([i,r,sn]);}
    const bwB=bw*B,cw=Math.min(24,Math.max(1,bwB-(bwB>6?2:1)));
    /* 積雪の深さ：薄い色の面を棒の後ろに重ねる。目盛りは右側で、左の目盛り線と同じ高さに数字を置く */
    const depthArea=(h,yS,k)=>{const m=k.t.length-1,step=[1,2,5,10,15,20,25,30,40,50,60,75,100,150,200,300].find(q=>q*m>=dMax*1.2)||Math.ceil(dMax*1.2/m),hi=step*m,yD=v=>pt+(h-pt-pb)*(1-v/hi),y0=f1(yD(0));
      let area='',top='',seg=[];
      const flush=()=>{if(seg.length){const p=seg.map(i=>f1(XC(i))+' '+f1(yD(H[i].depth))).join('L');area+=`M${f1(XC(seg[0]))} ${y0}L${p}L${f1(XC(seg[seg.length-1]))} ${y0}Z`;top+='M'+p;seg=[];}};
      H.forEach((q,i)=>{if(q.depth==null)flush();else seg.push(i);});flush();
      let ax=`<text x="${W-2}" y="${h}" text-anchor="end" class="dtick">cm</text>`;
      k.t.forEach(t=>{ax+=`<text x="${W-mr+5}" y="${f1(yS(t)+4)}" class="dtick">${Math.round(t/k.hi*hi)}</text>`;});
      return {under:`<path d="${area}" class="dpa"/><path d="${top}" class="dpl"/>`,axis:ax};};
    const bars=(idx,cls,min)=>{const k=nice(0,Math.max(min,...bins.map(b=>b[idx])),3),d=cls==='snow'&&showD,h=d?140:110,yS=x=>pt+(h-pt-pb)*(1-x/k.hi);let o='';
      for(const b of bins){const v=b[idx];if(v<0.05)continue;const top=yS(v),y0=yS(0);o+=`<rect x="${f1(X(b[0])+(bwB-cw)/2)}" y="${f1(top)}" width="${f1(cw)}" height="${f1(Math.max(.6,y0-top))}" class="${cls}"/>`;}
      const D=d?depthArea(h,yS,k):{under:'',axis:''};
      return svg(h,frame(h,yS,k.t)+D.under+o+D.axis,cls==='rain'?'時間ごとの雨の量':d?'時間ごとの雪の量と積雪の深さ':'時間ごとの雪の量');};
    out+=chart(`雨（mm/${per}）`,'',bars(1,'rain',1));
    /* いまの降雪：この1時間・今日0時から・直近24時間（予報モデル）と、近くのアメダスの実測 */
    const iNow=nowOk?Math.floor(cur.nowI):null,cmv=v=>v==null?'—':v<0.05?'0':v<10?r1(v):r0(v);
    const nowCm=iNow!=null&&H[iNow]?H[iNow].snowCm:null,today=iNow!=null?sumN(H.slice(0,iNow+1),'snowCm'):null;
    const sm=det?snowSums(det.D.j,s,model):null,p24=sm?sm.p[2]:null;
    const ob=snowObs&&snowObs.id===s.id?snowObs.o:null;
    /* 積雪の深さを数字でも読めるように、時刻をそろえた行を下に置く */
    const hasD=H.some(h=>h.depth!=null);
    const depthRow=()=>{if(!hasD)return '';const need=String(Math.round(Math.max(...H.map(h=>h.depth||0)))).length*7+6,st=[3,6,12,24].find(q=>bw*q>=Math.max(need,bw*24>=80?30:need))||24,off=st===24?12:0;let o='';
      for(let i=off||st;i<n;i+=st){const v=H[i].depth;o+=`<text x="${f1(XC(i))}" y="17" text-anchor="middle" class="sdv">${v==null?'—':r0(v)}</text>`;}
      return `<svg class="strip sdrow" width="${W}" height="26" viewBox="0 0 ${W} 26" role="img" aria-label="時間ごとの積雪深（cm）"><rect x="${ml}" y="2" width="${f1(iw)}" height="22" rx="4" class="sdbg"/><text x="${ml-4}" y="17" text-anchor="end" class="tick">積雪</text>${o}<line class="xh" x1="0" x2="0" y1="2" y2="24" visibility="hidden"/></svg>`;};
    if(bins.some(b=>b[2]>=0.05)||p24>=0.05||(ob&&ob.s24>0)||H.some(h=>h.depth>=0.5)||isWinter()){
      /* 直近24時間・実測の数字は上の「いまの積雪と降雪」の表にあるので、ここは今日の合計だけ */
      let info=`<div class="snownow"><span>今日<b>${cmv(today)}</b>cm</span></div>`;
      let sv=bars(2,'snow',2);
      if(nowOk){const x=X(cur.nowI),left=x>W-90;sv=sv.replace('<line class="xh"',`<text x="${f1(x+(left?-5:5))}" y="${pt+12}" text-anchor="${left?'end':'start'}" class="snowl">いま ${cmv(nowCm)}cm/時</text><line class="xh"`);}
      const alt=hasD&&H[0].depthAlt?'（このモデルに値がないため「おまかせ」の値）':'';
      const leg=key('snow','降雪（左）')+(showD?key('depth',`積雪（右）${alt}`):'');
      out+=chart(`雪（cm/${per}）`,leg,info+sv+depthRow());}}
  {const mt=s.act==='mtn',k1=mt?'ridge':'wind',k2=mt?'wind':'gust',has2=H.some(h=>h[k2]!=null);
    const v=H.flatMap(h=>[h[k1],has2?h[k2]:null]).filter(x=>x!=null);
    if(v.length){const k=nice(0,Math.max(TH.v*1.15,...v),3),h=130,yS=x=>pt+(h-pt-pb)*(1-x/k.hi);
      let o=frame(h,yS,k.t)+thr(yS,TH.v)+`<path d="${line(k1,yS)}" class="ln wnd"/>`;
      if(has2)o+=`<path d="${line(k2,yS)}" class="ln wnd gst"/>`;
      const leg=(mt?key('wnd','稜線（山の標高）')+(has2?key('wnd dash','地上（ふもと付近）'):''):(has2?key('wnd','平均')+key('wnd dash','瞬間'):''))+key('thrk',`注意の目安 ${TH.v}m/s（${TH.k}）`);
      /* 風向きの矢印（矢印の向きに風が吹く） */
      const kd=mt?'rdir':'wdir',st=[3,6,12,24].find(q=>bw*q>=18)||24;let ar='';
      for(let i=Math.floor(st/2);i<n;i+=st){const dd=H[i][kd];if(dd==null)continue;ar+=`<path d="M0 -6V5M-3.5 1.5L0 5.5 3.5 1.5" class="arw" transform="translate(${f1(XC(i))} 12) rotate(${Math.round(dd)})"><title>${dir16(dd)}</title></path>`;}
      const arS=ar?`<svg class="strip" width="${W}" height="24" viewBox="0 0 ${W} 24" role="img" aria-label="${mt?'稜線の':''}風向き"><text x="${ml-6}" y="16" text-anchor="end" class="tick">向き</text>${ar}</svg>`:'';
      out+=chart('風速（m/s）',leg,svg(h,o,'時間ごとの風速')+arS);}}
  {const v=H.map(h=>h.wave).filter(x=>x!=null);
    if(v.length){const k=nice(0,Math.max(1,...v),2),h=100,yS=x=>pt+(h-pt-pb)*(1-x/k.hi);
      out+=chart('波の高さ（m）',key('thrk',`注意の目安 ${WAVE.warn}m`),svg(h,frame(h,yS,k.t)+thr(yS,WAVE.warn)+`<path d="${line('wave',yS)}" class="ln wav"/>`,'時間ごとの波の高さ'));}}
  {let o='';const per=bw*24,hs=per>=130?[6,12,18]:per>=64?[12]:[];
    cur.days.forEach((d,k)=>hs.forEach(hh=>{o+=`<text x="${f1(X(k*24+hh))}" y="12" text-anchor="middle" class="tick">${hh}時</text>`;}));
    if(nowOk)o+=`<text x="${f1(X(cur.nowI))}" y="26" text-anchor="middle" class="nowl">今</text>`;
    out+=`<svg class="strip" width="${W}" height="30" viewBox="0 0 ${W} 30" aria-hidden="true">${o}</svg>`;}
  box.innerHTML=out+'<div class="tip" id="tip" hidden></div>';
}
function showTip(e){
  if(!cur||!geo)return;const box=$('#mg'),tip=$('#tip');if(!tip)return;
  const r=box.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top,i=Math.floor((px-geo.ml)/geo.bw);
  if(i<0||i>=geo.n){hideTip();return;}
  const h=cur.H[i],s=cur.spot,L=dlabel(h.d),x=geo.XC(i).toFixed(1);
  box.querySelectorAll('.xh').forEach(l=>{l.setAttribute('x1',x);l.setAttribute('x2',x);l.setAttribute('visibility','visible');});
  const rows=[`<b>${L.md}(${L.w}) ${h.hr}時</b>　${hourWx(h)}`];
  if(h.temp!=null)rows.push(`気温 ${r1(h.temp)}℃`+(h.feel!=null&&h.temp-h.feel>=2?`（体感 ${r0(h.feel)}℃）`:''));
  const p=(h.rain||0)+(h.snowW||0);
  rows.push(p<0.05?'降水なし':[h.rain>=0.05?`雨 ${r1(h.rain)}mm`:'',h.snowW>=0.05?`雪 ${r1(h.snowCm)}cm`:''].filter(Boolean).join('・'));
  if(h.depth!=null&&(h.depth>=0.5||isWinter(h.d)))rows.push(`積雪の深さ 約${r0(h.depth)}cm（推定）`);
  if(h.pp!=null)rows.push(`降水確率 ${r0(h.pp)}%`);
  if(s.act==='mtn'){if(h.ridge!=null)rows.push(`稜線の風 ${dir16(h.rdir)} ${r0(h.ridge)}m/s`);if(h.wind!=null)rows.push(`地上の風 ${dir16(h.wdir)} ${r0(h.wind)}m/s`);}
  else if(h.wind!=null)rows.push(`風 ${dir16(h.wdir)} ${r0(h.wind)}m/s`+(h.gust!=null?`（瞬間 ${r0(h.gust)}m/s）`:''));
  if(s.act==='mtn'&&h.fl!=null)rows.push(`0℃高度 ${fmtE(Math.round(h.fl/10)*10)}m`);
  if(h.wave!=null)rows.push(`波 ${r1(h.wave)}m`);
  tip.innerHTML=rows.map(t=>`<div>${t}</div>`).join('');tip.hidden=false;
  const tw=tip.offsetWidth,th=tip.offsetHeight,bwid=box.clientWidth,bh=box.clientHeight;
  let lx=px+14;if(lx+tw>bwid)lx=px-tw-14;if(lx<0)lx=Math.max(0,Math.min(bwid-tw,px-tw/2));
  let ty=py-th-12;if(ty<0)ty=py+16;ty=Math.max(0,Math.min(ty,bh-th));
  tip.style.left=lx+'px';tip.style.top=ty+'px';
}
function hideTip(){const tip=$('#tip');if(tip)tip.hidden=true;$('#mg').querySelectorAll('.xh').forEach(l=>l.setAttribute('visibility','hidden'));}
const CMP={
  pr:{k:'pr',steps:[0.5,2,5,10,20,40],sp:SPREAD.pr,f:v=>v<0.05?'0':r1(v),r:f1p,u:'mm/日'},
  snow:{k:'snow',steps:[0.5,2,5,10,20,40],sp:[3,10],f:v=>v<0.5?'0':r0(v),r:f0,u:'cm/日'},
  wind:{k:'wind',steps:[3,6,9,12,15,20],sp:SPREAD.wind,f:r0,r:r0,u:'m/s'},
};
function renderCmp(){
  if(!cur||!det)return;const s=cur.spot,c=CMP[cmpM],dates=cur.days.map(d=>d.d);
  const rows=MODELS.slice(1).map(m=>{const dm=modelDays(det.D.j,s,m.id);return {m,v:dates.map(d=>{const x=dm.get(d);return x?num(x[c.k]):null;})};});
  const wh=ACT[s.act].win,unit=cmpM==='wind'?`${s.act==='mtn'?'稜線の':''}風・m/s`:c.u;
  let h=`<thead><tr><th scope="col" class="u">${unit}</th>${dates.map(d=>{const I=dayInfo(d);return `<th scope="col" class="w${I.wc} ${I.cls}">${dayHead(d,true)}</th>`;}).join('')}</tr></thead><tbody>`;
  for(const r of rows){h+=`<tr><th scope="row">${r.m.sh}<small>${r.m.sub}</small></th>`+r.v.map(v=>v==null?'<td class="na">欠測</td>':`<td${tint(v,c.steps)}>${c.f(v)}</td>`).join('')+'</tr>';}
  const rg=dates.map((d,k)=>rangeOf(rows.map(r=>r.v[k]),rows.length));
  /* 一致度：4つのモデルがそろった日だけ。差（最大−最小）で 高い＝緑、ふつう＝黄、低い＝赤 */
  h+='<tr class="agree"><th scope="row">モデル間<br>の一致度</th>'+rg.map(r=>{if(!r.full)return '<td class="na">—</td>';const a=gradeOf(r.hi-r.lo,c.sp);return `<td><span class="ag ag${a}">${AGL[a]}</span></td>`;}).join('')+'</tr>';
  $('#cmp').innerHTML=h+'</tbody>';
  /* 色の見本と一致度の説明は、ページ下の「画面の見方」にまとめた */
  $('#cmpLeg').innerHTML=cmpM==='wind'?`<p class="snote">${wh[0]}時〜${wh[1]>23?'翌朝'+(wh[1]-24):wh[1]}時の最大</p>`:'';
}
/* 一致度の表示：言葉と、予報の最小〜最大（数字）。差が大きい項目は強調する */
function relHtml(x,cls){
  /* 「4つの予報の最小〜最大」の説明は、ページ下の「画面の見方」に。欠けた予報があるときだけ、ここに書く */
  const cap=x.miss.length?'<div class="rcap">そろっている予報の最小〜最大</div>':'';
  const head=x.lv==null?'<span class="ag agx">出せません</span>':`<span class="ag ag${x.lv}">${AGL[x.lv]}</span>`;
  const rs=relRanges(x).map(r=>`<span class="rg${r.g?' g'+r.g:''}">${r.t}${r.g===2?'<b>差が大きい</b>':r.g===1?'<b>少し差</b>':''}</span>`);
  if(cls==='ppd')return `<div class="ppd">一致度 ${head}${cap}<div class="rgs">${rs.slice(0,2).join('')}</div>${x.lv==null?`<div class="muted">${x.why}</div>`:''}</div>`;
  return `<div class="${cls}"><div class="rh">一致度${head}</div>${cap}<div class="rgs">${(cls==='relr'?rs.slice(0,2):rs).join('')}</div>${x.lv==null?`<div class="rn">${x.why}</div>`:''}</div>`;
}

/* ---------- 予報の当たり具合（過去60日の答え合わせ） ---------- */
const LEADS=[1,3,5],skillCache=new Map();
let skill=null,skillSeq=0;
const skKey=s=>[(+s.lat).toFixed(3),(+s.lon).toFixed(3),Math.round(s.elev)].join('|');
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
function calcSkill(j){
  const h=j.hourly,ms=MODELS.slice(1),n=Math.floor(h.time.length/24);
  /* 日ごとの値：最高気温・降水量の合計・地上の最大風速。24時間そろった日だけ */
  const daily=(key,f)=>{const a=h[key]||[],out=[];for(let d=0;d<n;d++){const v=a.slice(d*24,d*24+24).filter(x=>x!=null);out.push(v.length===24?f(v):null);}return out;};
  const mx=v=>Math.max(...v),sum=v=>v.reduce((x,y)=>x+y,0);
  const V={t:['temperature_2m',mx],p:['precipitation',sum],w:['wind_speed_10m',mx]};
  /* 答え：4つのモデルの「その日のいちばん新しい計算」の平均 */
  const truth={};
  for(const [k,[v,f]] of Object.entries(V)){const per=ms.map(m=>daily(`${v}_${m.id}`,f));truth[k]=Array.from({length:n},(_,d)=>{const x=per.map(a=>a[d]);return x.some(y=>y==null)?null:mean(x);});}
  const res={};
  for(const L of LEADS){
    res[L]=ms.map(m=>{
      const fc={};for(const [k,[v,f]] of Object.entries(V))fc[k]=daily(`${v}_previous_day${L}_${m.id}`,f);
      const et=[],ew=[];let days=0,hit=0,wet=0,missed=0,dry=0,false_=0;
      for(let d=0;d<n;d++){
        if(fc.t[d]!=null&&truth.t[d]!=null)et.push(Math.abs(fc.t[d]-truth.t[d]));
        if(fc.w[d]!=null&&truth.w[d]!=null)ew.push(Math.abs(fc.w[d]-truth.w[d]));
        if(fc.p[d]!=null&&truth.p[d]!=null){days++;const a=fc.p[d]>=1,b=truth.p[d]>=1;if(a===b)hit++;if(b){wet++;if(!a)missed++;}else{dry++;if(a)false_++;}}
      }
      return {m,t:mean(et),w:mean(ew),days,hit:days?hit/days:null,wet,missed,dry,false_};
    });
  }
  return res;
}
function skillAvg(L){
  const a=skill&&skill.res&&skill.res[L];if(!a)return null;
  const g=k=>mean(a.map(x=>x[k]).filter(v=>v!=null));
  const days=Math.max(...a.map(x=>x.days));if(!days)return null;
  return {hit:g('hit'),t:g('t'),w:g('w'),missed:mean(a.filter(x=>x.wet).map(x=>x.missed/x.wet)),false_:mean(a.filter(x=>x.dry).map(x=>x.false_/x.dry)),days};
}
const pct=v=>v==null?'—':Math.round(v*100)+'%';
const pm=(v,u)=>v==null?'—':'±'+(Math.round(v*10)/10)+u;
/* 1日の詳細に出す1行。k＝何日先か */
function skillLine(s,k){
  if(!k||!skill||skill.key!==skKey(s)||!skill.res)return '';
  const L=k<2?1:k<4?3:5,a=skillAvg(L);if(!a)return '';
  return `<p class="skl">過去60日の実績（<b>${L}日先</b>の予報）：雨・雪の有無が合った日 <b>${pct(a.hit)}</b> ／ 最高気温のずれ 平均<b>${pm(a.t,'℃')}</b> ／ 地上の最大風速のずれ 平均<b>${pm(a.w,'m/s')}</b></p>`;
}
/* 60日分の答え合わせは消費が大きい（約41回分）ので、「予報の当たり具合」を開いたときだけ取る */
function skillOpen(){
  const s=spotById(sel);if(!s)return;
  if($('#hSkill').open){loadVrf().then(renderVrf);loadSkill(s);return;}
  $('#vrf').innerHTML='';
  if(skill&&skill.key!==skKey(s)){skillSeq++;skill=null;$('#skill').innerHTML='';}
}
$('#hSkill').addEventListener('toggle',()=>{if($('#hSkill').open)skillOpen();});
async function loadSkill(s){
  const key=skKey(s),box=$('#skill'),my=++skillSeq;
  if(skill&&skill.key===key&&skill.res){renderSkill();return;}
  skill=null;box.innerHTML='<p class="wait">過去60日の予報を集めて、答え合わせをしています…</p>';
  try{
    let res=skillCache.get(key);
    if(!res){
      const vars=['temperature_2m','precipitation','wind_speed_10m'].flatMap(v=>[v,...LEADS.map(L=>`${v}_previous_day${L}`)]);
      const j=(await Api.get({base:'prev',pts:[s],hourly:vars,models:MODELS.slice(1).map(m=>m.id),q:{timezone:'auto',wind_speed_unit:'ms',past_days:60,forecast_days:0},keep:24*3600e3})).list[0];
      res=calcSkill(j);skillCache.set(key,res);
    }
    if(my!==skillSeq)return;skill={key,res};renderSkill();renderDayDet();
  }catch(e){if(my===skillSeq)box.innerHTML=`<p class="err">答え合わせのデータを取得できませんでした（${esc(window.NatureApi.msg(e))}）。</p>`;}
}
/* ---------- 実測との比較（気象庁アメダス） ----------
   tools/verify.mjs が毎日作る data/verify/index.json を読むだけ（Open-Meteo の取得は使わない）。
   観測所はふもとにしかないので、山の上の答え合わせではない。補正後の気温は参考で、判定には使わない */
let vrf=null,vrfP=null;
function loadVrf(){return vrfP||(vrfP=fetch('data/verify/index.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json();}).then(j=>vrf=j).catch(()=>{vrfP=null;return null;}));}
/* いちばん近い観測所（40km以内。標高の近さも少し見る） */
function vrfSt(s){
  if(!vrf)return null;let b=null;
  for(const t of vrf.st){const km=window.NatureDrive.hav(+s.lat,+s.lon,t.lat,t.lon);if(km>40)continue;const v=km+Math.abs(s.elev-t.alt)/30;if(!b||v<b.v)b={t,km,v,dz:s.elev-t.alt};}
  return b;
}
/* 補正に使える「ずれ」（予報−実測の平均）。k＝何日先か。30日分たまっていて、観測所と近く、標高差が300m以内のときだけ */
function vrfFix(s,k){
  if(s.act==='mtn')return null;const b=vrfSt(s);if(!b||b.km>25||Math.abs(b.dz)>300)return null;
  const L=k<=1?1:k===2?2:k===3?3:k<=5?5:7,a=b.t.m[model]&&b.t.m[model][L];return a&&a[0]>=30?{x:a[1],n:a[2],L,b}:null;
}
const fixT=(t,b)=>t==null||b==null?null:t-b;
/* 1日の詳細に出す1行 */
function vrfLine(s,d,k){const f=vrfFix(s,k);if(!f||d.tmax==null)return '';
  return `<p class="skl">補正後の気温（参考）：最高 <b>${r1(fixT(d.tmax,f.x))}℃</b>・最低 <b>${r1(fixT(d.tmin,f.n))}℃</b><small>（予報は ${r1(d.tmax)}℃・${r1(d.tmin)}℃）</small></p>`;}
const sgn=(v,hi,lo)=>v==null||Math.abs(v)<.05?'':`<small>${v>0?hi:lo} ${Math.abs(Math.round(v*10)/10)}</small>`;
function renderVrf(){
  const box=$('#vrf'),s=spotById(sel);if(!box||!s)return;
  if(!vrf||!vrf.days){box.innerHTML='';return;}
  const b=vrfSt(s);if(!b){box.innerHTML='<h4>実測との比較</h4><p class="note">40km以内に、比べられる観測所がありません。</p>';return;}
  const far=s.act==='mtn'||Math.abs(b.dz)>300,md=d=>+d.slice(5,7)+'/'+ +d.slice(8,10);
  const cells=a=>`<td><b>${pm(a[3],'℃')}</b>${sgn(a[1],'高め','低め')}</td><td>${pm(a[4],'℃')}${sgn(a[2],'高め','低め')}</td><td>${pm(a[7],'m/s')}${sgn(a[6],'強め','弱め')}</td><td>${a[8]?pct(a[9]/a[8]):'—'}</td><td>${a[14]>=5?pm(a[16],'cm')+sgn(a[15],'多め','少なめ'):'—'}</td>`;
  const head=h=>`<thead><tr><th scope="col">${h}</th><th scope="col">最高<br>気温</th><th scope="col">最低<br>気温</th><th scope="col">最大<br>風速</th><th scope="col">雨雪の<br>的中</th><th scope="col">24時間<br>降雪</th></tr></thead>`;
  const row=(h,a)=>a&&a[0]?`<tr><th scope="row">${h}</th>${cells(a)}</tr>`:'';
  const fx=cur&&cur.spot.id===s.id?cur.days.slice(0,7).map((d,k)=>{const f=vrfFix(s,k);return f&&d.tmax!=null?`<tr><th scope="row">${d.md}(${d.w})</th><td>${r1(d.tmax)} / ${r1(d.tmin)}</td><td><b>${r1(fixT(d.tmax,f.x))} / ${r1(fixT(d.tmin,f.n))}</b></td></tr>`:'';}).join(''):'';
  const ml=(MODELS.find(m=>m.id===model)||MODELS[0]).sh||'おまかせ';
  box.innerHTML=`<h4>実測との比較<small>${far?'ふもとでの検証':'近くの観測所での検証'}</small></h4>
    <p class="thsum">${esc(b.t.n)}（${b.t.alt}m・${Math.round(b.km)}km）　${md(vrf.from)}〜${md(vrf.to)}の${vrf.days}日分${far?'。山の上には観測がありません':''}</p>
    <div class="scroll"><table class="tht skt vrt">${head('何日前の<br>予報')}<tbody>${vrf.leads.map(L=>row(L+'日前',b.t.m.best_match[L])).join('')}</tbody></table></div>
    <details class="runs"><summary>モデルごと（3日前の予報）</summary><div class="scroll"><table class="tht skt vrt">${head('モデル')}<tbody>${MODELS.map(m=>row(m.sh||'おまかせ',(b.t.m[m.id]||{})[3])).join('')}</tbody></table></div></details>
    ${fx?`<details class="runs"><summary>補正後の気温（参考）</summary><div class="scroll"><table class="tht"><thead><tr><th scope="col">日</th><th scope="col">予報 ℃<br><small>${esc(ml)}</small></th><th scope="col">補正後 ℃</th></tr></thead><tbody>${fx}</tbody></table></div><p class="note">${esc(b.t.n)}で出ていた、いつものずれを引いた値です。◎△×の判定には使っていません。</p></details>`:''}`;
}
function renderSkill(){
  const box=$('#skill');if(!skill||!skill.res)return;
  if(!skillAvg(1)){box.innerHTML='<p class="note">この場所は、答え合わせに使えるデータが足りません。</p>';return;}
  const rows=LEADS.map(L=>{const a=skillAvg(L);return a?`<tr><th scope="row">${L}日先</th><td><b>${pct(a.hit)}</b></td><td>${pct(a.missed)}</td><td>${pct(a.false_)}</td><td>${pm(a.t,'℃')}</td><td>${pm(a.w,'m/s')}</td></tr>`:'';}).join('');
  const m3=skill.res[3].filter(x=>x.days);
  const best=(k,high)=>{const v=m3.filter(x=>x[k]!=null);if(!v.length)return '—';const top=v.reduce((a,b)=>(high?b[k]>a[k]:b[k]<a[k])?b:a);return top.m.sh;};
  const per=m3.map(x=>`<tr><th scope="row">${x.m.sh}</th><td>${pct(x.hit)}</td><td>${pm(x.t,'℃')}</td><td>${pm(x.w,'m/s')}</td></tr>`).join('');
  const a3=skillAvg(3);
  box.innerHTML=`<h4>最新の計算との比較<small>過去60日</small></h4>${a3?`<p class="thsum">3日先の雨・雪の予報：${a3.days}日中 約${Math.round(a3.hit*a3.days)}日が的中</p>`:''}
    <div class="scroll"><table class="tht skt"><thead><tr><th scope="col">何日先</th><th scope="col">雨雪の<br>的中</th><th scope="col">見逃し</th><th scope="col">空振り</th><th scope="col">気温の<br>ずれ</th><th scope="col">風の<br>ずれ</th></tr></thead><tbody>${rows}</tbody></table></div>
    <details class="runs"><summary>モデルごと（3日先）</summary><div class="scroll"><table class="tht"><thead><tr><th scope="col">モデル</th><th scope="col">雨・雪の有無</th><th scope="col">気温のずれ</th><th scope="col">風のずれ</th></tr></thead><tbody>${per}</tbody></table></div><p class="note">いちばん合っていたモデル：雨・雪 ${best('hit',true)}、気温 ${best('t')}、風 ${best('w')}</p></details>`;
}

/* ---------- 過去の天気 ---------- */
let pastFor='',pastSeq=0;
const isoD=t=>`${t.getFullYear()}-${pad2(t.getMonth()+1)}-${pad2(t.getDate())}`;
const addDays=(d,k)=>{const [y,m,dd]=d.split('-').map(Number);return isoD(new Date(y,m-1,dd+k));};
function resetPast(s){
  const key=skKey(s)+s.act+s.water,inp=$('#pDate'),y=addDays(todayStr(),-1);
  inp.max=todayStr();inp.min='1940-01-08';if(!inp.value)inp.value=y;
  if(pastFor!==key){pastFor=key;pastSeq++;$('#pastOut').innerHTML='';}
}
function pastDate(){
  const v=$('#pDate').value;
  if(!/^\d{4}-\d\d-\d\d$/.test(v)||v<'1940-01-08'||v>todayStr()){$('#pastOut').innerHTML='<p class="err">日付を、1940年1月8日から今日までの間で選んでください。</p>';return null;}
  return v;
}
async function showPastDay(){
  const s=spotById(sel),d=pastDate();if(!s||!d)return;
  if(d>=todayStr()){$('#pastOut').innerHTML='<p class="err">昨日より前の日付を選んでください。今日からは、上の予報を見てください。</p>';return;}
  const my=++pastSeq,box=$('#pastOut');box.innerHTML='<p class="wait">過去の天気を取得中…</p>';
  /* 2022年以降は上空の風もある記録、それより前は長期の再解析データ（地上の風だけ） */
  const modern=d>='2022-01-08',from=addDays(d,-8);
  const vars=modern?['temperature_2m','precipitation','weather_code','wind_speed_10m','wind_direction_10m','wind_gusts_10m',...(s.act==='mtn'?PLV:[])]:['temperature_2m','precipitation','weather_code','wind_speed_10m','wind_direction_10m','wind_gusts_10m'];
  try{
    const [j0,wm]=await Promise.all([Api.get({base:modern?'hist':'arch',pts:[s],hourly:vars,daily:'sunrise,sunset',q:{start_date:from,end_date:d,timezone:'auto',wind_speed_unit:'ms'},keep:24*3600e3}),
      s.act==='kayak'&&s.water==='sea'&&d>=addDays(todayStr(),-60)?Api.get({base:'sea',pts:[{lat:s.lat,lon:s.lon}],hourly:['wave_height'],q:{timezone:'auto',start_date:from,end_date:d},keep:24*3600e3}).catch(()=>null):null]);
    if(my!==pastSeq)return;
    const j=j0.list[0],all=hoursOf(j.hourly||{},null,s,wm?wm.list[0].hourly:null),i=all.findIndex(h=>h.d===d);
    if(i<0||all.slice(i,i+24).every(h=>h.temp==null))throw new Error('この日のデータがありません');
    const week=[];for(let k=6;k>=0;k--){const i0=i-k*24;if(i0>=0)week.push(daysOf(all,i0,s)[0]);}
    const x=week[week.length-1],H=all.slice(i,i+24),mt=s.act==='mtn',L=dlabel(d),judged=modern||!mt;
    const wv=y=>mt&&modern?y.ridge:y.gwind,wd=y=>mt&&modern?y.rdir:y.wdir,wn=mt&&modern?'稜線の風':'地上の風';
    const wc=(v,dd)=>v==null?'—':`${arw(dd)}${r0(v)}`;
    const wk=week.map(y=>{const I=dayInfo(y.d);return `<tr class="${y.d===d?'win':''}"><th scope="row" class="w${I.wc}">${I.md}(${I.w})</th><td><svg class="wi" aria-label="${y.wx.t}"><use href="#i-${y.wx.k}"/></svg></td>${judged?`<td>${badge(y.j.lv)}</td>`:''}<td>${r0(y.tmax)}/${r0(y.tmin)}</td><td>${wc(wv(y),wd(y))}</td><td>${y.rain==null?'—':f1p(y.rain)}</td><td>${y.snow==null?'—':f0(y.snow)}</td></tr>`;}).join('');
    const hr=H.map(h=>`<tr><th scope="row">${h.hr}時</th><td>${hourWx(h)||'—'}</td><td>${r1(h.temp)}</td><td>${wc(mt&&modern?h.ridge:h.wind,mt&&modern?h.rdir:h.wdir)}</td><td>${h.rain==null?'—':f1p(h.rain)}</td><td>${h.snowCm==null?'—':f1p(h.snowCm)}</td></tr>`).join('');
    box.innerHTML=`<div class="pbox"><h4>${+d.slice(0,4)}年${L.md}(${L.w})　${esc(s.name)}</h4>
      <p class="ddj"><svg class="wi" aria-hidden="true"><use href="#i-${x.wx.k}"/></svg>${x.wx.t}　気温 <b>${r0(x.tmax)} / ${r0(x.tmin)}℃</b>　${wn} 最大 <b>${r0(wv(x))}m/s</b>　雨 <b>${f1p(x.rain||0)}mm</b>　雪 <b>${f0(x.snow||0)}cm</b>${x.wave!=null?`　波 <b>${r1(x.wave)}m</b>`:''}</p>
      ${judged?`<p class="ddj">今の基準で判定すると：${badge(x.j.lv)} <b>${LV[x.j.lv]??'判定なし'}</b>　${esc(x.j.why.map(w=>w.t).join('、')||'')}</p>`:'<p class="note">2021年以前は上空の風の記録がないため、山の◎△×は出していません。</p>'}
      <h5>その日までの1週間</h5>
      <div class="scroll"><table class="tht"><thead><tr><th scope="col">日付</th><th scope="col">天気</th>${judged?'<th scope="col">判定</th>':''}<th scope="col">気温℃</th><th scope="col">${wn}<br>m/s</th><th scope="col">雨mm</th><th scope="col">雪cm</th></tr></thead><tbody>${wk}</tbody></table></div>
      <details class="runs"><summary>この日の1時間ごとを見る</summary><div class="scroll"><table class="tht"><thead><tr><th scope="col">時刻</th><th scope="col">天気</th><th scope="col">気温℃</th><th scope="col">${wn}<br>m/s</th><th scope="col">雨mm</th><th scope="col">雪cm</th></tr></thead><tbody>${hr}</tbody></table></div></details>
      <p class="snote">${modern?'過去の予報の記録':'長期再解析データ'}（観測値ではありません）。${s.act==='kayak'&&s.water==='sea'&&!wm?'波は直近2か月の分だけです。':''}<a href="https://www.data.jma.go.jp/stats/etrn/index.php" target="_blank" rel="noopener">気象庁の過去の観測データ</a></p></div>`;
  }catch(e){if(my===pastSeq)box.innerHTML=`<p class="err">過去の天気を取得できませんでした（${esc(window.NatureApi.msg(e))}）。少し待ってから、もう一度「見る」を押してください。</p>`;}
}
const quant=(a,q)=>{if(!a.length)return null;const s=a.slice().sort((x,y)=>x-y),p=(s.length-1)*q,i=Math.floor(p);return s[i]+(s[Math.min(i+1,s.length-1)]-s[i])*(p-i);};
async function showClim(){
  const s=spotById(sel),d=pastDate();if(!s||!d)return;
  const my=++pastSeq,box=$('#pastOut');box.innerHTML='<p class="wait">過去10年の同じ時期を集めています…（少し時間がかかります）</p>';
  const md=d.slice(5)==='02-29'?'02-28':d.slice(5),limit=addDays(todayStr(),-8);
  let y=+todayStr().slice(0,4);while(addDays(`${y}-${md}`,3)>limit)y--;
  const years=Array.from({length:10},(_,k)=>y-k);
  try{
    const res=await Promise.all(years.map(async yy=>{const c=`${yy}-${md}`;const j=await Api.get({base:'arch',pts:[s],daily:'temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,wind_speed_10m_max',q:{start_date:addDays(c,-3),end_date:addDays(c,3),timezone:'auto',wind_speed_unit:'ms'},keep:24*3600e3});return {yy,d:j.list[0].daily};}));
    if(my!==pastSeq)return;
    /* 元の値は1mm＝0.7cmで計算されているので、予報と同じ換算にそろえる（気温は最高と最低の真ん中） */
    const snowOf=r=>(r.d.snowfall_sum||[]).map((v,i)=>{const a=r.d.temperature_2m_max?.[i],b=r.d.temperature_2m_min?.[i];return v==null||a==null||b==null?null:v/.7*snowRate((a+b)/2);}).filter(v=>v!=null);
    const col=(r,k)=>(r.d[k]||[]).filter(v=>v!=null),all=k=>res.flatMap(r=>col(r,k));
    const hi=all('temperature_2m_max'),lo=all('temperature_2m_min'),pr=all('precipitation_sum'),sn=res.flatMap(r=>snowOf(r)),wd=all('wind_speed_10m_max');
    if(!hi.length)throw new Error('データがありません');
    const share=(a,t)=>a.length?a.filter(v=>v>=t).length/a.length:null;
    const L=dlabel(`${y}-${md}`),label=`${L.md}の前後3日`;
    const stat=(t,main,sub)=>`<div class="sbx"><div class="sl">${t}</div><div class="sv">${main}</div><div class="ss">${sub}</div></div>`;
    const temp=a=>`${r0(quant(a,.5))}<small>℃</small>`,span=a=>`たいてい ${r0(quant(a,.1))}〜${r0(quant(a,.9))}℃（いちばん低い日は${r0(Math.min(...a))}℃、高い日は${r0(Math.max(...a))}℃）`;
    const days=p=>p==null?'—':`10日に約${Math.round(p*10)}日`;
    /* いまの予報がこの時期なら、過去の中央値とくらべる */
    let now='';
    if(cur&&cur.spot.id===s.id){const f=cur.days.find(z=>z.d.slice(5)===md);if(f&&f.tmax!=null){const df=Math.round(f.tmax-quant(hi,.5));now=`<p class="thsum">いまの予報の${f.md}の最高気温 ${r0(f.tmax)}℃は、過去10年のこの時期の真ん中の値${df===0?'とほぼ同じです。':`より${Math.abs(df)}℃${df>0?'高め':'低め'}です。`}</p>`;}}
    const rows=res.map(r=>{const a=col(r,'temperature_2m_max'),b=col(r,'temperature_2m_min');return `<tr><th scope="row">${r.yy}年</th><td>${a.length?r0(Math.max(...a)):'—'}</td><td>${b.length?r0(Math.min(...b)):'—'}</td><td>${f1p(col(r,'precipitation_sum').reduce((x,v)=>x+v,0))}</td><td>${f0(snowOf(r).reduce((x,v)=>x+v,0))}</td><td>${col(r,'wind_speed_10m_max').length?r0(Math.max(...col(r,'wind_speed_10m_max'))):'—'}</td></tr>`;}).join('');
    box.innerHTML=`<div class="pbox"><h4>${label}：過去10年（${years[9]}〜${years[0]}年・${hi.length}日分）　${esc(s.name)}</h4>${now}
      <div class="snowgrid">${stat('最高気温（真ん中の値）',temp(hi),span(hi))}${stat('最低気温（真ん中の値）',temp(lo),span(lo))}${stat('雨・雪が降った日（1mm以上）',pct(share(pr,1)),days(share(pr,1))+`・10mm以上は${pct(share(pr,10))}`)}${stat('雪が降った日（1cm以上）',pct(share(sn,1)),`10cm以上の日は${pct(share(sn,10))}`)}${stat('地上の風が強い日（最大8m/s以上）',pct(share(wd,8)),`真ん中の値 ${r0(quant(wd,.5))}m/s・最大 ${wd.length?r0(Math.max(...wd)):'—'}m/s`)}</div>
      <details class="runs"><summary>年ごとに見る（各7日間）</summary><div class="scroll"><table class="tht"><thead><tr><th scope="col">年</th><th scope="col">最高℃</th><th scope="col">最低℃</th><th scope="col">降水の<br>合計mm</th><th scope="col">雪の<br>合計cm</th><th scope="col">地上の<br>最大風速</th></tr></thead><tbody>${rows}</tbody></table></div></details>
      <p class="snote">長期再解析データの集計。山の稜線の風は、これよりずっと強いのがふつうです。</p></div>`;
  }catch(e){if(my===pastSeq)box.innerHTML=`<p class="err">過去10年のデータを取得できませんでした（${esc(window.NatureApi.msg(e))}）。しばらくしてから、もう一度押してください。</p>`;}
}

/* ---------- 共有 ---------- */
const b64e=s=>{const by=new TextEncoder().encode(s);let bin='';by.forEach(b=>{bin+=String.fromCharCode(b);});return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
const b64d=s=>{const bin=atob(s.replace(/-/g,'+').replace(/_/g,'/'));return new TextDecoder().decode(Uint8Array.from(bin,c=>c.charCodeAt(0)));};
function shareURL(list){return location.href.split('#')[0]+'#add='+b64e(JSON.stringify(list.map(s=>{const t=thOf(s),a=[s.name,s.act,+(+s.lat).toFixed(4),+(+s.lon).toFixed(4),Math.round(s.elev),s.act==='kayak'?(s.water||'sea'):null,s.river||null,t?[t.n,t.lat,t.lon,Math.round(t.elev)]:null];while(a.length>5&&a[a.length-1]==null)a.pop();return a;})));}
/* act：{label, fn} を渡すと「元に戻す」などのボタンを付ける */
function toast(msg,url,act){
  const t=$('#toast');t.innerHTML='';const p=document.createElement('p');p.style.margin='0';p.textContent=msg;t.append(p);
  if(url){const i=document.createElement('input');i.value=url;i.readOnly=true;i.setAttribute('aria-label','共有リンク');t.append(i);setTimeout(()=>{i.focus();i.select();},60);}
  if(act){const b=document.createElement('button');b.type='button';b.className='ta';b.textContent=act.label;b.onclick=()=>{t.hidden=true;act.fn();};t.append(b);}
  const x=document.createElement('button');x.type='button';x.className='x';x.setAttribute('aria-label','閉じる');x.textContent='×';x.onclick=()=>{t.hidden=true;};t.append(x);
  t.hidden=false;clearTimeout(toast.tm);toast.tm=setTimeout(()=>{t.hidden=true;},url?20000:act?8000:4000);
}
async function doShare(list,title){
  if(!list.length){toast('共有するスポットがありません');return;}
  if(location.protocol==='file:'){toast('このページはまだインターネットに公開されていないため、共有リンクは友だちの端末では開けません。公開してから使ってください。');return;}
  const url=shareURL(list);
  if(navigator.share&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({title,url});return;}catch(e){if(e&&e.name==='AbortError')return;}}
  try{await navigator.clipboard.writeText(url);toast('共有リンクをコピーしました。LINEやメールに貼り付けて送れます。');}
  catch(e){toast('下のリンクをコピーして送ってください。',url);}
}
let pending=[];
function checkImport(){
  const m=location.hash.match(/^#add=([A-Za-z0-9_-]+)$/);if(!m)return;
  try{const raw=JSON.parse(b64d(m[1]));if(Array.isArray(raw))pending=raw.slice(0,50).map(a=>Array.isArray(a)?normSpot({name:String(a[0]||'').trim().slice(0,40),act:a[1],lat:+a[2],lon:+a[3],elev:+a[4],water:a[5],river:a[6],th:Array.isArray(a[7])?{n:a[7][0],lat:+a[7][1],lon:+a[7][2],elev:+a[7][3]}:undefined}):null).filter(s=>s&&s.name);}catch(e){pending=[];}
  try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}
  if(!pending.length){toast('共有リンクを読み取れませんでした');return;}
  $('#impN').textContent=pending.length;$('#impL').textContent=pending.map(s=>s.name).join('、');$('#imp').hidden=false;
}

/* ---------- 追加・編集 ---------- */
let editId=null,mapObj=null,mk=null;
function setMk(ll){if(!mapObj)return;if(mk)mk.setLatLng(ll);else mk=L.circleMarker(ll,{radius:8,weight:3,color:'#ffffff',fillColor:'#d0383a',fillOpacity:1}).addTo(mapObj);}
/* 主なエリアのマーク */
let areaLayer=null;
const areaOn={m:true,s:true,l:true,r:true,c:true};
const MAPHINT='地図を押すと、名前や標高が入ります。';
function renderAreas(){
  if(!areaLayer)return;areaLayer.clearLayers();
  for(const a of AREAS){if(!areaOn[a.k])continue;const K=AKIND[a.k];
    const icon=L.divIcon({className:'apin k'+a.k,html:`${aicon(a.k)}<span class="pn"><small>${K.label}</small>${esc(a.name)}</span>`,iconSize:null,iconAnchor:[12,12]});
    L.marker([a.lat,a.lon],{icon,title:`${K.label}：${a.name}`,riseOnHover:true}).on('click',()=>pickArea(a)).addTo(areaLayer);}
}
function pickArea(a){
  if(thPicking){thPickAt(a.lat,a.lon,a.name,a.elev);return;}
  const K=AKIND[a.k];$('#fAct').value=K.act;if(K.water)$('#fWater').value=K.water;
  const fn=$('#fName');fn.value=a.name;fn.dataset.auto='1';
  $('#fLat').value=a.lat;$('#fLon').value=a.lon;$('#fElev').value=a.elev;
  setThFields(a.th,true);syncAct();$('#fErr').textContent='';
  if(mapObj){setMk([a.lat,a.lon]);mapObj.setView([a.lat,a.lon],Math.max(mapObj.getZoom(),10));}
  $('#mapHint').textContent=`「${a.name}」（${K.label}）を選びました。`;
}
/* 登山口の入力 */
let thPicking=false,thAuto=false,thMk=null;
function drawThMk(){
  if(!mapObj)return;if(thMk){thMk.remove();thMk=null;}
  const la=readNum($('#fThLat').value),lo=readNum($('#fThLon').value);
  if(la!=null&&lo!=null&&$('#fAct').value==='mtn')thMk=L.circleMarker([la,lo],{radius:7,weight:3,color:'#ffffff',fillColor:'#1f5fb8',fillOpacity:1}).bindTooltip('登山口',{permanent:true,direction:'bottom'}).addTo(mapObj);
}
function setThFields(t,auto){
  $('#fThName').value=t?t.n:'';$('#fThElev').value=t?Math.round(t.elev):'';$('#fThLat').value=t?t.lat:'';$('#fThLon').value=t?t.lon:'';
  thAuto=!!(auto&&t);drawThMk();
}
function setThMode(on){
  thPicking=on;const b=$('#thPick');b.textContent=on?'選ぶのをやめる':'地図で登山口を選ぶ';b.setAttribute('aria-pressed',String(on));b.classList.toggle('primary',on);
  $('#map').classList.toggle('picking',on);
  $('#mapHint').textContent=on?'地図で登山口を押してください。':MAPHINT;if(on)$('#fThBox').open=true;
  if(on&&mapObj){const la=readNum($('#fLat').value),lo=readNum($('#fLon').value);if(la!=null&&lo!=null)mapObj.setView([la,lo],12);$('#map').scrollIntoView({block:'center'});}
}
async function thPickAt(lat,lon,name,elev){
  const la=(+lat).toFixed(4),lo=(+lon).toFixed(4);
  setThMode(false);
  $('#fThName').value=name||'登山口';$('#fThLat').value=la;$('#fThLon').value=lo;thAuto=false;drawThMk();$('#fErr').textContent='';
  const fe=$('#fThElev');fe.value='';fe.placeholder='標高を調べています…';
  $('#fThBox').open=true;$('#fThBox').scrollIntoView({block:'nearest'});
  const e=elev??await elevOf(la,lo);fe.placeholder='';
  if(e!=null&&$('#fThLat').value===la&&$('#fThLon').value===lo&&!fe.value)fe.value=Math.round(e);
}
function initMap(ll){
  if(!window.L){$('#map').hidden=true;$('#mapHint').hidden=true;return;}
  if(!mapObj){mapObj=L.map('map',{scrollWheelZoom:false});
    L.tileLayer(GSI_STD,{maxZoom:18,attribution:GSI_ATTR}).addTo(mapObj);
    mapObj.on('zoomend',()=>$('#map').classList.toggle('nolbl',mapObj.getZoom()<9));
    mapObj.on('click',e=>pick(e.latlng.lat,e.latlng.lng,null));
    areaLayer=L.layerGroup().addTo(mapObj);}
  requestAnimationFrame(()=>{mapObj.invalidateSize();if(ll){mapObj.setView(ll,11);setMk(ll);}else{
    /* 新しく追加するときは、北海道全体を表示 */
    mapObj.fitBounds(HOKKAIDO);
    if(mk){mk.remove();mk=null;}}
    $('#map').classList.toggle('nolbl',mapObj.getZoom()<9);renderAreas();drawThMk();});
}
async function elevOf(lat,lon){
  try{const j=await getJSON(`https://cyberjapandata2.gsi.go.jp/general/dem/scripts/getelevation.php?lon=${lon}&lat=${lat}&outtype=JSON`);const v=num(j&&j.elevation);if(v!=null)return v;}catch(e){}
  try{const j=await getJSON(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`);return num(j&&j.elevation&&j.elevation[0]);}catch(e){return null;}
}
async function pick(lat,lon,name){
  if(thPicking){thPickAt(lat,lon,name,null);return;}
  if(thAuto)setThFields(null);
  const la=lat.toFixed(4),lo=lon.toFixed(4);$('#fLat').value=la;$('#fLon').value=lo;$('#fErr').textContent='';syncAct();
  const fn=$('#fName');if(name&&(!fn.value||fn.dataset.auto==='1')){fn.value=name;fn.dataset.auto='1';}
  if(mapObj){setMk([lat,lon]);if(name)mapObj.setView([lat,lon],12);}
  const fe=$('#fElev');fe.value='';fe.placeholder='標高を調べています…';
  const e=await elevOf(la,lo);fe.placeholder='例：1500';
  if(e!=null&&$('#fLat').value===la&&$('#fLon').value===lo&&!fe.value)fe.value=Math.round(e);
}
let muni=null;
async function loadMuni(){
  if(muni)return muni;
  try{const r=await fetch('https://maps.gsi.go.jp/js/muni.js');const t=await r.text();const m=new Map();
    for(const x of t.matchAll(/MUNI_ARRAY\["(\d+)"\]\s*=\s*'([^']*)'/g)){const p=x[2].split(',');if(p.length>=4)m.set(x[1],p[1]+p[3].replace(/[\s　]+/g,''));}
    muni=m;}catch(e){muni=new Map();}
  return muni;
}
async function search(){
  const q=$('#q').value.trim(),ul=$('#qRes');if(!q)return;
  ul.innerHTML='<li class="muted">検索中…</li>';
  try{
    const qv=[...new Set([q,q.replace(/ヶ/g,'ケ'),q.replace(/ケ/g,'ヶ')])];
    const [mu,...res]=await Promise.all([loadMuni(),...qv.map(v=>getJSON('https://msearch.gsi.go.jp/address-search/AddressSearch?q='+encodeURIComponent(v)).catch(()=>[]))]);
    const seen=new Set();let list=[];
    res.flat().forEach((f,i)=>{const c=f&&f.geometry&&f.geometry.coordinates||[],p=f&&f.properties||{},t=String(p.title||''),lon=num(c[0]),lat=num(c[1]);
      if(!t||lat==null||lon==null)return;const k=t+'|'+lat.toFixed(3)+'|'+lon.toFixed(3);if(seen.has(k))return;seen.add(k);
      list.push({t,lat,lon,i,area:p.addressCode?(mu.get(String(p.addressCode))||''):''});});
    const nq=s=>s.replace(/ケ/g,'ヶ'),Q=nq(q);
    const sc=x=>{const t=nq(x.t);return t===Q?0:t.startsWith(Q)?1:t.endsWith(Q)?2:3;};
    list=list.sort((a,b)=>sc(a)-sc(b)||a.i-b.i).slice(0,12);
    ul.innerHTML='';
    if(!list.length||sc(list[0])===3){const li=document.createElement('li');li.className='muted';
      li.textContent=list.length?'ぴったりの名前が見つかりません。山は地図上の名前で探すと見つかりやすいです（例：木曽駒ヶ岳 → 駒ヶ岳）。地図をタップして選ぶこともできます。':'見つかりませんでした。別の名前で探すか、地図をタップしてください。';ul.append(li);}
    for(const x of list){const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.className='qr';b.textContent=x.t+(x.area?'（'+x.area+'）':'');
      b.onclick=()=>{ul.innerHTML='';pick(x.lat,x.lon,x.t);};li.append(b);ul.append(li);}
  }catch(e){ul.innerHTML='<li class="muted">検索できませんでした。通信を確認してください。</li>';}
}
/* ---------- 名山リストから、まとめて追加 ----------
   山のデータ（data/mountains.json）の badges を使う。北海道にある山だけ（日本百名山なら9座など） */
const LISTS=['日本百名山','日本二百名山','日本三百名山','新日本百名山'];
let lstData=null,lstOn=null;
function lstLoad(){
  if(lstData)return Promise.resolve(lstData);
  return window.NatureData.load('mountains').then(j=>{lstData=j.mountains||[];return lstData;});
}
function lstBar(){
  const bar=$('#lstBar');if(!bar||!window.NatureData)return;
  bar.innerHTML=LISTS.map(t=>`<button type="button" class="lkey" data-l="${esc(t)}" aria-pressed="false">${esc(t)}<span class="n"></span></button>`).join('');
  lstLoad().then(a=>{bar.querySelectorAll('[data-l]').forEach(b=>{b.querySelector('.n').textContent=a.filter(m=>(m.badges||[]).includes(b.dataset.l)).length;});}).catch(()=>{});
}
/* 同じ名前、または同じ場所（約200m以内）のスポットが、もうあるか */
const spotHas=m=>{const nm=m.name.replace(/（.*$/,'');return spots.some(s=>s.name===nm||(Math.abs(s.lat-m.lat)<2e-3&&Math.abs(s.lon-m.lon)<2e-3));};
async function lstShow(t){
  const pane=$('#lstPane');
  document.querySelectorAll('#lstBar [data-l]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.l===t&&lstOn!==t)));
  if(lstOn===t){lstOn=null;pane.hidden=true;pane.innerHTML='';return;}
  lstOn=t;pane.hidden=false;pane.innerHTML='<p class="wait">読み込み中…</p>';
  let a;try{a=await lstLoad();}catch(e){pane.innerHTML='<p class="err">読み込めませんでした。通信を確認してください。</p>';return;}
  if(lstOn!==t)return;
  const L=a.filter(m=>(m.badges||[]).includes(t)).sort((x,y)=>y.elev-x.elev);
  pane.innerHTML=`<p class="lsth2"><b>${esc(t)}</b>（北海道の${L.length}座）　<button type="button" class="btn sm" data-la="all">登録していない山を全部チェック</button></p><ul class="lstul">${L.map((m,i)=>{
    const has=spotHas(m);return `<li><label><input type="checkbox" data-li="${esc(m.id)}"${has?' disabled':''}> <span class="nm">${esc(m.name)}</span> <small>${fmtE(m.elev)}m${m.city?'・'+esc(m.city):''}${has?'・登録済み':''}</small></label></li>`;}).join('')}</ul><div class="lstadd"><button type="button" class="btn primary" data-la="add">チェックした山を追加</button><span class="hint">追加した山は、一覧の最後に入ります。</span></div>`;
}
function lstAdd(){
  const ids=[...document.querySelectorAll('#lstPane [data-li]:checked')].map(c=>c.dataset.li);
  if(!ids.length){toast('追加する山にチェックを入れてください');return;}
  let n=0;
  for(const id of ids){const m=(lstData||[]).find(x=>x.id===id);if(!m||spotHas(m))continue;
    const t=(m.th||[]).find(x=>x.kind==='t')||(m.th||[])[0];
    const s={id:newId(),name:m.name.replace(/（.*$/,''),act:'mtn',lat:m.lat,lon:m.lon,elev:Math.round(m.elev)};
    if(t&&isFinite(t.lat)&&isFinite(t.lon)&&isFinite(t.elev))s.th={n:t.name,lat:t.lat,lon:t.lon,elev:Math.round(t.elev)};
    if(!inRange(s))continue;spots.push(s);n++;}
  if(!n){toast('すでに登録済みの山でした');return;}
  if(view!=='all'&&view!==grpOf({act:'mtn'})){view=grpOf({act:'mtn'});try{localStorage.setItem(KVIEW,view);}catch(x){}}
  fixSel();save();$('#dlg').close();refreshAll();toast(`${n}座の山を追加しました`);
}
/* id：編集するスポット。pre：地図で選んだ地点から追加するときの初期値 */
function openDlg(id,pre){
  editId=id||null;const s=id?spots.find(x=>x.id===id):null,v=s||pre||null;
  $('#dlgT').textContent=s?'スポットを編集':'スポットを追加';
  {const lb=$('#lstBox');lb.hidden=!!s||!!pre;lstOn=null;$('#lstPane').hidden=true;$('#lstPane').innerHTML='';document.querySelectorAll('#lstBar [data-l]').forEach(b=>b.setAttribute('aria-pressed','false'));}
  const fn=$('#fName');fn.value=v?v.name:'';fn.dataset.auto=v?'0':'1';
  $('#fAct').value=v?v.act:'mtn';$('#fLat').value=v?v.lat:'';$('#fLon').value=v?v.lon:'';$('#fElev').value=v?Math.round(v.elev):'';
  $('#fWater').value=v&&v.water?v.water:'sea';$('#fRiver').value=v&&v.river?v.river:'';
  setThMode(false);setThFields(thOf(v));syncAct();
  $('#q').value='';$('#qRes').innerHTML='';$('#fErr').textContent='';
  const del=$('#fDel');del.hidden=!s;del.textContent='削除';delete del.dataset.arm;
  $('#dlg').showModal();$('#dlg').scrollTop=0;initMap(v?[+v.lat,+v.lon]:null);
}
/* アクティビティに合わせて、入力欄と説明を切り替える */
function syncAct(){
  const a=$('#fAct').value,ky=a==='kayak',rv=ky&&$('#fWater').value==='river';
  $('#fWaterL').hidden=!ky;$('#fRiverL').hidden=!rv;$('#fRiverH').hidden=!rv;
  $('#fRiverMap').href=riverMapURL(readNum($('#fLat').value),readNum($('#fLon').value));
  $('#fActH').textContent=a==='mtn'?'11〜4月は雪山、5〜10月は登山の基準で判定します。'
    :`一覧では「${GRPS[grpOf({act:a})]}」に入ります。`;
  $('#fActH').hidden=false;
  $('#fThBox').hidden=a!=='mtn';if(a!=='mtn'&&thPicking)setThMode(false);drawThMk();
}
function refreshAll(){renderOverview();loadOverview();loadDetail();}
/* 「更新」：前回の取得から10分以内のものは、通信せずにそのまま使う（js/api.js の AGAIN） */
async function reloadAll(){
  detCache.clear();thCache.clear();thForce=true;$('#btnReload').disabled=true;
  try{const [o,d]=await Promise.all([loadOverview(true),loadDetail(true)]);
    if(o&&!o.net&&!o.why&&(!d||!d.net))toast(Api.recent(o.at));
  }finally{thForce=false;$('#btnReload').disabled=false;}
}

/* ---------- 初期化 ---------- */
$('#fAct').innerHTML=Object.entries(ACT).map(([k,a])=>`<option value="${k}">${a.label}</option>`).join('');
$('#modelSel').innerHTML=MODELS.map(m=>`<option value="${m.id}">${m.label}</option>`).join('');
$('#btnAdd').onclick=()=>openDlg(null);
$('#btnShareAll').onclick=()=>doShare(spots,'アウトドア天気ボードのスポット');
$('#btnReload').onclick=reloadAll;
/* 今日この端末が使った量（上限は1日1万回分）。「データと計算について」を開いたときに書く */
$('#apiUse').closest('details').addEventListener('toggle',()=>{const e=$('#apiUse');e.hidden=false;e.textContent=`今日この端末で取得した量：約${Math.round(Api.used()).toLocaleString('ja-JP')}回分（予報サービスの上限は1日1万回分。朝9時に0へ戻ります）。`;});
/* 1時間以上たってから開き直したら、自動で新しい予報にする */
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&checkedAt&&Date.now()-checkedAt>60*60e3){detCache.clear();thCache.clear();loadOverview();loadDetail();}});
const editSel=()=>{if(isTmp(sel))openDlg(null,tmpSpot);else openDlg(sel);};
$('#dEdit').onclick=editSel;
$('#dShare').onclick=()=>{const s=spotById(sel);if(s)doShare([s],s.name+'の天気');};
/* 地図で選んだ地点のパネル */
$('#pt').addEventListener('click',e=>{const b=e.target.closest('[data-pt]');if(!b)return;
  if(b.dataset.pt==='close'){closePt();return;}
  if(!pt)return;
  if(b.dataset.pt==='add'){openDlg(null,ptSpot());return;}
  tmpSpot=ptSpot();selectSpot(tmpSpot.id,b.dataset.d);});
$('#pt').addEventListener('change',e=>{if(e.target.id==='ptKind'&&pt){pt.kind=e.target.value;pt.id='tmp-'+Date.now();renderPt();$('#ptKind').focus();}});
/* 山頂と登山口の比較 */
$('#thBody').addEventListener('click',e=>{if(!e.target.closest('[data-th]'))return;editSel();requestAnimationFrame(()=>requestAnimationFrame(()=>setThMode(true)));});
$('#thBody').addEventListener('change',e=>{if(e.target.id==='thSel'){thDay=e.target.value;renderTh();$('#thSel').focus();}});
/* 追加画面：主なエリアと登山口 */
$('#areaBar').innerHTML=Object.entries(AKIND).map(([k,K])=>`<button type="button" class="akey" data-k="${k}" aria-pressed="true">${aicon(k)}${K.label}</button>`).join('');
$('#areaBar').addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;areaOn[b.dataset.k]=!areaOn[b.dataset.k];b.setAttribute('aria-pressed',String(areaOn[b.dataset.k]));renderAreas();});
$('#areaSel').innerHTML='<option value="">主な場所の一覧から選ぶ…</option>'+Object.entries(AKIND).map(([k,K])=>`<optgroup label="${K.label}">${AREAS.map((a,i)=>a.k===k?`<option value="${i}">${esc(a.name)}</option>`:'').join('')}</optgroup>`).join('');
$('#areaSel').onchange=e=>{const a=AREAS[+e.target.value];if(e.target.value!==''&&a)pickArea(a);e.target.value='';};
lstBar();
$('#lstBar').addEventListener('click',e=>{const b=e.target.closest('[data-l]');if(b)lstShow(b.dataset.l);});
$('#lstPane').addEventListener('click',e=>{const b=e.target.closest('[data-la]');if(!b)return;
  if(b.dataset.la==='add'){lstAdd();return;}
  document.querySelectorAll('#lstPane [data-li]:not(:disabled)').forEach(c=>{c.checked=true;});});
$('#thPick').onclick=()=>setThMode(!thPicking);
$('#thClear').onclick=()=>{setThMode(false);setThFields(null);};
['#fThLat','#fThLon'].forEach(k=>$(k).addEventListener('change',()=>{thAuto=false;drawThMk();}));
$('#modelSel').onchange=e=>{model=e.target.value;renderDetail();renderSnow();if($('#hSkill').open)renderVrf();};
document.querySelectorAll('#cmpSeg button').forEach(b=>{b.onclick=()=>{cmpM=b.dataset.m;document.querySelectorAll('#cmpSeg button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderCmp();};});
document.querySelectorAll('#viewSeg button').forEach(b=>{b.onclick=()=>setView(b.dataset.v);});
/* 7日／14日：14日分をまだ持っていなければ取り直す */
document.querySelectorAll('#spanSeg button').forEach(b=>{b.onclick=()=>{
  span=+b.dataset.n===14?14:7;try{localStorage.setItem(KSPAN,String(span));}catch(e){}
  if(/^good\d/.test(sortMode)&&+sortMode.slice(4)>=span){sortMode='good0';focusDay=null;}
  if(mapDay>=span)mapDay=0;
  if(span>ovSpan)loadOverview();else renderOverview();};});
/* 天気／星空 */
document.querySelectorAll('#modeSeg button').forEach(b=>{b.onclick=()=>{ovMode=OVM[b.dataset.m]?b.dataset.m:'wx';try{localStorage.setItem(KMODE,ovMode);}catch(e){}renderOverview();};});
$('#ovTable').addEventListener('click',e=>{const x=e.target.closest('[data-del]');if(x){delSpot(x.dataset.del);return;}const m=e.target.closest('[data-mv]');if(m){moveSpot(m.dataset.id,+m.dataset.mv);return;}const b=e.target.closest('[data-id]');if(b)selectSpot(b.dataset.id,b.dataset.d);});
/* 並び順の保存は「自分の順」か「今日の条件がいい順」だけ（先の日付はその場だけ） */
$('#sortSel').onchange=e=>{sortMode=e.target.value;focusDay=sortMode==='mine'||AMT_SORT[sortMode]?null:ovDates()[+sortMode.slice(4)]||null;try{localStorage.setItem(KSORT,sortMode==='mine'||AMT_SORT[sortMode]?sortMode:'good0');}catch(x){}renderOverview();};
$('#btnReorder').onclick=()=>{reorder=!reorder;if(reorder){sortMode='mine';try{localStorage.setItem(KSORT,sortMode);}catch(x){}}renderOverview();};
$('#ovMap').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)selectSpot(b.dataset.go,b.dataset.d);});
$('#mapDay').onchange=e=>{mapDay=+e.target.value||0;renderOvMap();};
$('#btnCam').onclick=toggleCam;
$('#camBox').addEventListener('click',e=>{const b=e.target.closest('[data-camk]');if(!b)return;camShow[b.dataset.camk]=!camShow[b.dataset.camk];drawCams();const n=document.querySelector(`[data-camk="${b.dataset.camk}"]`);if(n)n.focus({preventScroll:true});});
$('#nearCam').addEventListener('click',e=>{if(!e.target.closest('[data-cammap]'))return;const s=spotById(sel);if(!s||!ovMap)return;if(!camOn)toggleCam();$('#mapSec').scrollIntoView({block:'start'});setTimeout(()=>{ovMap.invalidateSize();ovMap.setView([+s.lat,+s.lon],10);},80);});
/* 日の早見・詳細内の移動・過去の天気 */
$('#quick').addEventListener('click',e=>{const q=e.target.closest('[data-q]');if(q){pickDay(q.dataset.q);return;}const b=e.target.closest('[data-id]');if(b)selectSpot(b.dataset.id,b.dataset.d);});
$('#jump').addEventListener('click',e=>{const b=e.target.closest('[data-j]');if(!b)return;const t=$('#'+b.dataset.j);if(t&&!t.hidden){if(t.tagName==='DETAILS')t.open=true;t.scrollIntoView({block:'start'});}});
$('#pDay').onclick=showPastDay;$('#pClim').onclick=showClim;
$('#btnFull').onclick=()=>setFull(!mapFull);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mapFull&&!$('#dlg').open)setFull(false);});
/* 一覧より下に来たら「▲ 一覧」ボタンを出す */
if('IntersectionObserver' in window){new IntersectionObserver(es=>{for(const e of es)$('#toList').hidden=e.isIntersecting||e.boundingClientRect.top>0;}).observe($('#overview'));}
$('#toList').onclick=()=>$('#overview').scrollIntoView({block:'start'});
$('#days').addEventListener('click',e=>{const c=e.target.closest('.day');if(c)toggleDay(c.dataset.d);});
$('#days').addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const c=e.target.closest('.day');if(!c)return;e.preventDefault();toggleDay(c.dataset.d);});
$('#fAct').onchange=syncAct;$('#fWater').onchange=syncAct;
const mg=$('#mg');
mg.addEventListener('pointermove',showTip);mg.addEventListener('pointerdown',showTip);
mg.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')hideTip();});
document.addEventListener('pointerdown',e=>{if(!mg.contains(e.target))hideTip();});
const ro=new ResizeObserver(()=>{if(cur)drawMG();});ro.observe(mg);
$('#q').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();search();}});
$('#qBtn').onclick=search;
$('#fName').addEventListener('input',e=>{e.target.dataset.auto='0';});
['#fLat','#fLon'].forEach(k=>$(k).addEventListener('change',()=>{const la=readNum($('#fLat').value),lo=readNum($('#fLon').value);syncAct();if(la!=null&&lo!=null&&mapObj){setMk([la,lo]);mapObj.setView([la,lo],12);}}));
$('#fCancel').onclick=()=>$('#dlg').close();
$('#dlgX').onclick=()=>$('#dlg').close();
$('#fDel').onclick=()=>{const b=$('#fDel');if(!b.dataset.arm){b.dataset.arm='1';b.textContent='もう一度押すと削除します';return;}
  $('#dlg').close();delSpot(editId);};
$('#frm').addEventListener('submit',e=>{e.preventDefault();
  const name=$('#fName').value.trim(),act=$('#fAct').value,lat=readNum($('#fLat').value),lon=readNum($('#fLon').value),elev=readNum($('#fElev').value);
  let err='';
  if(!name)err='名前を入れてください。';
  else if(['#fLat','#fLon'].some(k=>$(k).value.trim()&&readNum($(k).value)==null))err='緯度・経度は数字だけで入れてください（例：43.06 と 141.35）。';
  else if(lat==null||lon==null||lat<-90||lat>90||lon<-180||lon>180)err='場所を検索するか、地図をタップして選んでください。';
  else if(elev==null||elev<-50||elev>9000)err='標高（m）は、-50〜9000の数字で入れてください。';
  const water=act==='kayak'?$('#fWater').value:null,rIn=$('#fRiver').value.trim(),river=water==='river'&&rIn?riverURL(rIn):null;
  if(!err&&water==='river'&&rIn&&!river)err='水位観測所は、川の防災情報のページのURL（https://www.river.go.jp/ で始まるもの）を貼り付けてください。';
  let th;
  if(!err&&act==='mtn'){
    const [tn,tla,tlo,tel]=['#fThName','#fThLat','#fThLon','#fThElev'].map(k=>$(k).value.trim());
    if(tn||tla||tlo||tel){const t={n:tn||'登山口',lat:readNum(tla),lon:readNum(tlo),elev:readNum(tel)};
      if(t.lat==null||t.lon==null||t.elev==null||!inRange(t))err='登山口は、「地図で登山口を選ぶ」で選ぶか、緯度・経度・標高をすべて数字で入れてください（標高は-50〜9000。不要なら「登山口を消す」）。';else th=t;}
    else if(editId)th=0;
  }
  if(err){$('#fErr').textContent=err;return;}
  const extra={...(act==='kayak'?{water,...(river?{river}:{})}:{}),...(th!==undefined?{th}:{})};
  if(editId){const s=spots.find(x=>x.id===editId);if(s){delete s.water;delete s.river;delete s.season;delete s.th;Object.assign(s,{name,act,lat,lon,elev},extra);}}
  else{const s={id:newId(),name,act,lat,lon,elev,...extra};spots.push(s);sel=s.id;
    if(pt&&Math.abs(pt.lat-lat)<1e-3&&Math.abs(pt.lon-lon)<1e-3)closePt();tmpSpot=null;}
  /* 追加・変更したスポットが今の種類に入らないときは、その種類に切り替える */
  {const g=grpOf({act});if(view!=='all'&&g!==view){view=g;try{localStorage.setItem(KVIEW,view);}catch(x){}}}
  fixSel();
  save();$('#dlg').close();refreshAll();toast(editId?'保存しました':'追加しました');
});
$('#impAdd').onclick=()=>{let n=0;
  for(const p of pending){if(spots.some(s=>s.name===p.name&&Math.abs(s.lat-p.lat)<1e-3&&Math.abs(s.lon-p.lon)<1e-3))continue;spots.push({id:newId(),...p});n++;}
  fixSel();
  pending=[];$('#imp').hidden=true;save();refreshAll();toast(n?`${n}件のスポットを追加しました`:'すでに登録済みのスポットでした');};
$('#impNo').onclick=()=>{pending=[];$('#imp').hidden=true;};

/* ---------- 他のページから使う窓口 ----------
   Nature SPOTS が、山の予報を「天気ページと同じ基準の◎△×」で判定するために使う。
   list：[{id,lat,lon,elev}]（すべて登山として判定）→ Map（id → 7日分の days。days[k].j.lv が 0◎ 1△ 2×） */
async function mtnDays(list){
  const out=new Map(),L=list.map(m=>({id:m.id,name:m.name||'',act:'mtn',lat:m.lat,lon:m.lon,elev:m.elev}));
  for(let i=0;i<L.length;i+=15){
    const part=L.slice(i,i+15),r=await Api.get({...Q.point(part[0]),pts:part.map(s=>({lat:s.lat,lon:s.lon,elev:s.elev})),partial:true});
    r.list.forEach((a,k)=>{if(a&&a.hourly)out.set(part[k].id,prep(a,part[k],null,null).days);});if(r.stale)out.note=Api.note(r);
  }
  return out;
}
/* 山の詳しい情報（Mt.DATA・SPOTS）に出す、7日分の天気の並び。マスを押すと、その日の詳しい予報へ */
const wkCache=new Map();
async function mtnWeek(m){
  const key=[m.id,m.lat,m.lon,m.elev].join('|'),c=wkCache.get(key);
  if(c&&Date.now()-c.t<10*60e3)return c.v;
  const s={id:'mw-'+m.id,name:m.name||'',act:'mtn',lat:m.lat,lon:m.lon,elev:m.elev};
  const D=await mtnDays([s]),days=D.get(s.id);
  if(!days||!days.length)throw new Error('予報がありません');
  const html=`${D.note||''}<div class="ptdays">${days.map(d=>{const I=dayInfo(d.d);return `<div class="ptd ${I.cls}"><span class="h w${I.wc}">${I.today?'今日':I.tomo?'明日':d.md}(${d.w})</span>${cellHtml(s,d,'data-wx="day"')}</div>`;}).join('')}</div>`;
  const v={html,days};wkCache.set(key,{t:Date.now(),v});return v;
}
/* WEATHERページで、この山の詳しい予報（グラフ）を開く（一覧には入れない「地図で選んだ地点」と同じ扱い） */
function openMountain(m,d){
  tmpSpot={id:'tmp-'+Date.now(),name:m.name||'',act:'mtn',lat:+m.lat,lon:+m.lon,elev:Math.round(m.elev)};
  selectSpot(tmpSpot.id,d||null);
  Promise.resolve().then(()=>{const t=$('#detail');if(t&&!t.hidden&&!d)t.scrollIntoView({block:'start'});});
}
window.NatureWx={
  LV,SYM,
  mountainDays:mtnDays,
  mountainWeek:mtnWeek,
  openMountain
};

/* ページ下「画面の見方」の色の見本 */
{const el=$('#helpLeg');if(el)el.innerHTML=rampLegend('降雪',SNOW_STEPS,'cm')+rampLegend('降水',CMP.pr.steps,'mm')+rampLegend('風',CMP.wind.steps,'m/s','強い')
  +`<div class="rleg agl"><span class="rl">モデル間の一致度：</span>${['pr','snow','wind'].map(k=>`<span class="li">${{pr:'降水',snow:'降雪',wind:'風'}[k]} <span class="ag ag0">高い</span>差${CMP[k].sp[0]}未満 <span class="ag ag2">低い</span>${CMP[k].sp[1]}以上</span>`).join('')}</div>`;}
/* ---------- 隠しポップアップ（NatureTip）の中身 ----------
   見た目はそのまま。山の名前・見出し・札などを押すと、小窓で説明や山の情報が出る。
   説明の文章はページ下の「画面の見方・使い方」などの項目を、その場で写して使う（文章を二重に持たない）。 */
{
  const T=window.NatureTip;
  /* #about の箇条書きから、data-h（| で区切る）で始まる項目を集める */
  const helpOf=keys=>{
    const out=[],all=[...document.querySelectorAll('#about li')];
    for(const k of keys)for(const li of all)if(li.textContent.trim().startsWith(k)&&!out.includes(li))out.push(li);
    return out;
  };
  const ul=lis=>lis.length?`<ul class="tipul">${lis.map(l=>`<li>${l.innerHTML}</li>`).join('')}</ul>`:'';
  const tipH=t=>`<p class="tiph">${esc(t)}</p>`;
  T.reg('help',a=>{const h=ul(helpOf((a.dataset.h||a.textContent.trim()).split('|')));return h?tipH(a.dataset.t||a.textContent.trim())+h:null;});
  /* 判定の基準（詳しい予報の上の札）：今のスポットの種類の基準だけ */
  T.reg('crit',()=>{
    const s=spotById(sel);if(!s)return null;
    const k=s.act==='mtn'?(isWinter()?'雪山':'登山（'):s.act==='kayak'?`カヤック（${WATER[s.water]||'海'}）`:ACT[s.act].label;
    const lis=[...document.querySelectorAll('#about li')].filter(li=>{const b=li.querySelector('b');return b&&b.textContent.startsWith(k);});
    const gen=helpOf(['どれも一般的な目安']);
    return lis.length?tipH('◎△× の判定基準')+ul([...lis,...gen]):null;
  });
  /* 早見の ◎△× の数：表示（天気・星空・雪）ごとの判定の意味 */
  T.reg('judge',()=>{const k=ovMode==='star'?'星空':ovMode==='pow'?'新雪の判定':'判定';return tipH(ovMode==='star'?'星空の判定':ovMode==='pow'?'新雪の判定':'判定の意味')+ul(helpOf([k]));});
  /* 雪崩の気象要因の4段階 */
  T.reg('avlv',()=>tipH('雪崩の気象要因（4段階）')+`<ol class="avlv">${AV_LV.map((n,k)=>`<li>${avIcon(k,'avi sm')}<b>${n}</b><span>${AV_DESC[k]}</span></li>`).join('')}</ol><p class="tipn">予報の気象（降雪・風・雨・気温）から要因を数えたもので、<b>雪崩の危険度ではありません</b>。日本雪崩ネットワーク（JAN）の雪崩情報を必ず確認してください。決め方はページ下の「画面の見方・使い方」へ。</p>`);
  /* 取得時刻と、モデルの計算時刻 */
  T.reg('upd',a=>tipH('取得とモデル計算の時刻')+(a.dataset.run?`<p>最新のモデル計算：<b>${esc(a.dataset.run)}</b></p>`:'')+`<ul class="tipul"><li><b>取得</b>：このページが予報を読み込んだ時刻です。「更新」で読み込み直せます。</li><li><b>最新のモデル計算</b>：予報のもとになるコンピュータの計算（数値予報）が行われた時刻です。気象庁・ECMWF・GFS・ICONは、それぞれ6〜12時間ごとに計算し直します。新しい計算が出るまで、何度更新しても予報はほぼ同じです。</li><li><b>おまかせの値</b>：この一覧の数字は、その場所に合うモデルを1つ選ぶ「おまかせ」の予報です。FORECAST は4つのモデルの真ん中の値（中央値）なので、同じ山・同じ日でも数字が違うことがあります。</li></ul>`);
  T.reg('model',()=>tipH('予報モデル')+ul(helpOf(['天気予報：']))+`<p class="tipn">ここで選んだモデルは、この画面の「日ごと」と「時間ごと」に使います。</p>`);
  /* スポットの名前：山なら山のデータ（Mt.DATA と同じ）、それ以外は場所の情報 */
  const mtOf=s=>{
    if(!lstData||!s)return null;const nm=s.name.replace(/（.*$/,'');
    let best=null,bk=1e9;
    for(const m of lstData){const k=window.NatureDrive.hav(s.lat,s.lon,m.lat,m.lon),same=m.name.replace(/（.*$/,'')===nm;
      if((same&&k<6)||k<0.8){const sc=same?k-100:k;if(sc<bk){bk=sc;best=m;}}}
    return best;
  };
  const ll=s=>`北緯 ${(+s.lat).toFixed(4)}・東経 ${(+s.lon).toFixed(4)}`;
  T.reg('spot',a=>{
    const s=spotById(sel);if(!s)return null;
    const UI=window.NatureUI,U=window.NatureUtil;
    if(s.act==='mtn'&&!lstData){lstLoad().then(()=>T.refresh(a)).catch(()=>{});}
    const m=s.act==='mtn'?mtOf(s):null;
    if(m){
      const gain=UI.gainOf(m),th0=(m.th||[]).find(x=>x.kind==='t')||(m.th||[])[0];
      const fact=(k,v)=>v?`<div><dt>${k}</dt><dd>${v}</dd></div>`:'';
      const desc=m.desc?(m.desc.length>110?m.desc.slice(0,108)+'…':m.desc):'';
      return `<p class="tiph">${esc(m.name)} <small>${esc([m.kana,m.area].filter(Boolean).join('・'))}</small></p>`
        +((m.badges||[]).filter(b=>b!=='北海道の山カタログ').length?`<p class="tipbd">${(m.badges||[]).filter(b=>b!=='北海道の山カタログ').slice(0,6).map(b=>`<span>${esc(b)}</span>`).join('')}</p>`:'')
        +`<dl class="tipdl">${fact('標高',fmtE(m.elev)+'m')}${fact('日帰り',m.overnight?'泊まり向き':m.hours?UI.hoursText(m.hours):'')}${fact('標高差',gain==null?'':'約'+fmtE(gain)+'m')}${fact('難しさ',m.level?UI.LVL[m.level]:'')}${fact('登山口',th0?esc(th0.name):'')}${fact('所在地',m.city?esc(m.city):'')}</dl>`
        +(desc?`<p class="tipd">${esc(desc)}</p>`:'')
        +`<p class="tipb"><button type="button" class="btn primary" data-tipx data-mtinfo="${esc(m.id)}">山の詳しい情報</button><a class="btn" href="${esc(U.mapURL(m.lat,m.lon))}" target="_blank" rel="noopener" data-tipx>地図</a></p>`;
    }
    const kind=(isTmp(s.id)?'地図で選んだ地点・':'')+actLabel(s);
    const th=thOf(s);
    return `<p class="tiph">${esc(s.name)} <small>${esc(kind)}</small></p><dl class="tipdl"><div><dt>標高</dt><dd>${fmtE(s.elev)}m</dd></div>${th?`<div><dt>登山口</dt><dd>${esc(th.n)}（${fmtE(th.elev)}m）</dd></div>`:''}<div><dt>位置</dt><dd>${ll(s)}</dd></div></dl>`
      +(s.act==='mtn'?`<p class="tipn">${lstData?'山のデータ（Mt.DATA）に同じ山が見つかりませんでした。':'山のデータを読み込み中…'}</p>`:'')
      +`<p class="tipb"><a class="btn" href="${esc(U.mapURL(s.lat,s.lon))}" target="_blank" rel="noopener" data-tipx>地図</a></p>`;
  });
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#ntip [data-mtinfo]');if(!b)return;const m=(lstData||[]).find(x=>x.id===b.dataset.mtinfo);if(m&&window.NatureUI)window.NatureUI.showMountain(m,null);});
  /* 印を付ける（見た目は変えない） */
  const mk=(sel_,k,h)=>{const el=typeof sel_==='string'?$(sel_):sel_;if(!el)return;T.mark(el,k);if(h)el.dataset.h=h;};
  mk('#dTitle','spot');mk('#dAct','crit');mk('#updInfo','upd');mk('label[for="modelSel"]','model');
  const H=[['#ovSec h2, .sec-h h2','週間一覧|判定|◎△×の右の印|マスの中|7日／14日'],['#hDays','詳しい予報'],['#thSec h3','山頂と登山口'],];
  for(const [q,h] of H)mk(document.querySelector(q),'help',h);
  const hg=[...document.querySelectorAll('#detail h3')].find(x=>x.textContent==='時間ごと');mk(hg,'help','時間ごとのグラフ');
}
/* 山の名前の小窓で山のデータ（約480KB）を使うので、予報の読み込みが落ち着いてから先に読んでおく */
setTimeout(()=>lstLoad().catch(()=>{}),4000);
checkImport();
renderOverview();
loadOverview();
loadDetail();
})();
