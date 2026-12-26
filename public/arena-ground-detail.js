// Photographic surface for the painted arena floors. Everything here is baked
// once, when a world's painting loads, into one canvas the stage then draws
// exactly as it drew the painting: no extra work per frame, so phones keep
// their frame rate.
//  1. Detail: a neutral-grey high-pass map of a CC0 photo texture (Poly Haven,
//     see public/images/arena-themes/detail/CREDITS.md) is tiled over the
//     fight floor with soft light. Grey 128 changes nothing, so the painting
//     keeps its own colours, cracks and layout; only real-world grain is added.
//  2. Light: a soft key light from the painting's sun side and darker,
//     occluded edges, so the floor reads as lit ground instead of a flat print.
// Presentation only. If a detail map fails to load the painting is still lit.
// A theme with src:null would get the light only.
export const GROUND_DETAIL=Object.freeze({
 ruins:Object.freeze({src:'/images/arena-themes/detail/ruins-stone.webp',asset:'cobblestone_floor_001',tile:.34,strength:1,centre:[.5,.48],floor:[.36,.42],light:[-.6,-.8],warm:'255,236,196',shade:'38,44,36'}),
 savanna:Object.freeze({src:'/images/arena-themes/detail/savanna-earth.webp',asset:'mud_cracked_dry_03',tile:.42,strength:.85,centre:[.5,.48],floor:[.36,.4],light:[-.5,-.85],warm:'255,222,170',shade:'64,40,22'}),
 fjord:Object.freeze({src:'/images/arena-themes/detail/fjord-rock.webp',asset:'rocks_ground_02',tile:.3,strength:.75,centre:[.5,.5],floor:[.3,.62],light:[-.45,-.9],warm:'232,242,255',shade:'30,40,58'})
});

const size=image=>[image.naturalWidth||image.width||0,image.naturalHeight||image.height||0];

// An elliptical radial gradient fill over the whole canvas; stops are [offset, css colour].
function ellipse(ctx,{cx,cy,rx,ry},stops,w,h){
 ctx.save();ctx.translate(cx,cy);ctx.scale(1,ry/rx);
 const q=ctx.createRadialGradient(0,0,0,0,0,rx);for(const [at,colour] of stops)q.addColorStop(at,colour);
 ctx.fillStyle=q;const k=rx/ry;ctx.fillRect(-cx-2,(-cy-2)*k,w+4,(h+4)*k);ctx.restore();
}

export function bakeArenaGround({doc,image,detail=null,spec=null}){
 const [w,h]=size(image);if(!spec||!w||!h)return image;
 const canvas=doc.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext?.('2d');if(!ctx)return image;
 ctx.drawImage(image,0,0,w,h);
 const floor={cx:w*spec.centre[0],cy:h*spec.centre[1],rx:w*spec.floor[0],ry:h*spec.floor[1]};
 const [dw,dh]=detail?size(detail):[0,0];
 if(dw&&dh){
  const layer=doc.createElement('canvas');layer.width=w;layer.height=h;const l=layer.getContext('2d');
  const scale=spec.tile*w/dw,pattern=l.createPattern(detail,'repeat');
  l.save();l.scale(scale,scale);l.fillStyle=pattern;l.fillRect(0,0,w/scale+1,h/scale+1);l.restore();
  // Full grain where the heroes fight, a trace on the rocks and plants around it.
  l.globalCompositeOperation='destination-in';
  ellipse(l,{...floor,rx:floor.rx*1.45,ry:floor.ry*1.45},[[0,'rgba(0,0,0,1)'],[.62,'rgba(0,0,0,1)'],[1,'rgba(0,0,0,.28)']],w,h);
  ctx.globalCompositeOperation='soft-light';ctx.globalAlpha=spec.strength;ctx.drawImage(layer,0,0);
 }
 ctx.globalAlpha=1;
 // Key light: warm on the sun side, falling into shade on the far side.
 const [lx,ly]=spec.light,len=Math.hypot(lx,ly)||1,ux=lx/len,uy=ly/len,reach=Math.hypot(w,h)/2;
 const key=ctx.createLinearGradient(w/2+ux*reach,h/2+uy*reach,w/2-ux*reach,h/2-uy*reach);
 key.addColorStop(0,`rgba(${spec.warm},.55)`);key.addColorStop(.45,`rgba(${spec.warm},0)`);key.addColorStop(.55,'rgba(0,0,0,0)');key.addColorStop(1,'rgba(0,0,0,.42)');
 ctx.globalCompositeOperation='soft-light';ctx.fillStyle=key;ctx.fillRect(0,0,w,h);
 // Occlusion: the floor stays bright, the walls and plants around it sink back.
 ctx.globalCompositeOperation='multiply';
 ellipse(ctx,{...floor,rx:floor.rx*1.75,ry:floor.ry*1.6},[[0,'#fff'],[.5,'#fff'],[.78,`rgba(${spec.shade},.22)`],[1,`rgba(${spec.shade},.5)`]],w,h);
 ctx.globalCompositeOperation='source-over';
 return canvas;
}
