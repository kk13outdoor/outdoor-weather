/* 雪山の絵地図（スマホ用の縦長と、パソコン用の横長）。その場で描く。どこかの公式マップを写したものではありません。
   描くのは、データにある物だけです：
   地形と遠くの山＝地理院の標高、水面＝地理院の地図、森＝地理院の航空写真の色から推定、
   コース・リフト・道路・建物・施設・山の名前＝OpenStreetMap（道路と建物は data/ski-land/ に用意。作り方は tools/ski/land.mjs）。 */
window.NatureSkiArt=(()=>{'use strict';
/* W=図の幅、RS=地面を描く細かさ、K=書き出す倍率、top=上の空の高さ [小さいスキー場, 大きいスキー場]、sky=一番高い山の位置、low=横に広げてよい割合 */
const LAYOUT={p:{W:1200,RS:1.8,K:2,top:[470,390],sky:[180,190],low:.8,half:40},l:{W:2000,RS:1.4,K:1.8,top:[390,310],sky:[150,150],low:.58,half:50}};
const D2=Math.PI/180,clamp=(v,a,b)=>v<a?a:v>b?b:v,mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t],ease=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const DC=['#12944c','#1262c9','#d62f2a','#46566b'],DI=['#0a6b33','#0a478f','#a51b17','#26364a'],DN=['初級','中級','上級','難しさの記録なし'],INK='#0f2540',DARK='#111a2b';
const dec=s=>{const r=[];let i=0,y=0,x=0;const f=()=>{let b,sh=0,v=0;do{b=s.charCodeAt(i++)-63;v|=(b&31)<<sh;sh+=5;}while(b>=32);return v&1?~(v>>1):v>>1;};while(i<s.length){y+=f();x+=f();r.push([x/1e5,y/1e5]);}return r;};
const nz=s=>String(s).normalize('NFKC').replace(/(\d)ー(?=[A-Z])/g,'$1').replace(/[\s・･\-‐－―]|コース/g,'');
const tx=(lon,z)=>(lon+180)/360*2**z,ty=(lat,z)=>(1-Math.asinh(Math.tan(lat*D2))/Math.PI)/2*2**z;
const TC=new Map(),mkc=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
async function tiles(lons,lats,zmax,max,key,url,conv){let z=zmax;const box=()=>[Math.floor(tx(Math.min(...lons),z)),Math.floor(tx(Math.max(...lons),z)),Math.floor(ty(Math.max(...lats),z)),Math.floor(ty(Math.min(...lats),z))];let b=box();while(z>8&&(b[1]-b[0]+1)*(b[3]-b[2]+1)>max){z--;b=box();}
 const T=new Map(),jobs=[];for(let x=b[0];x<=b[1];x++)for(let y=b[2];y<=b[3];y++)jobs.push((async()=>{const k=key+z+'/'+x+'/'+y;if(!TC.has(k))TC.set(k,(async()=>{try{const r=await fetch(url(z,x,y),{signal:AbortSignal.timeout(30000)});if(!r.ok)return null;const bm=await createImageBitmap(await r.blob()),c=mkc(256,256).getContext('2d',{willReadFrequently:true});c.drawImage(bm,0,0);return conv(c.getImageData(0,0,256,256).data);}catch(e){TC.delete(k);return null;}})());const v=await TC.get(k);if(v)T.set(x+'/'+y,v);})());await Promise.all(jobs);if(T.size<jobs.length*(key==='w'?.6:key==='p'?.25:.01))throw new Error(key==='d'?'地形を読み込めませんでした':key==='w'?'地図を読み込めませんでした':'航空写真を読み込めませんでした');return {T,z};}
const G0='https://cyberjapandata.gsi.go.jp/xyz/';
const bil=(T,z,none)=>{const px=(X,Y)=>{const t=T.get((X>>8)+'/'+(Y>>8));return t?t[(Y&255)*256+(X&255)]:none;};return (lon,lat)=>{const X=tx(lon,z)*256-.5,Y=ty(lat,z)*256-.5,i=Math.floor(X),j=Math.floor(Y),s=X-i,t=Y-j;return (px(i,j)*(1-s)+px(i+1,j)*s)*(1-t)+(px(i,j+1)*(1-s)+px(i+1,j+1)*s)*t;};};
async function dem(a,b,zm=14,max=42){const {T,z}=await tiles(a,b,zm,max,'d',(z,x,y)=>`${G0}dem_png/${z}/${x}/${y}.png`,q=>{const H=new Float32Array(65536);for(let i=0;i<65536;i++){const v=q[i*4]*65536+q[i*4+1]*256+q[i*4+2];H[i]=v===8388608?0:v<8388608?v*.01:(v-16777216)*.01;}return H;});return bil(T,z,0);}
async function water(a,b){const {T,z}=await tiles(a,b,16,110,'w',(z,x,y)=>`${G0}std/${z}/${x}/${y}.png`,q=>{const m=new Float32Array(65536);for(let i=0;i<65536;i++)m[i]=Math.abs(q[i*4]-190)<4&&Math.abs(q[i*4+1]-210)<4&&q[i*4+2]>250?1:0;return m;});return bil(T,z,0);}
/* 森：航空写真の暗い緑と、木のざらつき（明るさのばらつき）がある緑。草地・空き地・雪面は入らない */
function trees(q){const L=new Float32Array(65536),m=new Float32Array(65536),I=new Float64Array(66049),J=new Float64Array(66049);
 for(let y=0;y<256;y++){let a=0,b=0;for(let x=0;x<256;x++){const i=y*256+x,v=L[i]=.3*q[i*4]+.59*q[i*4+1]+.11*q[i*4+2];a+=v;b+=v*v;I[(y+1)*257+x+1]=I[y*257+x+1]+a;J[(y+1)*257+x+1]=J[y*257+x+1]+b;}}
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){const i=y*256+x,r=q[i*4],g=q[i*4+1],b=q[i*4+2],x0=Math.max(0,x-3),x1=Math.min(256,x+4),y0=Math.max(0,y-3),y1=Math.min(256,y+4),n=(x1-x0)*(y1-y0),S=T=>T[y1*257+x1]-T[y0*257+x1]-T[y1*257+x0]+T[y0*257+x0],mu=S(I)/n,sd=Math.sqrt(Math.max(0,S(J)/n-mu*mu));
  m[i]=Math.max(g>=r-8?clamp((114-L[i])/32,0,1):clamp((92-L[i])/34,0,.6),(g-r>6||b<g-3&&r-g<30)&&mu<165?clamp((sd-6.5)/5.5,0,1):0);}
 return m;}
