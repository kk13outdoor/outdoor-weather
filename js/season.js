/* Nature SEASON：北海道の大地が四季の色に変わる地図と、場所ごとの例年比。
   元データは data/season.json（平年値・2025年からの記録）、data/season-more.json（初の氷点下・花・虫・鳥など）と data/season-map.png（標高と陰影）。作り直しは tools/season/（fetch.mjs → build.mjs → more.mjs）。
   地図の色は「平年の気温と積雪」から塗った目安。数字は気象庁の記録と平年値だけを出し、取れなかった日は出さない。 */
(()=>{'use strict';
const esc=s=>window.NatureUtil.esc(s),Q=(h,l)=>window.NatureQ(h,l),DAY=864e5,pad=n=>String(n).padStart(2,'0');
const ST='https://www.data.jma.go.jp/stats/',WD='日月火水木金土';
const DM=[31,28,31,30,31,30,31,31,30,31,30,31],CUM=DM.reduce((a,d)=>(a.push(a.at(-1)+d),a),[0]);
const U=d=>new Date(d),md=d=>`${U(d).getUTCMonth()+1}/${U(d).getUTCDate()}`;            /* 日付は「その日の0時（UTC）」の数で持つ */
const doy=d=>{const x=U(d);return CUM[x.getUTCMonth()]+Math.min(x.getUTCDate(),DM[x.getUTCMonth()])-1;};
const jst=new Date(Date.now()+9*36e5),TODAY=Date.UTC(jst.getUTCFullYear(),jst.getUTCMonth(),jst.getUTCDate());
/* 帯の1年：1月1日〜12月31日。Y＝見ている年 */
const NOWY=jst.getUTCFullYear();let Y=NOWY,W0=0,WN=365;const setW=y=>{Y=y;W0=Date.UTC(y,0,1);WN=Math.round((Date.UTC(y+1,0,1)-W0)/DAY);};setW(NOWY);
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
const SEA=[YR([[20,'#d3e0ee'],[80,'#e2eaf1'],[118,'#f8ebef'],[140,'#f0f3e8'],[180,'#d9edf2'],[230,'#d8ebf4'],[265,'#f6efe0'],[295,'#f8ebdf'],[325,'#ecebeb'],[345,'#d3e0ee']]),
  YR([[20,'#101f33'],[80,'#142030'],[118,'#2a1b26'],[140,'#1b2620'],[180,'#10261f'],[230,'#10242a'],[265,'#2a2214'],[295,'#2c1d14'],[325,'#1d2026'],[345,'#101f33']])];
const ACC=[YR([[20,'#2b66a8'],[80,'#4a6f96'],[118,'#b4446b'],[140,'#4d7a35'],[180,'#2a7a4d'],[230,'#2a7a62'],[265,'#96661a'],[295,'#b04e1c'],[325,'#7a5f4c'],[345,'#2b66a8']]),
  YR([[20,'#7ab8f2'],[80,'#9dbbd8'],[118,'#f49dbb'],[140,'#a8d486'],[180,'#7fd0a0'],[230,'#7dcfb8'],[265,'#e8bd6a'],[295,'#f0a071'],[325,'#cfb39d'],[345,'#7ab8f2']])];

/* 「ほか」の項目（季節ごと）。データは data/season-more.json と season.json */
const MORE=[['春',[['nekE','雪解け'],['t10','初めて10℃'],['ume','うめ'],['tan','たんぽぽ'],['sm','桜 満開'],['hib','ひばり 初鳴き'],['ugu','うぐいす 初鳴き'],['tsb','つばめ 初見'],['mon','もんしろちょう'],['tsu','つつじ'],['lil','ライラック'],['frE','最後の氷点下']]],
  ['夏',[['open','山開き・峠の開通'],['natsu','初の夏日'],['manatsu','初の真夏日'],['aji','あじさい'],['semi','セミの初鳴き'],['hi','年の最高気温']]],
  ['秋',[['natsuE','最後の夏日'],['sus','すすき'],['ic','いちょう 黄葉'],['icL','いちょう 落葉'],['kaL','かえで 落葉'],['shimo','初霜'],['kan','初冠雪']]],
  ['冬',[['hyo','初の氷点下'],['yuki','初雪'],['mafu','初の真冬日'],['nek','根雪'],['deep','最深積雪'],['ice','流氷'],['lo','年の最低気温']]]];
const LG={nekE:'根雪が終わった日',t10:'最高気温が、その年初めて10℃以上になった日',ume:'うめの開花日',tan:'たんぽぽの開花日',sm:'桜の満開日',hib:'ひばりの声を初めて聞いた日',ugu:'うぐいすの声を初めて聞いた日',tsb:'つばめを初めて見た日',mon:'もんしろちょうを初めて見た日',tsu:'やまつつじの開花日',lil:'ライラックの開花日',frE:'最低気温が0℃未満だった、春の最後の日',
  open:'山開きの行事と、冬のあいだ通行止めだった峠の開通日',natsu:'最高気温が初めて25℃以上になった日',manatsu:'最高気温が初めて30℃以上になった日',aji:'あじさいの開花日',semi:'アブラゼミの声を初めて聞いた日',hi:'その年のいちばん高い気温',natsuE:'最高気温が25℃以上だった、最後の日',sus:'すすきの開花日',ic:'いちょうの黄葉日',icL:'いちょうの落葉日',kaL:'かえでの落葉日',shimo:'初霜',kan:'山が初めて白くなった日',
  hyo:'秋になって、最低気温が初めて0℃未満になった日',yuki:'初雪',mafu:'最高気温が初めて0℃未満になった日',nek:'積雪が30日以上続いた期間の始まり',deep:'その冬の、いちばん深い積雪',ice:'岸から流氷が初めて見えた日',lo:'その年のいちばん低い気温'};
const PN={tan:'たんぽぽ 開花',ume:'うめ 開花',tsu:'つつじ 開花',lil:'ライラック 開花',aji:'あじさい 開花',sus:'すすき 開花',icL:'いちょう 落葉',kaL:'かえで 落葉',hib:'ひばり 初鳴き',ugu:'うぐいす 初鳴き',mon:'もんしろちょう 初見',semi:'アブラゼミ 初鳴き',tsb:'つばめ 初見'},
  WN2={t10:'初めて10℃をこえた日',frE:'最後の氷点下',natsu:'初の夏日（25℃〜）',manatsu:'初の真夏日（30℃〜）',natsuE:'最後の夏日',hyo:'初の氷点下',mafu:'初の真冬日',hi:'年の最高気温',lo:'年の最低気温',deep:'最深積雪'};
/* 早いと「暖かい側」になる便り（春）と、遅いと「暖かい側」になる便り（秋・冬） */
const EARLY=new Set(['nekE','sk','sm','t10','ume','tan','tsu','lil','frE','natsu','manatsu','aji','hib','mon','semi','ugu','tsb','iceE']),LATE=new Set(['ic','ka','sek','nek','hyo','mafu','natsuE','icL','kaL']);
/* 暖かい側＝+1、寒い側＝−1、例年なみ＝0 */
const side=(k,v)=>k==='temp'||k==='hi'||k==='lo'?(Math.abs(v)<.5?0:v>0?1:-1):k==='snow'||k==='deep'?(Math.abs(v)<.1?0:v>0?-1:1):Math.abs(v)<=1?0:EARLY.has(k)?(v<0?1:-1):LATE.has(k)?(v>0?1:-1):0;
const TONE=['cold','mid','hot'];
/* 十五夜（中秋の名月）：旧暦8月15日。新月の時刻から計算し、暦の一覧で確かめた */
const MOON={2025:[10,6],2026:[9,25],2027:[9,15],2028:[10,3],2029:[9,22],2030:[9,12],2031:[10,1],2032:[9,19]};
/* その日の空の演出。k＝絵の種類、n＝名前、night＝夜の色にする */
function sky(d){
  const x=U(d),y=x.getUTCFullYear(),q=(x.getUTCMonth()+1)*100+x.getUTCDate(),mo=MOON[y];
  if(q===101)return {k:'sun',n:'初日の出'};
  if(mo){const z=Math.round((d-Date.UTC(y,mo[0]-1,mo[1]))/DAY);if(z>=-1&&z<=2)return {k:'moon',n:z?'お月見のころ':'十五夜',night:1};}
  for(const [a,b,n] of [[103,105,'しぶんぎ座流星群'],[811,814,'ペルセウス座流星群'],[1212,1215,'ふたご座流星群']])if(q>=a&&q<=b)return {k:'meteor',n,night:1};
  if(q===707||q===807)return {k:'milky',n:'七夕',night:1};
  return null;
}
/* 項目ごとの演出（js/seasonfx.js）を出すか。選んだ項目の時期（札幌の日か、押した日の前後20日）だけ。七十二候に合わせた演出は、その候のあいだ */
const SF=window.NatureSeasonFx;let pin=null;const bd={};
const bestC=m=>{const k=m+Y+TODAY;return k in bd?bd[k]:bd[k]=best(m);};
function scene(d){
  const e=J&&SF.of(mode),a=sky(d);
  if(e&&(!a||d===pin)){const b=bestC(mode);if([b,pin].some(q=>q!=null&&Math.abs(d-q)<=20*DAY))return {...SF.E[e],k:e};}
  if(a)return a;const q=SF.KOU[kou(d).i];return q?{...SF.E[q],k:q,south:kou(d).i===48}:null;
}
const SKYS=y=>[['初日の出',[1,1]],['しぶんぎ座流星群',[1,4]],['雁',[4,12]],['虹',[4,17]],['ほたる',[6,13]],['七夕',[8,7]],['ペルセウス座流星群',[8,13]],['ひぐらし',[8,15]],...(MOON[y]?[['十五夜',MOON[y]]]:[]),['ふたご座流星群',[12,14]]];
const MODES=[['iro','季節の色'],['temp','気温'],['snow','雪'],['hatsu','初積雪'],['sk','桜'],['ka','紅葉']];
/* S＝数字を出す観測点。Z＝観測点ではない場所（山・町・地図で押した所など）を選んだときの、その場所。N＝積雪の観測点（Sで積雪を測っていないときは近くの点） */
let el,$,J,M=null,S,Z=null,N=null,D=TODAY,mode='iro',img=null,rel=null,low=null,lnd=null,grid=null,cv,cx,buf=null,snc=null,p1m=null,playing=0;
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
/* 月日 → 見ている年の日付。去年は1年前 */
const inW=m=>m?Date.UTC(Y,m[0]-1,m[1]):null;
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
/* 便りの一覧：k=種類, t=この1年, n=平年, l=1年前 */
function events(s){
  const o=[],e=s.e||{},ph=(k,n)=>{const p=s.p&&s.p[k];if(!p)return;const f=y=>p.y[y]?Date.UTC(y,p.y[y][0]-1,p.y[y][1]):null;o.push({k,n,t:f(Y),nor:inW(p.nor),l:f(Y-1)});};
  const ay=Y,sy=Y-1,a=snowEv(s,ay),a1=snowEv(s,ay-1),b=snowEv(s,sy),b1=snowEv(s,sy-1);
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
/* 「ほか」の便り。v＝値（気温・積雪）、av＝その10年平均、ten＝例年値が10年平均 */
const RULE={t10:[[1,1],[6,30],q=>q[0]!=null&&q[0]>=10],natsu:[[3,1],[9,30],q=>q[0]!=null&&q[0]>=25],manatsu:[[4,1],[9,30],q=>q[0]!=null&&q[0]>=30],hyo:[[8,1],[12,31],q=>q[1]!=null&&q[1]<0],mafu:[[9,1],[12,31],q=>q[0]!=null&&q[0]<0]};
function extra(s){
  const o=[];if(!M)return o;const w=M.w[s.k]||{},as=Date.parse(M.asof),at=(y,a)=>a?Date.UTC(y,a[0]-1,a[1]):null;
  for(const k in WN2){const q=w[k]||{};
    if(k==='hi'||k==='lo'||k==='deep'){const dy=(y,a)=>a?Date.UTC(k==='deep'&&a[0]>9?y-1:y,a[0]-1,a[1]):null;let c=q[Y]?{t:dy(Y,q[Y]),v:q[Y][2]}:null;
      if(k!=='deep'&&s.hl&&c)for(const d in s.hl)if(U(+d).getUTCFullYear()===Y){const v=s.hl[d][k==='hi'?0:1];if(v!=null&&(k==='hi'?v>c.v:v<c.v))c={t:+d,v};}
      if(c||q[Y-1])o.push({k,n:WN2[k],t:c&&c.t,v:c&&c.v,av:q.a,l:dy(Y-1,q[Y-1]),lv:q[Y-1]&&q[Y-1][2],nor:null,ten:1,u:k==='deep'?'cm':'℃'});continue;}
    let t=at(Y,q[Y]);const R=RULE[k];
    if(!t&&R&&s.hl)for(let d=Math.max(as+DAY,at(Y,R[0]));d<Math.min(TODAY,at(Y,R[1])+DAY);d+=DAY)if(s.hl[d]&&R[2](s.hl[d])){t=d;break;}
    if(t||q.n||q[Y-1])o.push({k,n:WN2[k],t,nor:inW(q.n),l:at(Y-1,q[Y-1]),ten:1});}
  if(s.s)for(const k in PN){const q=M.p[k]&&M.p[k][s.n];if(q)o.push({k,n:PN[k],t:at(Y,q.y[Y]),nor:inW(q.nor),l:at(Y-1,q.y[Y-1]),only:Object.keys(q.y).length?0:1});}
  return o;
}
/* いちばん近い観測点。高さの差も少し見る */
const km=(a,b)=>Math.hypot(a.lat-b.lat,(a.lon-b.lon)*Math.cos(a.lat*Math.PI/180))*111.2;
const near=(p,f)=>{let b=null,m=1e9;for(const s of J.st){if(f&&!f(s))continue;const v=km(p,s)+Math.abs((p.alt||0)-s.alt)*.012;if(v<m){m=v;b=s;}}return b;};
/* 選んだ場所の便り。その観測点にない物は、いちばん近い観測点の記録を、名前を付けて足す */
function allEv(){const L=events(S),o=L.slice(),p=Z||S,add=(s,ks)=>{if(s&&s!==S)for(const e of events(s))if(ks.includes(e.k)&&!L.some(x=>x.k===e.k))o.push({...e,at:s.n});};
  if(N!==S)add(N,['nekE','sek','nek']);add(near(p,s=>s.p&&s.p.sk),['sk','sm']);add(near(p,s=>s.p&&s.p.ka),['ka']);add(near(p,s=>s.p&&s.p.ic),['ic']);
  return o.sort((x,y)=>(x.t||x.nor||0)-(y.t||y.nor||0));}
/* 「ほか」の便り（選んだ場所）。花・虫・鳥は、いちばん近い気象台のもの */
function allExtra(){const o=extra(S),p=Z||S;for(const k in PN){if(o.some(e=>e.k===k))continue;const s=near(p,s=>s.s&&M&&M.p[k]&&M.p[k][s.n]);if(s){const e=extra(s).find(e=>e.k===k);if(e)o.push({...e,at:s.n});}}
  if(N!==S&&!o.some(e=>e.k==='deep')){const e=extra(N).find(e=>e.k==='deep');if(e)o.push({...e,at:N.n});}return o;}
const evOf=(s,k)=>(k==='hatsu'?(k='sek',0):0,events(s).find(x=>x.k===k)||extra(s).find(x=>x.k===k));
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
  grid={gw,gh,near};buf=x.createImageData(J.map.w,J.map.h);
  /* 細かい陰影（Blenderで作った絵。tools/season3d/）。読めないときは、season-map.png の陰影で描く */
  try{const r2=await fetch('data/season-relief.webp'+(window.NV?'?v='+window.NV:''));if(!r2.ok)throw new Error(r2.status);rel=await createImageBitmap(await r2.blob());low=c;}catch(e){rel=null;}
  /* 色は粗い絵で塗って広げるので、海岸の外側へ2画素だけ色をのばしておく（ふちは細かい絵の形で切り抜く） */
  const w=J.map.w,h=J.map.h;lnd=new Uint8Array(w*h);for(let i=0;i<lnd.length;i++)lnd[i]=img[i*4+2]?img[i*4]:0;
  if(rel)for(let n=0;n<2;n++){const o=lnd.slice();for(let y=1,i;y<h-1;y++)for(let q=1;q<w-1;q++){i=y*w+q;if(!o[i])lnd[i]=o[i-1]||o[i+1]||o[i-w]||o[i+w]?1:0;}}
  cv.width=rel?rel.width:w;cv.height=rel?rel.height:h;cx=cv.getContext('2d');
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
  if(!img)return;const w=J.map.w,h=J.map.h,{gw}=grid,F=field(doy(D)),o=buf.data,sk=scene(D),dk=(dark()?.82:1)*(sk&&sk.night?.8:1);
  /* 北方領土は観測点がないので、塗らずに灰色で残す。本州は出さない */
  const nx=X(145.37),ny=Yp(43.62),hx=X(140.62),hy=Yp(41.6),sx=X(145.86);
  for(let y=0,i=0;y<h;y++){const gy=y/GS|0,fy=y/GS-gy;for(let x=0;x<w;x++,i+=4){
    const e=lnd[i>>2];if(!e||(y>hy&&x>hx)){o[i+3]=0;continue;}
    const sh=rel?dk:(.7+img[i+1]/252*.46)*dk;let r,g,b;
    if((x>nx&&y<ny)||x>sx){r=NEUT[0];g=NEUT[1];b=NEUT[2];}
    else{const gx=x/GS|0,fx=x/GS-gx,zf=(e-1)/20,z=Math.min(NZ-2,zf|0),fz=Math.min(1,zf-z),n=(gy*gw+gx)*NZ*3+z*3,m=n+gw*NZ*3,p=NZ*3,
      a=(1-fx)*(1-fy),c=fx*(1-fy),d=(1-fx)*fy,u=fx*fy,L=q=>{const v=F[n+q]*a+F[n+p+q]*c+F[m+q]*d+F[m+p+q]*u,V=F[n+3+q]*a+F[n+p+3+q]*c+F[m+3+q]*d+F[m+p+3+q]*u;return v+(V-v)*fz;};r=L(0);g=L(1);b=L(2);}
    o[i]=r*sh;o[i+1]=g*sh;o[i+2]=b*sh;o[i+3]=rel?255:img[i+2];}}
  if(!rel){cx.putImageData(buf,0,0);return;}
  low.getContext('2d').putImageData(buf,0,0);const W=cv.width,H=cv.height;
  cx.globalCompositeOperation='copy';cx.drawImage(low,0,0,W,H);
  cx.globalCompositeOperation='hard-light';cx.drawImage(rel,0,0);
  cx.globalCompositeOperation='destination-in';cx.drawImage(rel,0,0);cx.clearRect(hx*W/w,hy*H/h,W,H);
}
const X=l=>((l+180)/360*65536-J.map.x)*J.map.s,Yp=a=>px({lat:a,lon:0})[1];

/* ---------- 地図の札 ---------- */
const MAIN=['札幌','旭川','函館','帯広','釧路','網走','稚内','根室','倶知安','室蘭','名寄','富良野','江差','浦河','北見','紋別','羽幌'];
const sg=(v,n=1)=>{v=+v.toFixed(n);return (v>0?'+':v<0?'−':'±')+Math.abs(v).toFixed(n);};
const COL={hot:'#b8412c',warm:'#c9743f',mid:'#5f7285',cool:'#4a86c5',cold:'#1f5597'};
function mark(s){
  /* → {a:大きい字, b:小さい字, c:色, off:まだ, nor:平年} */
  if(mode==='iro')return MAIN.includes(s.n)||(s===S&&!Z)?{}:null;
  if(mode==='temp'){const f=v=>(v<0?'−':'')+Math.abs(v).toFixed(1)+'°';if(D>TODAY)return {a:f(nT(s,D)),b:'平年',nor:1};const v=t7(s,recDay(s,D));return v?{a:f(v.v),b:sg(v.d),c:v.d>=2?COL.hot:v.d>=.5?COL.warm:v.d<=-2?COL.cold:v.d<=-.5?COL.cool:COL.mid}:null;}
  if(mode==='snow'){if(!s.ns)return null;if(D>TODAY)return {a:Math.round(nD(s,D)),b:'平年',nor:1};
    let v=null,n=nD(s,D);if(D===TODAY){const r=snc&&snc[s.id];if(!r)return null;v=r.v;if(r.n!=null)n=r.n;}else v=rD(s,D);
    if(v==null||(v===0&&!n))return null;const p=n>=3?v/n*100:null;return {a:Math.round(v),b:p==null?'':Math.round(p)+'%',c:p==null?COL.mid:p>=140?COL.cold:p>=110?COL.cool:p<=60?COL.hot:p<=90?COL.warm:COL.mid};}
  const e=evOf(s,mode);if(!e)return null;
  if(e.u){if(e.v==null)return null;const w=e.av==null?1:side(e.k,e.k==='deep'?e.v/e.av-1:e.v-e.av);return {a:(e.k==='deep'?e.v+'cm':(e.v<0?'−':'')+Math.abs(e.v).toFixed(1)+'°'),b:md(e.t),c:e.av==null?COL.mid:[COL.cold,COL.mid,COL.hot][w+1]};}
  if(!(e.t||e.nor))return null;
  const t=e.t||e.nor,df=e.t&&e.nor?dif(e.t,e.nor):null,past=e.t!=null;
  return {a:md(t),b:e.k==='kan'?e.n.replace('初冠雪 ',''):past?(df==null?'':df===0?'±0日':(df>0?'+':'−')+Math.abs(df)+'日'):'平年',nor:!past,off:D<t,c:df==null?COL.mid:[COL.cold,COL.mid,COL.hot][side(e.k,df)+1]};
}
function marks(){
  const box=$('#seMk'),W=cv.clientWidth,H=cv.clientHeight;if(!W)return;
  const k=W/J.map.w,used=[],ord=[...(Z?[]:[S]),...MAIN.map(n=>J.st.find(s=>s.n===n)),...J.st].filter((s,i,a)=>s&&a.indexOf(s)===i);
  /* 日付と候の文字の場所は空けておく */
  for(const q of ['#seDate','#seKou']){const a=$(q).getBoundingClientRect(),b=cv.getBoundingClientRect();used.push([a.left-b.left,a.top-b.top,a.right-b.left,a.bottom-b.top]);}
  let h='';for(const s of ord){const m=mark(s);if(!m)continue;const [x0,y0]=px(s),x=x0*k,y=y0*k,big=m.a!=null;
    const w=big?Math.max(34,String(m.a).length*8.4+10,s.n.length*11+8,String(m.b||'').length*(/[ぁ-んァ-ヶ一-龠]/.test(m.b||'')?11:6.5)+8):s.n.length*12+8,ht=big?(m.b?46:34):19,r=big?[x-w/2,y-ht/2,x+w/2,y+ht/2]:[x-6,y-9,x+w+6,y+10];
    if(!big&&r[2]>W-2){r[0]=x-w-6;r[2]=x+6;}
    if((s!==S||Z)&&used.some(u=>r[0]<u[2]+1&&r[2]>u[0]-1&&r[1]<u[3]+1&&r[3]>u[1]-1))continue;used.push(r);
    h+=`<button type="button" class="semk${big?' big':''}${m.nor?' nor':''}${m.off?' off':''}${s===S&&!Z?' on':''}${!big&&r[0]<x-20?' lft':''}" data-k="${s.k}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px${m.c?';--c:'+m.c:''}" aria-label="${esc(s.n)}${big?' '+m.a+(m.b?' '+m.b:''):''}">${big?`<em>${esc(s.n)}</em><b>${m.a}</b>${m.b?`<small>${m.b}</small>`:''}`:`<i></i><span>${esc(s.n)}</span>`}</button>`;}
  if(mode==='open'&&M)for(const q of M.open){const a=q.y[Y];if(!a)continue;const [x,y]=px(q),t=Date.UTC(Y,a[0]-1,a[1]);h+=`<span class="semk big opn${D<t?' off':''}${x*k>W*.6?' lf':''}" style="left:${(x*k).toFixed(1)}px;top:${(y*k).toFixed(1)}px;--c:#2a7a4d"><em>${esc(q.n)}</em><b>${md(t)}</b></span>`;}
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
/* ---------- 地図のうしろの演出（雪・桜・落ち葉・雲・流氷・満月・流れ星・初日の出） ---------- */
/* 時期に合わせた飾り。その日の天気や、見える数を表すものではない */
const FX={P:[],M:[],k:'',raf:0,on:false,
  kind(){const a=scene(D);this.south=!!(a&&a.south);if(a)return a.k;const k=doy(D),{T,sn}=this.h&&this.hk===k+(Z?Z.n+Z.lat:S.k)?this.h:(this.hk=k+(Z?Z.n+Z.lat:S.k),this.h=here(k)),up=k>=25&&k<213;
    if(k>=31&&k<79)return 'floe';if(sn>.5&&(k>270||k<120))return 'snow';if(up&&(T>8.6&&T<12||k>=110&&k<136))return 'sakura';if(!up&&k>258&&T>3.5&&(T<11.5||k>=277))return 'leaf';if(k>=172&&k<243)return 'cloud';return '';},
  start(){if(calm||this.on)return;this.on=true;this.last=0;this.raf=requestAnimationFrame(t=>this.tick(t));},
  stop(){this.on=false;cancelAnimationFrame(this.raf);},
  /* 動きを減らす設定のときは、止まった絵を1枚だけ出す */
  still(){if(calm&&J&&S)requestAnimationFrame(()=>{this.fade=1;this.draw(0);});},
  tick(t){if(!this.on)return;this.raf=requestAnimationFrame(q=>this.tick(q));if(t-this.last<32)return;const dt=Math.min(60,t-this.last)/1000;this.last=t;this.draw(dt);},
  /* 絵の広さ：スマホは地図のまわりだけ、広い画面は上の段ぜんぶ */
  size(){const c=$('#seFx'),h=c.parentNode.getBoundingClientRect(),m=cv.getBoundingClientRect(),W=Math.round(h.width),H=Math.round(innerWidth<900?m.bottom-h.top+30:h.height),r=Math.min(2,devicePixelRatio||1);
    if(c.width!==Math.round(W*r)||c.height!==Math.round(H*r)){c.width=Math.round(W*r);c.height=Math.round(H*r);c.style.width=W+'px';c.style.height=H+'px';}
    return {c,W,H,r,x:m.left-h.left,y:m.top-h.top,w:m.width,h:m.height};},
  draw(dt){
    const G=this.size(),{c,W,H,r}=G;if(!W||!G.w)return;const k=this.kind();if(k!==this.k){this.k=k;if(dt)this.fade=0;this.P=[];this.M=[];this.t0=0;}
    this.t=(this.t||0)+dt;this.fade=Math.min(1,(this.fade||0)+dt*.8);const x=c.getContext('2d');x.setTransform(r,0,0,r,0,0);x.clearRect(0,0,W,H);if(!k)return;x.globalAlpha=this.fade;
    if(k==='moon'||k==='meteor'||k==='milky')this.stars(x,G,k);
    if(SF.E[k])SF.E[k].f(this,x,G,dt,SF.stage(G));
    else if(k==='moon')this.moon(x,G);else if(k==='meteor')this.meteor(x,G,dt);else if(k==='sun')this.sun(x,G);else if(k==='cloud')this.cloud(x,G,dt);else if(k==='floe'){this.floe(x,G,dt);this.fall(x,G,'snow',dt);}else if(k!=='milky')this.fall(x,G,k,dt);
    x.globalAlpha=1;},
  rnd(i){const v=Math.sin(i*127.1+11.7)*43758.5453;return v-Math.floor(v);},
  stars(x,{W,H},k){const n=Math.round(W*H/5200);x.fillStyle='#fff';for(let i=0;i<n;i++){const a=this.rnd(i),b=this.rnd(i+500),s=this.rnd(i+900);x.globalAlpha=this.fade*(.35+.5*s)*(.75+.25*Math.sin(this.t*(1+s*2)+i));x.beginPath();x.arc(a*W,b*H,.5+s*s*1.1,0,7);x.fill();}
    if(k==='milky'){for(let i=0;i<900;i++){const q=this.rnd(i+2000),e=(this.rnd(i+3000)+this.rnd(i+4000)+this.rnd(i+5000))/3-.5,X=q*W+e*W*.12,Y0=H*(1.02-q*1.02)+e*H*.62;x.globalAlpha=this.fade*(.18+.5*this.rnd(i+6000));x.fillStyle=i%7?'#dfe9ff':'#ffe6c4';x.beginPath();x.arc(X,Y0,.4+this.rnd(i+7000)*.9,0,7);x.fill();}}x.globalAlpha=this.fade;},
  moon(x,G){const R=G.w*.155,X=G.x+G.w*.8,Y0=G.y+G.h*.8,g=x.createRadialGradient(X,Y0,R*.9,X,Y0,R*2.3);g.addColorStop(0,'rgba(255,236,178,.5)');g.addColorStop(1,'rgba(255,236,178,0)');x.fillStyle=g;x.beginPath();x.arc(X,Y0,R*2.3,0,7);x.fill();
    x.fillStyle='#fdeeb9';x.beginPath();x.arc(X,Y0,R,0,7);x.fill();x.save();x.clip();x.fillStyle='rgba(196,168,104,.34)';for(const [a,b,s] of [[-.32,-.38,.3],[.12,-.42,.22],[.36,-.12,.2],[-.5,.05,.24],[.05,.02,.16],[-.18,.3,.18],[.3,.32,.14],[.55,.12,.1]]){x.beginPath();x.ellipse(X+a*R,Y0+b*R,s*R,s*R*.8,.4,0,7);x.fill();}x.restore();},
  /* 流れ星：空の1点（放射点）から広がる向きに流す */
  meteor(x,G,dt){const {W}=G,H=G.y+G.h,ox=W*.62,oy=-H*.12;
    if(!dt&&!this.M.length)for(let i=0;i<4;i++)this.M.push({a:[1.05,1.6,2.05,2.5][i],s:H*(.35+.4*this.rnd(i+3)),l:0,v:H*.9,z:.45});
    if(dt&&this.M.length<4&&Math.random()<dt*1.5)this.M.push({a:.75+Math.random()*1.9,s:H*(.25+Math.random()*.75),l:0,v:H*(.8+Math.random()*.6),z:.5+Math.random()*.5});
    x.lineCap='round';for(const m of this.M){m.l+=dt;const p=dt?m.l/m.z:.55,q=m.s+m.v*m.l*.5,L=H*.17*Math.sin(Math.min(1,p)*Math.PI),X=ox+Math.cos(m.a)*q,Y0=oy+Math.sin(m.a)*q,X1=X-Math.cos(m.a)*L,Y1=Y0-Math.sin(m.a)*L,g=x.createLinearGradient(X,Y0,X1,Y1);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(.3,'rgba(190,220,255,.6)');g.addColorStop(1,'rgba(160,200,255,0)');x.strokeStyle=g;x.lineWidth=2;x.beginPath();x.moveTo(X,Y0);x.lineTo(X1,Y1);x.stroke();}
    if(dt)this.M=this.M.filter(m=>m.l<m.z);},
  sun(x,G){const R=G.w*.1,X=G.x+G.w*.9,Y0=G.y+G.h*.62,g=x.createRadialGradient(X,Y0,R*.6,X,Y0,R*4.6);g.addColorStop(0,'rgba(255,170,90,.75)');g.addColorStop(.4,'rgba(255,196,130,.3)');g.addColorStop(1,'rgba(255,210,160,0)');x.fillStyle=g;x.beginPath();x.arc(X,Y0,R*4.6,0,7);x.fill();
    x.strokeStyle='rgba(255,176,96,.32)';x.lineWidth=R*.12;for(let i=0;i<16;i++){const a=i*Math.PI/8+this.t*.03;x.beginPath();x.moveTo(X+Math.cos(a)*R*1.5,Y0+Math.sin(a)*R*1.5);x.lineTo(X+Math.cos(a)*R*3.4,Y0+Math.sin(a)*R*3.4);x.stroke();}x.fillStyle='#e8542e';x.beginPath();x.arc(X,Y0,R,0,7);x.fill();},
  cloud(x,G,dt){const {W}=G,H=G.y+G.h;if(!this.P.length)for(let i=0;i<4;i++)this.P.push({x:W*(i*.29+.04),y:G.y+G.h*[.2,.72,.9,.42][i],s:Math.min(1.5,G.w/520)*(.8+this.rnd(i+40)*.5),i});
    for(const p of this.P){p.x+=dt*(5+p.i*1.5);if(p.x>W+110*p.s)p.x=-110*p.s;x.globalAlpha=this.fade*(dark()?.16:.92);x.fillStyle='#fff';x.beginPath();for(const [a,b,q] of [[-52,4,20],[-26,-12,28],[8,-22,34],[42,-6,25],[64,6,17]]){x.moveTo(p.x+(a+q)*p.s,p.y+b*p.s);x.arc(p.x+a*p.s,p.y+b*p.s,q*p.s,0,7);}x.rect(p.x-58*p.s,p.y+3*p.s,126*p.s,20*p.s);x.fill();}x.globalAlpha=this.fade;},
  /* 流氷：オホーツク海の側に浮かべる */
  floe(x,G,dt){for(let i=0;i<30;i++){const q=this.rnd(i+70),e=this.rnd(i+170),s=G.w*(.018+.03*this.rnd(i+270)),X=G.x+G.w*(.5+.56*q)+Math.sin(this.t*.25+i)*4,Y0=G.y+G.h*(.02+.4*q*(.35+.65*e)+.12*e)+Math.cos(this.t*.2+i*2)*2;x.globalAlpha=this.fade*(dark()?.35:.8);x.fillStyle='#fff';x.strokeStyle='rgba(96,140,180,.38)';x.lineWidth=1;x.beginPath();for(let j=0;j<7;j++){const a=j/7*6.283+i,R=s*(.7+.45*this.rnd(i*9+j));x[j?'lineTo':'moveTo'](X+Math.cos(a)*R*1.25,Y0+Math.sin(a)*R*.72);}x.closePath();x.fill();x.stroke();}x.globalAlpha=this.fade;},
  fall(x,G,k,dt,mul=1){const {W,H}=G,sn=k==='snow',N=Math.round((sn?40:24)*mul*Math.min(2.4,W*H/260000));
    while(this.P.length<N){const i=this.P.length;this.P.push({x:(dt?Math.random():this.rnd(i+1))*W,y:(dt?Math.random():this.rnd(i+61))*H,s:.6+Math.random()*.8,a:Math.random()*6.3,v:Math.random()});}
    for(const p of this.P){p.a+=dt*(sn?.8:1.7)*(p.v+.4);p.y+=dt*(sn?17:23)*p.s;p.x+=dt*(Math.sin(p.a)*13+(sn?4:9));if(p.y>H+8){p.y=-8;p.x=Math.random()*W;}if(p.x>W+8)p.x=-8;
      const ed=Math.min(1,p.y/40,(H-p.y)/40);x.globalAlpha=Math.max(0,ed)*this.fade*(sn?.9:.9);x.save();x.translate(p.x,p.y);
      if(sn){x.fillStyle=dark()?'#dbe8f6':'#ffffff';x.strokeStyle='rgba(90,130,175,.45)';x.lineWidth=.7;x.beginPath();x.arc(0,0,1.9*p.s+.7,0,7);x.fill();if(!dark())x.stroke();}
      else{x.rotate(p.a*.8);x.scale(1,.55+.45*Math.sin(p.a*1.3));const q=p.s*(k==='sakura'?6.4:7);x.beginPath();
        if(k==='sakura'){x.fillStyle=p.v>.5?'#f0a4bb':'#e889a8';x.moveTo(0,-q);x.bezierCurveTo(q,-q*.6,q*.8,q*.7,q*.18,q);x.lineTo(0,q*.72);x.lineTo(-q*.18,q);x.bezierCurveTo(-q*.8,q*.7,-q,-q*.6,0,-q);x.fill();}
        else if(k==='momiji'||k==='leaf'&&p.v<.5){/* もみじの葉 */x.fillStyle=p.v%.5<.25?'#c8402c':'#dc6a34';for(let j=0;j<5;j++){const a=-Math.PI/2+(j-2)*.72,L=q*[.95,1.25,1.45,1.25,.95][j];x.moveTo(0,q*.25);x.lineTo(Math.cos(a-.22)*L*.5,Math.sin(a-.22)*L*.5);x.lineTo(Math.cos(a)*L,Math.sin(a)*L);x.lineTo(Math.cos(a+.22)*L*.5,Math.sin(a+.22)*L*.5);}x.fill();x.strokeStyle=x.fillStyle;x.lineWidth=.9;x.beginPath();x.moveTo(0,q*.1);x.lineTo(0,q*1.05);x.stroke();}
        else{/* いちょうの葉 */x.fillStyle='#e0a92c';x.moveTo(0,q*.9);x.quadraticCurveTo(-q*.35,q*.1,-q*1.05,-q*.25);x.quadraticCurveTo(-q*.65,-q*1.05,-q*.1,-q*.85);x.lineTo(0,-q*.5);x.lineTo(q*.1,-q*.85);x.quadraticCurveTo(q*.65,-q*1.05,q*1.05,-q*.25);x.quadraticCurveTo(q*.35,q*.1,0,q*.9);x.fill();}}
      x.restore();}
    x.globalAlpha=this.fade;}
  };

/* ---------- 日を変えたとき ---------- */
let wait=0;
function setDay(d){D=clamp(d,W0,W0+(WN-1)*DAY);if(wait)return;wait=requestAnimationFrame(()=>{wait=0;day();});}
function day(){
  const k=doy(D),i=dark()?1:0,p=(D-W0)/DAY/(WN-1)*100,q=kou(D);
  const a=scene(D),nt=!!(a&&a.night);el.classList.toggle('senight',nt);el.style.setProperty('--se-sea',nt?'#101f3a':a&&a.k==='sun'?(i?'#3a1f1a':'#fbdcc4'):a&&a.sea?a.sea[i]:SEA[i](k));el.style.setProperty('--se-ac',nt?'#f2d488':a&&a.ac?a.ac[i]:ACC[i](k));
  $('#seDate').innerHTML=`<b>${md(D).replace('/','<i>.</i>')}</b><span>${WD[U(D).getUTCDay()]}${D===TODAY?'・今日':D>TODAY?'・平年':''}</span>${a&&a.n?`<em>${a.n}</em>`:''}`;
  $('#seKou').innerHTML=`<b>${esc(q.k[1])}</b><span>${esc(q.k[2])}</span><small>${esc(q.k[0])}・${['初候','次候','末候'][q.i%3]}</small>`;$('#seKou').title=q.k[3];
  const r=$('#seR');r.value=String(Math.round((D-W0)/DAY));r.setAttribute('aria-valuetext',md(D));$('#seKnob').style.left=p+'%';
  paint();marks();now();cursor();FX.still();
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

/* ---------- その年は、例年とくらべてどうか ---------- */
/* 月ごとの平均の差。t＝気温の差（℃）、s＝積雪が平年の何倍か（平年の平均が3cm以上の月だけ） */
function months(){
  const o=[];for(let m=0;m<12;m++){const a=Date.UTC(Y,m,1),b=Date.UTC(Y,m+1,1);let x=0,n=0,v=0,w=0,q=0,all=0,na=0;
    for(let d=a;d<b;d+=DAY){const t=rT(S,d);if(d<TODAY&&t!=null){x+=t-nT(S,d);n++;}const z=nD(N,d);all+=z||0;na++;const u=d<=TODAY?rD(N,d):null;if(u!=null&&z!=null){v+=u;w+=z;q++;}}
    const len=(b-a)/DAY;o.push({m,d:a+14*DAY,t:n>=Math.min(20,len*.6)?x/n:null,n,s:N.ns&&all/na>=3&&q>=len*.6?v/w:null,sc:N.ns&&all/na>=3,cm:q?v/q:null});}
  return o;
}
const MS={get v(){return this.k===Y+(Z?Z.n+Z.lat:'')+S.k+N.k+lastRec(S)?this.c:(this.k=Y+(Z?Z.n+Z.lat:'')+S.k+N.k+lastRec(S),this.c=months());}};
/* 選んだ場所の「その年と例年」。いちばん大事な数だけを、色と言葉で */
function yoy(){
  /* 年の初めは記録が少なくて比べられないので、20日分たまるまでは、前の年の結果を出す */
  const y=Y;let n=0;if(y===NOWY&&y>J.y0&&S.t)for(let d=W0;d<TODAY;d+=DAY)if(rT(S,d)!=null)n++;
  if(y===NOWY&&y>J.y0&&S.t&&n<20){setW(y-1);try{yoyOf(`${y}年は、記録がたまると出ます`);}finally{setW(y);}}else yoyOf('');
}
const go2=d=>{const y=U(d).getUTCFullYear();if(y!==Y&&y>=J.y0&&y<=NOWY)setYear(y,d);else setDay(d);};
function yoyOf(note){
  const L=[],E=allEv(),X2=allExtra(),g=k=>E.find(e=>e.k===k)||X2.find(e=>e.k===k),bar=(w,q)=>`<i class="bar"><i class="w-${TONE[w+1]}" style="left:${w<0?50-q*46:50}%;width:${q*46}%"></i></i>`;
  const put=(n,v,w,word,sub,d,q)=>L.push(`<li><button type="button" class="w-${TONE[w+1]}" data-d="${d||''}"><span>${n}</span><b>${v}</b>${bar(w,clamp(q,.06,1))}<em>${word}</em><small>${sub}</small></button></li>`);
  let x=0,n=0,a=0;for(let d=W0;d<Math.min(TODAY,W0+WN*DAY);d+=DAY){const t=rT(S,d);if(t==null)continue;x+=t-nT(S,d);a+=t;n++;}
  if(n>=20){const v=x/n;put('平均気温',`${sg(a/n).replace('+','').replace('±','')}℃`,side('temp',v),side('temp',v)===0?'例年なみ':`${Math.abs(v).toFixed(1)}℃ ${v>0?'高い':'低い'}`,`平年 ${sg(a/n-v).replace('+','').replace('±','')}℃`,'',Math.abs(v)/3);}
  const dp=g('deep');if(dp&&dp.v!=null){let av=dp.av;if(av!=null){const r=dp.v/av-1,w=side('deep',r);put('最深積雪',`${dp.v}cm`,w,w?`${Math.abs(Math.round(r*100))}% ${r>0?'多い':'少ない'}`:'例年なみ',`10年平均 ${av}cm${dp.at?'・'+esc(dp.at):''}`,dp.t>=W0?dp.t:'',Math.abs(r));}}
  for(const k of ['nekE','sk','natsu','ka','hyo','sek']){const e=g(k);if(!e||!e.t||!e.nor)continue;const v=dif(e.t,e.nor),w=side(k,v);put(e.n.replace(/（.*/,''),md(e.t),w,w||v?ew(v):'例年と同じ日',`${e.ten?'10年平均':'平年'} ${md(e.nor)}${e.at?'・'+esc(e.at):''}`,e.t,Math.abs(v)/21);}
  $('#seYoT').innerHTML=`${Y}年と例年${note?`<small>${note}</small>`:''}`;$('#seYo').innerHTML=L.join('')||`<li class="empty">${n?'':S.t?'まだ記録がありません':'読み込み中…'}</li>`;
  /* 月ごとのマス */
  const V=MS.v,lv=v=>Math.abs(v)<.5?0:Math.abs(v)<1.5?1:Math.abs(v)<3?2:3,ls=r=>r>=.9&&r<=1.1?0:Math.abs(r-1)<.35?1:Math.abs(r-1)<.7?2:3;
  const cell=(q,v,w,l,t,s)=>`<button type="button" class="${v==null?'x':(w>0?'h':w<0?'c':'z')+l}" data-d="${q.d}" aria-label="${q.m+1}月 ${t} ${s}"><small>${q.m+1}月</small><b>${t}</b><span>${s}</span></button>`;
  const T1=V.map(q=>{const l=q.t==null?0:lv(q.t);return cell(q,q.t,l?Math.sign(q.t):0,l,q.t==null?'－':sg(q.t).replace('±',''),q.t==null?'':l?(q.t>0?'高い':'低い'):'例年なみ');}).join('');
  const T2=N.ns&&V.some(q=>q.sc)?V.map(q=>{if(!q.sc)return `<span class="e"><small>${q.m+1}月</small></span>`;const l=q.s==null?0:ls(q.s);return cell(q,q.s,l?(q.s>1?-1:1):0,l,q.s==null?'－':Math.round(q.s*100)+'%',q.s==null?'':l?(q.s>1?'多い':'少ない'):'例年なみ');}).join(''):'';
  $('#seTl').innerHTML=`<p class="setk"><b>${esc((Z||S).n)}</b> ${Y}年${Z?`<small>観測点「${esc(S.n)}」の記録</small>`:''}<span class="lg"><i class="c2"></i>寒い側<i class="z0"></i>例年なみ<i class="h2"></i>暖かい側</span></p>
<h3>気温<small>平年との差 ℃</small></h3><div class="setl">${T1}</div>${T2?`<h3>積雪<small>平年を100%として${N===S?'':'・'+esc(N.n)}</small></h3><div class="setl">${T2}</div>`:''}`;
}
/* ---------- 1年のグラフ（気温と積雪は、別の枠に分ける） ---------- */
let CH=null,LYON=false;
function chart(){
  const box=$('#seCh'),W=box.clientWidth;if(!W)return;const sm=W<600,snow=!!N.ns,L=34,R=sm?8:46,H1=sm?210:260,GP=26,H2=snow?(sm?110:130):0,H=8+H1+(snow?GP+H2:0)+22,x=i=>L+(W-L-R)*i/(WN-1);
  const A=[],Nn=[],P=[],sn=[],sa=[],sl=[];for(let i=0;i<WN;i++){const d=W0+i*DAY,a=t7(S,d),l=LYON?t7(S,lastY(d)):null;let n=0;for(let j=0;j<7;j++)n+=nT(S,d-j*DAY);Nn.push(n/7);A.push(d<=TODAY&&a?a.v:null);P.push(l?l.v:null);sn.push(nD(N,d));sa.push(d<=TODAY?rD(N,d):null);sl.push(LYON?rD(N,lastY(d)):null);}
  const all=[...Nn,...A,...P].filter(v=>v!=null),lo=Math.floor((Math.min(...all)-1)/5)*5,hi=Math.ceil((Math.max(...all)+1)/5)*5,y=v=>8+H1*(hi-v)/(hi-lo),y2=8+H1+GP+H2,st=[20,50,100,200].find(s=>Math.max(30,...sn.map(v=>v||0),...sa.map(v=>v||0),...sl.map(v=>v||0))<=s*2.4)||200,mx=Math.max(30,...sn.map(v=>v||0),...sa.map(v=>v||0),...sl.map(v=>v||0))*1.05,ys=v=>y2-H2*v/mx;
  const line=(V,f)=>{let d='',on=0;V.forEach((v,i)=>{if(v==null){on=0;return;}d+=(on?'L':'M')+x(i).toFixed(1)+' '+f(v).toFixed(1);on=1;});return d;};
  /* 例年の線との間を塗る（暖かい側＝赤、寒い側＝青） */
  const gap=(V,B,f)=>{const o=['',''];for(let i=1;i<WN;i++){const a=V[i-1],b=V[i];if(a==null||b==null||B[i]==null)continue;const q=(a+b)/2-(B[i-1]+B[i])/2;o[q>0?0:1]+=`M${x(i-1).toFixed(1)} ${f(a).toFixed(1)}L${x(i).toFixed(1)} ${f(b).toFixed(1)}L${x(i).toFixed(1)} ${f(B[i]).toFixed(1)}L${x(i-1).toFixed(1)} ${f(B[i-1]).toFixed(1)}Z`;}return o;};
  const [t1,t0]=gap(A,Nn,y),[s1,s0]=snow?gap(sa,sn,ys):['',''];
  let g='';for(let v=lo;v<=hi;v+=10)g+=`<path class="g${v===0?' z':''}" d="M${L} ${y(v).toFixed(1)}H${W-R}"/><text x="${L-5}" y="${(y(v)+4).toFixed(1)}" text-anchor="end">${v}°</text>`;
  if(snow)for(let v=0;v<=mx;v+=st)g+=`<path class="g${v===0?' z':''}" d="M${L} ${ys(v).toFixed(1)}H${W-R}"/><text x="${L-5}" y="${(ys(v)+4).toFixed(1)}" text-anchor="end">${v}</text>`;
  for(let m=0;m<12;m++){const a=(Date.UTC(Y,m,1)-W0)/DAY,b=(Date.UTC(Y,m+1,1)-W0)/DAY-1;g+=`<text x="${((x(a)+x(b))/2).toFixed(1)}" y="${H-5}" text-anchor="middle">${m+1}${sm?'':'月'}</text>`;}
  const e=(V,f,t,c)=>{let i=V.length-1;while(i>=0&&V[i]==null)i--;return i<0||sm?'':`<text class="${c}" x="${(x(i)+6).toFixed(1)}" y="${(f(V[i])+4).toFixed(1)}">${t}</text>`;},ey=A.findLast(v=>v!=null),near2=ey!=null&&Math.abs(y(ey)-y(Nn.at(-1)))<14&&A[WN-1]!=null;
  box.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(S.n)}の${Y}年の気温と積雪を、例年とくらべたグラフ">${g}
<path class="hot" d="${t1}"/><path class="cold" d="${t0}"/>${LYON?`<path class="ly" d="${line(P,y)}"/>`:''}<path class="nr" d="${line(Nn,y)}"/><path class="ty" d="${line(A,y)}"/>${near2?'':e(A,y,Y===NOWY?'今年':Y+'年','l1')}${e(Nn,y,'平年','l2')}
<text class="tt" x="${L}" y="${snow?8+H1+GP-8:-9}">${snow?`積雪 cm${N===S?'':'（'+esc(N.n)+'）'}`:''}</text>${snow?`<path class="cold" d="${s1}"/><path class="hot" d="${s0}"/>${LYON?`<path class="ly" d="${line(sl,ys)}"/>`:''}<path class="nr" d="${line(sn,ys)}"/><path class="ty" d="${line(sa,ys)}"/>`:''}
<path class="cu" id="seCu" d="M0 4V${8+H1}${snow?`M0 ${8+H1+GP}V${y2}`:''}"/></svg>`;
  CH={x,W,A,Nn,sn,sa};cursor();
  const at=e=>{const r=box.getBoundingClientRect();return Math.round(clamp((e.clientX-r.left-L)/(W-L-R),0,1)*(WN-1));};
  box.onclick=e=>setDay(W0+at(e)*DAY);box.onpointermove=e=>{if(e.pointerType==='mouse')cursor(at(e));};box.onpointerleave=()=>cursor();
}
/* 縦の線と、その日の数字 */
function cursor(q){
  const c=$('#seCu');if(!c||!CH)return;const i=q??Math.round((D-W0)/DAY),a=CH.A[i],n=CH.Nn[i],s=CH.sa[i],m=CH.sn[i],f=v=>`${v<0?'−':''}${Math.abs(v).toFixed(1)}℃`;if(n==null)return;c.setAttribute('transform',`translate(${CH.x(i).toFixed(1)} 0)`);
  const w=a==null?0:side('temp',a-n);$('#seRd').innerHTML=`<b>${md(W0+i*DAY)}</b><span>気温 ${a==null?'':`<strong class="w-${TONE[w+1]}">${f(a)}</strong>`}<small>平年 ${f(n)}</small></span>${m==null||!(m>0||s>0)?'':`<span>積雪 ${s==null?'':`<strong class="w-${TONE[(m>=1?side('snow',s/m-1):0)+1]}">${Math.round(s)}cm</strong>`}<small>平年 ${Math.round(m)}cm</small></span>`}`;
}

/* ---------- 季節の便り ---------- */
function letters(){
  const E=allEv(),ab=J.st.find(s=>s.n==='網走'),nxt=d=>{while(d<=TODAY){const x=U(d);d=Date.UTC(x.getUTCFullYear()+1,x.getUTCMonth(),x.getUTCDate());}return d;},
    nx=[...E.filter(e=>e.nor&&!(e.t&&e.nor>TODAY)&&!['sm','iceS'].includes(e.k)).map(e=>[e.n+(e.at?`（${e.at}）`:''),nxt(e.nor)]),...(S.ice||!ab?[]:[['流氷 初日（網走）',nxt(inW(ab.ice.a))]])].sort((a,b)=>a[1]-b[1]).slice(0,3);
  /* 記録のある便り：横の線の上に、例年（縦の線）とその年（塗り）を置く。赤＝暖かい側、青＝寒い側 */
  const R=28,pos=n=>50+clamp(n,-R,R)/R*46,av=e=>e.ten?'10年平均 ':'平年 ';
  const row=e=>{
    if(e.u){const f=v=>`${v<0?'−':''}${e.k==='deep'?Math.abs(v):Math.abs(v).toFixed(1)}${e.u}`,df=e.v!=null&&e.av!=null?e.v-e.av:null,w=df==null?0:side(e.k,e.k==='deep'?e.v/e.av-1:df);
      return `<button type="button" class="selr k-${e.k} w-${TONE[w+1]}" data-d="${e.t||''}"><span class="n">${esc(e.n)}${e.at?`<small>${esc(e.at)}</small>`:''}</span><span class="v">${e.v!=null?`<b>${f(e.v)}</b>`:'<b class="w">まだ</b>'}<small>${e.t?md(e.t):''}${e.av!=null?`${e.t?'・':''}${av(e)}${f(e.av)}`:''}${e.lv!=null?`・去年 ${f(e.lv)}`:''}</small></span><span class="x"></span><span class="d">${df==null?'':w===0?'例年なみ':e.k==='deep'?`${Math.abs(Math.round(df))}cm ${df>0?'多い':'少ない'}`:`${Math.abs(df).toFixed(1)}℃ ${df>0?'高い':'低い'}`}</span></button>`;}
    const a=e.t&&e.nor?dif(e.t,e.nor):null,b=e.l&&e.nor?dif(e.l,lastY(e.nor)):null;
    return `<button type="button" class="selr k-${e.k} w-${TONE[(a==null?0:side(e.k,a))+1]}" data-d="${e.t||e.nor||''}"><span class="n">${esc(e.n)}${e.at?`<small>${esc(e.at)}</small>`:''}</span><span class="v">${e.t?`<b>${md(e.t)}</b>`:`<b class="w">${e.go?`${md(e.go)}から積雪が継続中`:e.nor&&e.nor>TODAY?'まだ':'記録なし'}</b>`}<small>${e.nor?av(e)+md(e.nor):''}${e.l?`${e.nor?'・':''}去年 ${md(e.l)}`:''}</small></span>
<span class="x">${e.nor?`<i class="c"></i>${b!=null?`<i class="l" style="left:${pos(b)}%"></i>`:''}${a!=null?`<i class="s" style="left:${Math.min(50,pos(a))}%;width:${Math.abs(pos(a)-50)}%"></i><i class="t" style="left:${pos(a)}%"></i>`:''}`:''}</span><span class="d">${a!=null?ew(a):''}</span></button>`;};
  const rows=E.filter(e=>!e.only),X2=allExtra();
  $('#seLt').innerHTML=rows.length?rows.map(row).join(''):'<p class="empty">この場所の記録はありません</p>';
  /* ほかの便り：季節ごとに、たたんで入れる */
  const op=new Set([...el.querySelectorAll('#seMr details[open]')].map(q=>q.dataset.g));
  $('#seMr').innerHTML=MORE.map(([g,L])=>{const q=L.map(([k])=>X2.find(e=>e.k===k&&!e.only)).filter(Boolean);return q.length?`<details class="nfold" data-g="${g}"${op.has(g)?' open':''}><summary>${g}の便りをもっと<small>${q.length}</small></summary><div class="selt">${q.map(row).join('')}</div></details>`:'';}).join('');
  const only=[...E,...X2].filter(e=>e.only&&e.nor).sort((a,b)=>a.nor-b.nor);$('#seNor').innerHTML=only.map(e=>`<span>${esc(e.n)}${e.at?`<small>（${esc(e.at)}）</small>`:''} <b>${md(e.nor)}</b></span>`).join('');$('#seNorB').hidden=!only.length;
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
    const key=`nature.season.v2.${s.k}.${y}${pad(m)}`,done=Date.UTC(y,m,2)<=TODAY;let R=done?LS.get(key,null):null;
    if(!R){const [p,b]=s.k.split('_'),h=await txt(`${ST}etrn/view/daily_${s.s?'s':'a'}1.php?prec_no=${p}&block_no=${b}&year=${y}&month=${m}&day=&view=`);R=[];
      for(const tr of DP.parseFromString(h,'text/html').querySelectorAll('tr')){const c=[...tr.children].map(x=>x.textContent.trim());if(!/^\d+$/.test(c[0]||'')||c.length<(s.s?21:18))continue;const t=num(c[s.s?6:4]),q=c[s.s?18:17],d=q==='--'?0:num(q);const h=num(c[s.s?7:5]),lo=num(c[s.s?8:6]);if(t!=null||d!=null&&q!=='')R.push([+c[0],t==null?null:Math.round(t*10),d,h,lo]);}
      if(done&&R.length>27)LS.set(key,R);}
    for(const [d,t,q,h,lo] of R){const at=Date.UTC(y,m-1,d);if(at>=TODAY)continue;(s.hl=s.hl||{})[at]=[h,lo];const i=ix(at);while(s.t.length<=i){s.t.push(null);if(s.d)s.d.push(null);}if(t!=null){s.t[i]=t;ch=true;}if(s.d&&q!=null)s.d[i]=q;}}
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
  if(ch){shifts=null;letters();yoy();band();ribbon();day();}
}

/* ---------- 画面 ---------- */
/* p＝観測点の番号、または {n,lat,lon,alt,c}（c は「山」「スキー場」など） */
/* 保存してある場所の形を確かめる。壊れていたら、札幌に戻す */
const okPlace=p=>typeof p==='string'||!!p&&typeof p.n==='string'&&!!p.n&&[p.lat,p.lon,p.alt].every(Number.isFinite)&&p.lat>41&&p.lat<46&&p.lon>139&&p.lon<147;
function setPlace(p,go){
  if(typeof p==='string'){S=byK(p)||byK('14_47412');Z=null;}
  else{const s=near(p);if(km(p,s)<1.2&&Math.abs(p.alt-s.alt)<60&&p.c==='地図'){S=s;Z=null;}else{S=s;Z={...p};if(p.c==='地図')Z.n=`${s.n}の近く`;}}
  N=S.ns?S:near(Z||S,s=>s.ns);
  LS.set('nature.season.place',Z?{n:Z.n,lat:Z.lat,lon:Z.lon,alt:Z.alt,c:Z.c}:S.k);
  $('#seNm').textContent=(Z||S).n;$('#seAlt').innerHTML=`標高${Z&&Z.c!=='山'?'約':' '}${(Z||S).alt.toLocaleString()}m`;
  const w=$('#seFrom');w.hidden=!Z;w.innerHTML='';if(Z){const g=guess();w.innerHTML=(g.length?`<span class="g">${g.map(([a,b])=>`${a} <b>${b}</b>`).join('<br>')}<small>計算した目安</small></span>`:'')+`<span>下の数字は、近い観測点「<b>${esc(S.n)}</b>」の記録（${Math.round(km(Z,S))}km・標高${S.alt}m）</span>`;}
  FX.h=null;ribbon();chart();letters();yoy();band();day();
  const id=Z||S;for(const s of new Set([S,N]))fresh(s).then(c=>{if(c&&(Z||S)===id){chart();letters();yoy();band();day();}});
  if(go&&innerWidth<900)$('#sePl').scrollIntoView({block:'start',behavior:calm?'auto':'smooth'});
}
/* 地図の点 → 緯度・経度・標高。海と、データのない所は null */
const elAt=(x,y)=>{x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=J.map.w||y>=J.map.h||(x>X(145.37)&&y<Yp(43.62))||x>X(145.86)||(y>Yp(41.6)&&x>X(140.62)))return null;const e=img[(y*J.map.w+x)*4];return e?(e-1)*10:null;};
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
/* 項目を選んだときに動かす日：札幌がいちばんその項目らしくなる日 */
function best(m){
  const c=byK('14_47412'),top=(f,n)=>{let b=null;for(let i=0;i<WN;i++){const d=W0+i*DAY,v=d<TODAY?f(d):null;if(v!=null&&(!b||v>b[0]))b=[v,d];}let q=0,z=0;for(let i=0;i<WN;i++){const v=n(W0+i*DAY);if(v>q||!i){q=v;z=W0+i*DAY;}}
    /* 例年のいちばんの日をまだ過ぎていなければ、例年の日にする */return b&&(z<TODAY||Y<NOWY)?b[1]:z;};
  if(m==='temp')return top(d=>{const v=t7(c,d);return v&&v.v;},d=>nT(c,d));if(m==='snow')return top(d=>rD(c,d),d=>nD(c,d));
  if(m==='open'){const a=M&&M.open.map(q=>q.y[Y]&&Date.UTC(Y,q.y[Y][0]-1,q.y[Y][1])).filter(Boolean).sort((a,b)=>a-b);return a&&a.length?a.at(-1):null;}
  const L=m==='sk'?['sm','sk']:[m];for(const s of [c,J.st.find(s=>s.n==='網走'),...J.st])for(const k of L){const e=evOf(s,k);if(e&&(e.t||e.nor))return e.t||e.nor;}return null;
}
const nameOf=m=>{for(const [,L] of MORE)for(const [k,n] of L)if(k===m)return n;return null;};
function setMode(m,first){
  mode=m;el.querySelectorAll('[data-m]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.m===m)));
  const nm=nameOf(m),b=$('#seMoB');b.setAttribute('aria-pressed',String(!!nm));
  if(!first){const d=m==='iro'?(Y===NOWY?TODAY:null):best(m);if(d!=null)D=clamp(d,W0,W0+(WN-1)*DAY);pin=D;}
  $('#seLg').textContent=(nm?nm+'：':'')+({iro:'',temp:'大きい数字は前7日の平均気温、下は平年との差（℃）',snow:'積雪 cm と、平年比',hatsu:'初めて1cm以上積もった日と、平年との差',sk:'桜の開花日と、平年との差',ka:'かえでの紅葉日と、平年との差'}[m]??((LG[m]||'')+(WN2[m]?'（例年＝10年平均）':'')));
  day();if(m==='temp'||m==='hatsu'||WN2[m])freshAll();
}
/* 見る年を変える */
function setYear(y,d){
  y=clamp(y,J.y0,NOWY);const x=U(D);setW(y);shifts=null;D=d??clamp(Date.UTC(y,x.getUTCMonth(),x.getUTCDate()),W0,W0+(WN-1)*DAY);
  $('#seR').max=String(WN-1);$('#seYr').textContent=y+'年';$('#seYp').disabled=y<=J.y0;$('#seYn').disabled=y>=NOWY;sked();FX.h=null;ribbon();chart();letters();yoy();band();day();
}
const sked=()=>{$('#seSky').innerHTML=SKYS(Y).map(([n,a])=>`<button type="button" data-d="${Date.UTC(Y,a[0]-1,a[1])}">${n}<small>${a[0]}/${a[1]}</small></button>`).join('');};
function play(){
  const b=$('#sePy');if(playing){cancelAnimationFrame(playing);playing=0;b.textContent='▶';b.setAttribute('aria-label','1年を動かす');return;}
  b.textContent='■';b.setAttribute('aria-label','止める');let d=D>=W0+(WN-2)*DAY?W0:D,t0=0;
  const f=t=>{if(!playing)return;if(t-t0>50){t0=t;d+=DAY;if(d>W0+(WN-1)*DAY){play();return;}D=d;day();}playing=requestAnimationFrame(f);};playing=requestAnimationFrame(f);
}
function mount(e){
  el=e;$=s=>el.querySelector(s);
  el.innerHTML=`${window.NatureBand.head('season','Nature SEASON')}
<section class="sehero"><canvas id="seFx" aria-hidden="true"></canvas><div class="sewrap">
  <div class="semap">
    <div class="seg semd" id="seMd" role="group" aria-label="地図に出すもの">${MODES.map(([k,n])=>`<button type="button" data-m="${k}" aria-pressed="${k==='iro'}">${n}</button>`).join('')}<button type="button" id="seMoB" aria-expanded="false" aria-controls="seMo"><span>ほか</span> ▾</button></div>
    <div id="seMo" class="semo" hidden>${MORE.map(([g,L])=>`<div><b>${g}</b><p>${L.map(([k,n])=>`<button type="button" data-m="${k}" aria-pressed="false">${n}</button>`).join('')}${g==='春'?Q('春一番は、北海道では気象台の発表がありません。代わりに「初めて10℃」（最高気温がその年初めて10℃以上になった日）を入れています。','春一番'):''}</p></div>`).join('')}<div><b>空</b><p id="seSky"></p></div></div>
    <div class="secv"><canvas id="seCv" role="img" aria-label="北海道の季節の色の地図"></canvas><div id="seMk"></div>
      <div id="seDate" class="sedate" aria-live="off"></div><div id="seKou" class="sekou"></div><p id="seMsg" class="wait">読み込み中…</p></div>
    <div class="seyl"><p id="seLg" class="selg"></p><div class="seyr"><button type="button" id="seYp" aria-label="前の年">‹</button><b id="seYr">${Y}年</b><button type="button" id="seYn" aria-label="次の年" disabled>›</button></div></div>
    <div class="serb"><button type="button" id="sePy" class="sepy" aria-label="1年を動かす">▶</button>
      <div class="sert"><div class="serc"><canvas id="seRib" aria-hidden="true"></canvas><i id="seFut" aria-hidden="true"></i><i id="seKnob" aria-hidden="true"></i><input type="range" id="seR" min="0" max="${WN-1}" step="1" aria-label="日付"></div><div id="seMon" class="semon" aria-hidden="true"></div></div>
      <button type="button" id="seNow" class="tlink">今日</button></div>
  </div>
  <div class="sepl" id="sePl">
    <div class="sepn"><button type="button" id="seSel" aria-haspopup="dialog"><span id="seNm"></span><i>変える</i></button><span id="seAlt"></span></div>
    <p id="seFrom" class="sefr" hidden></p>
    <dl class="senow" id="seNowV"></dl>
    <h3 class="sexh"><span id="seYoT"></span>${Q('赤は例年より暖かい側（気温が高い・桜が早い・初積雪が遅い・雪が少ない）、青は寒い側、灰色は例年なみです。桜などの例年は1991〜2020年の平年値、最深積雪・夏日・氷点下の例年は2016〜2025年の10年平均です。','例年との比べ方')}</h3><ul class="seyo" id="seYo"></ul>
    <h3 class="sexh">これからの便り</h3><ul class="senx" id="seNx"></ul>
    <div id="seP1" class="sep1" hidden><h3>この先1か月${Q('気象庁の1か月予報（北日本）です。平年より低い・平年並み・高い、になる確率を示します。帯の真ん中が平年並みです。')}<small id="seP1T"></small></h3><div id="seP1B"></div></div>
  </div>
</div></section>
<section class="band"><div class="wrap">
  <h2 class="seh">例年と比べる${Q('赤は例年より暖かい側、青は寒い側です。色が濃いほど、差が大きいことを表します。気温の線は前7日の平均です。グラフやマスを押すと、その日の地図に変わります。')}</h2>
  <div id="seTl"></div>
  <p id="seRd" class="serd" aria-live="off"></p>
  <div id="seCh" class="sech"></div>
  <button type="button" id="seLyB" class="btn" aria-pressed="false">去年も重ねる</button>
  <h2 class="seh">季節の便り${Q('平年は1991〜2020年の平均です。塗った丸がその年、小さな丸が前の年です。赤は暖かい側、青は寒い側です。押すと、その日の地図に変わります。<br>初積雪と根雪・雪解けは、毎日の最深積雪から計算しています。初積雪は初めて1cm以上になった日、根雪は1cm以上が30日以上続いた期間（とぎれは合わせて5日まで）の始まり、雪解けはその終わりです。')}</h2>
  <div id="seLt" class="selt"></div>
  <div id="seMr"></div>
  <details class="nfold" id="seNorB"><summary>平年の日だけ分かるもの</summary><p id="seNor" class="senor"></p></details>
  <details class="nfold"><summary>見方と出どころ</summary><ul class="seab">
    <li><b>選んだ場所</b>：観測点でない所（山・スキー場・町・地図で押した所）を選ぶと、いちばん近い観測点の記録を出します。1年の帯・雪のある時期・紅葉のころは、まわりの観測点と標高から計算した目安です。「いまの場所」は約1km四方に丸めて、この端末だけに保存します。</li>
    <li><b>地図の色</b>：道内173地点の平年の気温と積雪を、標高に合わせて広げて塗った目安です。過ぎた季節は、今年の桜と紅葉の早い・遅いに合わせて進みをずらしています。桜色・紅葉の色・山の雪は、実際に観測したものではありません。灰色の所は、データがありません。</li>
    <li><b>地図のうしろの絵</b>：その時期や、選んだ項目に合わせた飾りです。その日の天気や、見える数を表すものではありません。</li>
    <li><b>札の数字</b>：気象庁の記録と平年値です。白い札は、この先の平年を表します。記録が取れなかった日は出しません。</li>
    <li><b>桜と紅葉</b>：気象台が決まった木を見て記録した日です（道内8か所。場所によって木の種類が違います）。</li>
    <li><b>流氷</b>：気象庁の流氷の初日と接岸の観測は2025年で終わったため、平年の日だけを出しています。</li>
    <li><b>初の氷点下・夏日・最深積雪など</b>：毎日の最高・最低気温と最深積雪から数えています。例年の日は、気象台22か所の2016〜2025年の10年平均です。</li>
    <li><b>花・虫・鳥</b>：気象庁の生物季節観測です。たんぽぽ・つつじ・ライラックと、虫や鳥の観測は2020年で終わったため、平年の日だけを出しています。</li>
    <li><b>山開き・峠の開通</b>：発表を確かめられたものだけです。<span id="seOpS"></span></li>
    <li><b>背景の絵</b>：雪・桜・落ち葉・雲・流氷・月・流れ星は、時期に合わせた飾りです。十五夜は旧暦から計算した日、流星群は毎年の見ごろの前後に出ます。その日の天気や、見える数を表すものではありません。</li>
    <li><b>七十二候</b>：太陽の位置から計算しています。言葉は明治の「略本暦」のもので、本州の季節に合わせてあるため、北海道とはずれます。</li>
    <li><b>出典</b>：気象庁（<a href="https://www.data.jma.go.jp/stats/etrn/" target="_blank" rel="noopener">過去の気象データ</a>、<a href="https://www.data.jma.go.jp/sakura/data/index.html" target="_blank" rel="noopener">生物季節観測</a>、<a href="https://www.data.jma.go.jp/stats/data/mdrr/index.html" target="_blank" rel="noopener">最新の気象データ</a>、<a href="https://www.data.jma.go.jp/kaiyou/db/seaice/hokkaido/hokkaido_normal.html" target="_blank" rel="noopener">海氷の平年値</a>、<a href="https://www.jma.go.jp/bosai/season/" target="_blank" rel="noopener">季節予報</a>）を加工して作成。地図は国土地理院の<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">標高タイル</a>を加工。七十二候は<a href="https://ja.wikipedia.org/wiki/七十二候" target="_blank" rel="noopener">ウィキペディア</a>（CC BY-SA）。</li></ul></details>
</div></section>`;
  cv=$('#seCv');
  Promise.all([window.NatureData.load('season'),window.NatureData.load('season-more').catch(()=>null)]).then(async([j,mr])=>{
    J=j;M=mr;if(M)$('#seOpS').innerHTML=M.open.map(q=>`<a href="${esc(q.src[1])}" target="_blank" rel="noopener">${esc(q.n)}（${esc(q.src[0])}）</a>`).join('・');else $('#seMoB').hidden=true;const sv=LS.get('nature.season.place','14_47412');
    await prep();$('#seMsg').hidden=true;
    $('#seSel').onclick=openPick;cv.onclick=tapMap;$('#seMd').onclick=e=>{const b=e.target.closest('[data-m]');if(b){if(playing)play();setMode(b.dataset.m);}};
    const mo=v=>{$('#seMo').hidden=!v;$('#seMoB').setAttribute('aria-expanded',String(v));};$('#seMoB').onclick=()=>mo($('#seMo').hidden);
    $('#seMo').onclick=e=>{const b=e.target.closest('[data-m]'),k=e.target.closest('[data-d]');if(!b&&!k)return;if(playing)play();mo(false);if(b)setMode(b.dataset.m);else{D=+k.dataset.d;pin=null;setMode('iro',true);}};
    $('#seYp').onclick=()=>setYear(Y-1);$('#seYn').onclick=()=>setYear(Y+1);$('#seLyB').onclick=()=>{LYON=!LYON;$('#seLyB').setAttribute('aria-pressed',String(LYON));chart();};
    for(const q of ['#seTl','#seYo'])$(q).onclick=e=>{const b=e.target.closest('[data-d]');if(!b)return;if(playing)play();go2(+b.dataset.d);$('.semap').scrollIntoView({block:'start',behavior:calm?'auto':'smooth'});};
    if(TODAY-W0<20*DAY&&Y>J.y0){LYON=true;$('#seLyB').setAttribute('aria-pressed','true');}
    sked();$('#seYp').disabled=Y<=J.y0;
    $('#seMk').onclick=e=>{const b=e.target.closest('[data-k]');if(b)setPlace(b.dataset.k,true);};
    $('#seR').oninput=e=>{if(playing)play();setDay(W0+(+e.target.value)*DAY);};$('#seNow').onclick=()=>{if(playing)play();if(Y!==NOWY)setYear(NOWY,TODAY);else setDay(TODAY);};$('#sePy').onclick=play;
    $('#seLt').onclick=$('#seMr').onclick=e=>{const b=e.target.closest('[data-d]');if(!b||!b.dataset.d)return;const k=(b.className.match(/k-(\w+)/)||[])[1];if(playing)play();if(['sk','ka','sek'].includes(k)||nameOf(k))setMode(k==='sek'?'hatsu':k,true);pin=+b.dataset.d;setDay(pin);$('.semap').scrollIntoView({block:'start',behavior:calm?'auto':'smooth'});};
    S=byK('14_47412');N=S;setPlace(okPlace(sv)?sv:'14_47412');setMode('iro',true);snowNow();month1();phen();
    let w=0;new ResizeObserver(()=>{if(cv.clientWidth&&cv.clientWidth!==w){w=cv.clientWidth;marks();chart();FX.still();}}).observe(cv);
    new IntersectionObserver(s=>{s.at(-1).isIntersecting&&!document.hidden?FX.start():FX.stop();}).observe(cv);document.addEventListener('visibilitychange',()=>document.hidden?FX.stop():cv.offsetParent&&FX.start());
    matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>day());
  }).catch(e=>{console.error(e);$('#seMsg').hidden=false;$('#seMsg').className='err';$('#seMsg').textContent='データを読み込めませんでした。通信を確かめて、再読み込みしてください。';});
}
(window.NaturePages=window.NaturePages||{}).season={mount};
})();
