import {createReadStream,promises as fsp} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzip} from 'node:zlib';
import {promisify} from 'node:util';

const gzipAsync=promisify(gzip);
const textual=new Set(['.html','.js','.css','.svg','.txt','.xml','.json']);
const texts=new Map();

async function textAsset(file,stat,variant,transform){
 const key=variant+'\0'+file,stamp=stat.size+':'+stat.mtimeMs,known=texts.get(key);
 if(known?.stamp===stamp)return known.asset;
 const asset=(async()=>{
  const source=await fsp.readFile(file);
  const raw=transform?Buffer.from(transform(source.toString('utf8'))):source;
  return {raw,gzip:await gzipAsync(raw),hash:createHash('sha256').update(raw).digest('base64url').slice(0,24)};
 })();
 texts.set(key,{stamp,asset});
 asset.catch(()=>{if(texts.get(key)?.asset===asset)texts.delete(key);});
 return asset;
}
const matches=(header,etag)=>typeof header==='string'&&header.split(',').some(v=>{const tag=v.trim();return tag==='*'||tag.replace(/^W\//,'')===etag.replace(/^W\//,'');});

// Call only after the server has validated the public path. Assets that are not
// content-addressed are stored but revalidated on every use, so a deploy is
// visible at once while unchanged files cost a bodyless 304.
export async function serveStaticAsset(req,res,file,{ext,type,cacheControl,variant='web',transform=null}){
 const stat=await fsp.stat(file);
 const headers={'Content-Type':type,'Cache-Control':cacheControl==='no-store'?'no-cache':cacheControl,'X-Content-Type-Options':'nosniff'};
 if(textual.has(ext.toLowerCase())){
  const asset=await textAsset(file,stat,variant,transform);
  const zipped=/\bgzip\b(?!\s*;\s*q=0(?:\.0*)?(?:,|\s|$))/i.test(req.headers['accept-encoding']||'')&&asset.gzip.length<asset.raw.length;
  headers.Vary='Accept-Encoding';headers.ETag=`W/"${asset.hash}"`;
  if(matches(req.headers['if-none-match'],headers.ETag)){res.writeHead(304,headers);res.end();return;}
  const body=zipped?asset.gzip:asset.raw;
  if(zipped)headers['Content-Encoding']='gzip';
  headers['Content-Length']=body.length;res.writeHead(200,headers);res.end(body);return;
 }
 headers.ETag=`W/"${stat.size.toString(36)}-${Math.trunc(stat.mtimeMs).toString(36)}"`;
 if(matches(req.headers['if-none-match'],headers.ETag)){res.writeHead(304,headers);res.end();return;}
 headers['Content-Length']=stat.size;res.writeHead(200,headers);
 const stream=createReadStream(file);
 stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
}
