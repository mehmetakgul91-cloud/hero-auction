import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {serveStaticAsset} from '../static-assets.js';

test('static assets compress, revalidate and change immediately after an edit',async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'hero-static-')),js=path.join(dir,'a.js'),png=path.join(dir,'a.png');
 await writeFile(js,'const x=1;\n'.repeat(500));await writeFile(png,Buffer.alloc(3000,7));
 const server=http.createServer((req,res)=>{const cg=req.url.startsWith('/cg'),file=req.url.endsWith('png')?png:js,ext=path.extname(file);
  serveStaticAsset(req,res,file,{ext,type:'x/y',cacheControl:'no-store',variant:cg?'cg':'web',transform:cg&&ext==='.js'?s=>s.replaceAll('x','y'):null}).catch(()=>res.destroy());});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.close();server.closeAllConnections();});
 const get=(url,headers={})=>fetch(`http://127.0.0.1:${server.address().port}${url}`,{headers});
 const first=await get('/a.js');assert.equal(first.status,200);assert.equal(first.headers.get('content-encoding'),'gzip');assert.equal(first.headers.get('cache-control'),'no-cache');assert.match(await first.text(),/^const x=1/);
 const plain=await get('/a.js',{'Accept-Encoding':'identity'});assert.equal(plain.headers.get('content-encoding'),null);assert.match(await plain.text(),/^const x=1/);
 const etag=first.headers.get('etag'),again=await get('/a.js',{'If-None-Match':etag});assert.equal(again.status,304);assert.equal(await again.text(),'');
 assert.match(await (await get('/cg/a.js',{'If-None-Match':etag})).text(),/^const y=1/,'variant body is served');
 const image=await get('/a.png');assert.equal(image.headers.get('content-encoding'),null);assert.equal((await image.arrayBuffer()).byteLength,3000);
 assert.equal((await get('/a.png',{'If-None-Match':image.headers.get('etag')})).status,304);
 await writeFile(js,'const z=2;');const edited=await get('/a.js',{'If-None-Match':etag});assert.equal(edited.status,200);assert.equal(await edited.text(),'const z=2;');
});
