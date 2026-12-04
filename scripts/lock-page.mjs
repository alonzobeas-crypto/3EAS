#!/usr/bin/env node
// Password-lock a static HTML page for a public repo.
// The page is encrypted (AES-256-GCM, key from PBKDF2-SHA256, 600k rounds); only ciphertext is committed.
// Without the password the source can't be read, even on GitHub.
//
//   PAGE_PASSWORD='…' node scripts/lock-page.mjs <in.html> <out.html> [--title "Shown on the gate"]
//   … --watermark "DEMO · 3EAS CORTEX"   tiles that text over the page (inside the encryption, so it can't be
//     stripped from the public file). Re-locking replaces an earlier watermark instead of stacking it.
//   … --nda "3EAS CORTEX"   turns the gate into a click-through NDA: viewer types their name and ticks
//     "I agree" before the code works; their name + date then replace the corner badge on every page.
//     Static site = no server-side record of who agreed. Not a substitute for a signed NDA.
//   PAGE_PASSWORD='…' node scripts/lock-page.mjs --unlock <locked.html> <out.html>   (get the editable source back)
//
// One password per folder: the gate keeps it in sessionStorage (this tab only), so every locked page
// in the same folder opens without asking again.
import { readFileSync, writeFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';

const [inp, out] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const ti = process.argv.indexOf('--title');
const title = ti > 0 ? process.argv[ti + 1] : 'ACCESS CODE REQUIRED';
const ni = process.argv.indexOf('--nda');
const party = ni > 0 ? process.argv[ni + 1] : '';
const ci = process.argv.indexOf('--contact');
const contact = ci > 0 ? process.argv[ci + 1] : '';
const pw = (process.env.PAGE_PASSWORD || '').trim().toLowerCase(); // the gate lowercases what's typed (phone keyboards capitalise)
if (!inp || !out || !pw) { console.error('usage: PAGE_PASSWORD=… node scripts/lock-page.mjs in.html out.html [--title …]'); process.exit(1); }

const ITER = 600000;
const enc = new TextEncoder();
if (process.argv.includes('--unlock')) {
  const L = readFileSync(inp, 'utf8');
  const g = k => L.match(new RegExp(k + ':"([^"]+)"'))[1];
  const n = +L.match(/,n:(\d+)\}/)[1];
  const fromB64 = s => new Uint8Array(Buffer.from(s, 'base64'));
  const b = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: fromB64(g('s')), iterations: n, hash: 'SHA-256' }, b, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  try {
    writeFileSync(out, new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(g('i')) }, k, fromB64(g('c')))));
  } catch { console.error('wrong password'); process.exit(1); }
  console.log(`unlocked ${inp} -> ${out}`); process.exit(0);
}
let html = readFileSync(inp, 'utf8').replace(/\n?<!--wm-->[\s\S]*?<!--\/wm-->/g, '');
const wi = process.argv.indexOf('--watermark');
if (wi > 0) {
  const t = process.argv[wi + 1].replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  const tile = `<svg xmlns='http://www.w3.org/2000/svg' width='760' height='460'><text x='380' y='240' transform='rotate(-24 380 230)' font-family='VT323,monospace' font-size='26' letter-spacing='4' text-anchor='middle' fill='rgba(255,255,255,.08)' stroke='rgba(0,0,0,.08)' stroke-width='1'>${t}</text></svg>`;
  const wm = `\n<!--wm--><div aria-hidden="true" style="position:fixed;inset:0;z-index:2147483646;pointer-events:none;background:url(&quot;data:image/svg+xml,${encodeURIComponent(tile)}&quot;) 0 0/760px 460px repeat"></div><div role="note" style="position:fixed;right:10px;bottom:10px;z-index:2147483647;pointer-events:none;font:18px/1 VT323,ui-monospace,monospace;letter-spacing:.08em;color:#fff;background:rgba(5,6,15,.82);border:1px solid #ff2e88;padding:6px 10px">${t}</div><!--/wm-->\n`;
  html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, wm + '</body>') : html + wm;
}
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(html)));
const b64 = u => Buffer.from(u).toString('base64');
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

