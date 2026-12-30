/* ページの頭の絵（WEATHER の山並みと同じ作り：青い帯に、データから描いた白い形）。
   WEATHER の絵は weather.js の renderRidge。ここには、ほかの4ページの絵を置く。
   使い方：見出しに NatureBand.head(ページid, 'ページ名') を入れ、データが届いたら NatureBand.set(ページid, データ) */
window.NatureBand=(()=>{'use strict';
const esc=s=>window.NatureUtil.esc(s),fmt=n=>window.NatureUtil.fmtE(n),dat={},f1=v=>v.toFixed(1);
const rnd=k=>{const v=Math.sin(k*127.1+3.7)*43758.5453;return v-Math.floor(v);};
const head=(id,name)=>`<header class="top"><h1 class="vh">${name}</h1><div class="ridge nb-${id}" id="nb-${id}" aria-hidden="true"></div></header>`;
/* 名前は大事な順に置き、重なるもの・はみ出すもの・形に重なるものは出さない。L=[{x,y,a:上の行,b:下の行,m:頭の印}] */
function labels(L,W,line){
  const used=[];let h='';
  for(const p of L){
    const w=Math.max(((p.m||'')+p.a).replace(/[\x20-\x7e]/g,'').length*12.6+(((p.m||'')+p.a).match(/[\x20-\x7e]/g)||[]).length*7.4+6,(p.b||'').length*7.5+6),r=[p.x-w/2,p.y-34,p.x+w/2,p.y-2];
    if(r[0]<2||r[2]>W-2||r[1]<-1||used.some(u=>r[0]<u[2]+8&&r[2]>u[0]-8&&r[1]<u[3]&&r[3]>u[1]))continue;
    if(line&&[r[0]-2,p.x-w/4,p.x+w/4,r[2]+2].some(q=>line(q)<p.y-5))continue;
    used.push(r);h+=`<text x="${f1(p.x)}" y="${f1(p.y-20)}"><tspan class="rs">${esc(p.m||'')}</tspan>${esc(p.a)}</text><text class="re" x="${f1(p.x)}" y="${f1(p.y-7)}">${esc(p.b||'')}</text>`;
  }
  return h;
}
const svg=(W,H,h)=>`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${h}</svg>`;
const side=W=>Math.max(16,(W-1240)/2,W*.04);
/* 点の列を、なめらかな線にする */
function smooth(p){let d=`M${f1(p[0][0])} ${f1(p[0][1])}`;for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],m=(a[0]+b[0])/2;d+=`C${f1(m)} ${f1(a[1])} ${f1(m)} ${f1(b[1])} ${f1(b[0])} ${f1(b[1])}`;}return d;}
const yAt=p=>x=>{if(x<=p[0][0])return p[0][1];for(let i=1;i<p.length;i++)if(p[i][0]>=x){const a=p[i-1],b=p[i];return a[1]+(b[1]-a[1])*(x-a[0])/((b[0]-a[0])||1);}return p.at(-1)[1];};

