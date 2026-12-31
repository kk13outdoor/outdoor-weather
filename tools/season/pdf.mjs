/* 気象庁の生物季節観測 累年表（PDF）から、文字と位置をメモリーの中だけで取り出す */
import zlib from 'node:zlib';
export async function pdfText(u){
  const r=await fetch(u,{headers:{'User-Agent':'season-check/1.0'}});if(!r.ok)throw new Error(r.status);const b=Buffer.from(await r.arrayBuffer()),s=b.toString('latin1'),obj={};
  const put=(n,h,d)=>obj[n]={h,d};
  for(const m of s.matchAll(/(\d+) 0 obj([^]*?)endobj/g)){const t=m[2],k=t.indexOf('stream');if(k<0){put(+m[1],t,null);continue;}const h=t.slice(0,k),st=m.index+m[0].indexOf('stream')+6;let a=st;if(s[a]==='\r')a++;if(s[a]==='\n')a++;const e=s.lastIndexOf('endstream',m.index+m[0].length);let d=b.subarray(a,e);if(/FlateDecode/.test(h))try{d=zlib.inflateSync(d,{finishFlush:zlib.constants.Z_SYNC_FLUSH});}catch(x){d=null;}put(+m[1],h,d);
    if(d&&/ObjStm/.test(h)){const N=+/\/N (\d+)/.exec(h)[1],F=+/\/First (\d+)/.exec(h)[1],q=d.toString('latin1'),ix=q.slice(0,F).trim().split(/\s+/).map(Number);for(let i=0;i<N;i++)put(ix[i*2],q.slice(F+ix[i*2+1],i+1<N?F+ix[i*2+3]:undefined),null);}}
  const ref=(h,k)=>{const m=new RegExp('/'+k+'\\s+(\\d+) 0 R').exec(h);return m?+m[1]:null;},cm={};
  const cmap=n=>{if(cm[n])return cm[n];const o={},t=obj[n].d.toString('latin1'),u=x=>{let z='';for(let i=0;i<x.length;i+=4)z+=String.fromCharCode(parseInt(x.slice(i,i+4),16));return z;};for(const m of t.matchAll(/beginbfchar([^]*?)endbfchar/g))for(const p of m[1].matchAll(/<(\w+)>\s*<(\w+)>/g))o[parseInt(p[1],16)]=u(p[2]);
    for(const m of t.matchAll(/beginbfrange([^]*?)endbfrange/g))for(const p of m[1].matchAll(/<(\w+)>\s*<(\w+)>\s*(?:<(\w+)>|\[([^\]]*)\])/g)){const a=parseInt(p[1],16),e=parseInt(p[2],16);if(p[3]){const c=parseInt(p[3],16);for(let i=a;i<=e;i++)o[i]=String.fromCharCode(c+i-a);}else [...p[4].matchAll(/<(\w+)>/g)].forEach((x,i)=>o[a+i]=u(x[1]));}return cm[n]=o;};
  const pages=[];for(const n in obj){const h=obj[n].h;if(!/\/Type\s*\/Page\b(?!s)/.test(h))continue;let res=h;const rr=ref(h,'Resources');if(rr)res=obj[rr].h;let fd=/\/Font\s*<<([^]*?)>>/.exec(res);const fr=ref(res,'Font');const ft=fd?fd[1]:fr?obj[fr].h:'',F={};for(const m of ft.matchAll(/\/(\S+)\s+(\d+) 0 R/g)){const f=obj[+m[2]].h,t=ref(f,'ToUnicode');F[m[1]]={two:/Type0/.test(f),c:t?cmap(t):null};}
    const cs=/\/Contents\s*(\[[^\]]*\]|\d+ 0 R)/.exec(h)[1].match(/\d+(?= 0 R)/g).map(x=>obj[+x].d).filter(Boolean),t=Buffer.concat(cs).toString('latin1'),out=[];let f=null,x=0,y=0,lx=0,ly=0,sc=1;
    for(const m of t.matchAll(/\/(\S+)\s+([\d.]+)\s+Tf|([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) Tm|([-\d.]+) ([-\d.]+) T[dD]|(\[(?:[^\]\\]|\\.)*\])\s*TJ|(\((?:[^()\\]|\\.)*\)|<[0-9A-Fa-f\s]*>)\s*Tj|\bBT\b/g)){
      if(m[0]==='BT'){x=y=0;sc=1;}else if(m[1]){f=F[m[1]];}else if(m[3]!=null){sc=+m[3];x=+m[7];y=+m[8];}else if(m[9]!=null){x+=+m[9]*sc;y+=+m[10]*sc;}
      else{let z='';for(const p of (m[11]||m[12]).matchAll(/<([0-9A-Fa-f\s]*)>|\(((?:[^()\\]|\\.)*)\)/g)){let cs=[];if(p[1]!=null){const w=f&&f.two?4:2,q=p[1].replace(/\s/g,'');for(let i=0;i<q.length;i+=w)cs.push(parseInt(q.slice(i,i+w),16));}else{const q=p[2].replace(/\\(\d{1,3}|.)/g,(a,c)=>/^\d/.test(c)?String.fromCharCode(parseInt(c,8)):({n:'\n',r:'\r',t:'\t',b:'\b',f:'\f'}[c]||c));if(f&&f.two)for(let i=0;i<q.length;i+=2)cs.push(q.charCodeAt(i)*256+q.charCodeAt(i+1));else cs=[...q].map(c=>c.charCodeAt(0));}
        z+=cs.map(c=>f&&f.c&&f.c[c]!=null?f.c[c]:f&&!f.two?String.fromCharCode(c):'?').join('');}if(z.trim())out.push([x,y,z]);}}
    pages.push(out);}
  return pages;}
export const lines=P=>P.flatMap(pg=>{const L={};for(const [x,y,z] of pg){const k=Object.keys(L).find(k=>Math.abs(k-y)<3)??y;(L[k]??=[]).push([x,z]);}return Object.keys(L).map(Number).sort((a,b)=>b-a).map(k=>L[k].sort((a,b)=>a[0]-b[0]));});
if(process.argv[2]){const P=await pdfText('https://www.data.jma.go.jp/sakura/data/pdf/'+process.argv[2]+'.pdf');console.log('頁',P.length);for(const l of lines(P).slice(0,+process.argv[3]||30))console.log(l.map(([x,z])=>z).join(' ').slice(0,260));}
