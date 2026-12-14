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
