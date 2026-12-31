/* 花・虫・鳥の累年表を全部読み、北海道の「平年値」と、最後の年を取り出す（ファイルは保存せず、結果だけ残す） */
import fs from 'fs';import {pdfText,lines} from './pdf.mjs';
const I=`009 あじさい開花|030 あんず開花|012 いちょう発芽|014 いちょう落葉|001 うめ開花|016 かえで落葉|036 からまつ発芽|050 しば発芽|052 しろつめくさ開花|053 すいせん開花|011 すすき開花|054 すみれ開花|003 たんぽぽ開花|062 チューリップ開花|071 ひがんざくら開花|006 やまつつじ開花|008 やまはぎ開花|090 ライラック開花|091 りんご開花|095 あきあかね初見|025 あぶらぜみ初鳴|018 うぐいす初鳴|097 えんまこおろぎ初鳴|099 かっこう初鳴|021 きあげは初見|102 くさぜみ|023 しおからとんぼ初見|111 つくつくほうし初鳴|019 つばめ初見|022 とのさまがえる初見|113 にいにいぜみ初鳴|114 にほんあまがえる初鳴|115 にほんあまがえる初見|116 はるぜみ初鳴|026 ひぐらし初鳴|017 ひばり初鳴|024 ほたる初見|119 みんみんぜみ初鳴|027 もず初鳴|020 もんしろちょう初見`.split('|').map(x=>x.split(' '));
const R={};let i=0;await Promise.all(Array.from({length:3},async()=>{while(i<I.length){const [n,t]=I[i++];try{const o={},yr={};let head=null;for(const l of lines(await pdfText('https://www.data.jma.go.jp/sakura/data/pdf/'+n+'.pdf'))){const s=l.map(x=>x[1]).join(' ');if(/^番号/.test(s)){head=s.split(/\s+/).filter(x=>x!=='rm').slice(2);continue;}
  const m=/^(4[0-4]\d)\s+(\S+?)[　\s]/.exec(s);if(!m||!head)continue;let q=s.slice(s.indexOf(m[2])+m[2].length).replace(/　/g,' ').trim().split(/\s+/),v=[];for(let k=0;k<q.length;){if(q[k]==='-'){v.push(null);k+=q[k+1]==='-'?2:1;}else{v.push(q[k]);k+=2;}}
  (yr[m[2]]??=[]).push([head,s]);}
  R[t]=yr;}catch(e){console.log('×',n,t,e.message);}}}));
const out={};for(const t in R)for(const st in R[t]){const [h,s]=R[t][st].at(-1);if(!h.includes('平年値'))continue;const ny=h.indexOf('平年値'),b=s.replace(/^\d+\s+\S+?[　]+/,'').replace(/　/g,' ').trim();
  /* 年ごとの欄は「月日 rm」か「- -」、そのあと平年値 */
  const tk=b.split(/\s+/);let k=0,vals=[];for(let j=0;j<=ny;j++){if(tk[k]==='-'){vals.push(null);k+=2;}else{vals.push(tk[k]);k+=2;}}
  const nor=vals[ny];if(nor&&/^\d{3,4}$/.test(nor)){const y={};h.slice(0,ny).forEach((a,j)=>{if(vals[j])y[a]=vals[j];});(out[t]??={})[st]={nor,y};}}
fs.writeFileSync(new URL('phen.json',import.meta.url),JSON.stringify(out));for(const t in out)console.log(t,Object.entries(out[t]).map(([s,v])=>s+v.nor+'('+Object.keys(v.y).at(-1)+')').join(' '));
