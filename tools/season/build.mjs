/* fetch.mjs で集めた物を、サイト用の data/season.json と data/season-map.png にまとめる
   使い方: node build.mjs <作業フォルダ> <天気フォルダ> */
import fs from 'node:fs';import path from 'node:path';import zlib from 'node:zlib';
const [,,W,ROOT]=process.argv,rd=f=>fs.readFileSync(path.join(W,f),'utf8'),has=f=>fs.existsSync(path.join(W,f));
const cl=c=>c.replace(/<[^>]+>/g,'').replace(/&#64;/g,'@').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const rows=t=>[...t.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>[...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(c=>cl(c[1])));
const num=s=>{if(s==null)return null;if(s==='--')return 0;if(/\]|×|\/\/\/|#/.test(s))return null;const m=s.match(/^-?\d+(\.\d+)?/);return m?+m[0]:null;};
const DM=[31,28,31,30,31,30,31,31,30,31,30,31],doy=(m,d)=>DM.slice(0,m-1).reduce((a,b)=>a+b,0)+Math.min(d,DM[m-1])-1;
const md=s=>{const m=s&&s.replace(/@/g,'').match(/(\d+)\s*月\s*(\d+)\s*日/);return m?[+m[1],+m[2]]:null;};
const st=JSON.parse(rd('stations.json')),am=await (await fetch('https://www.jma.go.jp/bosai/amedas/const/amedastable.json')).json();
const Y0=+fs.readdirSync(W).filter(f=>/^d_.*_\d{4}_1\.html$/.test(f)).map(f=>f.match(/_(\d{4})_1\.html/)[1]).sort()[0];
const now=new Date(Date.now()+9*36e5),Y=now.getUTCFullYear(),last=Date.UTC(Y,now.getUTCMonth(),now.getUTCDate()-1),N=Math.round((last-Date.UTC(Y0,0,1))/864e5)+1;
const out=[],drop=[];
for(const s of st){
  /* 平年値（日ごと） */
  const T=Array(365).fill(null),P=Array(365).fill(null),S=Array(365).fill(null);
  for(let m=1;m<=12;m++){const R=rows(rd(`n_${s.k}_${m}.html`)),h=R.find(r=>r[0]==='要素');if(!h)continue;const ix=n=>h.findIndex(x=>x.startsWith(n)),it=ix('平均気温'),ip=ix('降水量'),is=ix('最深積雪');
    for(const r of R){const d=r[0]&&r[0].match(/^(\d+)日$/);if(!d||+d[1]>DM[m-1])continue;const k=doy(m,+d[1]),g=i=>{if(i<0)return null;const x=r[i];return x==='---'||x==='--'?0:num(x);};T[k]=g(it);P[k]=g(ip);S[k]=g(is);}}
  if(T.some(x=>x==null)){drop.push(s.n+' 平年気温なし');continue;}
  const snow=S.filter(x=>x!=null).length>300&&Math.max(...S.map(x=>x||0))>0;
  /* 記録（日ごと） */
  const t=Array(N).fill(null),sd=Array(N).fill(null),ct=s.s?6:4,cs=s.s?18:17,nc=s.s?21:18;
  for(let y=Y0;y<=Y;y++)for(let m=1;m<=12;m++){const f=`d_${s.k}_${y}_${m}.html`;if(!has(f))continue;for(const r of rows(rd(f))){if(!/^\d+$/.test(r[0]||'')||r.length<nc)continue;const i=Math.round((Date.UTC(y,m-1,+r[0])-Date.UTC(Y0,0,1))/864e5);if(i<0||i>=N)continue;const a=num(r[ct]);t[i]=a==null||r[ct]==='--'?null:Math.round(a*10);const b=num(r[cs]);sd[i]=b;}}
  let id=null,bd=9;for(const k in am){const a=am[k],la=a.lat[0]+a.lat[1]/60,lo=a.lon[0]+a.lon[1]/60,q=Math.hypot(la-s.lat,(lo-s.lon)*.73);if(k<'25000'&&q<bd){bd=q;id=k;}}
  if(bd>.03)console.log('番号が離れている',s.n,am[id].kjName,bd.toFixed(3));
  const o={k:s.k,id,m:s.m?1:0,n:s.n,y:s.y.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)),lat:s.lat,lon:s.lon,alt:Math.round(s.alt),s:s.s?1:0,nt:T.map(x=>Math.round(x*10)),ns:snow?S.map(x=>x||0):null,t,d:snow&&sd.some(x=>x!=null)?sd:null};
  if(s.s){const R=rows(rd(`s_${s.k}.html`)),D=R.filter(r=>r[0]==='月日').map(r=>r.slice(1).map(md)),mt=R.find(r=>r[0]==='山岳名');
    /* 雪・霜・結氷の初日／積雪1cm以上の初日と終日／長期積雪1cm以上の初日と終日／初冠雪 */
    const H=R.filter(r=>r[0]==='要素').map(r=>r.slice(1).join());const get=(n,i)=>{const j=H.findIndex(x=>x===n);return j<0||!D[j]?null:D[j][i];};
    o.e={yuki:get('雪,霜,結氷',0),shimo:get('雪,霜,結氷',2),kori:get('雪,霜,結氷',4),sek:get('積雪,長期積雪',1),sekE:get('積雪,長期積雪',2),nek:get('積雪,長期積雪',5),nekE:get('積雪,長期積雪',6)};
    if(mt&&mt.length>1){const j=H.findIndex(x=>x.startsWith('初冠雪'));if(j>=0&&D[j])o.e.kan=mt.slice(1).map((n,i)=>[n,D[j][i]]).filter(x=>x[1]);}}
  /* 雪のある期間：里は平年の積雪、高い所は「気温と降水量から計算した差」でずらす（目安） */
  if(snow){const ag=k=>(k+212)%365,A=[...Array(365).keys()].map(ag);/* 8/1から数える */
    const obs=A.map(k=>S[k]||0),a0=obs.findIndex((x,i)=>i>60&&x>=3),a1=obs.length-1-obs.slice().reverse().findIndex(x=>x>=3);
    const mod=z=>{let w=0,b=null,e=null;for(let r=0;r<2;r++)for(let i=0;i<365;i++){const k=A[i],q=T[k]-.006*(z-s.alt),f=Math.max(0,Math.min(1,(3-q)/4));w=Math.max(0,w+(P[k]||0)*f-Math.max(0,q)*4.2);if(r&&i>0){if(w>4&&b==null&&i<300)b=i;if(w>4)e=i;}}return [b,e];};
    const m0=mod(s.alt);if(m0[0]!=null&&a0>0){o.ws=[];o.we=[];for(let z=0;z<=2200;z+=200){const m=mod(z);if(m[0]==null){o.ws.push(null);o.we.push(null);}else{o.ws.push(Math.max(20,Math.round(a0+m[0]-m0[0])));o.we.push(Math.min(364,Math.round(a1+m[1]-m0[1])));}}}}
  out.push(o);}
