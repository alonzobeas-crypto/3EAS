// Give every DISPATCH a read-aloud: one female voice, the same on every device.
// For each post in posts.json whose text has no matching MP3 yet (new post, or the text
// changed), the post is turned into speech, saved to dispatch-audio/<id>.mp3, and the post
// gets "audio": "dispatch-audio/<id>.mp3?v=<hash>" so the site shows a play button.
//
// Provider: whichever key is set (OpenAI first, then ElevenLabs). No key = explain and exit 0.
//   OPENAI_API_KEY      gpt-4o-mini-tts, voice "nova", steered by VOICE_STYLE below
//   ELEVENLABS_API_KEY  eleven_multilingual_v2, voice ELEVEN_VOICE_ID (default: Rachel)
// Run by .github/workflows/dispatch-voice.yml whenever posts.json changes, or by hand:
//   node scripts/dispatch-voice.mjs --dry-run      show the text each post would be read as
//   node scripts/dispatch-voice.mjs --force 2      re-voice post 2 even if unchanged
// To use your own processed take (Ableton etc.), overwrite dispatch-audio/<id>.mp3 and
// commit; it is only regenerated if the post's text changes.
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const ROOT = new URL('../', import.meta.url);
const POSTS = new URL('posts.json', ROOT);
const DIR = new URL('dispatch-audio/', ROOT);
const MANIFEST = new URL('dispatch-audio/manifest.json', ROOT);

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const fi = args.indexOf('--force');
const FORCE = fi >= 0 ? String(args[fi + 1]) : null;

const VOICE_STYLE = 'A calm, low, slightly cold female voice reading an intercepted late-night pirate radio ' +
  'transmission. Unhurried, deliberate pauses at line breaks, no smile in the voice, no announcer energy. ' +
  'Noir. Intimate, like she is close to the microphone.';

const OPENAI = process.env.OPENAI_API_KEY;
const ELEVEN = process.env.ELEVENLABS_API_KEY;
const ELEVEN_VOICE = process.env.ELEVEN_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';

function toSpeech(p) {
  let t = String(p.body || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h\d|li)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&lsquo;/g, "'").replace(/&[a-z]+;/g, ' ');
  // terminal-style markers read badly aloud: "// 3EAS_CORTEX :: X" -> "3EAS CORTEX. X"
  t = t.replace(/[ \t]*\/\/[ \t]*/g, ' ').replace(/[ \t]*::[ \t]*/g, '. ').replace(/_/g, ' ');
  t = t.split('\n').map(s => s.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const title = String(p.title || '').replace(/\s*\/\/\s*/g, '. ').replace(/_/g, ' ');
  return `${title}.\n\n${t}`;
}

// providers cap input length; split on paragraph / line boundaries
function chunks(text, max = 3800) {
  const out = []; let cur = '';
  for (const para of text.split(/\n\n/)) {
    const piece = (cur ? '\n\n' : '') + para;
    if ((cur + piece).length <= max) { cur += piece; continue; }
    if (cur) out.push(cur);
    if (para.length <= max) { cur = para; continue; }
    cur = '';
    for (const line of para.split('\n')) {
      if ((cur + '\n' + line).length > max && cur) { out.push(cur); cur = line; } else cur = cur ? cur + '\n' + line : line;
    }
  }
  if (cur) out.push(cur);
  return out;
}

async function synth(text) {
  if (OPENAI) {
    const r = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${OPENAI}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice: 'nova', input: text, instructions: VOICE_STYLE, response_format: 'mp3' }),
    });
    if (!r.ok) throw new Error(`OpenAI ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return Buffer.from(await r.arrayBuffer());
  }
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${ELEVEN_VOICE}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': ELEVEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.6, similarity_boost: 0.75, style: 0.15 } }),
  });
  if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return Buffer.from(await r.arrayBuffer());
}

const data = JSON.parse(fs.readFileSync(POSTS, 'utf8'));
const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
const provider = OPENAI ? 'openai' : ELEVEN ? 'elevenlabs' : null;
let changed = false;

for (const p of data.posts || []) {
  const text = toSpeech(p);
  const hash = createHash('sha1').update(text).digest('hex').slice(0, 10);
  const file = new URL(`${p.id}.mp3`, DIR);
  const fresh = manifest[p.id] === hash && fs.existsSync(file);
  if (fresh && FORCE !== String(p.id)) {
    const want = `dispatch-audio/${p.id}.mp3?v=${hash}`;
    if (p.audio !== want) { p.audio = want; changed = true; }
    continue;
  }
  if (DRY) { console.log(`--- DISP-${p.id} (${text.length} chars, ${chunks(text).length} request(s))\n${text}\n`); continue; }
  if (!provider) { console.log(`DISP-${p.id} needs a voice, but no OPENAI_API_KEY or ELEVENLABS_API_KEY is set. Skipping.`); continue; }
  console.log(`DISP-${p.id}: voicing ${text.length} chars via ${provider}…`);
  const parts = [];
  for (const c of chunks(text)) parts.push(await synth(c));
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(file, Buffer.concat(parts));   // MP3 frames concatenate cleanly
  manifest[p.id] = hash;
  p.audio = `dispatch-audio/${p.id}.mp3?v=${hash}`;
  changed = true;
  console.log(`  wrote dispatch-audio/${p.id}.mp3 (${(fs.statSync(file).size / 1024).toFixed(0)} KB)`);
}

if (changed && !DRY) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
  fs.writeFileSync(POSTS, JSON.stringify(data, null, 2) + '\n');
  console.log('posts.json updated');
} else if (!DRY) console.log('nothing to do');
