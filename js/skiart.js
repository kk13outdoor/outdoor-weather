/* オリジナルのコース図（絵地図）。その場で描く。どこかの公式マップを写したものではありません。
   描くのは、データにある物だけです：
   地形＝地理院の標高、森＝地理院の航空写真、水面＝地理院の地図、コース・リフト・駐車場・施設・山＝OpenStreetMap。 */
window.NatureSkiArt=(()=>{'use strict';
const W=1600,PH=1000,EX=1.5,DC=['#1f9d55','#1668c4','#d0352f','#6d7884'],DN=['初級','中級','上級','難しさの記録なし'];
/* 施設の種類（番号は data/ski-spot.json と同じ） */
const FK={1:['P','駐車場','#1557b0'],2:['セ','センターハウス・ロッジ','#8a4b12'],3:['食','食事','#c2571a'],4:['WC','トイレ','#4a5a6a'],5:['レ','レンタル・用品','#6b3fa0'],6:['ス','スキースクール','#0f766e'],7:['宿','ホテル・宿','#9d1f5a'],8:['湯','温泉・お風呂','#b4233a'],9:['駅','ロープウェイなどの駅','#1c2430'],10:['バ','バス停','#2f6b2f'],11:['案','案内所','#475569']};
const clamp=(v,a,b)=>v<a?a:v>b?b:v,rnd=(a,b)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v);};
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t],rgb=c=>`rgb(${c[0]|0},${c[1]|0},${c[2]|0})`;

