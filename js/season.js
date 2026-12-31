/* Nature SEASON：北海道の大地が四季の色に変わる地図と、場所ごとの例年比。
   元データは data/season.json（平年値・2025年からの記録）と data/season-map.png（標高と陰影）。作り直しは tools/season/（fetch.mjs → build.mjs）。
   地図の色は「平年の気温と積雪」から塗った目安。数字は気象庁の記録と平年値だけを出し、取れなかった日は出さない。 */
(()=>{'use strict';
const esc=s=>window.NatureUtil.esc(s),Q=(h,l)=>window.NatureQ(h,l),DAY=864e5,pad=n=>String(n).padStart(2,'0');
const ST='https://www.data.jma.go.jp/stats/',WD='日月火水木金土';
const DM=[31,28,31,30,31,30,31,31,30,31,30,31],CUM=DM.reduce((a,d)=>(a.push(a.at(-1)+d),a),[0]);
const U=d=>new Date(d),md=d=>`${U(d).getUTCMonth()+1}/${U(d).getUTCDate()}`;            /* 日付は「その日の0時（UTC）」の数で持つ */
const doy=d=>{const x=U(d);return CUM[x.getUTCMonth()]+Math.min(x.getUTCDate(),DM[x.getUTCMonth()])-1;};
const jst=new Date(Date.now()+9*36e5),TODAY=Date.UTC(jst.getUTCFullYear(),jst.getUTCMonth(),jst.getUTCDate());
/* 帯の1年：9か月前の1日から、ちょうど1年 */
const W0=Date.UTC(jst.getUTCFullYear(),jst.getUTCMonth()-9,1),WN=Math.round((Date.UTC(jst.getUTCFullYear(),jst.getUTCMonth()+3,1)-W0)/DAY);
const LS={get:(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??d;}catch(e){return d;}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,dark=()=>matchMedia('(prefers-color-scheme:dark)').matches;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ramp=(v,a,b)=>clamp((v-a)/(b-a),0,1);
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),css=c=>`rgb(${c.map(Math.round).join(',')})`;
const stops=S=>{const P=S.map(([v,c])=>[v,hex(c)]);return v=>{if(v<=P[0][0])return P[0][1];for(let i=1;i<P.length;i++)if(v<=P[i][0])return mix(P[i-1][1],P[i][1],(v-P[i-1][0])/(P[i][0]-P[i-1][0]));return P.at(-1)[1];};};

/* ---------- 季節の色（気温℃ → 色） ---------- */
const UP=stops([[2,'#b9ab93'],[6,'#c6bf95'],[9,'#c3cd8d'],[12,'#a6cc72'],[15,'#7fb75e'],[18,'#5a9c57'],[21,'#468a50']]);      /* 芽吹き → 新緑 → 夏 */
const DN=stops([[1,'#b0a28c'],[4,'#a3795a'],[6.5,'#b85a35'],[8.5,'#d2703a'],[10.5,'#dd9a48'],[12.5,'#c9b257'],[15,'#8fae58'],[18,'#5a9c57'],[21,'#468a50']]);   /* 夏 → 紅葉 → 冬枯れ */
const PINK=hex('#eeb3c2'),SNOW=hex('#f5f9fd'),NEUT=hex('#cfd6dd');
function landCol(T,k,z,sn){
  const up=k>=25&&k<213;let c=up?UP(T):DN(z>900?T+1.5:T);
  if(!up&&k>=213&&k<255&&z>900)c=mix(hex('#6f9f58'),c,ramp(k,228,255));
  if(up&&z<700){const p=1-Math.abs(T-10.2)/2.6;if(p>0)c=mix(c,PINK,Math.min(.85,p*1.15));}
  return sn>0?mix(c,SNOW,sn*.96):c;
}
/* 画面の地（海）と強調の色。1年をゆっくり回る */
const YR=(a)=>{const P=a.map(([d,c])=>[d,hex(c)]);P.push([P[0][0]+365,P[0][1]]);return k=>{if(k<P[0][0])k+=365;for(let i=1;i<P.length;i++)if(k<=P[i][0])return css(mix(P[i-1][1],P[i][1],(k-P[i-1][0])/(P[i][0]-P[i-1][0])));};};
const SEA=[YR([[20,'#d3e0ee'],[80,'#e2eaf1'],[118,'#f8ebef'],[140,'#f0f3e8'],[180,'#e3f1ec'],[230,'#e4f0f0'],[265,'#f6efe0'],[295,'#f8ebdf'],[325,'#ecebeb'],[345,'#d3e0ee']]),
  YR([[20,'#101f33'],[80,'#142030'],[118,'#2a1b26'],[140,'#1b2620'],[180,'#10261f'],[230,'#10242a'],[265,'#2a2214'],[295,'#2c1d14'],[325,'#1d2026'],[345,'#101f33']])];
const ACC=[YR([[20,'#2b66a8'],[80,'#4a6f96'],[118,'#b4446b'],[140,'#4d7a35'],[180,'#2a7a4d'],[230,'#2a7a62'],[265,'#96661a'],[295,'#b04e1c'],[325,'#7a5f4c'],[345,'#2b66a8']]),
  YR([[20,'#7ab8f2'],[80,'#9dbbd8'],[118,'#f49dbb'],[140,'#a8d486'],[180,'#7fd0a0'],[230,'#7dcfb8'],[265,'#e8bd6a'],[295,'#f0a071'],[325,'#cfb39d'],[345,'#7ab8f2']])];

const MODES=[['iro','季節の色'],['temp','気温'],['snow','雪'],['hatsu','初積雪'],['sk','桜'],['ka','紅葉']];
/* S＝数字を出す観測点。Z＝観測点ではない場所（山・町・地図で押した所など）を選んだときの、その場所。N＝積雪の観測点（Sで積雪を測っていないときは近くの点） */
let el,$,J,S,Z=null,N=null,D=TODAY,mode='iro',img=null,grid=null,cv,cx,buf=null,snc=null,p1m=null,playing=0;
const byK=k=>J.st.find(s=>s.k===k);

/* ---------- 値の取り出し（ない日は null） ---------- */
const ix=d=>Math.round((d-Date.UTC(J.y0,0,1))/DAY);
const rT=(s,d)=>{const v=s.t&&s.t[ix(d)];return v==null?null:v/10;},rD=(s,d)=>{if(!s.d)return null;const v=s.d[ix(d)];return v==null?null:v;};
const nT=(s,d)=>s.nt[doy(d)]/10,nD=(s,d)=>s.ns?s.ns[doy(d)]:null;
/* 前7日の平均気温と平年の差。5日分以上そろったときだけ */
function t7(s,d){let a=0,b=0,n=0;for(let i=0;i<7;i++){const v=rT(s,d-i*DAY);if(v==null)continue;a+=v;b+=nT(s,d-i*DAY);n++;}return n<5?null:{v:a/n,n:b/n,d:(a-b)/n};}
const lastRec=s=>{if(!s.t)return 0;let i=s.t.length-1;while(i>=0&&s.t[i]==null)i--;return Date.UTC(J.y0,0,1)+i*DAY;};
/* 今日の気温の記録は翌日に出るので、「今日」は記録のある最後の日で見る（3日より古ければ出さない） */
const recDay=(s,d)=>{const l=lastRec(s);return d>l&&d<=TODAY&&d-l<=3*DAY?l:d;};
/* 月日 → この1年の中の日付。去年は1年前 */
const inW=m=>{if(!m)return null;let d=Date.UTC(U(W0).getUTCFullYear(),m[0]-1,m[1]);if(d<W0)d=Date.UTC(U(W0).getUTCFullYear()+1,m[0]-1,m[1]);return d;};
const lastY=d=>{const x=U(d);return Date.UTC(x.getUTCFullYear()-1,x.getUTCMonth(),x.getUTCDate());};
/* 積雪の便り（毎日の最深積雪から計算）。y の秋からの冬 */
const winter={};
function snowEv(s,y){
  const key=s.k+y+(s.t?s.t.length:'');if(winter[key])return winter[key];const r={};
  if(s.d){/* すぐ前や後の日が欠測なら、日が決められないので出さない */
    const ok=(i,q)=>{for(let j=1;j<=3;j++)if(s.d[i+q*j]===null)return false;return true;};const a=ix(Date.UTC(y,8,1)),b=Math.min(s.d.length,ix(Date.UTC(y+1,5,30)));
    if(a>=0)for(let i=a;i<b;i++)if(s.d[i]>=1){if(ok(i,-1))r.sek=Date.UTC(J.y0,0,1)+i*DAY;break;}
    /* 根雪：1cm以上が30日以上続く（途中のとぎれは合わせて5日まで）いちばん長い期間 */
    const from=Math.max(0,a);let best=null;
    for(let i=from;i<b;i++){if(!(s.d[i]>=1)||(i>from&&s.d[i-1]>=1))continue;let gap=0,no=0,e=i;for(let j=i;j<b;j++){if(s.d[j]==null){if(++no>10)break;continue;}no=0;if(s.d[j]>=1)e=j;else if(++gap>5)break;}   /* 欠測の日は飛ばす（10日より長く続いたら打ち切る） */
      if(e-i+1>=30&&(!best||e-i>best[1]-best[0]))best=[i,e];}
    if(best){if(a>=0&&ok(best[0],-1))r.nek=Date.UTC(J.y0,0,1)+best[0]*DAY;if(best[1]<s.d.length-6&&ok(best[1],1))r.nekE=Date.UTC(J.y0,0,1)+best[1]*DAY;}}
  if(s.d&&!r.nek){let i=s.d.length-1;while(i>=0&&s.d[i]==null&&s.d.length-i<4)i--;const e=i;while(i>=0&&(s.d[i]>=1||s.d[i]==null))i--;if(e-i>=3&&e-i<30&&U(Date.UTC(J.y0,0,1)+e*DAY)>=Date.UTC(y,8,1)&&ix(TODAY)-e<4)r.go=Date.UTC(J.y0,0,1)+(i+1)*DAY;}
  return winter[key]=r;
}
const wy=m=>U(inW([m,1])).getUTCFullYear();     /* この1年の中の、その月の年 */
/* 便りの一覧：k=種類, t=この1年, n=平年, l=1年前 */
function events(s){
  const o=[],e=s.e||{},ph=(k,n)=>{const p=s.p&&s.p[k];if(!p)return;const f=y=>p.y[y]?Date.UTC(y,p.y[y][0]-1,p.y[y][1]):null,nor=inW(p.nor),y=nor?U(nor).getUTCFullYear():wy(k==='sk'||k==='sm'?5:10);o.push({k,n,t:f(y),nor,l:f(y-1)});};
  const ay=wy(9),sy=wy(4)-1,a=snowEv(s,ay),a1=snowEv(s,ay-1),b=snowEv(s,sy),b1=snowEv(s,sy-1);
  if(s.d||s.h||e.nekE)o.push({k:'nekE',n:'雪解け',t:b.nekE,nor:inW(e.nekE),l:b1.nekE});
  ph('sk','桜 開花');ph('sm','桜 満開');ph('ic','いちょう 黄葉');ph('ka','かえで 紅葉');
  for(const [n,m] of e.kan||[])o.push({k:'kan',n:'初冠雪 '+n,nor:inW(m),only:1});
  if(e.shimo)o.push({k:'shimo',n:'初霜',nor:inW(e.shimo),only:1});
  if(e.yuki)o.push({k:'yuki',n:'初雪',nor:inW(e.yuki),only:1});
  if(s.d||s.h||e.sek)o.push({k:'sek',n:'初積雪',t:a.sek,nor:inW(e.sek),l:a1.sek});
  if(s.d||s.h||e.nek)o.push({k:'nek',n:'根雪',t:a.nek,nor:inW(e.nek),l:a1.nek,go:a.go});
  if(s.ice)o.push({k:'ice',n:'流氷 初日',nor:inW(s.ice.a),only:1});
  if(s.ice&&s.ice.s)o.push({k:'iceS',n:'流氷 接岸',nor:inW(s.ice.s),only:1});
  return o.filter(x=>x.t||x.nor||x.l||x.go).sort((x,y)=>(x.t||x.nor||0)-(y.t||y.nor||0));
}
/* いちばん近い観測点。高さの差も少し見る */
const km=(a,b)=>Math.hypot(a.lat-b.lat,(a.lon-b.lon)*Math.cos(a.lat*Math.PI/180))*111.2;
const near=(p,f)=>{let b=null,m=1e9;for(const s of J.st){if(f&&!f(s))continue;const v=km(p,s)+Math.abs((p.alt||0)-s.alt)*.012;if(v<m){m=v;b=s;}}return b;};
/* 選んだ場所の便り。その観測点にない物は、いちばん近い観測点の記録を、名前を付けて足す */
function allEv(){const L=events(S),o=L.slice(),p=Z||S,add=(s,ks)=>{if(s&&s!==S)for(const e of events(s))if(ks.includes(e.k)&&!L.some(x=>x.k===e.k))o.push({...e,at:s.n});};
  if(N!==S)add(N,['nekE','sek','nek']);add(near(p,s=>s.p&&s.p.sk),['sk','sm']);add(near(p,s=>s.p&&s.p.ka),['ka']);add(near(p,s=>s.p&&s.p.ic),['ic']);
  return o.sort((x,y)=>(x.t||x.nor||0)-(y.t||y.nor||0));}
const dif=(a,b)=>Math.round((a-b)/DAY);
const ew=n=>n===0?'同じ日':n<0?`${-n}日 早い`:`${n}日 遅い`;

/* ---------- 二十四節気・七十二候（太陽の黄経から計算） ---------- */
function kou(d){const n=(d+15*36e5)/DAY-10957.5,g=(357.528+.9856003*n)*Math.PI/180,l=280.46+.9856474*n+1.915*Math.sin(g)+.02*Math.sin(2*g),i=Math.floor((((l-315)%360+360)%360)/5);return {k:J.kou[i],i};}

/* ---------- 地図を塗る ---------- */
const GS=26,NZ=12;
async function prep(){
  const im=new Image(),r=await fetch('data/season-map.png'+(window.NV?'?v='+window.NV:''));if(!r.ok)throw new Error('season-map '+r.status);const u=URL.createObjectURL(await r.blob());   /* 圏外でも、保存した画像から確実に読むため、fetch で受け取る */
  await new Promise((ok,ng)=>{im.onload=ok;im.onerror=()=>ng(new Error('season-map'));im.src=u;});
  const c=document.createElement('canvas');c.width=J.map.w;c.height=J.map.h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);
  img=x.getImageData(0,0,c.width,c.height).data;
  const gw=Math.ceil(J.map.w/GS)+2,gh=Math.ceil(J.map.h/GS)+2,A=J.st.map(s=>({s,p:px(s)})),near=[];
  for(let j=0;j<gh;j++)for(let i=0;i<gw;i++){const f=(L,n)=>{const q=L.map(a=>({s:a.s,w:1/Math.pow(((a.p[0]-i*GS)**2+(a.p[1]-j*GS)**2)+260,1.25)})).sort((a,b)=>b.w-a.w).slice(0,n),t=q.reduce((a,b)=>a+b.w,0);return q.map(a=>[a.s,a.w/t]);};near.push([f(A,6),f(A.filter(a=>a.s.ws),6)]);}
  grid={gw,gh,near};buf=x.createImageData(J.map.w,J.map.h);cv.width=J.map.w;cv.height=J.map.h;cx=cv.getContext('2d');
}
const px=s=>{const r=s.lat*Math.PI/180,X=(s.lon+180)/360*65536,Y=(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*65536;return [(X-J.map.x)*J.map.s,(Y-J.map.y)*J.map.s];};
const sm=(s,k)=>{let a=0;for(let i=-6;i<=6;i+=3)a+=s.nt[(k+i+365)%365];return a/50;};      /* 平年気温を、前後6日でならす */
/* この1年の進み：桜と紅葉の「平年との差」を、近い気象台から広げて、過ぎた季節の色を前後にずらす（日） */
let shifts=null;
function shiftOf(s,k){
  if(!shifts){shifts={};for(const [key,q] of [['sk','sk'],['ka','ka']]){const L=J.st.map(a=>{const e=a.p&&events(a).find(x=>x.k===q);return e&&e.t&&e.nor?[a,dif(e.t,e.nor)]:null;}).filter(Boolean);shifts[key]=new Map(J.st.map(a=>{if(L.length<3)return [a,0];let u=0,w=0;for(const [b,d] of L){const g=1/((a.lat-b.lat)**2+((a.lon-b.lon)*.73)**2+.05);u+=g*d;w+=g;}return [a,u/w];}));}}
  return shifts.sk.get(s)*ramp(k,55,85)*(1-ramp(k,150,195))+shifts.ka.get(s)*ramp(k,235,275)*(1-ramp(k,325,345));}
const tk=(s,k)=>{const q=k-shiftOf(s,k),a=Math.floor(q),f=q-a;return sm(s,(a+365)%365)*(1-f)+sm(s,(a+366)%365)*f;};
function field(k){
  const {gw,gh,near}=grid,F=new Float32Array(gw*gh*NZ*3),sd=(k+365-212)%365,T0=new Map(J.st.map(s=>[s,tk(s,k)+.006*s.alt]));
  near.forEach(([a,b],q)=>{const t=a.reduce((v,[s,w])=>v+T0.get(s)*w,0);
    for(let z=0;z<NZ;z++){let sn=0,wt=0,on=0,off=0;for(const [s,w] of b)if(s.ws[z]!=null){on+=s.ws[z]*w;off+=s.we[z]*w;wt+=w;}
      if(wt>.3)sn=ramp(sd,on/wt-7,on/wt+7)*(1-ramp(sd,off/wt-9,off/wt+9));
      const c=landCol(t-.006*z*200,k,z*200,sn),o=(q*NZ+z)*3;F[o]=c[0];F[o+1]=c[1];F[o+2]=c[2];}});
  return F;
}
function paint(){
  if(!img)return;const w=J.map.w,h=J.map.h,{gw}=grid,F=field(doy(D)),o=buf.data,dk=dark()?.82:1;
  /* 北方領土は観測点がないので、塗らずに灰色で残す。本州は出さない */
  const nx=X(145.37),ny=Y(43.62),hx=X(140.62),hy=Y(41.6),sx=X(145.86);
  for(let y=0,i=0;y<h;y++){const gy=y/GS|0,fy=y/GS-gy;for(let x=0;x<w;x++,i+=4){
    const e=img[i];if(!e||!img[i+2]||(y>hy&&x>hx)){o[i+3]=0;continue;}
    const sh=(.7+img[i+1]/252*.46)*dk;let r,g,b;
    if((x>nx&&y<ny)||x>sx){r=NEUT[0];g=NEUT[1];b=NEUT[2];}
    else{const gx=x/GS|0,fx=x/GS-gx,zf=(e-1)/20,z=Math.min(NZ-2,zf|0),fz=Math.min(1,zf-z),n=(gy*gw+gx)*NZ*3+z*3,m=n+gw*NZ*3,p=NZ*3,
      a=(1-fx)*(1-fy),c=fx*(1-fy),d=(1-fx)*fy,u=fx*fy,L=q=>{const v=F[n+q]*a+F[n+p+q]*c+F[m+q]*d+F[m+p+q]*u,V=F[n+3+q]*a+F[n+p+3+q]*c+F[m+3+q]*d+F[m+p+3+q]*u;return v+(V-v)*fz;};r=L(0);g=L(1);b=L(2);}
    o[i]=r*sh;o[i+1]=g*sh;o[i+2]=b*sh;o[i+3]=img[i+2];}}
  cx.putImageData(buf,0,0);
}
const X=l=>((l+180)/360*65536-J.map.x)*J.map.s,Y=a=>px({lat:a,lon:0})[1];

/* ---------- 地図の札 ---------- */
const MAIN=['札幌','旭川','函館','帯広','釧路','網走','稚内','根室','倶知安','室蘭','名寄','富良野','江差','浦河','北見','紋別','羽幌'];
const sg=(v,n=1)=>(v>0?'+':v<0?'−':'±')+Math.abs(v).toFixed(n);
const COL={hot:'#b8412c',warm:'#c9743f',mid:'#5f7285',cool:'#4a86c5',cold:'#1f5597'};
function mark(s){
  /* → {a:大きい字, b:小さい字, c:色, off:まだ, nor:平年} */
  if(mode==='iro')return MAIN.includes(s.n)||(s===S&&!Z)?{}:null;
  if(mode==='temp'){if(D>TODAY)return {a:sg(nT(s,D)).replace('+',''),b:'平年',nor:1};const v=t7(s,recDay(s,D));return v?{a:sg(v.d),c:v.d>=2?COL.hot:v.d>=.5?COL.warm:v.d<=-2?COL.cold:v.d<=-.5?COL.cool:COL.mid}:null;}
  if(mode==='snow'){if(!s.ns)return null;if(D>TODAY)return {a:Math.round(nD(s,D)),b:'平年',nor:1};
    let v=null,n=nD(s,D);if(D===TODAY){const r=snc&&snc[s.id];if(!r)return null;v=r.v;if(r.n!=null)n=r.n;}else v=rD(s,D);
    if(v==null||(v===0&&!n))return null;const p=n>=3?v/n*100:null;return {a:Math.round(v),b:p==null?'':Math.round(p)+'%',c:p==null?COL.mid:p>=140?COL.cold:p>=110?COL.cool:p<=60?COL.hot:p<=90?COL.warm:COL.mid};}
  const e=events(s).find(x=>x.k===(mode==='hatsu'?'sek':mode));if(!e||!(e.t||e.nor))return null;
  const t=e.t||e.nor,df=e.t&&e.nor?dif(e.t,e.nor):null,past=e.t!=null;
  return {a:md(t),b:past?(df==null?'':df===0?'±0日':(df>0?'+':'−')+Math.abs(df)+'日'):'平年',nor:!past,off:D<t,c:mode==='sk'?'#b4446b':mode==='ka'?'#b04e1c':'#2b66a8'};
}
function marks(){
  const box=$('#seMk'),W=cv.clientWidth,H=cv.clientHeight;if(!W)return;
  const k=W/J.map.w,used=[],ord=[...(Z?[]:[S]),...MAIN.map(n=>J.st.find(s=>s.n===n)),...J.st].filter((s,i,a)=>s&&a.indexOf(s)===i);
  /* 日付と候の文字の場所は空けておく */
  for(const q of ['#seDate','#seKou']){const a=$(q).getBoundingClientRect(),b=cv.getBoundingClientRect();used.push([a.left-b.left,a.top-b.top,a.right-b.left,a.bottom-b.top]);}
  let h='';for(const s of ord){const m=mark(s);if(!m)continue;const [x0,y0]=px(s),x=x0*k,y=y0*k,big=m.a!=null;
    const w=big?Math.max(34,String(m.a).length*8.4+10):s.n.length*12+8,ht=big?(m.b?33:21):19,r=big?[x-w/2,y-ht/2,x+w/2,y+ht/2]:[x-6,y-9,x+w+6,y+10];
    if(!big&&r[2]>W-2){r[0]=x-w-6;r[2]=x+6;}
    if((s!==S||Z)&&used.some(u=>r[0]<u[2]+1&&r[2]>u[0]-1&&r[1]<u[3]+1&&r[3]>u[1]-1))continue;used.push(r);
    h+=`<button type="button" class="semk${big?' big':''}${m.nor?' nor':''}${m.off?' off':''}${s===S&&!Z?' on':''}${!big&&r[0]<x-20?' lft':''}" data-k="${s.k}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px${m.c?';--c:'+m.c:''}" aria-label="${esc(s.n)}${big?' '+m.a+(m.b?' '+m.b:''):''}">${big?`<b>${m.a}</b>${m.b?`<small>${m.b}</small>`:''}`:`<i></i><span>${esc(s.n)}</span>`}</button>`;}
  if(Z){const [x,y]=px(Z);h+=`<span class="sepin" style="left:${(x*k).toFixed(1)}px;top:${(y*k).toFixed(1)}px"><b${x*k>W*.68?' class="l"':''}>${esc(Z.n)}</b></span>`;}
  box.innerHTML=h;
}

/* 選んだ場所の、その日の気温と雪（目安）。観測点でない所は、まわりの観測点と標高から */
function here(k){
  const sd=(k+365-212)%365,z=clamp((Z||S).alt/200,0,NZ-1.01),i=z|0,f=z-i,sno=(on,off)=>ramp(sd,on-7,on+7)*(1-ramp(sd,off-9,off+9)),at=(s,n)=>s[n][i]==null||s[n][i+1]==null?s[n][i]:s[n][i]+(s[n][i+1]-s[n][i])*f;
  if(!Z)return {T:tk(S,k),sn:S.ws&&at(S,'ws')!=null?sno(at(S,'ws'),at(S,'we')):0,z:S.alt};
  const g=(L,v)=>{let a=0,w=0;for(const s of L){const x=v(s);if(x==null)continue;const u=1/(km(Z,s)**2+30)**1.25;a+=x*u;w+=u;}return w?a/w:null;};
  Z.A=Z.A||J.st.slice().sort((a,b)=>km(Z,a)-km(Z,b)).slice(0,6);Z.B=Z.B||J.st.filter(s=>s.ws).sort((a,b)=>km(Z,a)-km(Z,b)).slice(0,6);
  const on=g(Z.B,s=>at(s,'ws')),off=g(Z.B,s=>at(s,'we'));return {T:g(Z.A,s=>tk(s,k)+.006*s.alt)-.006*Z.alt,sn:on==null?0:sno(on,off),z:Z.alt};
}
/* 観測点でない場所の「雪のある時期」と「紅葉のころ」の目安。上旬・中旬・下旬で出す */
function guess(){
  const V=[...Array(365).keys()].map(k=>here(k)),nm=k=>{let m=0;while(CUM[m+1]<=k)m++;const d=k-CUM[m];return `${m+1}月${d<10?'上旬':d<20?'中旬':'下旬'}`;},o=[];
  const on=V.map(v=>v.sn>.5),a=on.findIndex((x,i)=>i>212&&x&&!on[i-1]),b=on.findIndex((x,i)=>i<212&&x&&!on[i+1]);if(a>0&&b>0)o.push(['雪のある時期',`${nm(a)}〜${nm(b)}`]);
  if(Z.alt<1700){const c=V.map((v,i)=>{const T=v.T+(v.z>900?1.5:0);return i>225&&T<10&&T>6.8;}),f=c.indexOf(true),l=c.lastIndexOf(true);if(f>0)o.push(['紅葉のころ',nm(f)===nm(l)?nm(f):`${nm(f)}〜${nm(l)}`]);}
  return o;
}
/* ---------- 1年の帯 ---------- */
function ribbon(){
  const c=$('#seRib'),n=WN;c.width=n;c.height=1;const x=c.getContext('2d'),im=x.createImageData(n,1);
  for(let i=0;i<n;i++){const k=doy(W0+i*DAY),h=here(k),v=landCol(h.T,k,h.z,h.sn);im.data.set([v[0],v[1],v[2],255],i*4);}
  x.putImageData(im,0,0);
  let m='';for(let i=0;i<12;i++){const d=Date.UTC(U(W0).getUTCFullYear(),U(W0).getUTCMonth()+i,1),e=Date.UTC(U(W0).getUTCFullYear(),U(W0).getUTCMonth()+i+1,1);m+=`<span style="left:${((d-W0)/DAY/n*100).toFixed(2)}%;width:${((e-d)/DAY/n*100).toFixed(2)}%">${U(d).getUTCMonth()+1}<i>月</i></span>`;}
  $('#seMon').innerHTML=m;$('#seFut').style.left=((TODAY-W0)/DAY/n*100)+'%';
}
/* ---------- 舞うもの（雪・花びら・落ち葉） ---------- */
const FX={P:[],k:'',raf:0,on:false,
  kind(){const k=doy(D),{T,sn}=this.h&&this.hk===k+(Z?Z.n+Z.lat:S.k)?this.h:(this.hk=k+(Z?Z.n+Z.lat:S.k),this.h=here(k)),up=k>=25&&k<213;if(sn>.5&&(k>270||k<120))return 'snow';if(up&&T>8.6&&T<12)return 'sakura';if(!up&&T>3.5&&T<11.5)return 'leaf';return '';},
  start(){if(calm||this.on)return;this.on=true;this.last=0;this.raf=requestAnimationFrame(t=>this.tick(t));},
  stop(){this.on=false;cancelAnimationFrame(this.raf);},
  tick(t){
    if(!this.on)return;this.raf=requestAnimationFrame(q=>this.tick(q));if(t-this.last<32)return;const dt=Math.min(60,t-this.last)/1000;this.last=t;
    const c=$('#seFx'),W=c.clientWidth,H=c.clientHeight,r=Math.min(2,devicePixelRatio||1);if(!W)return;if(c.width!==Math.round(W*r)){c.width=Math.round(W*r);c.height=Math.round(H*r);}
    const k=this.kind();if(k!==this.k){this.k=k;this.fade=0;}const N=!k?0:Math.round((k==='snow'?34:15)*Math.min(1.7,W/520));
    while(this.P.length<N)this.P.push({x:Math.random()*W,y:Math.random()*H,s:.6+Math.random()*.8,a:Math.random()*6.3,v:Math.random()});if(this.P.length>N)this.P.length=N;
    this.fade=Math.min(1,(this.fade||0)+dt*.8);const x=c.getContext('2d');x.setTransform(r,0,0,r,0,0);x.clearRect(0,0,W,H);
    for(const p of this.P){p.a+=dt*(k==='snow'?.8:1.7)*(p.v+.4);p.y+=dt*(k==='snow'?15:21)*p.s;p.x+=dt*(Math.sin(p.a)*13+(k==='snow'?4:9));if(p.y>H+8){p.y=-8;p.x=Math.random()*W;}if(p.x>W+8)p.x=-8;
      const ed=Math.min(1,p.y/40,(H-p.y)/40);x.globalAlpha=Math.max(0,ed)*this.fade*(k==='snow'?.9:.85);x.save();x.translate(p.x,p.y);
      if(k==='snow'){x.fillStyle=dark()?'#dbe8f6':'#ffffff';x.strokeStyle='rgba(90,130,175,.45)';x.lineWidth=.7;x.beginPath();x.arc(0,0,1.7*p.s+.6,0,7);x.fill();if(!dark())x.stroke();}
      else{x.rotate(p.a*.8);x.scale(1,.55+.45*Math.sin(p.a*1.3));const q=p.s*(k==='sakura'?4.4:4.8);x.beginPath();
        if(k==='sakura'){x.fillStyle=p.v>.5?'#f3b6c8':'#ee9fb8';x.moveTo(0,-q);x.bezierCurveTo(q,-q*.6,q*.8,q*.7,q*.18,q);x.lineTo(0,q*.72);x.lineTo(-q*.18,q);x.bezierCurveTo(-q*.8,q*.7,-q,-q*.6,0,-q);}
        else{x.fillStyle=['#c8502c','#dc8a34','#b9762f'][p.v*3|0];x.moveTo(0,-q*1.25);x.quadraticCurveTo(q*.95,-q*.1,0,q);x.quadraticCurveTo(-q*.95,-q*.1,0,-q*1.25);}
        x.fill();}
      x.restore();}
    x.globalAlpha=1;
  }};

/* ---------- 日を変えたとき ---------- */
let wait=0;
function setDay(d){D=clamp(d,W0,W0+(WN-1)*DAY);if(wait)return;wait=requestAnimationFrame(()=>{wait=0;day();});}
function day(){
  const k=doy(D),i=dark()?1:0,p=(D-W0)/DAY/(WN-1)*100,q=kou(D);
  el.style.setProperty('--se-sea',SEA[i](k));el.style.setProperty('--se-ac',ACC[i](k));
  $('#seDate').innerHTML=`<b>${md(D).replace('/','<i>.</i>')}</b><span>${WD[U(D).getUTCDay()]}${D===TODAY?'・今日':D>TODAY?'・平年':''}</span>`;
  $('#seKou').innerHTML=`<b>${esc(q.k[1])}</b><span>${esc(q.k[2])}</span><small>${esc(q.k[0])}・${['初候','次候','末候'][q.i%3]}</small>`;$('#seKou').title=q.k[3];
  const r=$('#seR');r.value=String(Math.round((D-W0)/DAY));r.setAttribute('aria-valuetext',md(D));$('#seKnob').style.left=p+'%';$('#seNow').hidden=D===TODAY;
  paint();marks();now();cursor();
}
/* 選んだ場所の、その日の例年比 */
function now(){
  const f=D>TODAY,d=recDay(S,D),t=f?null:t7(S,d),ly=f?null:t7(S,lastY(d)),s=[];
  if(f)s.push(['平年の気温',`${sg(nT(S,D)).replace('+','')}<small>℃</small>`,'']);
  else if(t)s.push([`気温<em>${md(d)}までの7日</em>`,`${sg(t.v).replace('+','')}<small>℃</small>`,cmp(t.d,'℃',1,['高い','低い'],.3)+(ly?`<span>去年より ${sg(t.v-ly.v)}℃</span>`:''),t.d]);
  else s.push(['気温','－',`<span>${S.t?'記録なし':'読み込み中…'}</span>`]);
  if(N.ns){let v=null,n=nD(N,D);const at=N===S?'':`<em>${esc(N.n)}</em>`;if(D===TODAY){const r=snc&&snc[N.id];if(r){v=r.v;if(r.n!=null)n=r.n;}}else if(!f)v=rD(N,D);const l=f?null:rD(N,lastY(D));
    if(f)s.push(['平年の積雪'+at,`${Math.round(n)}<small>cm</small>`,'']);
    else if(v!=null&&(v>0||n>0))s.push(['積雪'+at,`${Math.round(v)}<small>cm</small>`,cmp(v-n,'cm',0,['多い','少ない'],1.5).replace('class="p"','class="m2"').replace('class="m"','class="p2"')+(l!=null?`<span>去年より ${sg(v-l,0)}cm</span>`:'')]);
    else if(v==null&&n>0)s.push(['積雪'+at,'－',`<span>${(D===TODAY&&snc===null)||!N.t?'読み込み中…':'記録なし'}</span>`]);}
  $('#seNowV').innerHTML=s.map(([a,b,c])=>`<div><dt>${a}</dt><dd>${b}</dd>${c?`<p>${c}</p>`:''}</div>`).join('');
}
const cmp=(v,u,n,w,z)=>Math.abs(v)<z?'<b class="n">ほぼ平年並み</b>':`<b class="${v>0?'p':'m'}">平年より ${Math.abs(v).toFixed(n)}${u} ${w[v>0?0:1]}</b>`;

/* ---------- 1年のグラフ（帯と同じ横軸） ---------- */
let CH=null;
function chart(){
  const box=$('#seCh'),W=box.clientWidth;if(!W)return;const H=W<600?230:290,L=30,R=4,B=20,ph=H-B-8,x=i=>L+(W-L-R)*i/(WN-1);
  const A=[],Nn=[],P=[],sn=[],sa=[];for(let i=0;i<WN;i++){const d=W0+i*DAY,a=t7(S,d),l=t7(S,lastY(d));let n=0;for(let j=0;j<7;j++)n+=nT(S,d-j*DAY);Nn.push(n/7);A.push(d<=TODAY&&a?a.v:null);P.push(l?l.v:null);sn.push(nD(N,d));sa.push(d<=TODAY?rD(N,d):null);}
  const all=[...Nn,...A,...P].filter(v=>v!=null),lo=Math.floor((Math.min(...all)-1)/5)*5,hi=Math.ceil((Math.max(...all)+1)/5)*5,y=v=>8+ph*(hi-v)/(hi-lo),mx=Math.max(40,...sn.map(v=>v||0),...sa.map(v=>v||0))*1.9,ys=v=>8+ph-ph*v/mx;
  const line=(V,f)=>{let d='',on=0;V.forEach((v,i)=>{if(v==null){on=0;return;}d+=(on?'L':'M')+x(i).toFixed(1)+' '+f(v).toFixed(1);on=1;});return d;};
  const area=(V)=>{let d='',s=-1;const cl=i=>{d+=`L${x(i).toFixed(1)} ${ys(0).toFixed(1)}Z`;};V.forEach((v,i)=>{if(v==null){if(s>=0)cl(i-1);s=-1;return;}if(s<0){s=i;d+=`M${x(i).toFixed(1)} ${ys(0).toFixed(1)}`;}d+=`L${x(i).toFixed(1)} ${ys(v).toFixed(1)}`;});if(s>=0)cl(V.length-1);return d;};
  /* 平年との差を塗る（高い＝赤、低い＝青） */
  let hot='',cold='';for(let i=1;i<WN;i++){const a=A[i-1],b=A[i];if(a==null||b==null)continue;const q=(a+b)/2-(Nn[i-1]+Nn[i])/2,p=`M${x(i-1).toFixed(1)} ${y(a).toFixed(1)}L${x(i).toFixed(1)} ${y(b).toFixed(1)}L${x(i).toFixed(1)} ${y(Nn[i]).toFixed(1)}L${x(i-1).toFixed(1)} ${y(Nn[i-1]).toFixed(1)}Z`;if(q>0)hot+=p;else cold+=p;}
  let g='';for(let v=lo;v<=hi;v+=10)g+=`<path class="g${v===0?' z':''}" d="M${L} ${y(v).toFixed(1)}H${W-R}"/><text x="${L-5}" y="${(y(v)+4).toFixed(1)}" text-anchor="end">${v}°</text>`;
  for(let m=0;m<12;m++){const a=Date.UTC(U(W0).getUTCFullYear(),U(W0).getUTCMonth()+m,1),b=Date.UTC(U(W0).getUTCFullYear(),U(W0).getUTCMonth()+m+1,1);g+=`<text x="${((x((a-W0)/DAY)+x((b-W0)/DAY-1))/2).toFixed(1)}" y="${H-4}" text-anchor="middle">${U(a).getUTCMonth()+1}</text>`;}
  const tx=x((TODAY-W0)/DAY);
  box.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(S.n)}の1年の気温と積雪。今年・平年・去年">${g}
<path class="sa" d="${area(sa)}"/><path class="sn" d="${line(sn,ys)}"/><path class="hot" d="${hot}"/><path class="cold" d="${cold}"/><path class="ly" d="${line(P,y)}"/><path class="nr" d="${line(Nn,y)}"/><path class="ty" d="${line(A,y)}"/>
<path class="td" d="M${tx.toFixed(1)} 8V${8+ph}"/><path class="cu" id="seCu" d="M0 4V${8+ph}"/></svg>`;
  CH={x,W};cursor();
  box.onclick=e=>{const r=box.getBoundingClientRect();setDay(W0+Math.round(clamp((e.clientX-r.left-L)/(W-L-R),0,1)*(WN-1))*DAY);};
}
function cursor(){const c=$('#seCu');if(c&&CH)c.setAttribute('transform',`translate(${CH.x((D-W0)/DAY).toFixed(1)} 0)`);}

/* ---------- 季節の便り ---------- */
function letters(){
  const E=allEv(),ab=J.st.find(s=>s.n==='網走'),nxt=d=>{while(d<=TODAY){const x=U(d);d=Date.UTC(x.getUTCFullYear()+1,x.getUTCMonth(),x.getUTCDate());}return d;},
    nx=[...E.filter(e=>e.nor&&!(e.t&&e.nor>TODAY)&&!['sm','iceS'].includes(e.k)).map(e=>[e.n+(e.at?`（${e.at}）`:''),nxt(e.nor)]),...(S.ice||!ab?[]:[['流氷 初日（網走）',nxt(inW(ab.ice.a))]])].sort((a,b)=>a[1]-b[1]).slice(0,3);
  /* 記録のある便り：横の線の上に、平年（白丸）と今年（塗り）を置く */
  const rows=E.filter(e=>!e.only),R=28,pos=n=>50+clamp(n,-R,R)/R*46;
  $('#seLt').innerHTML=rows.length?rows.map(e=>{const a=e.t&&e.nor?dif(e.t,e.nor):null,b=e.l&&e.nor?dif(e.l,lastY(e.nor)):null;
    return `<button type="button" class="selr k-${e.k}" data-d="${e.t||e.nor||''}"><span class="n">${esc(e.n)}${e.at?`<small>${esc(e.at)}</small>`:''}</span><span class="v">${e.t?`<b>${md(e.t)}</b>`:`<b class="w">${e.go?`${md(e.go)}から積雪が継続中`:e.nor&&e.nor>TODAY?'まだ':'記録なし'}</b>`}<small>${e.nor?'平年 '+md(e.nor):''}${e.l?`${e.nor?'・':''}去年 ${md(e.l)}`:''}</small></span>
<span class="x">${e.nor?`<i class="c"></i>${b!=null?`<i class="l" style="left:${pos(b)}%"></i>`:''}${a!=null?`<i class="s" style="left:${Math.min(50,pos(a))}%;width:${Math.abs(pos(a)-50)}%"></i><i class="t" style="left:${pos(a)}%"></i>`:''}`:''}</span><span class="d">${a!=null?ew(a):''}</span></button>`;}).join(''):'<p class="empty">この場所の記録はありません</p>';
  const only=E.filter(e=>e.only);$('#seNor').innerHTML=only.map(e=>`<span>${esc(e.n)} <b>${md(e.nor)}</b></span>`).join('');$('#seNorB').hidden=!only.length;
  $('#seNx').innerHTML=nx.map(([n,d])=>`<li><b>${esc(n)}</b><span>平年 ${md(d)}</span><small>あと${dif(d,TODAY)}日</small></li>`).join('');
}
function outlook(){
  const b=$('#seP1');if(!p1m){b.hidden=true;return;}b.hidden=false;
  const g=(k,n)=>p1m.items.find(i=>i.kind===k&&i.areaName===n&&i.below!=null),L=[['気温',g('気温','北日本'),['低い','高い']],['降雪量',g('降雪量','北日本日本海側'),['少ない','多い'],'日本海側'],['降水量',g('降水量','北日本太平洋側'),['少ない','多い'],'太平洋側']].filter(x=>x[1]);
  $('#seP1B').innerHTML=L.map(([n,i,w,a])=>`<div class="sep"><span>${n}${a?`<small>${a}</small>`:''}</span><span class="bar"><i class="lo" style="flex:${+i.below}">${w[0]} ${i.below}%</i><i class="no" style="flex:${+i.normal}">${i.normal}%</i><i class="hi" style="flex:${+i.above}">${w[1]} ${i.above}%</i></span></div>`).join('');
  $('#seP1T').textContent=`${md(p1m.a)}から1か月・${md(p1m.r)}発表`;
}
function band(){
  const V=[];for(let i=0;i<WN;i+=3){const k=doy(W0+i*DAY);V.push([i/(WN-1),sm(S,k),N.ns?N.ns[k]:0]);}
  window.NatureBand.set('season',{V,n:S.n,E:allEv().filter(e=>['sk','ka','sek','nek','nekE','ice'].includes(e.k)&&(e.t||e.nor>TODAY)).map(e=>({x:((e.t||e.nor)-W0)/DAY/(WN-1),a:e.n.replace(' 開花','').replace('かえで ','').replace(' 初日',''),b:(e.t?'':'平年 ')+md(e.t||e.nor)})),t:(TODAY-W0)/DAY/(WN-1)});
}

/* ---------- 新しい記録の読み足し（気象庁） ---------- */
const DP=new DOMParser(),num=s=>{s=s.trim();if(/\]|×|\/\/\/|#/.test(s))return null;const m=s.match(/^-?\d+(\.\d+)?/);return m?+m[0]:null;};
const txt=async(u,enc)=>{const r=await fetch(u);if(!r.ok)throw new Error('HTTP '+r.status);return new TextDecoder(enc||'utf-8').decode(await r.arrayBuffer());};
const more={};
function fresh(s){return more[s.k]=more[s.k]||(async()=>{
  let got=false;if(!s.t){const j=await window.NatureData.load('season/'+s.k);s.t=j.t;s.d=j.d;got=true;}
  let l=lastRec(s),ch=false;if(l>=TODAY-DAY)return got;
  for(let y=U(l+DAY).getUTCFullYear(),m=U(l+DAY).getUTCMonth()+1;Date.UTC(y,m-1,1)<=TODAY;m===12?(y++,m=1):m++){
    const key=`nature.season.v1.${s.k}.${y}${pad(m)}`,done=Date.UTC(y,m,2)<=TODAY;let R=done?LS.get(key,null):null;
    if(!R){const [p,b]=s.k.split('_'),h=await txt(`${ST}etrn/view/daily_${s.s?'s':'a'}1.php?prec_no=${p}&block_no=${b}&year=${y}&month=${m}&day=&view=`);R=[];
      for(const tr of DP.parseFromString(h,'text/html').querySelectorAll('tr')){const c=[...tr.children].map(x=>x.textContent.trim());if(!/^\d+$/.test(c[0]||'')||c.length<(s.s?21:18))continue;const t=num(c[s.s?6:4]),q=c[s.s?18:17],d=q==='--'?0:num(q);if(t!=null||d!=null&&q!=='')R.push([+c[0],t==null?null:Math.round(t*10),d]);}
      if(done&&R.length>27)LS.set(key,R);}
    for(const [d,t,q] of R){const at=Date.UTC(y,m-1,d);if(at>=TODAY)continue;const i=ix(at);while(s.t.length<=i){s.t.push(null);if(s.d)s.d.push(null);}if(t!=null){s.t[i]=t;ch=true;}if(s.d&&q!=null)s.d[i]=q;}}
  return ch||got;})().catch(()=>{more[s.k]=null;return !!s.t;});}
/* 地図に全部の場所を出すときだけ、足りない分を少しずつ読む */
let allP=null;
function freshAll(){return allP=allP||(async()=>{const L=J.st.filter(s=>s.m&&lastRec(s)<TODAY-2*DAY);let i=0,c=0;await Promise.all(Array.from({length:4},async()=>{while(i<L.length){if(await fresh(L[i++]))c++;}}));if(c)marks();})();}
async function snowNow(){
  try{const L=(await txt(ST+'data/mdrr/snc_rct/alltable/snc00_rct.csv','shift_jis')).split(/\r?\n/),o={};for(const l of L.slice(1)){const c=l.split(',');if(c.length<13||!/^\d+$/.test(c[0]))continue;const at=Date.UTC(+c[4],c[5]-1,+c[6],c[7]-9,+c[8]);if(Date.now()-at>6*36e5||c[9]===''||+c[10]<4)continue;o[c[0]]={v:+c[9],n:c[12]===''?null:+c[12]};}snc=o;}
  catch(e){snc=false;}
  now();if(mode==='snow')marks();
}
async function month1(){
  try{const r=await fetch('https://www.jma.go.jp/bosai/season/data/P1M/010000.json');if(!r.ok)return;const j=await r.json(),a=j.targetDatetime.slice(0,10),A=Date.parse(a+'T00:00:00Z');
    if(TODAY-A>20*DAY)return;   /* 古い予報は出さない */
    p1m={a:A,r:Date.parse(j.reportDatetime.slice(0,10)+'T00:00:00Z'),items:j.metInfos.flatMap(m=>m.duration==='P1M'?m.items:[])};outlook();}catch(e){}
}
/* 桜と紅葉の、新しい発表 */
async function phen(){
  const b=Date.parse(J.built+'T00:00:00Z');if(TODAY-b<2*DAY)return;const mo=jst.getUTCMonth()+1,jobs=[];
  if(mo>=4&&mo<=7)jobs.push(['sakura_kaika','sk'],['sakura_mankai','sm']);if(mo>=10||mo<=2)jobs.push(['phn_012','ic'],['phn_014','ka']);
  const m2=s=>{const m=s&&s.match(/(\d+)\s*月\s*(\d+)\s*日/);return m?[+m[1],+m[2]]:null;};let ch=0;
  await Promise.all(jobs.map(async([f,k])=>{try{const d=DP.parseFromString(await txt(`https://www.data.jma.go.jp/sakura/data/${f}.html`),'text/html'),h=d.querySelector('h1').textContent,yr=[...(h.match(/20\d\d/g)||[]),...(d.body.textContent.match(/20\d\d(?=年のさくら)/g)||[])].map(Number);
    for(const tr of d.querySelectorAll('tr')){const c=[...tr.children].map(x=>x.textContent.trim()),s=J.st.find(x=>x.s&&x.n===c[0]&&x.p&&x.p[k]);if(!s)continue;
      const put=(y,v)=>{if(y&&v&&!s.p[k].y[y]){s.p[k].y[y]=v;ch++;}};if(k[0]==='s')put(yr[0],m2(c[1]));else{put(yr[0],m2(c[1]));put(yr[1],m2(c[4]));}}}catch(e){}}));
  if(ch){shifts=null;letters();band();ribbon();day();}
}

