/* ホーム画面への追加と、圏外での表示。
   - Service Worker（sw.js）は、版の文字（NV）を付けて登録する。版が変わると新しい sw.js になり、古い版のファイルは全部消える
   - 手元の確認用サーバー（localhost）では、直したファイルがすぐ見えるように、?sw=1 を付けたときだけ使う */
(()=>{'use strict';
const local=/^(localhost|127\.0\.0\.1)$/.test(location.hostname),on=!local||/[?&]sw=1/.test(location.search);
if('serviceWorker' in navigator&&on)addEventListener('load',()=>{navigator.serviceWorker.register('sw.js?v='+window.NV,{updateViaCache:'none'}).catch(()=>{});});

/* 登録したスポットや★を、端末の空きが減ったときなどに自動で消されにくくするよう、ブラウザに頼む。Firefox は確認の窓が出るので頼まない */
if(navigator.storage&&navigator.storage.persist&&!/Firefox/.test(navigator.userAgent))navigator.storage.persisted().then(p=>p||navigator.storage.persist()).catch(()=>{});

/* 圏外の帯 */
const bar=document.createElement('p');bar.className='noff';bar.setAttribute('role','status');bar.textContent='圏外です。最後に取得した予報と、保存した山・ゲレンデの情報を表示しています。';
const net=()=>{if(navigator.onLine)bar.remove();else document.body.prepend(bar);};
addEventListener('online',net);addEventListener('offline',net);net();

/* ホーム画面のアプリは開いたままになりやすい。日付が変わっていたら、開き直したときに読み込み直す（入力中の画面があるときは待つ） */
const day=()=>new Date(Date.now()+9*36e5).toISOString().slice(0,10),d0=day();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&navigator.onLine&&day()!==d0&&!document.querySelector('dialog[open]'))location.reload();});

/* ☰メニューの下に「ホーム画面に追加」。対応しているブラウザだけ */
const list=document.querySelector('#navList');let ask=null;
const btn=document.createElement('button');btn.type='button';btn.className='btn nadd';btn.textContent='ホーム画面に追加';btn.hidden=true;
if(list)list.after(btn);
const app=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;btn.hidden=false;});
addEventListener('appinstalled',()=>{btn.hidden=true;});
/* iPhone・iPad は、ボタンからは追加できないので、やり方を出す */
const ios=/iPhone|iPad/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
if(ios&&!app)btn.hidden=false;
btn.onclick=async()=>{if(ask){ask.prompt();await ask.userChoice.catch(()=>{});ask=null;btn.hidden=true;return;}btn.textContent='共有ボタン（□に↑）→「ホーム画面に追加」';};
})();
