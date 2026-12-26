// Hero signatures: one small extra effect that rides on a hero's special action.
// Shared by the server (authoritative) and the browser (text only).
// Every signature reuses an existing battle primitive (shield, heal, defense or
// attack reduction, speed) so the arena, replay and summaries already know how
// to show it. Amounts always come from the trusted roster, never the client.
export const SIGNATURE_SPECS=Object.freeze({
 selfShield:{min:.01,max:.2},
 allyShield:{min:.01,max:.15},
 frontShield:{min:.01,max:.1},
 selfHeal:{min:.01,max:.08},
 allyHeal:{min:.05,max:.3},
 teamHeal:{min:.01,max:.04},
 targetSunder:{min:.01,max:.15,needsTarget:true},
 targetWeaken:{min:.01,max:.1,needsTarget:true},
 frontSunder:{min:.01,max:.06},
 allWeaken:{min:.01,max:.05},
 strongestWeaken:{min:.01,max:.1},
 weakestSunder:{min:.01,max:.15},
 selfHaste:{min:1,max:8,integer:true},
 teamHaste:{min:1,max:5,integer:true}
});
export const SIGNATURE_KINDS=Object.freeze(Object.keys(SIGNATURE_SPECS));
export function validateHeroSignature(signature,role){
 if(!signature||typeof signature!=='object'||Array.isArray(signature))throw Error('Invalid hero signature');
 if(Object.keys(signature).some(key=>!['kind','value'].includes(key)))throw Error('Invalid hero signature field');
 const spec=Object.hasOwn(SIGNATURE_SPECS,signature.kind)?SIGNATURE_SPECS[signature.kind]:null;
 if(!spec)throw Error('Unknown hero signature: '+signature.kind);
 const {value}=signature;
 if(typeof value!=='number'||!Number.isFinite(value)||value<spec.min||value>spec.max||(spec.integer&&!Number.isInteger(value)))throw Error('Invalid hero signature value');
 // A support's heal has no enemy target, so a target-only signature would do nothing.
 if(spec.needsTarget&&role==='support')throw Error('Target signature requires an attacking hero');
 return signature;
}
const living=team=>team.filter(u=>u&&u.hp>0);
const byId=(a,b)=>String(a.id).localeCompare(String(b.id));
const lowestRatio=units=>[...units].sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||byId(a,b))[0]??null;
// Mutates the given units and returns the events to record. Call once, right
// after the hero's own special action, only while the hero is still alive.
export function applyHeroSignature({actor,allies,enemies,targetId=null,round,side}){
 const signature=actor?.active?.signature;
 if(!signature||!actor||actor.hp<=0||!Array.isArray(allies)||!Array.isArray(enemies))return [];
 const {kind,value}=signature,events=[];
 const base={round,side,actor:actor.id,signature:kind};
 const shield=(unit,rate)=>{const amount=Math.max(1,Math.round(actor.defense*rate));unit.shield=(unit.shield||0)+amount;events.push({...base,action:'shield',target:unit.id,value:amount});};
 const heal=(unit,amount)=>{const healed=Math.min(unit.maxHp-unit.hp,Math.max(1,amount));if(healed<=0)return;unit.hp+=healed;actor.healing=(actor.healing||0)+healed;events.push({...base,action:'heal',target:unit.id,value:healed});};
 const sunder=unit=>{unit.defense=Math.max(5,Math.floor(unit.defense*(1-value)));events.push({...base,action:'armor-break',target:unit.id,value:0});};
 const weaken=unit=>{unit.attack=Math.max(5,Math.floor(unit.attack*(1-value)));events.push({...base,action:'weaken',target:unit.id,value:0});};
 const haste=unit=>{const before=unit.speed;unit.speed=Math.max(before,Math.min(150,before+value));events.push({...base,action:'haste',target:unit.id,value:unit.speed-before});};
 const others=living(allies).filter(u=>u!==actor),foes=living(enemies);
 const target=targetId==null?null:foes.find(u=>u.id===targetId)??null;
 switch(kind){
  case 'selfShield':shield(actor,value);break;
  case 'allyShield':{const ally=lowestRatio(others);if(ally)shield(ally,value);break;}
  case 'frontShield':for(const ally of others.filter(u=>u.lane==='front').sort(byId))shield(ally,value);break;
  case 'selfHeal':heal(actor,Math.floor(actor.maxHp*value));break;
  case 'allyHeal':{const ally=lowestRatio(others.filter(u=>u.hp<u.maxHp));if(ally)heal(ally,Math.round(actor.attack*value));break;}
  case 'teamHeal':for(const ally of living(allies).filter(u=>u.hp<u.maxHp).sort(byId))heal(ally,Math.floor(ally.maxHp*value));break;
  case 'targetSunder':if(target)sunder(target);break;
  case 'targetWeaken':if(target)weaken(target);break;
  case 'frontSunder':{const front=foes.filter(u=>u.lane==='front');for(const foe of (front.length?front:foes).sort(byId))sunder(foe);break;}
  case 'allWeaken':for(const foe of [...foes].sort(byId))weaken(foe);break;
  case 'strongestWeaken':{const foe=[...foes].sort((a,b)=>b.attack-a.attack||byId(a,b))[0];if(foe)weaken(foe);break;}
  case 'weakestSunder':{const foe=lowestRatio(foes);if(foe)sunder(foe);break;}
  case 'selfHaste':haste(actor);break;
  case 'teamHaste':for(const ally of living(allies).sort(byId))haste(ally);break;
 }
 return events;
}