/* ---------- 画面 ---------- */
/* p＝観測点の番号、または {n,lat,lon,alt,c}（c は「山」「スキー場」など） */
function setPlace(p,go){
  if(typeof p==='string'){S=byK(p)||byK('14_47412');Z=null;}
  else{const s=near(p);if(km(p,s)<1.2&&Math.abs(p.alt-s.alt)<60&&p.c==='地図'){S=s;Z=null;}else{S=s;Z={...p};if(p.c==='地図')Z.n=`${s.n}の近く`;}}
  N=S.ns?S:near(Z||S,s=>s.ns);
  LS.set('nature.season.place',Z?{n:Z.n,lat:Z.lat,lon:Z.lon,alt:Z.alt,c:Z.c}:S.k);
  $('#seNm').textContent=(Z||S).n;$('#seAlt').innerHTML=`標高${Z&&Z.c!=='山'?'約':' '}${(Z||S).alt.toLocaleString()}m`;
  const w=$('#seFrom');w.hidden=!Z;w.innerHTML='';if(Z){const g=guess();w.innerHTML=(g.length?`<span class="g">${g.map(([a,b])=>`${a} <b>${b}</b>`).join('<br>')}<small>計算した目安</small></span>`:'')+`<span>下の数字は、近い観測点「<b>${esc(S.n)}</b>」の記録（${Math.round(km(Z,S))}km・標高${S.alt}m）</span>`;}
  FX.h=null;ribbon();chart();letters();band();day();
  const id=Z||S;for(const s of new Set([S,N]))fresh(s).then(c=>{if(c&&(Z||S)===id){chart();letters();band();day();}});
  if(go&&innerWidth<900)$('#sePl').scrollIntoView({block:'start',behavior:calm?'auto':'smooth'});
}
/* 地図の点 → 緯度・経度・標高。海と、データのない所は null */
const elAt=(x,y)=>{x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=J.map.w||y>=J.map.h||(x>X(145.37)&&y<Y(43.62))||x>X(145.86)||(y>Y(41.6)&&x>X(140.62)))return null;const e=img[(y*J.map.w+x)*4];return e?(e-1)*10:null;};
const elLL=(la,lo)=>{const [x,y]=px({lat:la,lon:lo});for(const [a,b] of [[0,0],[2,0],[-2,0],[0,2],[0,-2],[4,0],[-4,0],[0,4],[0,-4]]){const e=elAt(x+a,y+b);if(e!=null)return e;}return null;};
function tapMap(e){
  const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*J.map.w,y=(e.clientY-r.top)/r.height*J.map.h,a=elAt(x,y);if(a==null)return;
  const lon=(x/J.map.s+J.map.x)/65536*360-180,q=Math.PI*(1-2*(y/J.map.s+J.map.y)/65536),lat=Math.atan(Math.sinh(q))*180/Math.PI;setPlace({n:'',lat:+lat.toFixed(4),lon:+lon.toFixed(4),alt:a,c:'地図'},false);
}
/* 選ぶ画面 */
const REG={11:'宗谷',12:'上川',13:'留萌',14:'石狩',15:'空知',16:'後志',17:'オホーツク',18:'根室',19:'釧路',20:'十勝',21:'胆振',22:'日高',23:'渡島',24:'檜山'};
let dg=null,pool=null,hits=[],seq=0;
function openPick(){
  if(!dg){
    dg=document.createElement('dialog');dg.className='sedg';dg.setAttribute('aria-label','場所を選ぶ');const g={};for(const s of J.st)(g[REG[+s.k.split('_')[0]]]??=[]).push(s);
    dg.innerHTML=`<div class="sedh"><h2>場所を選ぶ</h2><button type="button" class="dlgx" aria-label="閉じる">×</button></div>
<div class="sedq"><input type="search" id="seQ" placeholder="町・山・スキー場の名前" aria-label="場所の名前" autocomplete="off" enterkeyhint="search"><button type="button" class="btn" id="seGeo">いまの場所</button></div>
<p class="note" id="seSay" role="status"></p><ul id="seRes" class="seres"></ul>
<div id="seAll"><p class="note">地図の好きな所を押しても選べます。</p>${Object.entries(g).map(([n,a])=>`<details class="nfold"><summary>${n}<small>${a.length}</small></summary><div class="sechips">${a.map(s=>`<button type="button" data-k="${s.k}">${esc(s.n)}</button>`).join('')}</div></details>`).join('')}</div>`;
    el.append(dg);const $d=s=>dg.querySelector(s),q=$d('#seQ'),say=x=>{$d('#seSay').textContent=x;};let tm=0;
    dg.onclick=e=>{if(e.target===dg||e.target.closest('.dlgx')){dg.close();return;}const b=e.target.closest('[data-k]'),h=e.target.closest('[data-i]');if(!b&&!h)return;const p=b?b.dataset.k:hits[+h.dataset.i].p;dg.close();setPlace(p,true);};
    const local=v=>{const k=v.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)),f=x=>x&&(x.startsWith(v)||x.startsWith(k)?2:x.includes(v)||x.includes(k)?1:0)||0,o=[];
      for(const s of J.st){const w=Math.max(f(s.n),f(s.y));if(w)o.push({w:w+.5,n:s.n,c:'観測点',s:REG[+s.k.split('_')[0]],p:s.k});}
      for(const x of pool||[]){const w=Math.max(f(x.n),f(x.y));if(w)o.push({w,n:x.n,c:x.c,s:x.s,p:{n:x.n,lat:x.lat,lon:x.lon,alt:x.alt,c:x.c}});}
      return o.sort((a,b)=>b.w-a.w||a.n.length-b.n.length).slice(0,24);};
    const show=()=>{$d('#seRes').innerHTML=hits.map((h,i)=>`<li><button type="button" data-i="${i}"><b>${esc(h.n)}</b><span>${esc(h.s||'')}</span><small>${h.c}</small></button></li>`).join('');};
    const find=()=>{const v=q.value.trim(),me=++seq;$d('#seAll').hidden=!!v;if(!v){hits=[];show();say('');return;}hits=local(v);show();say('');clearTimeout(tm);
      /* 町や駅の名前は、国土地理院の地名検索で探す */
      if(v.length>1)tm=setTimeout(async()=>{let r=[];try{r=await (await fetch('https://msearch.gsi.go.jp/address-search/AddressSearch?q='+encodeURIComponent(v))).json();}catch(e){}if(me!==seq)return;
        const seen=new Set();for(const f of r||[]){const [lon,lat]=f.geometry.coordinates,n=f.properties.title.replace(/^北海道/,'');if(seen.has(n)||lat<41.3||lat>45.6||lon<139.3||lon>145.9)continue;const a=elLL(lat,lon);if(a==null)continue;seen.add(n);hits.push({n,c:'地名',s:'',p:{n,lat,lon,alt:a,c:'地名'}});if(seen.size>=8)break;}
        show();if(!hits.length)say('見つかりませんでした。別の言い方で試してください。');},450);};
    q.oninput=find;q.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&hits.length===1){e.preventDefault();dg.close();setPlace(hits[0].p,true);}};
    $d('#seGeo').onclick=()=>{if(!navigator.geolocation){say('この端末では、いまの場所を調べられません。');return;}say('いまの場所を調べています…');
      /* 約1km四方に丸めて使う。端末の外には送らない */
      navigator.geolocation.getCurrentPosition(g=>{const lat=Math.round(g.coords.latitude*100)/100,lon=Math.round(g.coords.longitude*100)/100,a=lat>41.3&&lat<45.6&&lon>139.3&&lon<145.9?elLL(lat,lon):null;if(a==null){say('いまの場所は、北海道の地図の外です。');return;}say('');dg.close();setPlace({n:'いまの場所',lat,lon,alt:a,c:'現在地'},true);},()=>say('いまの場所を調べられませんでした。名前で探してください。'),{timeout:15000,maximumAge:600000});};
    Promise.allSettled([window.NatureData.load('mountains'),window.NatureData.load('ski')]).then(([m,k])=>{pool=[...(m.value?m.value.mountains.map(x=>({n:x.name,y:x.kana,lat:x.lat,lon:x.lon,alt:Math.round(x.elev),c:'山',s:x.area})):[]),...(k.value?k.value.list.map(x=>({n:x.n,lat:x.lat,lon:x.lon,alt:x.el?x.el[0]:elLL(x.lat,x.lon)??0,c:'スキー場',s:x.ct})):[])];if(q.value)find();});
  }
  dg.showModal();dg.querySelector('#seQ').value='';dg.querySelector('#seQ').dispatchEvent(new Event('input'));if(matchMedia('(pointer:fine)').matches)dg.querySelector('#seQ').focus();else dg.querySelector('h2').focus();
}
function setMode(m){
  mode=m;el.querySelectorAll('#seMd button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.m===m)));
  const kk=m==='hatsu'?'sek':m;if(['sk','ka','sek'].includes(kk)){const c=[...allEv().map(e=>[e]),...J.st.map(s=>events(s))].map(L=>L.find(e=>e.k===kk)).find(e=>e&&(e.t||e.nor));if(c)D=clamp(c.t||c.nor,W0,W0+(WN-1)*DAY);}else if(m!=='iro'&&D>TODAY)D=TODAY;
  $('#seLg').innerHTML={iro:'',temp:'前7日の平均気温と、平年との差（℃）',snow:'積雪 cm と、平年比',hatsu:'初めて1cm以上積もった日',sk:'桜の開花日と、平年との差',ka:'かえでの紅葉日と、平年との差'}[m];
  day();if(m==='temp'||m==='hatsu')freshAll();
}
function play(){
  const b=$('#sePy');if(playing){cancelAnimationFrame(playing);playing=0;b.textContent='▶';b.setAttribute('aria-label','1年を動かす');return;}
  b.textContent='■';b.setAttribute('aria-label','止める');let d=D>=W0+(WN-2)*DAY?W0:D,t0=0;
  const f=t=>{if(!playing)return;if(t-t0>50){t0=t;d+=DAY;if(d>W0+(WN-1)*DAY){play();return;}D=d;day();}playing=requestAnimationFrame(f);};playing=requestAnimationFrame(f);
}
function mount(e){
  el=e;$=s=>el.querySelector(s);
  el.innerHTML=`${window.NatureBand.head('season','Nature SEASON')}
<section class="sehero"><div class="sewrap">
  <div class="semap">
    <div class="seg semd" id="seMd" role="group" aria-label="地図に出すもの">${MODES.map(([k,n])=>`<button type="button" data-m="${k}" aria-pressed="${k==='iro'}">${n}</button>`).join('')}</div>
    <div class="secv"><canvas id="seCv" role="img" aria-label="北海道の季節の色の地図"></canvas><canvas id="seFx" aria-hidden="true"></canvas><div id="seMk"></div>
      <div id="seDate" class="sedate" aria-live="off"></div><div id="seKou" class="sekou"></div><p id="seMsg" class="wait">読み込み中…</p></div>
    <p id="seLg" class="selg"></p>
    <div class="serb"><button type="button" id="sePy" class="sepy" aria-label="1年を動かす">▶</button>
      <div class="sert"><div class="serc"><canvas id="seRib" aria-hidden="true"></canvas><i id="seFut" aria-hidden="true"></i><i id="seKnob" aria-hidden="true"></i><input type="range" id="seR" min="0" max="${WN-1}" step="1" aria-label="日付"></div><div id="seMon" class="semon" aria-hidden="true"></div></div>
      <button type="button" id="seNow" class="tlink" hidden>今日</button></div>
  </div>
  <div class="sepl" id="sePl">
    <div class="sepn"><button type="button" id="seSel" aria-haspopup="dialog"><span id="seNm"></span><i>変える</i></button><span id="seAlt"></span></div>
    <p id="seFrom" class="sefr" hidden></p>
    <dl class="senow" id="seNowV"></dl>
    <h3 class="sexh">これからの便り</h3><ul class="senx" id="seNx"></ul>
    <div id="seP1" class="sep1" hidden><h3>この先1か月${Q('気象庁の1か月予報（北日本）です。平年より低い・平年並み・高い、になる確率を示します。帯の真ん中が平年並みです。')}<small id="seP1T"></small></h3><div id="seP1B"></div></div>
  </div>
</div></section>
<section class="band"><div class="wrap">
  <h2 class="seh">例年と比べる${Q('気温は前7日の平均です。平年より高い期間を赤、低い期間を青で塗っています。下の水色の面は積雪、水色の線は平年の積雪です。グラフを押すと、その日の地図に変わります。')}</h2>
  <p class="sekey"><span class="ty">今年</span><span class="nr">平年</span><span class="ly">去年</span><span class="sa">積雪</span></p>
  <div id="seCh" class="sech"></div>
  <h2 class="seh">季節の便り${Q('平年は1991〜2020年の平均です。塗った丸がこの1年、小さな丸が去年です。押すと、その日の地図に変わります。<br>初積雪と根雪・雪解けは、毎日の最深積雪から計算しています。初積雪は初めて1cm以上になった日、根雪は1cm以上が30日以上続いた期間（とぎれは合わせて5日まで）の始まり、雪解けはその終わりです。')}</h2>
  <div id="seLt" class="selt"></div>
  <details class="nfold" id="seNorB"><summary>平年の日だけ分かるもの</summary><p id="seNor" class="senor"></p></details>
  <details class="nfold"><summary>見方と出どころ</summary><ul class="seab">
    <li><b>選んだ場所</b>：観測点でない所（山・スキー場・町・地図で押した所）を選ぶと、いちばん近い観測点の記録を出します。1年の帯・雪のある時期・紅葉のころは、まわりの観測点と標高から計算した目安です。「いまの場所」は約1km四方に丸めて、この端末だけに保存します。</li>
    <li><b>地図の色</b>：道内173地点の平年の気温と積雪を、標高に合わせて広げて塗った目安です。過ぎた季節は、今年の桜と紅葉の早い・遅いに合わせて進みをずらしています。桜色・紅葉の色・山の雪は、実際に観測したものではありません。灰色の所は、データがありません。</li>
    <li><b>札の数字</b>：気象庁の記録と平年値です。白い札は、この先の平年を表します。記録が取れなかった日は出しません。</li>
    <li><b>桜と紅葉</b>：気象台が決まった木を見て記録した日です（道内8か所。場所によって木の種類が違います）。</li>
    <li><b>流氷</b>：気象庁の流氷の初日と接岸の観測は2025年で終わったため、平年の日だけを出しています。</li>
    <li><b>七十二候</b>：太陽の位置から計算しています。言葉は明治の「略本暦」のもので、本州の季節に合わせてあるため、北海道とはずれます。</li>
    <li><b>出典</b>：気象庁（<a href="https://www.data.jma.go.jp/stats/etrn/" target="_blank" rel="noopener">過去の気象データ</a>、<a href="https://www.data.jma.go.jp/sakura/data/index.html" target="_blank" rel="noopener">生物季節観測</a>、<a href="https://www.data.jma.go.jp/stats/data/mdrr/index.html" target="_blank" rel="noopener">最新の気象データ</a>、<a href="https://www.data.jma.go.jp/kaiyou/db/seaice/hokkaido/hokkaido_normal.html" target="_blank" rel="noopener">海氷の平年値</a>、<a href="https://www.jma.go.jp/bosai/season/" target="_blank" rel="noopener">季節予報</a>）を加工して作成。地図は国土地理院の<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">標高タイル</a>を加工。七十二候は<a href="https://ja.wikipedia.org/wiki/七十二候" target="_blank" rel="noopener">ウィキペディア</a>（CC BY-SA）。</li></ul></details>
</div></section>`;
  cv=$('#seCv');
  window.NatureData.load('season').then(async j=>{
    J=j;const sv=LS.get('nature.season.place','14_47412');
    await prep();$('#seMsg').hidden=true;
    $('#seSel').onclick=openPick;cv.onclick=tapMap;$('#seMd').onclick=e=>{const b=e.target.closest('[data-m]');if(b)setMode(b.dataset.m);};
    $('#seMk').onclick=e=>{const b=e.target.closest('[data-k]');if(b)setPlace(b.dataset.k,true);};
    $('#seR').oninput=e=>{if(playing)play();setDay(W0+(+e.target.value)*DAY);};$('#seNow').onclick=()=>{if(playing)play();setDay(TODAY);};$('#sePy').onclick=play;
    $('#seLt').onclick=e=>{const b=e.target.closest('[data-d]');if(!b||!b.dataset.d)return;const k=(b.className.match(/k-(\w+)/)||[])[1];if(playing)play();if(['sk','ka','sek'].includes(k))setMode(k==='sek'?'hatsu':k);setDay(+b.dataset.d);$('.semap').scrollIntoView({block:'start',behavior:calm?'auto':'smooth'});};
    S=byK('14_47412');N=S;setPlace(sv&&(typeof sv==='string'||isFinite(sv.lat)&&isFinite(sv.alt))?sv:'14_47412');setMode('iro');snowNow();month1();phen();
    let w=0;new ResizeObserver(()=>{if(cv.clientWidth&&cv.clientWidth!==w){w=cv.clientWidth;marks();chart();}}).observe(cv);
    new IntersectionObserver(s=>{s.at(-1).isIntersecting&&!document.hidden?FX.start():FX.stop();}).observe(cv);document.addEventListener('visibilitychange',()=>document.hidden?FX.stop():cv.offsetParent&&FX.start());
    matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>day());
  }).catch(e=>{console.error(e);$('#seMsg').className='err';$('#seMsg').textContent='データを読み込めませんでした。通信を確かめて、再読み込みしてください。';});
}
(window.NaturePages=window.NaturePages||{}).season={mount};
})();
