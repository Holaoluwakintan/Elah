// Deterministic balance simulation (bot/model evidence only, not human balance).
// Models time-to-clear and incoming pressure for all 36 chapters + endless variants.
import assert from 'node:assert/strict';
import { GROWTH_CHAPTERS, chapterStages, BOSS_PROFILES, ENDLESS_VARIANTS, endlessWavePlan } from '../js/core/growth.js';
import { LEVEL_ORDER } from '../js/data/levels.js';
import { DIFFICULTY } from '../js/core/save.js';

const ENEMY={phil:{hp:66,dmg:11},archer:{hp:50,dmg:9},shield:{hp:150,dmg:18},captain:{hp:130,dmg:17},lionman:{hp:420,dmg:26}};
const hardForRun=run=>run<=12?1.35:1.5; // spawnEnemy hard multipliers, approximated
function simulateChapter(ch,difficulty='warrior'){
  const profile=DIFFICULTY[difficulty];
  if(ch.nonCombat)return {run:ch.run,name:ch.name,type:ch.objectiveType,seconds:ch.endurance||50,pressure:1.1,verdict:'endurance'};
  const stages=chapterStages(ch);let hp=0,dmg=0,count=0;
  stages.forEach((stage,si)=>stage.forEach((kind,i)=>{const e=ENEMY[kind];let h=e.hp*hardForRun(ch.run),d=e.dmg*1.4;if(si===2&&i===0){const p=BOSS_PROFILES[ch.boss]||BOSS_PROFILES.captain;h*=p.hp;d*=p.dmg;}hp+=h;dmg+=d;count++;}));
  const playerDps=34*profile.dealt; // staff/bow/spirit/allies blended, conservative
  const seconds=Math.round(hp/playerDps+stages.length*8);
  const pressure=+(dmg/count*profile.taken/14).toFixed(2);
  return {run:ch.run,name:ch.name,type:ch.objectiveType,enemies:count,totalHp:Math.round(hp),seconds,pressure,verdict:seconds>420?'long':pressure>1.45?'hot':'ok'};
}
const book1=LEVEL_ORDER.filter(l=>l.run<=12).map(l=>({run:l.run,name:l.name,type:'bespoke',seconds:null,pressure:null,verdict:'bot-won previously; human balance pending'}));
const growth=GROWTH_CHAPTERS.map(ch=>simulateChapter(ch));
const difficulties=Object.keys(DIFFICULTY).map(d=>{const rows=GROWTH_CHAPTERS.map(ch=>simulateChapter(ch,d));return {difficulty:d,avgSeconds:Math.round(rows.reduce((n,r)=>n+r.seconds,0)/rows.length),avgPressure:+(rows.reduce((n,r)=>n+r.pressure,0)/rows.length).toFixed(2)};});
const endless=ENDLESS_VARIANTS.map(v=>{
  let hp=0,count=0;for(let wave=1;wave<=10;wave++){const plan=endlessWavePlan('balance-'+v.id,wave);for(const [kind] of plan.list){const k=v.bias&&count%3===1&&!plan.boss?v.bias:kind;hp+=(ENEMY[k]?.hp||900)*(1+(wave-1)*.08);count++;}}
  return {variant:v.id,allies:v.allies,nonCombat:!!v.nonCombat,waves10Enemies:count,waves10Hp:Math.round(hp),scoreMult:v.scoreMult};
});
assert.equal(LEVEL_ORDER.length,36);assert.equal(growth.length,24);
assert.ok(growth.every(r=>r.seconds>=45&&r.seconds<=420),JSON.stringify(growth.filter(r=>r.seconds>420)));
assert.ok(difficulties[0].avgPressure<difficulties[1].avgPressure&&difficulties[1].avgPressure<difficulties[2].avgPressure);
assert.equal(new Set(growth.map(r=>r.type)).size>=4,true);
assert.ok(endless.every(r=>r.waves10Enemies>40));
console.log(JSON.stringify({evidence:'deterministic model/bot only; not human playtest',book1,growth,difficulties,endless},null,2));