/* 地理院タイル：まとめて読み、どこでも値を引けるようにする */
const tx=(lon,z)=>(lon+180)/360*2**z,ty=(lat,z)=>(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z;
async function tiles(lons,lats,zmax,max,url,conv){
  let z=zmax;const box=()=>[Math.floor(tx(Math.min(...lons),z)),Math.floor(tx(Math.max(...lons),z)),Math.floor(ty(Math.max(...lats),z)),Math.floor(ty(Math.min(...lats),z))];
  let b=box();while(z>10&&(b[1]-b[0]+1)*(b[3]-b[2]+1)>max){z--;b=box();}
  const T=new Map(),jobs=[];
  for(let x=b[0];x<=b[1];x++)for(let y=b[2];y<=b[3];y++)jobs.push((async()=>{
    try{const r=await fetch(url(z,x,y),{signal:AbortSignal.timeout(30000)});if(!r.ok)return;
      const bm=await createImageBitmap(await r.blob()),cv=Object.assign(document.createElement('canvas'),{width:256,height:256}),c=cv.getContext('2d',{willReadFrequently:true});c.drawImage(bm,0,0);
      T.set(x+'/'+y,conv(c.getImageData(0,0,256,256).data));}catch(e){/* 海の上などはタイルがない */}
  })());
  await Promise.all(jobs);
  return {T,z,want:jobs.length};
}
async function dem(lons,lats){
  const {T,z}=await tiles(lons,lats,14,42,(z,x,y)=>`https://cyberjapandata.gsi.go.jp/xyz/dem_png/${z}/${x}/${y}.png`,
    q=>{const H=new Float32Array(65536);for(let i=0;i<65536;i++){const v=q[i*4]*65536+q[i*4+1]*256+q[i*4+2];H[i]=v===8388608?0:v<8388608?v*.01:(v-16777216)*.01;}return H;});
  if(!T.size)throw new Error('地形を読み込めませんでした');
  const px=(X,Y)=>{const t=T.get((X>>8)+'/'+(Y>>8));return t?t[(Y&255)*256+(X&255)]:0;};
  return (lon,lat)=>{const X=tx(lon,z)*256-.5,Y=ty(lat,z)*256-.5,i=Math.floor(X),j=Math.floor(Y),s=X-i,t=Y-j;return (px(i,j)*(1-s)+px(i+1,j)*s)*(1-t)+(px(i,j+1)*(1-s)+px(i+1,j+1)*s)*t;};
}
/* 航空写真の色から、森か水面かを見分ける */
async function photo(lons,lats){
  const {T,z,want}=await tiles(lons,lats,15,110,(z,x,y)=>`https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${z}/${x}/${y}.jpg`,q=>q.slice());
  if(T.size<want*.6)throw new Error('航空写真を読み込めませんでした');
  return (lon,lat)=>{const X=Math.floor(tx(lon,z)*256),Y=Math.floor(ty(lat,z)*256),t=T.get((X>>8)+'/'+(Y>>8));if(!t)return null;const i=((Y&255)*256+(X&255))*4;return [t[i],t[i+1],t[i+2]];};
}
const woodOf=p=>{if(!p)return 0;const [r,g,b]=p,L=.3*r+.59*g+.11*b;return g>=r-8?clamp((118-L)/34,0,1):clamp((92-L)/34,0,.6);};
/* 名前の書き方の違い（全角半角・空白・「コース」）をそろえて比べる */
const nz=s=>String(s).normalize('NFKC').replace(/(\d)ー(?=[A-Z])/g,'$1').replace(/[\s・･\-‐－―]|コース/g,'');
/* 水面（海・湖・池・広い川）は、国土地理院の標準地図で水色に塗られている所だけ */
async function water(lons,lats){
  const {T,z,want}=await tiles(lons,lats,15,110,(z,x,y)=>`https://cyberjapandata.gsi.go.jp/xyz/std/${z}/${x}/${y}.png`,q=>{const m=new Uint8Array(65536);for(let i=0;i<65536;i++)m[i]=Math.abs(q[i*4]-190)<4&&Math.abs(q[i*4+1]-210)<4&&q[i*4+2]>250?1:0;return m;});
  if(T.size<want*.6)throw new Error('地図を読み込めませんでした');
  return (lon,lat)=>{const X=Math.floor(tx(lon,z)*256),Y=Math.floor(ty(lat,z)*256),t=T.get((X>>8)+'/'+(Y>>8));return !!t&&t[(Y&255)*256+(X&255)]===1;};
}

/* o=スキー場、P=コース（{n,d,k,a,g}）、Lf=リフト（{n,t,g}）、br=ふもと→山の上の向き（度）、L=番号を付けるコース（{n,d,ps}）、S=駐車場・施設・山 */
async function draw(o,P,Lf,br,L,S,O){
  const pts=P.flatMap(p=>p.g).concat(Lf.flatMap(l=>l.g));if(!pts.length)throw new Error('コースの線のデータがないため、描けません');
  const park=(S?.p||[]).map(p=>[1,p[0],p[1],p[2]]),fac=park.concat(S?.f||[]);
  const ky=111320,kx=ky*Math.cos(o.lat*Math.PI/180),a=br*Math.PI/180,sa=Math.sin(a),ca=Math.cos(a);
  /* u=右向き、v=山の上向き（m） */
  const uv=p=>{const e=(p[0]-o.lon)*kx,n=(p[1]-o.lat)*ky;return [e*ca-n*sa,e*sa+n*ca];},ll=(u,v)=>[o.lon+(u*ca+v*sa)/kx,o.lat+(-u*sa+v*ca)/ky];
  const Q=pts.map(uv);
  /* 枠には駐車場と施設も入れる */
  const all=pts.concat(fac.map(f=>[f[1],f[2]])),AQ=all.map(uv),us=AQ.map(q=>q[0]),vs=AQ.map(q=>q[1]);
  const u0=Math.min(...us),u1=Math.max(...us),v0=Math.min(...vs),v1=Math.max(...vs),uc=(u0+u1)/2,span=Math.max(u1-u0,(v1-v0)*1.1,900);
  /* 描く範囲：手前は少し、奥は遠くの山まで */
  const gu0=uc-span*1.55,gu1=uc+span*1.55,gv0=v0-span*.55,gv1=v1+span*2.1,NU=320,NV=Math.round(clamp((gv1-gv0)/((gu1-gu0)/NU),190,350)),du=(gu1-gu0)/NU,dv=(gv1-gv0)/NV;
  const corners=[[gu0,gv0],[gu1,gv0],[gu0,gv1],[gu1,gv1]].map(c=>ll(...c)),clon=corners.map(c=>c[0]),clat=corners.map(c=>c[1]);
  const [hAt,pAt,wAt]=await Promise.all([dem(clon,clat),photo(clon,clat),water(clon,clat)]);
  const H=new Float32Array((NU+1)*(NV+1)),id=(i,j)=>j*(NU+1)+i;
  for(let j=0;j<=NV;j++)for(let i=0;i<=NU;i++)H[id(i,j)]=hAt(...ll(gu0+i*du,gv0+j*dv));
  const height=(u,v)=>{const x=clamp((u-gu0)/du,0,NU-1e-3),y=clamp((v-gv0)/dv,0,NV-1e-3),i=x|0,j=y|0,s=x-i,t=y-j;return (H[id(i,j)]*(1-s)+H[id(i+1,j)]*s)*(1-t)+(H[id(i,j+1)]*(1-s)+H[id(i+1,j+1)]*s)*t;};
  /* 透視図：ふもとの手前の空から見下ろす。高さは EX 倍 */
  const hs=all.map(p=>hAt(p[0],p[1])),hb=Math.min(...hs),ht=Math.max(...hs);
  const dist=span*1.75,eyeV=v0-dist,eyeH=(ht-hb)*EX+span*.82,tv=(v0+v1)/2,th=(ht-hb)*EX*.45,pit=Math.atan2(eyeH-th,tv-eyeV),cp=Math.cos(pit),spn=Math.sin(pit);
  const raw=(u,v,h)=>{const dy=v-eyeV,dz=(h-hb)*EX-eyeH,zc=dy*cp-dz*spn,yc=dy*spn+dz*cp;return [(u-uc)/zc,yc/zc,zc];};
  const R=AQ.map((q,k)=>raw(q[0],q[1],hs[k])),xs=R.map(r=>r[0]),ys=R.map(r=>r[1]);
  const fw=Math.max(...xs)-Math.min(...xs),fh=Math.max(...ys)-Math.min(...ys),f=Math.min(W*.86/fw,PH*.66/fh);
  const cx=W/2-(Math.max(...xs)+Math.min(...xs))/2*f,cy=PH*.58+(Math.max(...ys)+Math.min(...ys))/2*f;
  const pr=(u,v,h)=>{const r=raw(u,v,h);return [cx+r[0]*f,cy-r[1]*f,r[2]];};

  /* コースの線の近く（雪の帯）。面で登録されたゲレンデは中を塗る */
  const near=new Float32Array((NU+1)*(NV+1)).fill(1e9),wid=clamp(span*.008,14,24);
  const stamp=(A,B,r)=>{const dx=B[0]-A[0],dy=B[1]-A[1],q=dx*dx+dy*dy||1;for(let j=Math.max(0,Math.floor((Math.min(A[1],B[1])-r-gv0)/dv));j<=Math.min(NV,Math.ceil((Math.max(A[1],B[1])+r-gv0)/dv));j++)for(let i=Math.max(0,Math.floor((Math.min(A[0],B[0])-r-gu0)/du));i<=Math.min(NU,Math.ceil((Math.max(A[0],B[0])+r-gu0)/du));i++){const x=gu0+i*du,y=gv0+j*dv,t=clamp(((x-A[0])*dx+(y-A[1])*dy)/q,0,1),d=Math.hypot(x-A[0]-t*dx,y-A[1]-t*dy);if(d<near[id(i,j)])near[id(i,j)]=d;}};
  for(const p of P){const g=p.g.map(uv);for(let n=1;n<g.length;n++)stamp(g[n-1],g[n],wid*3);
    if(p.a){const xx=g.map(q=>q[0]),yy=g.map(q=>q[1]);for(let j=Math.max(0,Math.floor((Math.min(...yy)-gv0)/dv));j<=Math.min(NV,Math.ceil((Math.max(...yy)-gv0)/dv));j++)for(let i=Math.max(0,Math.floor((Math.min(...xx)-gu0)/du));i<=Math.min(NU,Math.ceil((Math.max(...xx)-gu0)/du));i++){const x=gu0+i*du,y=gv0+j*dv;let on=false;for(let m=0,n=g.length-1;m<g.length;n=m++){const A=g[m],B=g[n];if((A[1]>y)!==(B[1]>y)&&x<(B[0]-A[0])*(y-A[1])/(B[1]-A[1])+A[0])on=!on;}if(on)near[id(i,j)]=0;}}}

  const lifts=[...new Set(Lf.filter(l=>l.n).map(l=>l.n))];
  const list=O?O.list.map(([code,n,lv,alias],i)=>{const keys=[n,...(alias||[])].map(nz),hit=L.filter(c=>keys.includes(nz(c.n))),ps=hit.flatMap(c=>c.ps);return {i:code||String(i+1),n,d:lv??hit[0]?.d??3,ps};}):L.map((c,i)=>({i:String(i+1),n:c.n,d:c.d,ps:c.ps}));
  const PD=P.map(p=>p.d);for(const e of list)if(O)for(const k of e.ps)PD[k]=e.d;
  const badge=(t,x,y,col,size,hollow)=>{c.font=`700 ${size}px sans-serif`;const w=Math.max(size*1.75,c.measureText(t).width+size*.7),h=size*1.75;c.beginPath();c.roundRect(x-w/2,y-h/2,w,h,h/2);c.fillStyle=hollow?'#fff':col;c.fill();c.strokeStyle=hollow?col:'#fff';c.lineWidth=2.2;c.stroke();c.fillStyle=hollow?col:'#fff';c.textAlign='center';c.fillText(t,x,y+1);return w;};
  const cv=document.createElement('canvas'),c=cv.getContext('2d');
  /* 下の一覧の文章は、先に折り返して高さを決める */
  const wrap=(head,words)=>{c.font='16px sans-serif';const out=[];let line=head,n=0;for(const w of words){if(n&&c.measureText(line+w).width>W-90){out.push(line);line='　　';n=0;}line+=w+'　';n++;}out.push(line);return out;};
  const info=[],pn=[...new Set(park.map(p=>p[3]).filter(Boolean))];
  info.push(...wrap('駐車場：',park.length?[`図の「P」（地図データで${park.length}か所）`,...pn]:['地図データに登録がありません（公式サイトで確認してください）']));
  for(const k of Object.keys(FK).map(Number)){if(k===1)continue;const g=(S?.f||[]).filter(x=>x[0]===k);if(!g.length)continue;const names=[...new Set(g.map(x=>x[3]).filter(Boolean))];info.push(...wrap(`「${FK[k][0]}」${FK[k][1]}：`,names.length?names:[`${g.length}か所（名前の登録なし）`]));}
  if(!(S?.f||[]).length)info.push('施設：地図データに登録がありません（公式サイトで確認してください）');
  if(lifts.length)info.push(...wrap('リフト：',lifts));
  const cols=4,rows=Math.ceil(list.length/cols),nameNote=O?`コース名は公式サイトの表記です（2026-12-30確認）。${O.code?'記号・番号も公式のものです。':'番号はこの図だけのものです。'}${list.some(e=>!e.ps.length)?'白抜きは、図の線との対応を確認できないコースです。':''}${O.note?O.note+'。':''}`:'コース名は地図データの名前です（公式の表記とは照合していません）。番号はこの図だけのものです。';
  info.unshift(...wrap('',nameNote.split(/(?<=。)/).filter(Boolean)));
  const K=2,HT=PH+66+rows*30+info.length*26+80;cv.width=W*K;cv.height=HT*K;c.setTransform(K,0,0,K,0,0);
  /* 空 */
  const sky=c.createLinearGradient(0,0,0,PH*.5);sky.addColorStop(0,'#3a86d2');sky.addColorStop(.6,'#97c9ee');sky.addColorStop(1,'#eef5fc');c.fillStyle=sky;c.fillRect(0,0,W,PH);

  /* 全部のマスを、4点ずつ航空写真で調べる */
  const SM=new Array(NU*NV),wet=new Uint8Array(NU*NV);
  for(let j=0;j<NV;j++)for(let i=0;i<NU;i++){
    const sm=[[.25,.25],[.75,.3],[.3,.75],[.72,.72]].map(([s,t],k)=>{const js=s+(rnd(i*5+k,j*3)-.5)*.3,jt=t+(rnd(i*3,j*7+k)-.5)*.3,q=ll(gu0+(i+js)*du,gv0+(j+jt)*dv),p=pAt(...q);return {s:js,t:jt,w:woodOf(p),l:p?.3*p[0]+.59*p[1]+.11*p[2]:255,water:wAt(...q)};});
    SM[j*NU+i]=sm;wet[j*NU+i]=sm.filter(x=>x.water).length>=2?1:0;
  }

  c.save();c.beginPath();c.rect(0,0,W,PH);c.clip();
  /* 地面：奥の列から順に重ねる */
  const HAZE=[196,216,238],tree=clamp(span/1500,.8,1.4),light=[-.62,-.25,.74];
  const zNear=raw(uc,v0,hb)[2],zFar=raw(uc,gv1,hb)[2];
  for(let j=NV-1;j>=0;j--){
    const trees=[];
    for(let i=0;i<NU;i++){
      const h00=H[id(i,j)],h10=H[id(i+1,j)],h11=H[id(i+1,j+1)],h01=H[id(i,j+1)],h=(h00+h10+h11+h01)/4;
      const A=pr(gu0+i*du,gv0+j*dv,h00),B=pr(gu0+(i+1)*du,gv0+j*dv,h10),C=pr(gu0+(i+1)*du,gv0+(j+1)*dv,h11),D=pr(gu0+i*du,gv0+(j+1)*dv,h01);
      if(A[2]<=0||Math.max(A[0],B[0],C[0],D[0])<0||Math.min(A[0],B[0],C[0],D[0])>W||Math.min(A[1],B[1],C[1],D[1])>PH)continue;
      const gx=(h10+h11-h00-h01)/(2*du),gy=(h01+h11-h00-h10)/(2*dv),n=Math.hypot(gx,gy,1),lit=clamp((-gx*light[0]-gy*light[1]+light[2])/n,0,1),slope=Math.hypot(gx,gy);
      const nd=Math.min(near[id(i,j)],near[id(i+1,j+1)]),piste=nd<wid,far=clamp((A[2]-zNear)/(zFar-zNear),0,1);
      const sm=SM[j*NU+i],water=wet[j*NU+i]>0,wood=water||piste?0:sm.reduce((s,x)=>s+x.w,0)/4;
      let col=mix([104,143,196],[255,255,255],clamp((lit-.34)/.48,0,1));
      if(slope>.9)col=mix(col,[118,132,156],clamp((slope-.9)*.6,0,.4));
      col=mix(col,[118,146,156],wood*.34);
      if(piste)col=mix(col,[255,255,255],.7);
      else if(nd<wid*1.8&&wood>.3)col=mix(col,[52,88,104],.3);
      if(water)col=[92,146,194];
      col=mix(col,HAZE,far*far*.75);
      c.fillStyle=c.strokeStyle=rgb(col);c.lineWidth=.9;c.beginPath();c.moveTo(A[0],A[1]);c.lineTo(B[0],B[1]);c.lineTo(C[0],C[1]);c.lineTo(D[0],D[1]);c.closePath();c.fill();c.stroke();
      if(water||piste||far>.75)continue;
      /* 木は、航空写真で森に見える点にだけ立てる */
      sm.forEach((x,k)=>{if(x.w<.45||nd<wid*1.3||(far>.3&&k>1)||(far>.5&&k>0))return;
        const x0=A[0]+(B[0]-A[0])*x.s,y0=A[1]+(B[1]-A[1])*x.s,x1=D[0]+(C[0]-D[0])*x.s,y1=D[1]+(C[1]-D[1])*x.s,X=x0+(x1-x0)*x.t,Y=y0+(y1-y0)*x.t,sz=clamp(f/A[2]*17*tree,2,11)*(.75+rnd(i+k,j)*.55),dark=x.l<76;
        trees.push([X,Y,dark?sz:sz*.8,mix(dark?(rnd(i*7+k,j*13)>.5?[34,78,74]:[52,98,92]):(rnd(i*7+k,j*13)>.5?[128,146,158]:[152,166,176]),HAZE,far*.85),dark,mix([228,240,250],HAZE,far*.6)]);});
    }
    trees.sort((a,b)=>a[1]-b[1]);
    for(const [x,y,s,col,dark,snow] of trees){
      if(dark){c.fillStyle=rgb(col);c.beginPath();c.moveTo(x,y-s);c.lineTo(x+s*.38,y+s*.14);c.lineTo(x-s*.38,y+s*.14);c.closePath();c.fill();
        if(s>4.5){c.fillStyle=rgb(snow);c.beginPath();c.moveTo(x,y-s);c.lineTo(x,y-s*.25);c.lineTo(x-s*.22,y-s*.3);c.closePath();c.fill();}}
      else{c.strokeStyle=rgb(col);c.lineWidth=Math.max(.8,s*.14);c.beginPath();c.moveTo(x,y);c.lineTo(x,y-s*.9);c.moveTo(x-s*.3,y-s*.75);c.lineTo(x,y-s*.35);c.lineTo(x+s*.3,y-s*.75);c.stroke();}
    }
  }

  /* 線の上の点が、手前の地形に隠れないか */
  const seen=(u,v,h)=>{const top=(h-hb)*EX+6;for(let t=.04;t<.97;t+=.02){const y=v+(eyeV-v)*t,z=top+(eyeH-top)*t;if(y<gv0)break;if((height(u+(uc-u)*t,y)-hb)*EX>z+14)return false;}return true;};
  const dense=(g,step)=>{const out=[];for(let n=1;n<g.length;n++){const A=uv(g[n-1]),B=uv(g[n]),m=Math.max(1,Math.ceil(Math.hypot(B[0]-A[0],B[1]-A[1])/step));for(let k=n>1?1:0;k<=m;k++){const u=A[0]+(B[0]-A[0])*k/m,v=A[1]+(B[1]-A[1])*k/m,h=height(u,v),s=pr(u,v,h);out.push([s[0],s[1],seen(u,v,h),h]);}}return out;};
  const stroke=(q,color,w,dash,only)=>{c.strokeStyle=color;c.lineWidth=w;c.setLineDash(dash||[]);c.beginPath();let on=false;for(const p of q){if(p[2]===only){on?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]);on=true;}else on=false;}c.stroke();c.setLineDash([]);};
  c.lineCap=c.lineJoin='round';
  const runs=P.filter(p=>!p.a).map(p=>({p,q:dense(p.g,25)}));
  /* 雪の帯（線の上だけ。幅は見やすさのためで、実際の幅ではありません） */
  const bandW=y=>clamp(f/raw(uc,v0+(v1-v0)*.5,hb)[2]*wid*1.7*(.75+y/PH*.5),7,24);
  for(const [color,extra] of [['rgba(120,156,200,.55)',3],['#fbfdff',0]])for(const r of runs){const q=r.q;for(let n=1;n<q.length;n++){if(!q[n][2])continue;c.strokeStyle=color;c.lineWidth=bandW(q[n][1])+extra;c.beginPath();c.moveTo(q[n-1][0],q[n-1][1]);c.lineTo(q[n][0],q[n][1]);c.stroke();}}
  for(const p of P.filter(p=>p.a)){const q=dense(p.g,40);c.fillStyle='rgba(251,253,255,.9)';c.beginPath();q.forEach((z,n)=>n?c.lineTo(z[0],z[1]):c.moveTo(z[0],z[1]));c.closePath();c.fill();}
  for(const r of runs){const w=r.p.k===1?2:4,col=DC[PD[r.p.i]];stroke(r.q,'rgba(255,255,255,.6)',w,[5,7],false);stroke(r.q,col,w*.6,[5,7],false);stroke(r.q,'#fff',w+3.4,null,true);stroke(r.q,col,w,null,true);}
  const liftQ=Lf.map(l=>({l,q:dense(l.g,40)}));
  for(const {l,q} of liftQ){const A=q[0],B=q.at(-1);c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=4.4;c.beginPath();c.moveTo(A[0],A[1]);c.lineTo(B[0],B[1]);c.stroke();c.strokeStyle='#1c2430';c.lineWidth=l.t&&/ゴンドラ|ロープ/.test(l.t)?3:1.8;c.stroke();
    for(const e of [A,B]){c.fillStyle='#1c2430';c.fillRect(e[0]-4,e[1]-4,8,8);c.fillStyle='#fff';c.fillRect(e[0]-1.6,e[1]-1.6,3.2,3.2);}}

  /* 印と名札は、重ならない所に置く */
  const boxes=[],free=(x,y,w,h)=>!boxes.some(b=>x<b[0]+b[2]&&x+w>b[0]&&y<b[1]+b[3]&&y+h>b[1])&&x>4&&y>4&&x+w<W-4&&y+h<PH-4,put=(x,y,w,h)=>boxes.push([x,y,w,h]);
  c.textAlign='center';c.textBaseline='middle';
  /* 左上の表題と、右上の「周りの山」の場所を先に取っておく */
  c.font='700 46px sans-serif';const tw=Math.max(c.measureText(o.n).width,540)+40;put(26,24,tw,108);
  const cen=[(Math.min(...Q.map(q=>q[0]))+Math.max(...Q.map(q=>q[0])))/2,(Math.min(...Q.map(q=>q[1]))+Math.max(...Q.map(q=>q[1])))/2];
  const peaks=(S?.m||[]).map(m=>{const q=uv([m[2],m[3]]),du2=q[0]-cen[0],dv2=q[1]-cen[1];return {n:m[0],e:m[1],u:q[0],v:q[1],d:Math.hypot(du2,dv2)/1000,a:Math.atan2(dv2,du2)};});
  const listed=peaks.slice(0,7).sort((a,b)=>a.d-b.d),BW=390,BH=listed.length?52+listed.length*27:0;
  if(listed.length)put(W-BW-26,24,BW,BH);
  /* 駐車場・施設の印（駐車場を先に置く） */
  const mark=(k,x,y)=>{const [t,,col]=FK[k],w=t.length>1?30:24;for(const [dx,dy] of [[0,0],[26,0],[-26,0],[0,26],[0,-26],[26,26],[-26,26],[26,-26],[-26,-26],[52,0],[-52,0],[0,52]]){if(!free(x+dx-w/2,y+dy-12,w,24))continue;put(x+dx-w/2,y+dy-12,w,24);
    if(dx||dy){c.strokeStyle='rgba(28,36,48,.7)';c.lineWidth=1.2;c.beginPath();c.moveTo(x,y);c.lineTo(x+dx,y+dy);c.stroke();}
    c.fillStyle=col;c.fillRect(x+dx-w/2,y+dy-12,w,24);c.strokeStyle='#fff';c.lineWidth=2;c.strokeRect(x+dx-w/2,y+dy-12,w,24);c.fillStyle='#fff';c.font=`700 ${t.length>1?13:16}px sans-serif`;c.fillText(t,x+dx,y+dy+1);return;}};
  for(const x of fac){const p=pr(...uv([x[1],x[2]]),hAt(x[1],x[2]));mark(x[0],p[0],p[1]);}
  /* コースの番号・記号 */
  list.forEach(e=>{if(!e.ps.length)return;const q=runs.filter(x=>e.ps.includes(x.p.i)).sort((a,b)=>b.q.length-a.q.length)[0]?.q||dense(P[e.ps[0]].g,25);c.font='700 15px sans-serif';const w=Math.max(28,c.measureText(e.i).width+12);
    for(const t of [.5,.38,.62,.27,.73,.16,.84,.06,.94]){const p=q[Math.round((q.length-1)*t)];if(!p||!free(p[0]-w/2,p[1]-14,w,28))continue;put(p[0]-w/2,p[1]-14,w,28);badge(e.i,p[0],p[1],DC[e.d],15);break;}});
  const tag=(text,x,y,font,bg,fg,tries)=>{c.font=font;const w=c.measureText(text).width+14,h=parseInt(font.match(/(\d+)px/)[1],10)+10;for(const [dx,dy] of tries){const X=x+dx-w/2,Y=y+dy-h/2;if(!free(X,Y,w,h))continue;put(X,Y,w,h);c.fillStyle=bg;c.fillRect(X,Y,w,h);c.fillStyle=fg;c.fillText(text,X+w/2,Y+h/2+1);return true;}return false;};
  /* 線の一番高い所と低い所。高さの数字は、掲載しているスキー場のデータ */
  const ends=liftQ.flatMap(x=>[x.q[0],x.q.at(-1)]).concat(runs.flatMap(r=>[r.q[0],r.q.at(-1)])).sort((a,b)=>b[3]-a[3]);
  if(ends.length&&o.el){tag(`最高地点 ${o.el[1].toLocaleString('ja-JP')}m`,ends[0][0],ends[0][1],'700 21px sans-serif','rgba(15,61,115,.9)','#fff',[[0,-32],[100,-18],[-100,-18],[0,-62]]);
    tag(`ふもと ${o.el[0].toLocaleString('ja-JP')}m`,ends.at(-1)[0],ends.at(-1)[1],'700 20px sans-serif','rgba(15,61,115,.9)','#fff',[[0,34],[110,18],[-110,18],[0,62],[130,48],[-130,48]]);}
  const done=new Set();for(const {l,q} of liftQ){if(!l.n||done.has(l.n))continue;const p=q[Math.round(q.length*.72)]||q.at(-1);if(tag(l.n,p[0],p[1],'13px sans-serif','rgba(255,255,255,.9)','#1c2430',[[0,0],[46,-14],[-46,-14],[0,24]]))done.add(l.n);}
  /* 図に写っている山の名前（手前の地形に隠れる山は書かない） */
  for(const m of peaks){if(m.u<gu0||m.u>gu1||m.v<gv0||m.v>gv1)continue;const h=height(m.u,m.v),p=pr(m.u,m.v,h);if(p[0]<0||p[0]>W||p[1]<0||p[1]>PH||!seen(m.u,m.v,h+25))continue;
    if(tag(`▲${m.n} ${m.e.toLocaleString('ja-JP')}m`,p[0],p[1]-18,'700 15px sans-serif','rgba(255,255,255,.86)','#0f2740',[[0,0],[0,-24]])){c.fillStyle='#0f2740';c.fillRect(p[0]-1,p[1]-6,2,6);}}
  /* 周りの山（向きと距離） */
  if(listed.length){const X=W-BW-26;c.fillStyle='rgba(255,255,255,.93)';c.fillRect(X,24,BW,BH);c.textAlign='left';c.fillStyle='#0f2740';c.font='700 18px sans-serif';c.fillText('周りの山（矢印はこの図から見た向き）',X+14,45);
    listed.forEach((m,i)=>{const y=76+i*27;c.save();c.translate(X+24,y);c.rotate(-m.a);c.strokeStyle='#1557b0';c.lineWidth=3;c.beginPath();c.moveTo(-9,0);c.lineTo(8,0);c.moveTo(2,-6);c.lineTo(9,0);c.lineTo(2,6);c.stroke();c.restore();
      c.fillStyle='#0f2740';c.font='16px sans-serif';c.textAlign='left';c.fillText(m.n,X+44,y+1,188);c.textAlign='right';c.fillText(`${m.e.toLocaleString('ja-JP')}m`,X+BW-90,y+1);c.fillText(`約${m.d<10?m.d.toFixed(1):Math.round(m.d)}km`,X+BW-12,y+1);});}
  /* 表題 */
  c.textAlign='left';c.fillStyle='rgba(255,255,255,.93)';c.fillRect(26,24,tw,108);c.fillStyle='#0f2740';c.font='700 46px sans-serif';c.fillText(o.n,46,62);c.font='17px sans-serif';c.fillText('Nature SKI RESORT のオリジナル図（公式マップではありません）',46,100);c.fillText('雪は冬の見た目を表した絵です。今の積雪や営業ではありません。',46,121);
  c.restore();

  /* 下の一覧 */
  c.fillStyle='#fff';c.fillRect(0,PH,W,HT-PH);c.textAlign='left';c.textBaseline='middle';
  let y=PH+28,x=40;c.font='700 18px sans-serif';
  DN.forEach((n,i)=>{if(!PD.includes(i)&&!list.some(e=>e.d===i))return;c.strokeStyle=DC[i];c.lineWidth=7;c.beginPath();c.moveTo(x,y);c.lineTo(x+34,y);c.stroke();c.fillStyle='#0f2740';c.fillText(n,x+44,y);x+=c.measureText(n).width+84;});
  c.strokeStyle='#1c2430';c.lineWidth=2.5;c.beginPath();c.moveTo(x,y);c.lineTo(x+34,y);c.stroke();c.fillStyle='#0f2740';c.fillText('リフト・ゴンドラ',x+44,y);x+=c.measureText('リフト・ゴンドラ').width+84;
  y+=38;
  list.forEach((e,k)=>{const X=40+(k/rows|0)*((W-60)/cols),Y=y+(k%rows)*30,w=O?.code?44:22;badge(e.i,X+w/2,Y,DC[e.d],13,!e.ps.length);c.textAlign='left';c.fillStyle='#0f2740';c.font='17px sans-serif';c.fillText(e.n,X+w+8,Y+1,(W-60)/cols-w-22);});
  y+=rows*30+10;c.font='16px sans-serif';c.fillStyle='#0f2740';
  for(const t of info){c.fillText(t,40,y,W-70);y+=26;}
  c.fillStyle='#4a617a';c.font='15px sans-serif';
  c.fillText(`地形：地理院タイル（標高）、森：地理院タイル（写真）、水面：地理院タイル（標準地図）を加工して作成。コース・リフト・駐車場・施設・山：© OpenStreetMap contributors。高さは${EX}倍、雪の帯の幅は見やすさのためです。`,40,HT-48,W-70);
  c.fillText('データに登録されていない物は描いていません。抜けや古い情報、実際との違いがあります。現地と公式サイトで確かめてください。',40,HT-22,W-70);
  return cv;
}
return {draw};
})();
