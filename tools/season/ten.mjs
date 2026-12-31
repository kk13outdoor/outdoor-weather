/* 気象台22か所の、2015年7月〜2025年の毎日の最高・最低気温と最深積雪（10年分） */
import fs from 'fs';const SD='file:///'+process.argv[2]+'/',st=JSON.parse(fs.readFileSync(process.argv[2]+'/season/raw/stations.json')).filter(s=>s.s),F=process.argv[2]+'/sea2/ten.json',O=fs.existsSync(F)?JSON.parse(fs.readFileSync(F)):{};
const cl=c=>c.replace(/<[^>]+>/g,'').trim(),num=s=>{if(s==null)return null;if(s==='--')return 0;if(/\]|×|\/\/\/|#/.test(s)||s==='')return null;const m=s.match(/^-?\d+(\.\d+)?/);return m?+m[0]:null;};
const L=[];for(const s of st)for(let y=2015;y<=2024;y++)for(let m=y===2015?7:1;m<=12;m++)if(!O[`${s.k}_${y}_${m}`])L.push([s,y,m]);
let i=0,ng=0;await Promise.all(Array.from({length:4},async()=>{while(i<L.length){const [s,y,m]=L[i++],[p,b]=s.k.split('_');let ok=0;for(let t=0;t<3&&!ok;t++)try{const r=await fetch(`https://www.data.jma.go.jp/stats/etrn/view/daily_s1.php?prec_no=${p}&block_no=${b}&year=${y}&month=${m}&day=&view=`,{headers:{'User-Agent':'season-check/1.0'}});if(!r.ok)throw 0;const h=await r.text(),v=[];
 for(const q of h.matchAll(/<tr class="mtx"[^>]*>([^]*?)<\/tr>/g)){const c=[...q[1].matchAll(/<td[^>]*>([^]*?)<\/td>/g)].map(x=>cl(x[1]));if(!/^\d+$/.test(c[0]||'')||c.length<21)continue;v[+c[0]-1]=[c[7]==='--'?null:num(c[7]),c[8]==='--'?null:num(c[8]),num(c[18])];}
 if(v.length<28)throw 0;O[`${s.k}_${y}_${m}`]=v;ok=1;}catch(e){await new Promise(r=>setTimeout(r,1500));}if(!ok)ng++;if(i%300===0)fs.writeFileSync(F,JSON.stringify(O));}}));
fs.writeFileSync(F,JSON.stringify(O));console.log('地点',st.length,'月',Object.keys(O).length,'取れなかった',ng);
