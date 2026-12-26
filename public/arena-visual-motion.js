// Visual-only curves; the replay clock and committed combat snapshots are untouched.
const clamp=t=>Math.max(0,Math.min(1,t));
export const smoothMotion=t=>{t=clamp(t);return t*t*(3-2*t);};
export function meleeContactDistance(attackerSize,targetSize,handX=.9){
 return Math.max((attackerSize+targetSize)*.25,(Math.max(.62,Math.min(.96,handX))-.5)*attackerSize*1.04);
}
export function replayMotion(progress){
 const p=clamp(progress);
 const move=p<.34?smoothMotion(p/.34):p<.58?1:1-smoothMotion((p-.58)/.42);
 const gait=p<.34?Math.sin(Math.PI*p/.34):p>.58?Math.sin(Math.PI*(p-.58)/.42):0;
 const face=smoothMotion(p/.18)*(1-smoothMotion((p-.72)/.28));
 return {move,gait:Math.max(0,gait),face};
}
export function turnToward(base,target,weight){
 const delta=target-base;
 return base+Math.atan2(Math.sin(delta),Math.cos(delta))*weight;
}
