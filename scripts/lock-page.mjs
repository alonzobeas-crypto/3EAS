#!/usr/bin/env node
// Password-lock a static HTML page for a public repo.
// The page is encrypted (AES-256-GCM, key from PBKDF2-SHA256, 600k rounds); only ciphertext is committed.
// Without the password the source can't be read, even on GitHub.
//
//   PAGE_PASSWORD='…' node scripts/lock-page.mjs <in.html> <out.html> [--title "Shown on the gate"]
//   … --watermark "DEMO · 3EAS CORTEX"   tiles that text over the page (inside the encryption, so it can't be
//     stripped from the public file). Re-locking replaces an earlier watermark instead of stacking it.
//   PAGE_PASSWORD='…' node scripts/lock-page.mjs --unlock <locked.html> <out.html>   (get the editable source back)
//
// One password per folder: the gate keeps it in sessionStorage (this tab only), so every locked page
// in the same folder opens without asking again.
import { readFileSync, writeFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';

const [inp, out] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const ti = process.argv.indexOf('--title');
const title = ti > 0 ? process.argv[ti + 1] : 'ACCESS CODE REQUIRED';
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
body{margin:0;background:#0a1fd6;color:#fff;font:24px/1.3 VT323,ui-monospace,monospace;display:grid;place-items:center;text-shadow:2px 2px 0 #0006;overflow:hidden}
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
@media (prefers-reduced-motion:reduce){body::after{animation:none;display:none}}
</style>
</head>
<body>
<div class="osd l" aria-hidden="true">STOP ■</div><div class="osd r" aria-hidden="true">CH 03</div>
<form id="f" autocomplete="off">
  <h1>${esc(title)}</h1>
  <label for="p">ENTER ACCESS CODE</label>
  <input id="p" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" autofocus required>
  <button type="submit">ENTER ▶</button>
  <div id="m" role="status"></div>
</form>
<script>
(()=>{
const D={s:"${b64(salt)}",i:"${b64(iv)}",c:"${b64(ct)}",n:${ITER}},K='lock:'+location.pathname.replace(/[^/]*$/,'');
const u=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function open(pw){
  const b=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
  const k=await crypto.subtle.deriveKey({name:'PBKDF2',salt:u(D.s),iterations:D.n,hash:'SHA-256'},b,{name:'AES-GCM',length:256},false,['decrypt']);
  const h=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u(D.i)},k,u(D.c)));
  try{sessionStorage.setItem(K,pw)}catch(_){}
  document.open();document.write(h);document.close();
}
const f=document.getElementById('f'),p=document.getElementById('p'),m=document.getElementById('m');
const saved=(()=>{try{return sessionStorage.getItem(K)}catch(_){return null}})();
if(saved)open(saved).catch(()=>{try{sessionStorage.removeItem(K)}catch(_){}});
f.addEventListener('submit',async e=>{
  e.preventDefault();m.textContent='TRACKING…';
  try{await open(p.value.trim().toLowerCase())}catch(_){m.textContent='ACCESS DENIED. CHECK CODE.';p.select()}
});
})();
</script>
</body>
</html>
`);
console.log(`locked ${inp} -> ${out} (${ct.length} bytes ciphertext)`);
