import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
const read = name => readFile(new URL('../public/'+name,import.meta.url),'utf8');
test('guest landing and sitemap expose the public strategy guide', async () => {
  const [home, guide, sitemap] = await Promise.all(['index.html','oyun-rehberi.html','sitemap.xml'].map(read));
  assert.match(home, /id="login-gate"[\s\S]*href="\/oyun-rehberi\.html"[\s\S]*id="nasil-oynanir"/);
  assert.match(sitemap, /<loc>https:\/\/heroauction\.com\.tr\/oyun-rehberi\.html<\/loc>/);
  assert.match(guide, /rel="canonical" href="https:\/\/heroauction\.com\.tr\/oyun-rehberi\.html"/);
  assert.doesNotMatch(guide, /<script|name="robots"[^>]*noindex|<form/i);
  for (const match of guide.matchAll(/href="#([^"]+)"/g)) assert.ok(guide.includes('id="'+match[1]+'"'));
  for (const match of guide.matchAll(/(?:src|href)="\/(images\/[^"]+|oyun-rehberi\.css)"/g)) await access(new URL('../public/'+match[1],import.meta.url));
});
test('guide has distinct practical sections, accessible visual examples and live-site navigation', async () => {
  const [guide,css] = await Promise.all(['oyun-rehberi.html','oyun-rehberi.css'].map(read));
  for (const id of ['ilk-mac','butce','roller','dizilis','komutan','mac-sonu','sorular']) {
    assert.match(guide,new RegExp('<section id="'+id+'">'));
    assert.ok(guide.includes('href="#'+id+'"'));
  }
  assert.equal((guide.match(/<h1>/g)||[]).length,1);
  assert.match(guide, /7 \+ 5 \+ 3 \+ 3 \+ 2 = 20/);
  assert.match(guide, /4 \+ 4 \+ 3 \+ 4 \+ 2 = 17/);
  for (const name of ['auction','formation','battle']) {
    const image = guide.match(new RegExp('<img[^>]+src="/images/screenshots/'+name+'\\.jpg"[^>]*>'))?.[0];
    assert.ok(image && /alt="[^"]+"/.test(image), name);
    await access(new URL('../public/images/screenshots/'+name+'.jpg',import.meta.url));
  }
  assert.match(guide, /href="\/privacy"/);
  assert.match(guide, /href="\/"[^>]*>Hero Auction'ı aç/);
  assert.match(css, /@media\(max-width:520px\)/);
});
