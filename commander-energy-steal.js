// Mana Thief: takes energy from both rival pools; half of the stolen ultimate
// charge reaches the caster. A used ultimate pool is frozen and never touched.
export function stealCommanderEnergy({energy,ultimateEnergy,ultimateUsed},side,amount=0){
 if(!Number.isInteger(amount)||amount<=0)return null;
 const foe=1-side,normal=Math.min(energy[foe],amount),ultimate=ultimateUsed?.[foe]?0:Math.min(ultimateEnergy[foe],amount);
 energy[foe]-=normal;ultimateEnergy[foe]-=ultimate;
 const gained=ultimateUsed?.[side]?0:Math.min(100-ultimateEnergy[side],Math.floor(Math.max(normal,ultimate)/2));
 ultimateEnergy[side]+=gained;
 return {normal,ultimate,gained};
}