async function wood(a,b){const {T,z}=await tiles(a,b,16,110,'p',(z,x,y)=>`${G0}seamlessphoto/${z}/${x}/${y}.jpg`,trees);return bil(T,z,0);}
function blur(A,nx,ny,r){const T=new Float32Array(A.length);for(const [src,dst,n,m,step,line] of [[A,T,nx,ny,1,nx],[T,A,ny,nx,nx,1]])for(let j=0;j<m;j++){const o=j*line;let sum=0;for(let i=-r;i<=r;i++)sum+=src[o+clamp(i,0,n-1)*step];for(let i=0;i<n;i++){dst[o+i*step]=sum/(2*r+1);sum+=src[o+Math.min(n-1,i+r+1)*step]-src[o+Math.max(0,i-r)*step];}}return A;}
const hsh=(i,j)=>{let h=Math.imul(i,374761393)+Math.imul(j,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296;};
const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),s=ease(0,1,x-i),t=ease(0,1,y-j);return (hsh(i,j)*(1-s)+hsh(i+1,j)*s)*(1-t)+(hsh(i,j+1)*(1-s)+hsh(i+1,j+1)*s)*t;};
const FK={1:['P','駐車場','#1557b0'],2:['セ','センターハウス','#8a4b12'],3:['食','食事','#b4500f'],4:['WC','トイレ','#4a5a6a'],5:['レ','レンタル','#6b3fa0'],6:['ス','スクール','#0f766e'],7:['宿','宿','#9d1f5a'],8:['湯','温泉','#b4233a'],10:['バ','バス停','#2f6b2f'],11:['案','案内所','#475569']};
/* o=スキー場、P=コース（{n,d,k,a,g,len}）、Lf=リフト（{n,t,g,len}）、br=ふもと→山の上の向き（度）、L=名前を付けるコース（{n,d,ps}）、S=駐車場・施設・山、O=公式のコース名、mode=p/l、E=道路・建物 */
async function draw(o,P,Lf,brDeg,L,S,O,mode,E){
 const land=mode==='l',V=LAYOUT[land?'l':'p'],{W,RS,K,half}=V;S=S||{p:[],f:[],m:[]};E=E||{r:[],b:[],z:[],l:[]};
 /* どのコースからも1km以上離れたリフトは、このゲレンデの物か分からないので描かない */
 const gap=(p,q)=>Math.hypot((p[0]-q[0])*Math.cos(o.lat*D2),p[1]-q[1])*111320,cp=P.flatMap(p=>p.g);if(cp.length)Lf=Lf.filter(l=>l.g.some(p=>cp.some(q=>gap(p,q)<1000)));
 if(!cp.length&&!Lf.length)throw new Error('コースの線のデータがないため、描けません');
 const small=P.length<=4&&Lf.length<=3,sm=small?0:1;
 const mean=a=>[a.reduce((s,p)=>s+p[0],0)/a.length,a.reduce((s,p)=>s+p[1],0)/a.length],br=brDeg*D2;
 const ky=111320,kx=ky*Math.cos(o.lat*D2),sa=Math.sin(br),ca=Math.cos(br),sT=Math.sin(38*D2),cT=Math.cos(38*D2),EX=1.5;
 const uv=p=>{const e=(p[0]-o.lon)*kx,n=(p[1]-o.lat)*ky;return [e*ca-n*sa,e*sa+n*ca];},ll=(u,v)=>[o.lon+(u*ca+v*sa)/kx,o.lat+(-u*sa+v*ca)/ky];
 const fine=(g,step)=>{const out=[];for(let n=1;n<g.length;n++){const a=uv(g[n-1]),b=uv(g[n]),k1=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step));for(let k=n>1?1:0;k<=k1;k++)out.push([a[0]+(b[0]-a[0])*k/k1,a[1]+(b[1]-a[1])*k/k1]);}return out;};
 const dist=(p,q)=>Math.hypot((p[0]-q[0])*kx,(p[1]-q[1])*ky),line=P.flatMap(p=>p.g).concat(Lf.flatMap(l=>l.g));
 const fac=S.p.map(p=>[1,...p]).concat(S.f.map(f=>[...f])).filter(f=>FK[f[0]]&&line.some(q=>dist([f[1],f[2]],q)<450));
 for(const [k,x,y,n] of E.l){if(k!==7&&k!==8||fac.some(f=>f[3]===n&&f[0]!==1)||!line.some(q=>dist([x,y],q)<450))continue;for(const f of fac)if(f[0]===1&&f[3]===n)f[3]='';fac.unshift([k,x,y,n]);}
 const Q=P.concat(Lf).flatMap(l=>fine(l.g,40)).concat(fac.map(f=>uv([f[1],f[2]])));
 const us=Q.map(q=>q[0]),vs=Q.map(q=>q[1]),u0=Math.min(...us),u1=Math.max(...us),v0=Math.min(...vs),v1=Math.max(...vs),uc=(u0+u1)/2;
 const bx=Q.map(q=>ll(...q)),h0=await dem(bx.map(p=>p[0]),bx.map(p=>p[1])),hs=Q.map(q=>h0(...ll(...q))),hb=Math.min(...hs),ht=Math.max(...hs);
 const qOf=(v,h)=>(v-v0)*sT+(h-hb)*EX*cT,qs=Q.map((q,k)=>qOf(q[1],hs[k])),qmax=Math.max(...qs),qmin=Math.min(...qs);
 const TOP=V.top[sm],BOT=190,du=Math.max(u1-u0,small?520:0),dq=Math.max(qmax-qmin,small?230:0);
 const sx0=W*(land?.86:.8)/du,H=land?1250:Math.round(clamp(dq*sx0*1.25+TOP+BOT,1650,2100)),avail=H-TOP-BOT;
 let sx=sx0,sy=Math.min(avail/dq,sx*1.6);if(sy<sx*V.low)sx=sy/V.low;
 const off=(avail-(qmax-qmin)*sy)/2,X=u=>W/2+(u-uc)*sx,Y=(v,h)=>TOP+off+(qmax-qOf(v,h))*sy;
 const span=W/sx,gu0=uc-span/2-30,gu1=uc+span/2+30,vFar=v1+Math.max(small?45:300,(v1-v0)*.1);let vNear=v0+(qmax-(H-TOP-off)/sy-120*EX*cT)/sT-20;
 /* 手前に高い山がある所は、図の下まで地面が届くように、描く範囲を手前に広げる */
 {const vL=vNear-900,q=[[gu0,vL],[gu1,vL],[gu0,vNear],[gu1,vNear]].map(p=>ll(...p)),hN=await dem(q.map(p=>p[0]),q.map(p=>p[1]));for(let k=0;k<36;k++){let ok=true;for(let i=0;i<=40&&ok;i++){const u=gu0+(gu1-gu0)*i/40;ok=Y(vNear,hN(...ll(u,vNear)))>=H-122;}if(ok)break;vNear-=25;}}
 let cell=clamp((gu1-gu0)/(land?1300:1000),1.5,12);cell*=Math.max(1,Math.sqrt((gu1-gu0)/cell*((vFar-vNear)/cell)/2.2e6));
 const nx=Math.ceil((gu1-gu0)/cell)+1,ny=Math.ceil((vFar-vNear)/cell)+1,N=nx*ny,cs=[[gu0,vNear],[gu1,vNear],[gu0,vFar],[gu1,vFar]].map(c=>ll(...c)),clo=cs.map(c=>c[0]),cla=cs.map(c=>c[1]);
 const eyeV=v0-2500,fan=[[0,0],[-52000,45000],[-30000,62000],[0,68000],[30000,62000],[52000,45000]].map(([u,v])=>ll(uc+u,eyeV+v));
 if(TC.size>900)TC.clear();
 const [hAt,wAt,fAt,farAt]=await Promise.all([dem(clo,cla),water(clo,cla),wood(clo,cla),dem(fan.map(p=>p[0]),fan.map(p=>p[1]),11,70)]);
 const G=new Float32Array(N),Wt=new Float32Array(N),F=new Float32Array(N);
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const k=j*nx+i,q=ll(gu0+i*cell,vNear+j*cell);G[k]=hAt(...q);Wt[k]=wAt(...q);F[k]=fAt(...q);}
 blur(G,nx,ny,Math.max(1,Math.round(7/cell)));
 /* 奥の山が題名にかかる所までは描かない（その先は、遠くの山として描く） */
 let vEnd=vFar;for(let v=v1+40;v<vFar;v+=10){const j=Math.min(ny-1,Math.round((v-vNear)/cell));let c2=0;for(let i=0;i<nx;i+=8)if(Y(v,G[j*nx+i])<(land?150:185))c2+=8;if(c2>nx*.04){vEnd=v;break;}}const rw=Math.max(1,Math.round(5/cell));blur(blur(Wt,nx,ny,rw),nx,ny,rw);
 /* 森：航空写真の暗い緑を、なめらかにまとめる */
 const rf=Math.max(1,Math.round(7/cell));blur(blur(F,nx,ny,rf),nx,ny,rf);
 const ix=u=>Math.floor((u-gu0)/cell),jx=v=>Math.floor((v-vNear)/cell);
 const stamp=(T,a,b,r)=>{const dx=b[0]-a[0],dy=b[1]-a[1],q=dx*dx+dy*dy||1;for(let j=Math.max(0,jx(Math.min(a[1],b[1])-r)),J=Math.min(ny-1,jx(Math.max(a[1],b[1])+r)+1);j<=J;j++)for(let i=Math.max(0,ix(Math.min(a[0],b[0])-r)),I=Math.min(nx-1,ix(Math.max(a[0],b[0])+r)+1);i<=I;i++){const x=gu0+i*cell,y=vNear+j*cell,t=clamp(((x-a[0])*dx+(y-a[1])*dy)/q,0,1),d=Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);if(d<T[j*nx+i])T[j*nx+i]=d;}};
 const wid=clamp(12/sx,small?16:18,45),near=new Float32Array(N).fill(1e4),cut=new Float32Array(N).fill(1e4);
 for(const p of P){const g=p.g.map(uv);for(let n=1;n<g.length;n++)stamp(near,g[n-1],g[n],wid+60);if(p.a){const xx=g.map(q=>q[0]),yy=g.map(q=>q[1]);for(let j=Math.max(0,jx(Math.min(...yy))),J=Math.min(ny-1,jx(Math.max(...yy)));j<=J;j++)for(let i=Math.max(0,ix(Math.min(...xx))),I=Math.min(nx-1,ix(Math.max(...xx)));i<=I;i++){const x=gu0+i*cell,y=vNear+j*cell;let on=false;for(let a=0,b=g.length-1;a<g.length;b=a++)if((g[a][1]>y)!==(g[b][1]>y)&&x<(g[b][0]-g[a][0])*(y-g[a][1])/(g[b][1]-g[a][1])+g[a][0])on=!on;if(on)near[j*nx+i]=0;}}}
 if(small)for(const code of E.z){const g=dec(code).map(uv);if(g.length<4)continue;const xx=g.map(q=>q[0]),yy=g.map(q=>q[1]);let ar=0;for(let a=0,b=g.length-1;a<g.length;b=a++)ar+=g[b][0]*g[a][1]-g[a][0]*g[b][1];
  /* スキー場の敷地として広く登録されている所は、ゲレンデの形ではないので使わない */
  if(Math.abs(ar/2)>(u1-u0+120)*(v1-v0+120)*1.3||Math.max(...xx)<u0||Math.min(...xx)>u1||Math.max(...yy)<v0||Math.min(...yy)>v1)continue;
  const d2=new Float32Array(N).fill(1e4);for(let n=1;n<g.length;n++)stamp(d2,g[n-1],g[n],wid+60);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const x=gu0+i*cell,y=vNear+j*cell;let on=false;for(let a=0,b=g.length-1;a<g.length;b=a++)if((g[a][1]>y)!==(g[b][1]>y)&&x<(g[b][0]-g[a][0])*(y-g[a][1])/(g[b][1]-g[a][1])+g[a][0])on=!on;const k=j*nx+i;near[k]=Math.min(near[k],on?Math.max(0,wid-d2[k]):wid+d2[k]);}}
 for(const l of Lf){const g=l.g.map(uv);for(let n=1;n<g.length;n++)stamp(cut,g[n-1],g[n],24);}
 /* 道路と建物 */
 const inV=g=>g.some(([u,v])=>u>gu0&&u<gu1&&v>vNear&&v<vEnd);
 const roads=E.r.map(([k,n,g])=>({r:k,n,g:dec(g)})).filter(r=>r.g.length>1&&inV(fine(r.g,Math.max(60,span/40)))).sort((a,b)=>b.r-a.r);
 const blds=E.b.map(g=>({g:dec(g).map(uv)})).filter(b=>b.g.length>3&&inV(b.g));
 for(const r of roads)if(r.r<4){const g=r.g.map(uv);for(let n=1;n<g.length;n++)stamp(cut,g[n-1],g[n],20);}
 for(const b of blds)for(let n=1;n<b.g.length;n++)stamp(cut,b.g[n-1],b.g[n],20);
 const cano=new Float32Array(N),ns=Math.max(7,4/sx);
 for(let k=0;k<N;k++){const f=ease(.36,.52,F[k])*ease(wid-1,wid+5,near[k])*ease(5,12,cut[k])*(1-ease(.2,.5,Wt[k]));F[k]=f;cano[k]=f*9;}
 const at=(T,u,v)=>{const x=clamp((u-gu0)/cell,0,nx-1.001),y=clamp((v-vNear)/cell,0,ny-1.001),i=x|0,j=y|0,s=x-i,t=y-j,k=j*nx+i;return (T[k]*(1-s)+T[k+1]*s)*(1-t)+(T[k+nx]*(1-s)+T[k+nx+1]*s)*t;},gh=(u,v)=>at(G,u,v);
 /* 陰影：細かい斜面と、大きな尾根・谷の2つを重ね、谷底は暗く、尾根は明るくする。低い丘ほど強調する */
 const Sh=new Float32Array(N),rb=Math.max(2,Math.round(clamp(span*.02,18,80)/cell)),Gb=blur(blur(G.slice(),nx,ny,rb),nx,ny,rb);
 const grad=(T,k,i,j)=>[(T[j*nx+Math.min(nx-1,i+1)]-T[j*nx+Math.max(0,i-1)])/(2*cell),(T[Math.min(ny-1,j+1)*nx+i]-T[Math.max(0,j-1)*nx+i])/(2*cell)];
 const smp=[],cur=[];for(let k=0;k<N;k+=97){const i=k%nx,j=(k/nx)|0,[a,b]=grad(Gb,k,i,j);smp.push(Math.hypot(a,b));cur.push(Math.abs(G[k]-Gb[k]));}smp.sort((a,b)=>a-b);cur.sort((a,b)=>a-b);
 const ge=clamp(.75/(smp[smp.length*.8|0]||.1),1.5,3.4),cv0=Math.max(1.2,cur[cur.length*.9|0]||1),lit=(gx,gy)=>{gx*=ge;gy*=ge;return (gx*.74-gy*.12+.6)/Math.hypot(gx,gy,1);};
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const k=j*nx+i,a=grad(G,k,i,j),b=grad(Gb,k,i,j);Sh[k]=lit(a[0],a[1])*.5+lit(b[0],b[1])*.5+clamp((G[k]-Gb[k])/cv0,-1.3,1)*.13;}
 blur(Sh,nx,ny,Math.max(1,Math.round(4/cell)));
 const rng=ht-hb;
 const RW=Math.round(W*RS),RH=Math.round(H*RS),img=new ImageData(RW,RH),D=img.data,depth=new Float32Array(RW*RH).fill(1e9),sil=[],dv=Math.min(cell,.7/(RS*sy*sT)),aa=.8/(RS*sx);
 for(let i=0;i<RW;i++){const u=uc+((i+.5)/RS-W/2)/sx,x=clamp((u-gu0)/cell,0,nx-1.001),gi=x|0,s=x-gi;let low=RH;
  for(let v=vNear;v<=vEnd&&low>0;v+=dv){const y=clamp((v-vNear)/cell,0,ny-1.001),gj=y|0,t=y-gj,k=gj*nx+gi,a=(1-s)*(1-t),b=s*(1-t),c=(1-s)*t,d=s*t,ip=T=>T[k]*a+T[k+1]*b+T[k+nx]*c+T[k+nx+1]*d;
   const h=ip(G),top=Math.max(0,Math.floor(Y(v,h+ip(cano))*RS));if(top>=low)continue;
   const f=ip(F),wt=ease(.42,.58,ip(Wt)),nr=ip(near),ps=1-ease(wid-aa,wid+aa,nr),z=clamp((ip(Sh)+.12)/1.1,0,1);let col=mix([92,124,178],[253,254,255],Math.pow(z,.8));
   if(f>.02){const q=clamp(z+.1*(noise(u/ns*.9,v/ns*.9)-.5),0,1);col=mix(col,q<.5?mix([34,64,92],[92,130,146],q*2):mix([92,130,146],[186,210,212],q*2-1),ease(.1,.45,f));}
   col=mix(col,[255,255,255],ps*.86);col=mix(col,[93,147,199],wt);
   for(let j=top;j<low;j++){const p=j*RW+i;D[p*4]=col[0];D[p*4+1]=col[1];D[p*4+2]=col[2];D[p*4+3]=255;depth[p]=v;}low=top;}
  sil.push(low);}
 /* 手前の尾根のふちに細い線を引いて、重なりを分かりやすくする */
 for(let j=1;j<RH-1;j++)for(let i=0;i<RW;i++){const p=j*RW+i,d=depth[p],e=depth[p-RW];if(d<1e8&&e<1e8&&e-d>Math.max(small?70:220,cell*16))for(let k=0;k<3;k++)D[p*4+k]+=([24,50,82][k]-D[p*4+k])*.6;}
 const cv=document.createElement('canvas'),c=cv.getContext('2d');cv.width=W*K;cv.height=H*K;c.setTransform(K,0,0,K,0,0);c.imageSmoothingQuality='high';c.lineCap=c.lineJoin='round';
 const tmp=(im,w,h)=>{const t=mkc(w,h);t.getContext('2d').putImageData(im,0,0);return t;};
 const skyTop=V.sky[sm],fx=W/2/Math.tan(half*D2),hEye=hb+rng*.75,bs=sil.slice().sort((a,b)=>a-b);let horizon=0,gain=1,rays=[];const slope=(h,r)=>(h-hEye-r*r/14.6e6)/r;
 {const g=c.createLinearGradient(0,0,0,TOP+off);g.addColorStop(0,'#4f8fce');g.addColorStop(1,'#cfe2f4');c.fillStyle=g;c.fillRect(0,0,W,H);
 horizon=clamp(bs[bs.length>>1]/RS+30,skyTop+70,TOP+off+80);let smax=.015;
  for(let i=0;i<W;i++){const phi=Math.atan((i+.5-W/2)/fx),sp=Math.sin(phi),cp=Math.cos(phi),ray=[];for(let r=Math.max(small?2500:1500,(vEnd-eyeV)*.7)/cp;r<60000;r+=Math.max(35,r*.004)){const u=uc+r*sp,v=eyeV+r*cp,h=farAt(...ll(u,v)),s=slope(h,r);if(s>smax)smax=s;ray.push([s,h,r,u,v]);}rays.push(ray);}
  gain=Math.min((horizon-skyTop)/smax,fx*2.6);const PH=Math.min(H,Math.ceil(bs.at(-1)/RS)+4),pi=new ImageData(W*2,PH*2),E=pi.data,far=new Float32Array(W*PH*4);
  for(let i=0;i<W*2;i++){let lw=PH*2;for(const [s,h,r,u,v] of rays[i>>1]){const top=Math.max(0,Math.floor((horizon-s*gain)*2));if(top>=lw)continue;let col;if(h<=.5)col=[120,165,208];else{const e=small?260:120,gx=(farAt(...ll(u+e,v))-farAt(...ll(u-e,v)))/(2*e)*1.7,gy=(farAt(...ll(u,v+e))-farAt(...ll(u,v-e)))/(2*e)*1.7,z1=(gx*.75+gy*.05+.6)/Math.hypot(gx,gy,1),z=lw===PH*2?.5:z1;col=mix(mix([84,118,176],[255,255,255],ease(.12,.86,z)),[176,204,234],ease(9000,55000,r)*.45);}for(let j=top;j<lw;j++){const q=j*W*2+i;E[q*4]=col[0];E[q*4+1]=col[1];E[q*4+2]=col[2];E[q*4+3]=255;far[q]=r;}lw=top;}}
  const ed=[];for(let j=1;j<PH*2-3;j++)for(let i=0;i<W*2;i++){const q=j*W*2+i,d=far[q];if(d&&(!far[q-W*2]||far[q-W*2]-d>Math.max(700,d*.08)))ed.push(q);}for(const q of ed)for(const o2 of [0,W*2])for(let k=0;k<3;k++)E[(q+o2)*4+k]+=([66,100,152][k]-E[(q+o2)*4+k])*.75;
  c.drawImage(tmp(pi,W*2,PH*2),0,0,W,PH);}
 c.drawImage(tmp(img,RW,RH),0,0,W,H);
 const gy=H-118;
 const seen=(x,y,v)=>{const i=Math.round(x*RS),j=Math.round(y*RS)-3;return i<0||j<0||i>=RW||j>=RH||depth[j*RW+i]>=v-(small?45:60);};
 const trace=(g,s=8)=>fine(g,s).map(([u,v])=>{const h=gh(u,v),x=X(u),y=Y(v,h);return [x,y,v<=vEnd&&v>=vNear&&seen(x,y,v),h];});
 const stroke=(q,color,w,dash,only=true)=>{c.strokeStyle=color;c.lineWidth=w;c.setLineDash(dash||[]);c.beginPath();let on=false;for(const p of q){if(p[2]===only){on?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]);on=true;}else on=false;}c.stroke();c.setLineDash([]);};
 /* 道路：太さは種類で変える */
 const rs=small?1:.62,RWd=[11,8.5,6,4,3,2].map(w=>w*rs),rt=roads.map(r=>({...r,q:trace(r.g)}));
 const casing='#3f5a7e';
 for(const r of rt)if(r.r<4)stroke(r.q,casing,RWd[r.r]+(small?2.6:2));
 for(const r of rt){if(r.r===4)stroke(r.q,'rgba(232,240,250,.75)',1.5,[7,4]);else if(r.r===5){if(small)stroke(r.q,'rgba(232,240,250,.6)',1.1,[3,4]);}else stroke(r.q,r.r===0?'#ffdf85':r.r===1?'#fff3c4':'#fff',RWd[r.r]);}
 /* 建物 */
 for(const b of blds.sort((p,q)=>q.g[0][1]-p.g[0][1])){const m0=mean(b.g),h=gh(...m0);if(m0[1]>vEnd||m0[1]<vNear||!seen(X(m0[0]),Y(m0[1],h),m0[1]))continue;const w=Math.max(...b.g.map(p=>p[0]))-Math.min(...b.g.map(p=>p[0])),up=w>35?9:5,poly=z=>{c.beginPath();b.g.forEach((p,n)=>{const x=X(p[0]),y=Y(p[1],h+z);n?c.lineTo(x,y):c.moveTo(x,y);});c.closePath();};
  if(up){c.fillStyle='#64779a';for(let n=1;n<b.g.length;n++){const p=b.g[n-1],q=b.g[n];c.beginPath();c.moveTo(X(p[0]),Y(p[1],h));c.lineTo(X(q[0]),Y(q[1],h));c.lineTo(X(q[0]),Y(q[1],h+up));c.lineTo(X(p[0]),Y(p[1],h+up));c.closePath();c.fill();}}
  poly(up);c.fillStyle='#f6dfc6';c.fill();c.strokeStyle='#4c5f80';c.lineWidth=.9;c.stroke();}
 /* コース */
 const list=O?O.list.map(([code,n,l,al])=>{const ks=[n,...(al||[])].map(nz),hit=L.filter(x=>ks.includes(nz(x.n)));return {code:O.code?code:'',n,d:l??hit[0]?.d??3,ps:hit.flatMap(x=>x.ps)};}):L;
 const PD=P.map(p=>p.d);for(const e of list)for(const k of e.ps)PD[k]=e.d;
 const runs=P.map((p,i)=>({p,i,q:p.a?null:trace(p.g,small?4:12)})).filter(r=>r.q),cw=small?11:6.5;
 for(const r of runs)stroke(r.q,'#fff',(cw+5)*(r.p.k===1?.6:1));
 for(const r of runs){stroke(r.q,DC[PD[r.i]],cw*.5,[3,8],false);stroke(r.q,DC[PD[r.i]],cw*(r.p.k===1?.6:1));}
 /* 滑る向きの矢印 */
 for(const r of runs){const q=r.q[0][3]>=r.q.at(-1)[3]?r.q:r.q.slice().reverse();let acc=small?40:70;for(let n=3;n<q.length-3;n++){acc+=Math.hypot(q[n][0]-q[n-1][0],q[n][1]-q[n-1][1]);if(acc<(small?80:120)||!q[n][2])continue;acc=0;const a=Math.atan2(q[n+2][1]-q[n-2][1],q[n+2][0]-q[n-2][0]),z=small?6:4.2;c.save();c.translate(q[n][0],q[n][1]);c.rotate(a);c.strokeStyle='#fff';c.lineWidth=small?2.4:1.7;c.beginPath();c.moveTo(-z*.6,-z*.55);c.lineTo(z*.35,0);c.lineTo(-z*.6,z*.55);c.stroke();c.restore();}}
 /* リフト */
 const lifts=Lf.map(l=>{const q=trace(l.g),a=q[0],b=q.at(-1),big=/ゴンドラ|ロープウェイ/.test(l.t||'');return {l,big,foot:a[3]<=b[3]?a:b,head:a[3]<=b[3]?b:a};});
 const seg=(a,b,col,w)=>{c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();};
 for(const {foot:a,head:b,big} of lifts){const col=big?'#ff7a1a':'#ffd000',len=Math.hypot(b[0]-a[0],b[1]-a[1])||1,dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len;seg(a,b,'#fff',big?14:11);seg(a,b,DARK,big?10.5:8);for(let t=20;t<len-14;t+=28){const x=a[0]+dx*t,y=a[1]+dy*t;seg([x-dy*8,y+dx*8],[x+dy*8,y-dx*8],DARK,3);}seg(a,b,col,big?6:4);}
 for(const {foot:a,head:b,big} of lifts){const col=big?'#ff7a1a':'#ffd000';for(const [p,r] of [[b,6],[a,10.5]]){c.beginPath();c.arc(p[0],p[1],r,0,7);c.fillStyle=col;c.fill();c.strokeStyle=DARK;c.lineWidth=3;c.stroke();}c.fillStyle=DARK;c.beginPath();c.moveTo(a[0],a[1]-5.5);c.lineTo(a[0]+5,a[1]+3.5);c.lineTo(a[0]-5,a[1]+3.5);c.fill();}
 /* 名札 */
 const boxes=[],free=(x,y,w,h)=>x>6&&y>6&&x+w<W-6&&y+h<gy-6&&!boxes.some(b=>x<b[0]+b[2]+2&&x+w+2>b[0]&&y<b[1]+b[3]+2&&y+h+2>b[1]),put=(x,y,w,h)=>boxes.push([x,y,w,h]);
 const MW=W/4,MH=Math.ceil(H/4),mask=new Uint8Array(MW*MH),mk=(a,b)=>{const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/4)||1;for(let k=0;k<=n;k++){const i=(a[0]+(b[0]-a[0])*k/n)/4|0,j=(a[1]+(b[1]-a[1])*k/n)/4|0;for(let y=j-1;y<=j+1;y++)for(let x=i-1;x<=i+1;x++)if(x>=0&&y>=0&&x<MW&&y<MH)mask[y*MW+x]=1;}};
 for(const r of runs)for(let n=1;n<r.q.length;n++)mk(r.q[n-1],r.q[n]);for(const l of lifts)mk(l.foot,l.head);
 const clear=(x,y,w,h)=>{for(let j=Math.max(0,y/4|0);j<=Math.min(MH-1,(y+h)/4|0);j++)for(let i=Math.max(0,x/4|0);i<=Math.min(MW-1,(x+w)/4|0);i++)if(mask[j*MW+i])return false;return true;};
 const font=(z,b=700)=>{c.font=`${b} ${z}px "Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif`;},wd=t=>c.measureText(t).width;
 const rr=(x,y,w,h,r,fill,ln,lw=2)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(ln){c.strokeStyle=ln;c.lineWidth=lw;c.stroke();}};
 const halo=(t,x,y,fill=INK,edge='rgba(255,255,255,.95)',lw=4.5)=>{c.lineWidth=lw;c.strokeStyle=edge;c.strokeText(t,x,y);c.fillStyle=fill;c.fillText(t,x,y);};c.textBaseline='middle';
 /* 表題と基本の数字 */
 const f0=n=>n.toLocaleString('ja-JP'),info=[o.el?`標高 ${f0(o.el[0])}〜${f0(o.el[1])}m（差 ${f0(o.el[1]-o.el[0])}m）`:'',o.c?`コース ${o.c}本${small&&P.length===1&&o.c===1?`・約${Math.round(P[0].len/10)*10}m`:''}`:'',o.lf?(Lf.length===1&&Lf[0].t?`${Lf[0].t} ${o.lf}基`:`リフト・ゴンドラ ${o.lf}基`):''].filter(Boolean).join('　');
 font(50);const tw=wd(o.n);font(20);const iw=wd(info);
 put(0,0,Math.max(tw,iw)+50,124);
 c.textAlign='left';font(50);halo(o.n,26,50,'#fff','rgba(12,42,80,.75)',8);font(20);halo(info,28,98,'#fff','rgba(12,42,80,.75)',5.5);
 /* 方角と縮尺 */
 const nxp=W-54,nyp=62;put(nxp-32,nyp-42,64,84);c.save();c.translate(nxp,nyp);c.beginPath();c.arc(0,0,30,0,7);c.fillStyle='rgba(255,255,255,.93)';c.fill();c.strokeStyle=INK;c.lineWidth=1.5;c.stroke();c.rotate(-br);c.beginPath();c.moveTo(0,-24);c.lineTo(8,4);c.lineTo(0,-2);c.lineTo(-8,4);c.closePath();c.fillStyle='#d62f2a';c.fill();c.restore();{const a=-br;font(13);c.textAlign='center';c.fillStyle=INK;c.fillText('北',nxp-Math.sin(a)*14,nyp+Math.cos(a)*14);}
 const tag=(t,p,tries,z=19)=>{font(z);const w=wd(t)+16,h=z+11;for(const s of [1,0])for(const [dx,dy] of tries){const x=p[0]+dx-w/2,y=p[1]+dy-h/2;if(!free(x,y,w,h)||s&&!clear(x,y,w,h))continue;put(x,y,w,h);rr(x,y,w,h,4,'#13335f','#fff',1.5);c.textAlign='center';c.fillStyle='#fff';c.fillText(t,x+w/2,y+h/2+1);return;}};
 for(const l of lifts){put(l.foot[0]-12,l.foot[1]-12,24,24);put(l.head[0]-7,l.head[1]-7,14,14);}
 const ends=lifts.flatMap(x=>[x.foot,x.head]).concat(runs.flatMap(r=>[r.q[0],r.q.at(-1)])).sort((a,b)=>b[3]-a[3]);
 if(o.el&&ends.length){tag(`山頂側 ${f0(o.el[1])}m`,ends[0],[[0,-34],[100,-14],[-100,-14],[0,34],[0,-60]]);tag(`ふもと ${f0(o.el[0])}m`,ends.at(-1),[[105,6],[-105,6],[0,34],[0,-34],[0,62],[110,44],[-110,44]]);}
 /* リフトとコースの名札 */
 const around=(w,g=12)=>[[w/2+g,0],[-w/2-g,0],[w/2+g+4,-20],[-w/2-g-4,-20],[w/2+g+4,20],[-w/2-g-4,20],[0,-26],[0,26],[w/2+g+26,0],[-w/2-g-26,0]];
 const got=new Set(),LZ=small?20:13;for(const {l,foot,head,big} of lifts){const n=l.n||l.t;if(!n||got.has(n))continue;const t=small?`${n} ${Math.round(l.len/10)*10}m`:n;font(LZ);const w=wd(t)+12,h=LZ+8;a:for(const s of [1,0])for(const k of [.5,.38,.62,.25,.75])for(const [dx,dy] of around(w)){const x=foot[0]+(head[0]-foot[0])*k+dx-w/2,y=foot[1]+(head[1]-foot[1])*k+dy-h/2;if(!free(x,y,w,h)||s&&!clear(x,y,w,h))continue;put(x,y,w,h);rr(x,y,w,h,3,big?'#ff7a1a':'#ffd000',DARK,1.6);c.textAlign='center';c.fillStyle=DARK;c.fillText(t,x+w/2,y+h/2+1);got.add(n);break a;}}
 const cz=small?20:10,cl=list.filter(e=>e.ps.length&&e.n).map(e=>({t:!e.code?e.n:nz(e.n)===nz(e.code)?e.code:`${e.code} ${e.n}`,d:e.d,q:runs.filter(r=>e.ps.includes(r.i)).sort((a,b)=>b.q.length-a.q.length)[0]?.q,named:true})).filter(e=>e.q);
 if(small)for(const r of runs)if(!r.p.n)cl.push({t:`コース 約${Math.round(r.p.len/10)*10}m`,d:PD[r.i],q:r.q});
 for(const e of cl.sort((a,b)=>b.q.length-a.q.length)){font(cz);const w=wd(e.t)+(small?14:7),h=cz+(small?9:4.5);a:for(const [g,s] of [[small?14:8,1],[small?34:26,1],[8,0],[30,0]])for(const k of [.5,.38,.62,.26,.74,.14,.86]){const p=e.q[Math.round((e.q.length-1)*k)];for(const [dx,dy] of around(w,g)){const x=p[0]+dx-w/2,y=p[1]+dy-h/2;if(!free(x,y,w,h)||s&&!clear(x,y,w,h))continue;put(x,y,w,h);const ex=clamp(p[0],x,x+w),ey=clamp(p[1],y,y+h);if(Math.hypot(ex-p[0],ey-p[1])>10){seg(p,[ex,ey],'#fff',2.6);seg(p,[ex,ey],DC[e.d],1.1);}rr(x,y,w,h,3,'#fff',DC[e.d],small?1.8:1);c.textAlign='center';c.fillStyle=DI[e.d];c.fillText(e.t,x+w/2,y+h/2+.8);break a;}}}
 /* 施設 */
 const marks=[];for(const [k,lon,lat,n] of fac){const [u,v]=uv([lon,lat]),px=X(u),py=Y(v,gh(u,v));if(px<0||px>W||py<0||py>gy||marks.some(q=>q[0]===k&&Math.hypot(q[1]-px,q[2]-py)<(k===1?50:70)))continue;if(/禁止|専用|閉鎖/.test(n)&&k===1)continue;const [t,,col]=FK[k],z=small?30:22,w=t.length>1?z+8:z;for(const [dx,dy] of [[0,0],[z,0],[-z,0],[0,z],[0,-z],[z,z],[-z,z]]){const x=px+dx-w/2,y=py+dy-z/2;if(!free(x,y,w,z))continue;put(x,y,w,z);marks.push([k,px,py]);rr(x,y,w,z,4,col,'#fff',1.8);font(z*(t.length>1?.5:.62));c.textAlign='center';c.fillStyle='#fff';c.fillText(t,px+dx,py+dy+1);
   if(n){font(small?17:12);const lw=wd(n)+6,lh=(small?17:12)+5;for(const [ax,ay] of [[w/2+lw/2+3,0],[-w/2-lw/2-3,0],[0,z/2+lh/2+2],[0,-z/2-lh/2-2]]){const X1=px+dx+ax-lw/2,Y1=py+dy+ay-lh/2;if(!free(X1,Y1,lw,lh)||!clear(X1,Y1,lw,lh))continue;put(X1,Y1,lw,lh);halo(n,px+dx+ax,py+dy+ay);break;}}break;}}
 /* 道路の番号と名前 */
 const rn=new Set();for(const r of rt){if(rn.size>=(small?6:8))break;/* 夏の遊歩道や自転車コースの名前は、紛らわしいので書かない */
const num=r.r<4||r.r===4&&/林道|道路|線$/.test(r.n)&&!/自転車/.test(r.n)?r.n:'';if(!num||rn.has(num))continue;const same=rt.filter(z=>z.n===r.n).flatMap(z=>z.q).filter(p=>p[2]&&p[0]>60&&p[0]<W-60&&p[1]>130&&p[1]<gy-30);if(same.length<6)continue;const big=r.r<=1;font(big?16:13);const w=wd(num)+12,h=big?24:18;for(const k of [.5,.3,.7,.15,.85]){const p=same[Math.floor(same.length*k)],x=p[0]-w/2,y=p[1]-h/2;if(!free(x,y,w,h)||!clear(x,y,w,h))continue;put(x,y,w,h);if(big)rr(x,y,w,h,12,num.startsWith('国道')?'#1c56a6':'#1f6f9f','#fff',1.6);c.textAlign='center';if(big){c.fillStyle='#fff';c.fillText(num,p[0],p[1]+1);}else halo(num,p[0],p[1],'#4a4030');rn.add(num);break;}}
 /* 目印になる建物・地名 */
 const used=new Set(fac.map(f=>f[3]).filter(Boolean));let cnt=0;
 const lm=E.l.map(([k,x,y,n])=>({n,pl:k===9,p:[x,y]})).sort((a,b)=>b.pl-a.pl);
 for(const e of lm){if(used.has(e.n)||/スキー場/.test(e.n)||cnt>=(small?14:8))continue;const [u,v]=uv(e.p);if(v>vEnd||v<vNear)continue;const px=X(u),py=Y(v,gh(u,v));if(px<30||px>W-30||py<130||py>gy-20||!seen(px,py,v))continue;const z=e.pl?22:small?15:12;font(z,e.pl?700:600);const w=wd(e.n)+8,h=z+6;for(const [dx,dy] of e.pl?[[0,0],[0,30],[0,-30]]:[[0,-18],[0,18],[w/2+8,0],[-w/2-8,0]]){const x=px+dx-w/2,y=py+dy-h/2;if(!free(x,y,w,h)||!clear(x,y,w,h))continue;put(x,y,w,h);c.textAlign='center';halo(e.n,px+dx,py+dy,e.pl?'#3b2f63':'#2c3f57');if(!e.pl){c.beginPath();c.arc(px,py,2.6,0,7);c.fillStyle='#2c3f57';c.fill();}used.add(e.n);cnt++;break;}}
 /* 周りの山 */
 let pc=0;for(const [n,e,lon,lat] of S.m){if(pc>=(land?9:6))break;const [u,v]=uv([lon,lat]);let px,py;if(u>gu0&&u<gu1&&v>vNear&&v<vEnd){px=X(u);py=Y(v,gh(u,v));if(!seen(px,py,v-20))continue;}else{const r=Math.hypot(u-uc,v-eyeV),phi=Math.atan2(u-uc,v-eyeV);if(Math.abs(phi)>(half-1)*D2||v<vEnd)continue;const i=clamp(Math.floor(W/2+Math.tan(phi)*fx),0,W-1),sm=slope(e,r);if(rays[i].some(s=>s[2]<r-700&&s[0]>sm+.004))continue;px=W/2+Math.tan(phi)*fx;py=horizon-sm*gain;const a=Math.round(px*RS),b=Math.round(py*RS);if(a>=0&&a<RW&&b>=0&&b<RH&&depth[b*RW+a]<1e9)continue;}
  const t=`▲${n} ${f0(e)}m`;font(small?19:16);const w=wd(t)+8;for(const dy of [-18,-40,-62,18]){if(!free(px-w/2,py+dy-12,w,24))continue;put(px-w/2,py+dy-12,w,24);c.textAlign='center';halo(t,px,py+dy);put(px-60,py-6,120,60);pc++;break;}}
 /* 下の凡例 */
 let wetAny=false;for(let k=0;k<N&&!wetAny;k+=3)wetAny=Wt[k]>.6;
 c.fillStyle='#fff';c.fillRect(0,gy,W,H-gy);seg([0,gy],[W,gy],'#2b66a8',2);let x=28,y=gy+26;c.textAlign='left';font(18);
 DN.forEach((n,i)=>{if(!runs.some(r=>PD[r.i]===i))return;const t=small&&i===3?'コース（難しさの記録なし）':n;seg([x,y],[x+28,y],DC[i],8);c.fillStyle=INK;c.fillText(t,x+36,y+1);x+=wd(t)+58;});
 const key=(n,col)=>{seg([x,y],[x+28,y],DARK,9);seg([x,y],[x+28,y],col,4.5);c.fillStyle=INK;c.fillText(n,x+36,y+1);x+=wd(n)+58;};if(lifts.some(l=>!l.big))key(small?[...new Set(lifts.filter(l=>!l.big).map(l=>l.l.t||'リフト'))].join('・'):'リフト','#ffd000');if(lifts.some(l=>l.big))key([...new Set(lifts.filter(l=>l.big).map(l=>/ロープ/.test(l.l.t)?'ロープウェイ':'ゴンドラ'))].join('・'),'#ff7a1a');
 c.textAlign='left';const mv=[20,50,100,200,300,500,1000].filter(v=>v*sx<230).at(-1)||20;const sb=W-30-mv*sx;seg([sb,y+4],[W-30,y+4],INK,3);seg([sb,y-3],[sb,y+4],INK,3);seg([W-30,y-3],[W-30,y+4],INK,3);font(14);c.textAlign='right';c.fillStyle=INK;c.fillText(mv+'m（横方向）',sb-8,y+1);c.textAlign='left';
 x=28;y+=30;for(const k of [...new Set(marks.map(q=>q[0]))].sort((a,b)=>a-b)){const [t,n,col]=FK[k],w=t.length>1?30:22;rr(x,y-11,w,22,4,col);font(t.length>1?12:14);c.textAlign='center';c.fillStyle='#fff';c.fillText(t,x+w/2,y+1);c.textAlign='left';font(16);c.fillStyle=INK;c.fillText(n,x+w+5,y+1);x+=w+wd(n)+22;}
 font(16);for(const [n,f] of [['森','#5c8292'],['水面','#5d93c7'],['道路',null],['建物','#f6dfc6']].filter(q=>q[0]==='道路'?roads.length:q[0]==='建物'?blds.length:q[0]==='水面'?wetAny:true)){if(f)rr(x,y-9,22,18,2,f,'#66727f',1);else{seg([x+1,y],[x+22,y],casing,8);seg([x+1,y],[x+22,y],'#ffd36b',5);}c.fillStyle=INK;c.fillText(n,x+28,y+1);x+=wd(n)+48;}
 font(12.5,400);c.fillStyle='#4a617a';const src=!cl.some(e=>e.named)?'':O?'コース名は公式サイトの表記（2026-12-30確認）。':'コース名は地図データの名前（公式と未照合）。';
 c.fillText(`公式マップではありません。${src}森は航空写真の色から推定、ゲレンデの幅は見やすさのための絵です（高さは1.5倍、遠くの山はさらに大きめ）。今の積雪や営業ではありません。`,28,H-36,W-56);c.fillText('地形・水面・写真：地理院タイルを加工　コース・リフト・道路・建物・施設・山：© OpenStreetMap contributors',28,H-17,W-56);
 return cv;}
return {draw};
})();