writeFileSync(out, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="author" content="3EAS CORTEX · 3eascortex.com">
<!-- Designed & built by 3EAS CORTEX · https://3eascortex.com · © 2026 -->
<title>STANDBY</title>
<meta name="theme-color" content="#0a1fd6">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=VT323&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;background:#0a1fd6;color:#fff;font:24px/1.3 VT323,ui-monospace,monospace;display:grid;place-items:center;text-shadow:2px 2px 0 #0006;overflow-x:hidden;padding:${party ? '80px 0 40px' : '0'}}
body::before{content:"";position:fixed;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,#0003 0 2px,transparent 2px 4px);z-index:2}
body::after{content:"";position:fixed;left:0;right:0;height:14%;pointer-events:none;background:linear-gradient(#fff0,#ffffff30 40%,#ffffff10 60%,#fff0);animation:roll 5s linear infinite;z-index:1}
@keyframes roll{from{top:-15%}to{top:105%}}
.osd{position:fixed;top:5vh;font-size:clamp(22px,4vw,34px)}.l{left:6vw}.r{right:6vw}
form{position:relative;z-index:3;width:min(440px,88vw)}
h1{font:inherit;font-size:clamp(30px,6vw,46px);margin:0 0 18px;letter-spacing:.04em}
label{display:block;margin-bottom:8px}
input{width:100%;font:inherit;font-size:30px;letter-spacing:.2em;padding:6px 12px;background:#06128a;color:#fff;border:2px solid #fff;border-radius:0}
input:focus{outline:3px solid #3ff3ff;outline-offset:2px}
button{margin-top:14px;font:inherit;font-size:26px;padding:6px 20px;background:transparent;color:#fff;border:2px solid #fff;cursor:pointer}
button:hover,button:focus-visible{background:#fff;color:#0a1fd6;outline:none}
#m{min-height:1.4em;margin-top:12px;color:#ffd400}
.reset{margin:6px 0 0;font-size:20px;color:#c9d0ff;text-shadow:none}.reset a{color:#3ff3ff;white-space:nowrap}
.nda{font:19px/1.35 VT323,ui-monospace,monospace;background:#06128a;border:2px solid #fff;padding:12px 14px;max-height:42vh;overflow:auto;margin:0 0 16px;text-shadow:none}
.nda b{display:block;color:#ffd400;letter-spacing:.06em;margin-bottom:6px}
.nda ol{margin:6px 0 8px;padding-left:22px}.nda li{margin:3px 0}
.nda p{margin:6px 0 0;color:#c9d0ff}
#nm{letter-spacing:.04em;margin-bottom:14px}
.agree{display:flex;gap:12px;align-items:flex-start;font-size:21px;margin:2px 0 16px;cursor:pointer}
.agree input{width:26px;height:26px;flex:none;margin:2px 0 0;accent-color:#ff2e88}
@media (prefers-reduced-motion:reduce){body::after{animation:none;display:none}}
</style>
</head>
<body>
<div class="osd l" aria-hidden="true">STOP ■</div><div class="osd r" aria-hidden="true">CH 03</div>
<form id="f" autocomplete="off" novalidate>
  <h1>${esc(title)}</h1>
  ${party ? `<div class="nda" role="document" aria-label="Confidentiality agreement" tabindex="0">
    <b>CONFIDENTIAL · NON-DISCLOSURE</b>
    By entering, you agree that:
    <ol>
      <li>Everything behind this screen (designs, copy, concepts, code and video) is confidential work of ${esc(party)}.</li>
      <li>You won't share, screenshot, screen-record, download or describe it to anyone, or post about it, without ${esc(party)}'s written OK.</li>
      <li>You won't share the access code.</li>
      <li>You'll use it only to review it with ${esc(party)}.</li>
      <li>This lasts until ${esc(party)} makes the work public or releases you in writing.</li>
    </ol>
    <p>Your name and today's date are stamped on every page you view.</p>
  </div>
  <label for="nm">YOUR FULL NAME</label>
  <input id="nm" type="text" autocomplete="name" required>
  <label class="agree"><input id="ok" type="checkbox" required> <span>I HAVE READ AND AGREE TO THE TERMS ABOVE</span></label>` : ''}
  <label for="p">ENTER ACCESS CODE</label>
  <input id="p" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" ${party ? '' : 'autofocus '}required>
  <button type="submit">ENTER ▶</button>
  <div id="m" role="status"></div>
  ${contact ? `<p class="reset">ACCESS CODE RESETS EVERY 24 HOURS.<br>NEED THE CURRENT ONE? CONTACT<br><a href="mailto:${esc(contact)}">${esc(contact)}</a></p>` : ''}
</form>
<script>
(()=>{
const D={s:"${b64(salt)}",i:"${b64(iv)}",c:"${b64(ct)}",n:${ITER}},K='lock:'+location.pathname.replace(/[^/]*$/,''),NDA=${party ? 'true' : 'false'};
const get=k=>{try{return sessionStorage.getItem(k)}catch(_){return null}},put=(k,v)=>{try{sessionStorage.setItem(k,v)}catch(_){}};
function stamp(){const w=get(K+':who');if(!NDA||!w)return;const t=JSON.parse(w).t;
  let i=0;const go=()=>{const n=[...document.querySelectorAll('[role=note]')].pop();if(n&&n.textContent!==t)n.textContent=t;return n};
  const iv=setInterval(()=>{if(go()&&++i>8||i>60)clearInterval(iv);else if(!go())i++},100);go();}
const u=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function open(pw){
  const b=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
  const k=await crypto.subtle.deriveKey({name:'PBKDF2',salt:u(D.s),iterations:D.n,hash:'SHA-256'},b,{name:'AES-GCM',length:256},false,['decrypt']);
  const h=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u(D.i)},k,u(D.c)));
  put(K,pw);
  document.open();document.write(h);document.close();stamp();
}
const f=document.getElementById('f'),p=document.getElementById('p'),m=document.getElementById('m');
const saved=get(K);
if(saved&&(!NDA||get(K+':who')))open(saved).catch(()=>{try{sessionStorage.removeItem(K)}catch(_){}});
f.addEventListener('submit',async e=>{
  e.preventDefault();
  if(NDA){const nm=document.getElementById('nm').value.trim().replace(/\\s+/g,' ');
    if(nm.length<2){m.textContent='ENTER YOUR FULL NAME.';document.getElementById('nm').focus();return}
    if(!document.getElementById('ok').checked){m.textContent='YOU MUST AGREE TO THE TERMS.';return}
    const d=new Date(),day=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    put(K+':who',JSON.stringify({t:('CONFIDENTIAL · '+nm+' · '+day).toUpperCase().slice(0,80)}));}
  m.textContent='TRACKING…';
  try{await open(p.value.trim().toLowerCase())}catch(_){m.textContent='ACCESS DENIED. CHECK CODE.';p.select()}
});
})();
</script>
</body>
</html>
`);
console.log(`locked ${inp} -> ${out} (${ct.length} bytes ciphertext)`);
