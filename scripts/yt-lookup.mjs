// List the title and channel of every YouTube video linked on the site (ticker in
// index.html + feed/videos.json), via YouTube's public oEmbed endpoint (no API key).
// Run by .github/workflows/yt-lookup.yml (manual). Output: one tab-separated line per
// video: id, channel, title, where. Read it from the job log.
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const feed = JSON.parse(fs.readFileSync(new URL('../feed/videos.json', import.meta.url), 'utf8')).videos || [];
const seen = new Map();
for (const m of html.matchAll(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{11})/g)) seen.set(m[1], 'ticker');
for (const v of feed) if (!v.src || v.src === 'yt') seen.set(v.id, seen.has(v.id) ? 'ticker+feed' : 'feed');

console.log(`${seen.size} videos`);
for (const [id, where] of seen) {
  let author = '?', title = '?';
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`);
    if (r.ok) { const j = await r.json(); author = j.author_name; title = j.title; } else author = `HTTP ${r.status}`;
  } catch (e) { author = 'ERR ' + e.message; }
  console.log(['VID', id, author, title, where].join('\t'));
}