const DRAW={
  /* FORECAST：北緯43度の気圧を、西から東へ。高気圧が山、低気圧が谷 */
  forecast(W,H,d){
    const G=d.G,k=d.k,C=G.lon.length;let r=0;G.lat.forEach((v,i)=>{if(Math.abs(v-43)<Math.abs(G.lat[r]-43))r=i;});
    const V=G.lon.map((lo,c)=>({lo,p:(G.p[r*C+c]||[])[k]})).filter(v=>v.p!=null);if(V.length<5)return '';
    const lo=Math.min(...V.map(v=>v.p)),hi=Math.max(...V.map(v=>v.p)),top=40,bot=H*.86,R=Math.max(16,hi-lo),Y=p=>bot-(bot-top)*(p-lo)/R,X=l=>W*(l-V[0].lo)/(V.at(-1).lo-V[0].lo);
    const pts=V.map(v=>[X(v.lo),Y(v.p)]),line=smooth(pts),y=yAt(pts);
    /* うすい横線は 4hPa ごと（天気図の等圧線と同じ間隔） */
    let iso='';for(let p=Math.ceil(lo/4)*4;p<=hi+R*.4;p+=4)iso+=`<path class="iso" d="M0 ${f1(Y(p))}H${W}"/>`;
    const L=[],hk=V.reduce((a,b)=>Math.abs(b.lo-142.5)<Math.abs(a.lo-142.5)?b:a);
    V.forEach((v,i)=>{const a=V[i-1],b=V[i+1],q=[V[i-2],a,b,V[i+2]].filter(Boolean).map(z=>z.p);if(!a||!b)return;
      if(q.every(z=>v.p>=z)&&v.p-Math.min(...q)>1.2)L.push({x:X(v.lo),y:Y(v.p),a:'高',b:Math.round(v.p)+' hPa',o:1});
      if(q.every(z=>v.p<=z)&&Math.max(...q)-v.p>1.2)L.push({x:X(v.lo),y:Y(v.p),a:'低',b:Math.round(v.p)+' hPa',o:1});});
    /* 線が斜めでも字が重ならないよう、名前の幅の中でいちばん高い所に合わせる */
    for(const p of L)p.y=Math.max(35,Math.min(...[-32,-16,0,16,32].map(d=>y(p.x+d)),p.y));
    L.unshift({x:X(142.5),y:Math.max(35,Math.min(...[-32,-16,0,16,32].map(d=>y(X(142.5)+d)))-3),a:'北海道',b:Math.round(hk.p)+' hPa'});
    const cx=X(142.5);
    return iso+`<path class="land" d="${line}V${H+2}H0Z"/><path class="edge" d="${line}"/><circle class="dot" cx="${f1(cx)}" cy="${f1(y(cx))}" r="3.5"/>`+labels(L,W,y);
  },
  /* Mt.DATA：全部の山を、東西の位置と標高で並べた稜線。北の山ほど奥（うすい色） */
  mtdata(W,H,list){
    const M=list.filter(m=>m.elev&&m.lon>139.3&&m.lon<145.9),pd=side(W),X=l=>pd+(W-pd*2)*(l-139.35)/(145.6-139.35),top=2400,Y=e=>H*.93-(H*.93-38)*e/top,st=3;
    const layer=a=>{const n=Math.ceil(W/st)+1,h=new Float32Array(n).fill(40);
      for(const m of a){const x=X(m.lon),w=(8+m.elev/2291*44)*Math.max(.55,Math.min(1,W/1100));for(let i=Math.max(0,Math.floor((x-w)/st));i<=Math.min(n-1,Math.ceil((x+w)/st));i++){const t=Math.abs(i*st-x)/w;if(t<1){const v=m.elev*Math.pow(1-t,1.25);if(v>h[i])h[i]=v;}}
        const c=Math.round(x/st);if(c>=0&&c<n)h[c]=Math.max(h[c],m.elev);}
      return h;};
    const A=[M.filter(m=>m.lat>=43.75),M.filter(m=>m.lat<43.75&&m.lat>=43),M.filter(m=>m.lat<43)].map(layer);
    const all=x=>{const i=Math.max(0,Math.min(A[0].length-1,Math.round(x/st)));return Y(Math.max(A[0][i],A[1][i],A[2][i]));};
    const path=h=>'M'+Array.from(h,(e,i)=>f1(i*st)+' '+f1(Y(e))).join('L');
    const L=M.slice().sort((a,b)=>b.elev-a.elev).map(m=>({x:X(m.lon),y:Y(m.elev),a:m.name.replace(/（.*$/,''),b:fmt(m.elev)})).filter(p=>all(p.x)>=p.y-3).slice(0,400);
    /* 遠くまで目立つ山を先に置く */
    const key=['旭岳','羊蹄山','利尻山','羅臼岳','斜里岳','幌尻岳','暑寒別岳','十勝岳','ニセイカウシュッペ山','トムラウシ山'];L.sort((a,b)=>{const i=key.indexOf(a.a),j=key.indexOf(b.a);return (i<0?99:i)-(j<0?99:j);});
    return A.map((h,i)=>`<path class="${['far','mid','land'][i]}" d="${path(h)}V${H+2}H0Z"/>`).join('')+`<path class="edge" d="${path(A[2])}"/>`+labels(L.slice(0,W<620?60:200),W,x=>all(x));
  },
  /* SCOPE：今夜の空に見える星座を、東（左）から西（右）へ。形はゆがめず、高さは空の高さに合わせる */
  scope(W,H,d){
    const LAT=43.06*Math.PI/180,LON=141.35,now=new Date(Date.now()+9*36e5),h=now.getUTCHours();
    /* 夜なら今、昼なら今夜21時 */
    const t=h>=20||h<4?Date.now():Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate(),12),jd=t/864e5+2440587.5,lst=((280.46062+360.98564737*(jd-2451545)+LON)%360+360)%360;
    const aa=(ra,de)=>{const H0=(lst-ra*15)*Math.PI/180,D=de*Math.PI/180,al=Math.asin(Math.sin(LAT)*Math.sin(D)+Math.cos(LAT)*Math.cos(D)*Math.cos(H0));let az=Math.atan2(-Math.sin(H0)*Math.cos(D),Math.sin(D)*Math.cos(LAT)-Math.cos(D)*Math.sin(LAT)*Math.cos(H0));return [((az*180/Math.PI)%360+360)%360,al*180/Math.PI];};
    const ground=H*.8,free=ground-30,C=[];
    for(const [n,ss,ls] of d.CONS){
      const S=ss.map(s=>{const q=typeof s==='string'?d.STARS[s]:s,[z,a]=aa(q[0],q[1]);return {z,a,m:q[2]};}),a0=S.reduce((s,q)=>s+q.a,0)/S.length;
      const sx=S.reduce((s,q)=>s+Math.sin(q.z*Math.PI/180),0),cx=S.reduce((s,q)=>s+Math.cos(q.z*Math.PI/180),0),z0=((Math.atan2(sx,cx)*180/Math.PI)%360+360)%360;
      if(z0<65||z0>295||Math.min(...S.map(q=>q.a))<4||a0>76)continue;
      const P=S.map(q=>{const dz=((q.z-z0+540)%360)-180;return [dz*Math.cos(a0*Math.PI/180),-(q.a-a0),q.m];});const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),w=Math.max(...xs)-Math.min(...xs),v=Math.max(...ys)-Math.min(...ys);
      C.push({n,ls,P,z0,a0,w,v,x0:Math.min(...xs),y0:Math.min(...ys),q:S.map(q=>q.m).sort((a,b)=>a-b).slice(0,3).reduce((a,b)=>a+b)});}
    /* 明るい星座から、入るだけ選ぶ */
    const pd=side(W),sc=free/30;let room=W-pd*2;const use=[];for(const c of C.sort((a,b)=>a.q-b.q)){c.s=Math.min(sc,(free-4)/c.v);const w=Math.max(c.w*c.s,c.n.length*13)+Math.max(26,W*.035);if(w<=room){room-=w;c.bw=w;use.push(c);}}
    use.sort((a,b)=>a.z0-b.z0);let x=pd,gap=room/Math.max(1,use.length),o='';
    for(let i=0;i<W/7;i++){const r=rnd(i+3);o+=`<circle class="st0" cx="${f1(rnd(i*3+1)*W)}" cy="${f1(4+rnd(i*5+2)*(ground-10))}" r="${(.45+r*.7).toFixed(2)}"/>`;}
    use.forEach((c,i)=>{const w=c.bw+gap,mx=x+w/2,hh=c.v*c.s,y0=Math.max(4,(free-hh)*(1-Math.min(1,Math.max(0,(c.a0-15)/50)))*.9+4),xy=p=>[mx+(p[0]-c.x0-c.w/2)*c.s,y0+(p[1]-c.y0)*c.s];x+=w;
      for(const l of c.ls)o+=`<path class="cn" d="M${l.map(k=>xy(c.P[k]).map(f1).join(' ')).join('L')}"/>`;
      for(const p of c.P){const [a,b]=xy(p);o+=`<circle class="st" cx="${f1(a)}" cy="${f1(b)}" r="${(Math.max(.9,3.3-p[2]*.62)*(H<90?.6:1)).toFixed(1)}"/>`;}
      o+=`<text x="${f1(mx)}" y="${f1(Math.min(ground-5,y0+hh+18))}">${esc(c.n)}</text>`;});
    /* 地平線の丘 */
    const g=[];for(let i=0;i<=16;i++)g.push([W*i/16,ground+4+(rnd(i+70)-.35)*H*.13]);const ln=smooth(g);
    return o+`<path class="land" d="${ln}V${H+2}H0Z"/><path class="edge" d="${ln}"/>`;
  },
  /* SEASON：選んだ場所の1年。平年の気温が山、うすい面は平年の積雪。今年の便りを、その日の上に置く */
  season(W,H,d){
    const a=d.V.map(v=>v[1]),lo=Math.min(...a),hi=Math.max(...a),top=46,bot=H*.9,Y=v=>bot-(bot-top)*(v-lo)/(hi-lo),pts=d.V.map(v=>[v[0]*W,Y(v[1])]),ln=smooth(pts),y=yAt(pts);
    const mx=Math.max(1,...d.V.map(v=>v[2])),S=d.V.map(v=>[v[0]*W,bot+6-(bot-H*.42)*v[2]/mx]);
    const L=d.E.map(e=>{const x=Math.max(34,Math.min(W-34,e.x*W));return {x,y:Math.max(36,Math.min(...[-24,0,24].map(q=>y(x+q)))-1),a:e.a,b:e.b};});
    return `<path class="sesn" d="${smooth(S)}V${H+2}H0Z"/><path class="land" d="${ln}V${H+2}H0Z"/><path class="edge" d="${ln}"/>`+d.E.map(e=>`<circle class="dot" cx="${f1(e.x*W)}" cy="${f1(y(e.x*W))}" r="3"/>`).join('')+labels(L,W,null);
  },
  /* SKI RESORT：大きなゲレンデの斜面（ふもと→山頂の標高）を西から東へ。点線はリフト。頭の文字は今日の評価 */
  ski(W,H,list){
    const n=Math.max(3,Math.min(list.length,Math.floor((W-side(W)*2)/(W<620?98:118)))),A=list.slice(0,n).sort((a,b)=>a.lon-b.lon),pd=side(W),cw=(W-pd*2)/n,top=Math.max(...A.map(o=>o.top)),Y=e=>H*.95-(H*.95-42)*e/top;
    const pts=[[0,Y(A[0].base*.6)]];let o='',L=[];
    A.forEach((a,i)=>{const x0=pd+cw*i,b=[x0+cw*.02,Y(a.base)],s=[x0+cw*.24,Y(a.base+(a.top-a.base)*.16)],m=[x0+cw*.46,Y(a.base+(a.top-a.base)*.6)],t=[x0+cw*.7,Y(a.top)],e=[x0+cw*.86,Y(a.base+(a.top-a.base)*.42)];pts.push(b,s,m,t,e);
      /* リフト：斜面より少し上に張った線と、いす */
      const u=9,p=[s[0]-cw*.06,s[1]-3],q=[t[0]-3,t[1]-1];o+=`<path class="lf" d="M${f1(p[0])} ${f1(p[1]-u*.6)}L${f1(q[0])} ${f1(q[1]-1)}"/>`;
      for(const k of [.2,.42,.64]){const X=p[0]+(q[0]-p[0])*k,V=p[1]-u*.6+(q[1]-1-p[1]+u*.6)*k;o+=`<path class="ch" d="M${f1(X)} ${f1(V)}v4.5m-2.6 0h5.2"/>`;}
      /* 滑ったあと */
      const T=H-t[1];if(T>34)o+=`<path class="tr" d="M${f1(t[0]+1)} ${f1(t[1]+8)}q${f1(-cw*.07)} ${f1(T*.12)} ${f1(-cw*.02)} ${f1(T*.22)}t${f1(-cw*.03)} ${f1(T*.22)}t${f1(-cw*.01)} ${f1(T*.24)}"/>`;
      L.push({x:t[0],y:t[1]-2,a:a.n,b:fmt(a.top),m:a.g?a.g+' ':'',v:a.top-a.base});});
    pts.push([W,Y(A.at(-1).base*.6)]);const ln='M'+pts.map(p=>f1(p[0])+' '+f1(p[1])).join('L'),y=yAt(pts);
    /* 森 */
    let tr='';for(let i=0;i<W/16;i++){const X=rnd(i*3+11)*W,g=y(X),V=g+6+rnd(i*7+5)*(H-g-10);if(H-g<20||V>H-3)continue;tr+=`<path class="tree" d="M${f1(X)} ${f1(V-6)}l2.8 6h-5.6z"/>`;}
    return `<path class="land" d="${ln}V${H+2}H0Z"/>${tr}<path class="edge" d="${ln}"/>${o}`+labels(L.sort((a,b)=>b.v-a.v),W,null);
  }
};
function draw(id){const b=document.getElementById('nb-'+id);if(!b||!b.clientWidth||!b.clientHeight)return;const W=b.clientWidth,H=b.clientHeight;let h='';
  if(dat[id])try{h=DRAW[id](W,H,dat[id]);}catch(e){h='';}
  /* データが届く前・取れなかったときは、ゆるい地面だけ */
  if(!h){const g=[];for(let i=0;i<=8;i++)g.push([W*i/8,H*.9+(rnd(i)-.5)*6]);h=`<path class="land" d="${smooth(g)}V${H+2}H0Z"/>`;}
  b.innerHTML=svg(W,H,h);}
const set=(id,d)=>{dat[id]=d;draw(id);};
let t=0,w0=innerWidth;addEventListener('resize',()=>{if(innerWidth===w0)return;clearTimeout(t);t=setTimeout(()=>{w0=innerWidth;Object.keys(DRAW).forEach(draw);},120);});
return {head,set,draw};
})();