/* 桜（開花・満開）・いちょう・かえで */
const phe={};const by=n=>phe[n]=phe[n]||{};
for(const [f,k] of [['sakura003_07','sk'],['sakura004_07','sm']]){const t=rd(f+'.html').match(/<pre>([\s\S]*?)<\/pre>/i)[1],yr=t.split('\n').find(l=>l.includes('地点名')).match(/20\d\d/g).map(Number);
  for(const l of t.split('\n')){const n=l.trim().split(/\s/)[0];if(!out.some(o=>o.n===n&&o.s))continue;const c=l.replace('*',' ').slice(l.indexOf(n)+n.length).replace(/[ぁ-ん]+/g,m=>' '+m);const v=[...c.matchAll(/(\d+)\s+(\d+)|(?<=\s)-(?=\s)/g)].map(m=>m[1]?[+m[1],+m[2]]:null);if(!v.some(Boolean))continue;by(n)[k]={nor:v[yr.length]||null,y:Object.fromEntries(yr.map((y,i)=>[y,v[i]]).filter(x=>x[1]))};const kd=l.match(/[ぁ-ん]+ざくら/);if(kd)by(n).kd=kd[0];}}
for(const [f,k] of [['phn_012','ic'],['phn_014','ka']]){const t=rd(f+'.html'),yr=t.match(/<h1>[^<]*?\((\d{4})年-(\d{4})年/).slice(1).map(Number);
  for(const r of rows(t)){if(!out.some(o=>o.n===r[0]&&o.s))continue;const y={},d=[md(r[1]),md(r[4])];d.forEach((x,i)=>{if(x)y[yr[i]]=x;});let nor=null;[[1,2],[4,5]].forEach(([a,b],i)=>{const x=md(r[a]),q=/^[+-]?\d+$/.test(r[b])?+r[b]:null;if(x&&q!=null&&!nor){const D=new Date(Date.UTC(2023,x[0]-1,x[1])-q*864e5);nor=[D.getUTCMonth()+1,D.getUTCDate()];}});if(Object.keys(y).length||nor)by(r[0])[k]={nor,y};}}
for(const o of out)if(phe[o.n]&&o.s)o.p=phe[o.n];
/* 流氷（平年値だけ。観測は終わっている） */
const ice={};for(const r of JSON.parse(rd('ice_nor.json')).Obs){const g=x=>{const m=x&&x.match(/^(\d+)\.(\d+)/);return m?[+m[1],+m[2]]:null;};if(g(r['流氷初日']))ice[r['地点']]={a:g(r['流氷初日']),b:g(r['流氷終日']),s:g(r['流氷接岸初日'])};}
for(const o of out)if(o.s&&ice[o.n])o.ice=ice[o.n];
/* 七十二候（略本暦） */
const w72=fs.readFileSync(path.join(W,'..','wiki72.html'),'utf8'),kou=[];let sek='';for(const l of w72.split('\n')){const a=l.match(/rowspan="3"[^|]*\|\[\[([^\]|]+)/);if(a)sek=a[1];const m=l.match(/(初候|次候|末候)\|\|([^<|]+)<br\s*\/?>（([^）]+)）\|\|(.*?)\|\|/);if(m)kou.push([sek,m[2].replace(/[\[\]]/g,''),m[3],m[4].replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g,'$1').replace(/<[^>]+>/g,'')]);}
/* 地図（標高と陰影） */
function png(b){let p=8,w,h,ct,d=[];while(p<b.length){const n=b.readUInt32BE(p),t=b.toString('latin1',p+4,p+8),c=b.subarray(p+8,p+8+n);if(t==='IHDR'){w=c.readUInt32BE(0);h=c.readUInt32BE(4);ct=c[9];}if(t==='IDAT')d.push(c);p+=12+n;}const bp={2:3,6:4}[ct],r=zlib.inflateSync(Buffer.concat(d)),o=Buffer.alloc(w*h*bp),L=w*bp;for(let y=0;y<h;y++){const f=r[y*(L+1)];for(let x=0;x<L;x++){const v=r[y*(L+1)+1+x],a=x>=bp?o[y*L+x-bp]:0,u=y?o[(y-1)*L+x]:0,c=y&&x>=bp?o[(y-1)*L+x-bp]:0;let q=0;if(f===1)q=a;else if(f===2)q=u;else if(f===3)q=(a+u)>>1;else if(f===4){const z=a+u-c,A=Math.abs(z-a),U=Math.abs(z-u),C=Math.abs(z-c);q=A<=U&&A<=C?a:U<=C?u:c;}o[y*L+x]=v+q;}}return {w,h,bp,o};}
const gx=l=>(l+180)/360*65536,gy=a=>{const r=a*Math.PI/180;return (1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*65536;};
const X0=Math.floor(gx(139.3)),X1=Math.ceil(gx(146.05)),Y00=Math.floor(gy(45.62)),Y1=Math.ceil(gy(41.32)),FW=X1-X0,FH=Y1-Y00,E=new Float32Array(FW*FH).fill(-1);
for(const f of fs.readdirSync(W).filter(f=>f.startsWith('dem_'))){const b=fs.readFileSync(path.join(W,f));if(b.length<10)continue;const [,tx,ty]=f.match(/dem_(\d+)_(\d+)/).map(Number),I=png(b);for(let y=0;y<256;y++)for(let x=0;x<256;x++){const X=tx*256+x-X0,V=ty*256+y-Y00;if(X<0||V<0||X>=FW||V>=FH)continue;const i=(y*I.w+x)*I.bp,v=I.o[i]*65536+I.o[i+1]*256+I.o[i+2];if(v===8388608)continue;E[V*FW+X]=Math.max(0,(v>8388608?v-16777216:v)*.01);}}
const SC=.75,w=Math.round(FW*SC),h=Math.round(FH*SC),px=Buffer.alloc((w*3+1)*h);
const at=(x,y)=>{x=Math.max(0,Math.min(FW-1,x));y=Math.max(0,Math.min(FH-1,y));return E[y*FW+x];};
let land=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){let s=0,n=0,q=0;for(let j=0;j<2;j++)for(let i=0;i<2;i++){const v=at(Math.floor((x+(i+.5)/2)/SC),Math.floor((y+(j+.5)/2)/SC));q++;if(v>=0){s+=v;n++;}}
  const p=y*(w*3+1)+1+x*3;if(!n)continue;land++;const e=s/n,cx=Math.round((x+.5)/SC),cy=Math.round((y+.5)/SC),g=(a,b)=>Math.max(0,at(a,b));
  const dx=(g(cx+1,cy)-g(cx-1,cy))/890,dy=(g(cx,cy+1)-g(cx,cy-1))/890,z=3.2,nx=-dx*z,ny=-dy*z,nl=Math.hypot(nx,ny,1),sh=(nx*-.55+ny*-.55+.63)/nl;
  px[p]=Math.max(1,Math.min(255,Math.round(e/10)+1));px[p+1]=Math.round(Math.max(0,Math.min(1,sh))*63)*4;px[p+2]=Math.round(n/q*4)*63;}
const crcT=[...Array(256)].map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;}),crc=b=>{let c=0xffffffff;for(const x of b)c=crcT[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
const ch=(t,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const q=Buffer.concat([Buffer.from(t,'latin1'),d]),c=Buffer.alloc(4);c.writeUInt32BE(crc(q));return Buffer.concat([l,q,c]);},hd=Buffer.alloc(13);hd.writeUInt32BE(w,0);hd.writeUInt32BE(h,4);hd[8]=8;hd[9]=2;
/* 行ごとに、前の画素との差にして縮める */
const fl=Buffer.alloc(px.length);for(let y=0;y<h;y++){const o=y*(w*3+1);fl[o]=1;for(let x=0;x<w*3;x++)fl[o+1+x]=px[o+1+x]-(x>=3?px[o+1+x-3]:0);}
fs.writeFileSync(path.join(ROOT,'data/season-map.png'),Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ch('IHDR',hd),ch('IDAT',zlib.deflateSync(fl,{level:9})),ch('IEND',Buffer.alloc(0))]));
const J={y0:Y0,n:N,built:new Date(last).toISOString().slice(0,10),map:{w,h,x:X0,y:Y00,s:SC},st:out,kou};
/* 主な地点のほかは、記録を別のファイルに分ける（選んだときだけ読む） */
const sub=path.join(ROOT,'data/season');fs.mkdirSync(sub,{recursive:true});for(const f of fs.readdirSync(sub))if(/^\d+_\d+\.json$/.test(f))fs.unlinkSync(path.join(sub,f));
for(const o of out)if(!o.m){fs.writeFileSync(path.join(sub,o.k+'.json'),JSON.stringify({t:o.t,d:o.d}));o.h=o.d?1:0;delete o.t;delete o.d;}
fs.writeFileSync(path.join(ROOT,'data/season.json'),JSON.stringify(J));
console.log('地点',out.length,'外した',drop,'候',kou.length,'地図',w,h,'陸',land,'大きさKB',[ 'season.json','season-map.png'].map(f=>Math.round(fs.statSync(path.join(ROOT,'data',f)).size/1024)));
const z=out.find(o=>o.n==='札幌');console.log(JSON.stringify({e:z.e,p:z.p,ws:z.ws,we:z.we,t:z.t.slice(-5),d:z.d.slice(-5)}));
for(const o of out)if(o.p)console.log(o.n,JSON.stringify(o.p),JSON.stringify(o.ice||''));
for(const o of out)if(!o.m){const j=JSON.parse(fs.readFileSync(path.join(sub,o.k+'.json')));o.t=j.t;o.d=j.d;}
console.log(out.filter(o=>!o.d).map(o=>o.n),out.map(o=>o.n+':'+o.t.filter(x=>x==null).length+'/'+(o.d?o.d.filter(x=>x==null).length:'-')).join(' '));console.log(kou[0],kou[65],kou[71]);
