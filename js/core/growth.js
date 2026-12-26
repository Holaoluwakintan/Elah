// Pure growth/retention logic: deterministic endless/daily planning, scoring,
// mastery, friend challenges, local groups, weekly/season rotation and
// offline-safe analytics shaping. No DOM, storage or network access here.
export const BLESSINGS = [
  { id:'heal', icon:'✚', name:'Bread in the Wilderness', desc:'Restore 35% health now.', ref:'Exodus 16:4' },
  { id:'might', icon:'⚔', name:'Strength to the Faint', desc:'+12% weapon damage for this run.', ref:'Isaiah 40:29' },
  { id:'guard', icon:'🛡', name:'Shield of Faith', desc:'+25 max health and heal 25.', ref:'Ephesians 6:16' },
  { id:'spirit', icon:'🔥', name:'Stir Up the Gift', desc:'Spirit gains 25% faster this run.', ref:'2 Timothy 1:6' },
  { id:'parry', icon:'◎', name:'Watchman’s Eye', desc:'Perfect-parry window +45ms this run.', ref:'Isaiah 21:6' },
  { id:'spoils', icon:'◆', name:'Spoils of the Fallen', desc:'Gain coins and armour for upgrades.', ref:'1 Samuel 30:20' },
  { id:'swift', icon:'➤', name:'Feet Like Hinds’ Feet', desc:'Sling/bow cooldown 15% faster.', ref:'Habakkuk 3:19' },
  { id:'endure', icon:'✦', name:'They That Wait', desc:'Restore 18% health and gain 40 Spirit.', ref:'Isaiah 40:31' },
];
export function hashSeed(text){let h=2166136261>>>0;for(const c of String(text)){h^=c.codePointAt(0);h=Math.imul(h,16777619)>>>0}return h>>>0}
export function seededRng(seed){let a=hashSeed(seed)||1;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export function dateKey(date=new Date()){return date.toISOString().slice(0,10)}
export function dailySeed(date=new Date()){return `elah-daily-${dateKey(date)}`}
export function blessingChoices(seed,wave,owned=[],nonCombat=false,noRanged=false){const rng=seededRng(`${seed}:blessing:${wave}`);const pool=BLESSINGS.filter(b=>(!noRanged||b.id!=='swift')&&(!nonCombat||!['might','swift'].includes(b.id))&&(!(Array.isArray(owned)&&owned.includes(b.id))||['heal','spoils','endure'].includes(b.id)));const out=[];while(out.length<3&&pool.length){out.push(pool.splice(Math.floor(rng()*pool.length),1)[0])}return out}
export const ENDLESS_MODIFIERS=['None','Swift host','Armoured host','Archers’ rain','Champion’s pride','Dust storm'];
export function endlessWavePlan(seed,wave,bossKind=null,forcedModifier=null,variantId=null){
  const rng=seededRng(`${seed}:wave:${wave}`);const boss=wave%5===0, elite=wave%3===0&&!boss;
  const count=boss?5:Math.min(18,4+Math.floor(wave*1.35)+(elite?2:0));const list=[];
  if(boss){list.push([bossKind||(wave<=5?'goliath':wave<=10?'ched':'egypt'),0,-32]);for(let i=0;i<4;i++)list.push([i%2?'archer':'captain',(i%2?1:-1)*(8+i*3),-27-i*2])}
  else for(let i=0;i<count;i++){let kind='phil';if(elite&&i===0)kind='captain';else if(wave>=2&&i%3===0)kind='archer';else if(wave>=3&&i%4===0)kind='shield';else if(wave>=6&&rng()<.16)kind='captain';list.push([kind,((i%4)-1.5)*8+(rng()-.5)*6,-24-Math.floor(i/4)*8-rng()*6])}
  // Every advertised modifier has a real effect (runtime applies the
  // stat ones; Archers' rain reshapes the spawn list here so the plan
  // itself — and any balance sim reading it — tells the truth).
  const modifier=ENDLESS_MODIFIERS.includes(forcedModifier)?forcedModifier
    :wave<3?'None':ENDLESS_MODIFIERS[Math.floor(rng()*(ENDLESS_MODIFIERS.length-1))+1];
  if(modifier==='Archers’ rain'&&!boss){
    for(let i=0;i<list.length;i++)if(i%2===0&&list[i][0]!=='captain')list[i][0]='archer';
  }
  // Lions' Den and Dagon's House are enclosed rooms: the open-field
  // jog-in coordinates would leave the whole wave outside the walls,
  // untargetable and walking through stone. Remap only those variants
  // to deterministic inside slots (den radius < 14; temple clear of the
  // middle pillars at x ±1.15, z -2.5 and of the player at z 5).
  // Open-field Elah variants: cap jog-in depth so late waves do not
  // leave a long idle tail (last row was z≈-62, ~20s to arrive).
  if(!variantId||variantId==='laststand'||variantId==='valley'||variantId==='adullam'){
    for(const e of list)e[2]=Math.max(e[2],-40);
  }
  if(variantId==='jericho'){
    // Jericho's intact outer wall is at z=-28; spawn on the breach side
    // instead of leaving champions stuck behind tangent colliders.
    for(const e of list)e[2]=Math.max(e[2],-24);
  }
  if(variantId==='lions'||variantId==='dagon'){
    for(let i=0;i<list.length;i++){
      list[i][1]=variantId==='lions'?((i%5)-2)*4.5:[-6,-3,3,6][i%4];
      list[i][2]=variantId==='lions'?-10+Math.floor(i/5)*4.5:-7.5+Math.floor(i/4)*3.3;
    }
  }
  return {wave,boss,elite,modifier,list,name:`${boss?'CHAMPION':elite?'ELITE':'MIGHTY MEN'} WAVE ${wave}`};
}
const fin=(v,d=0)=>typeof v==='number'&&Number.isFinite(v)?v:d;
export function runScore({kills=0,wave=1,seconds=0,parries=0,extracted=false}={}){kills=Math.max(0,fin(kills));wave=Math.max(1,fin(wave,1));seconds=Math.max(0,fin(seconds));parries=Math.max(0,fin(parries));return Math.min(100000000,Math.max(0,Math.round(kills*100+(wave-1)*750+seconds*12+parries*180+(extracted?1500+wave*250:0))))}
export function masteryStars({done=false,seconds=0,kills=0,deaths=0}={}){if(!done)return 0;let s=1;if(fin(seconds)>0&&seconds<=900)s++;if(fin(deaths,-1)===0||fin(kills)>=20)s++;return Math.min(3,s)}
const b64url=s=>{const b=typeof btoa==='function'?btoa(unescape(encodeURIComponent(s))):Buffer.from(s,'utf8').toString('base64');return b.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const unb64url=s=>{s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return typeof atob==='function'?decodeURIComponent(escape(atob(s))):Buffer.from(s,'base64').toString('utf8')};
export function encodeChallenge(c={}){const seed=String(c.seed||'').slice(0,64);let mode=['laststand','daily','weekly'].includes(c.mode)?c.mode:'laststand';let variant=canonicalChallengeVariant(mode,seed,c.variant);if(variant===null){mode='laststand';variant=canonicalChallengeVariant(mode,seed,c.variant);}return 'ELAH1.'+b64url(JSON.stringify({v:1,mode,variant,seed,score:capInt(c.score,0,100000000),wave:capInt(c.wave,1,100000),kills:capInt(c.kills,0,1000000),seconds:capInt(c.seconds,0,1000000),name:cleanName(c.name)||'A Mighty Man'}))}
// Shared challenge/group names: strip full zero-width/bidi spoof set
// (cf. server/moderation.js stripSpoof), not just bidi overrides.
export const cleanName=(v,max=24)=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/[<>\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g,'').replace(/\s+/g,' ').trim().slice(0,max).replace(/[\uD800-\uDBFF]$/,''); // §106 never split a surrogate pair at the cap
const capInt=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)?Math.min(max,Math.max(min,Math.floor(v))):min;
// Daily/weekly trials are defined by their seed: a crafted code must
// not keep the named date/week while swapping in an easier or
// higher-multiplier variant (§66). Future daily/weekly seeds are also
// refused, so a code cannot pre-record a trial that has not opened.
export function canonicalChallengeVariant(mode,seed,variant,now=new Date()){
  const known=['laststand','adullam','valley','lions','jericho','dagon'];
  if(mode==='daily'){
    const m=/^elah-daily-(\d{4})-(\d{2})-(\d{2})$/.exec(String(seed||''));
    if(!m)return null;
    const date=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
    if(date.getUTCFullYear()!==+m[1]||date.getUTCMonth()!==+m[2]-1||date.getUTCDate()!==+m[3])return null;
    if(date.getTime()>Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()))return null;
    return dailyVariant(date).id;
  }
  if(mode==='weekly'){
    const m=/^elah-week-(\d{1,9})$/.exec(String(seed||''));
    if(!m)return null;
    const week=Number(m[1]);
    if(week>weeklyBoss(now).week)return null;
    return weeklyBossForWeek(week).variant;
  }
  return known.includes(variant)?variant:'laststand';
}
export function decodeChallenge(code){try{if(!String(code).startsWith('ELAH1.')||String(code).length>2048)return null;const c=JSON.parse(unb64url(String(code).slice(6)));if(!c||typeof c!=='object'||Array.isArray(c)||c.v!==1||typeof c.seed!=='string'||!c.seed||c.seed.length>64)return null;const mode=['laststand','daily','weekly'].includes(c.mode)?c.mode:'laststand';const variant=canonicalChallengeVariant(mode,c.seed,c.variant);if(variant===null)return null;return {v:1,mode,variant,seed:c.seed.slice(0,64),score:capInt(c.score,0,100000000),wave:capInt(c.wave,1,100000),kills:capInt(c.kills,0,1000000),seconds:capInt(c.seconds,0,1000000),name:cleanName(c.name)||'A Mighty Man'}}catch{return null}}
export function weeklyBossForWeek(week){week=Math.floor(fin(week));const bosses=[['goliath','Goliath of Gath'],['ched','Chedorlaomer'],['egypt','The Egyptian Champion'],['captain','Captain of the Host']];const [kind,name]=bosses[Math.abs(week)%bosses.length];const variants=['adullam','valley','lions','jericho','dagon'];const modifiers=ENDLESS_MODIFIERS.slice(1);return {week,kind,name,seed:`elah-week-${week}`,variant:variants[Math.abs(week)%variants.length],modifier:modifiers[Math.abs(week)%modifiers.length]}}
export function weeklyBoss(date=new Date()){const week=Math.floor(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())/604800000);return weeklyBossForWeek(week)}
export function seasonFor(date=new Date()){const start=Date.UTC(2026,11,23);const n=Math.max(1,Math.floor((date.getTime()-start)/(90*86400000))+1);return {id:n,name:n===1?'Season 1 · The Sifting of Gideon':`Season ${n} · Chronicles of the Covenant`,ends:new Date(start+n*90*86400000).toISOString().slice(0,10)}}
export function sortGroupScores(rows=[]){return (Array.isArray(rows)?rows.slice(0,5000):[]).filter(r=>r&&typeof r.name==='string'&&cleanName(r.name)).map(r=>({name:cleanName(r.name),score:capInt(r.score,0,100000000),wave:capInt(r.wave,1,100000)})).sort((a,b)=>b.score-a.score).slice(0,50)}
export function analyticsEvent(type,data={},now=Date.now()){const d=(data&&typeof data==='object'&&!Array.isArray(data))?data:{};return {type:String(type??'').replace(/[^a-z0-9_-]/gi,'').slice(0,40),at:Math.floor(fin(now,Date.now())/1000),data:Object.fromEntries(Object.entries(d).filter(([k,v])=>/^[a-z0-9_-]{1,24}$/i.test(k)&&(typeof v==='boolean'||typeof v==='string'||(typeof v==='number'&&Number.isFinite(v)))).slice(0,12).map(([k,v])=>[k,typeof v==='string'?cleanName(v,64):v]))}}
export const BOOK2_CHAPTERS=[
 {run:13,key:'moses_nile',name:'Moses',place:'Nile brickfields · Burning bush',world:'kishon',hero:'moses',boss:'captain',verse:'“Certainly I will be with thee…”',ref:'Exodus 3:12 (KJV)',objective:'Protect the brickfield families, then answer the burning bush.',bossName:'Taskmasters of Pharaoh',tint:0xc46a32,prop:'brick'},
 {run:14,key:'red_sea',name:'The Red Sea',place:'Sea crossing · Chariot pressure',world:'kishon',hero:'moses',boss:'ched',verse:'“Stand still, and see the salvation of the LORD…”',ref:'Exodus 14:13 (KJV)',objective:'Hold the shore while Israel crosses; break the chariot guard.',bossName:'Captain of Pharaoh’s chariots',tint:0x2a6a8a,prop:'wave'},
 {run:15,key:'sinai',name:'Sinai Storm',place:'Mountain thunder · Golden calf crisis',world:'carmel',hero:'moses',boss:'captain',verse:'“I am the LORD thy God…”',ref:'Exodus 20:2 (KJV)',objective:'Guard the camp through thunder and rebellion.',bossName:'Captain of the golden calf',tint:0x8a7a3a,prop:'stone'},
 {run:16,key:'jordan',name:'Jordan Flood',place:'Flood crossing · Ark bearers',world:'kishon',hero:'joshua',boss:'captain',verse:'“Be strong and of a good courage…”',ref:'Joshua 1:9 (KJV)',objective:'Stand with the Ark bearers in the flood.',bossName:'Captain of the Jordan host',tint:0x3a7a6a,prop:'wave'},
 {run:17,key:'ai',name:'Ai Ambush',place:'Ruined streets · Hidden ambush',world:'jericho',hero:'joshua',boss:'ched',verse:'“Fear not, neither be thou dismayed…”',ref:'Joshua 8:1 (KJV)',objective:'Spring the ambush and clear Ai’s ruined streets.',bossName:'King of Ai’s guard',tint:0x7a4a2a,prop:'ruin'},
 {run:18,key:'gibeon',name:'Gibeon',place:'Sun standing still · Hailstones',world:'elah',hero:'joshua',boss:'egypt',verse:'“Sun, stand thou still upon Gibeon…”',ref:'Joshua 10:12 (KJV)',objective:'Fight while the sun stands still over Gibeon.',bossName:'Champion of the five kings',tint:0xd8a83a,prop:'banner'},
 {run:19,key:'caleb',name:'Caleb',place:'Hebron mountains · Anakim strongholds',world:'moab',hero:'caleb',boss:'goliath',verse:'“Give me this mountain…”',ref:'Joshua 14:12 (KJV)',objective:'Take Hebron’s strongholds from the Anakim.',bossName:'Anakim champion',tint:0x6a5a3a,prop:'stone'},
 {run:20,key:'jonathan',name:'Jonathan',place:'Michmash cliffs · Philistine outpost',world:'dan',hero:'jonathan',boss:'captain',verse:'“There is no restraint to the LORD to save by many or by few.”',ref:'1 Samuel 14:6 (KJV)',objective:'Climb Michmash and break the outpost.',bossName:'Philistine outpost captain',tint:0x4a6a3a,prop:'banner'},
 {run:21,key:'adullam_defence',name:'Adullam Defence',place:'Cave mouth · Four hundred gather',world:'wild',hero:'davidking',boss:'captain',verse:'“Every one that was in distress… gathered themselves unto him.”',ref:'1 Samuel 22:2 (KJV)',objective:'Defend the cave mouth while the four hundred gather.',bossName:'Saul’s pursuing captain',tint:0x8a6a4a,prop:'cave'},
 {run:22,key:'keilah',name:'Keilah',place:'Rescue and Saul pursuit',world:'beth',hero:'davidking',boss:'ched',verse:'“Arise, go down to Keilah…”',ref:'1 Samuel 23:4 (KJV)',objective:'Rescue Keilah, then escape Saul’s pursuit.',bossName:'Captain of Saul’s pursuit',tint:0x9a7a4a,prop:'banner'},
 {run:23,key:'ziklag',name:'Ziklag',place:'Burning camp · Recovery pursuit',world:'lehi',hero:'davidking',boss:'egypt',verse:'“Pursue: for thou shalt surely overtake them…”',ref:'1 Samuel 30:8 (KJV)',objective:'Pursue the raiders and recover all.',bossName:'Amalekite raider chief',tint:0xb44a2a,prop:'fire'},
 {run:24,key:'jehoshaphat',name:'Jehoshaphat',place:'Valley of praise · Singers before army',world:'moreh',hero:'jehoshaphat',boss:'ched',verse:'“The battle is not yours, but God’s.”',ref:'2 Chronicles 20:15 (KJV)',objective:'Singers go before the army; stand and see deliverance.',bossName:'Captain of Ammon and Moab',tint:0x5a7a8a,prop:'banner'},
];
export const BOOK3_CHAPTERS=[
 {run:25,key:'elisha_dothan',name:'Elisha at Dothan',place:'Dothan · The unseen army',world:'moreh',hero:'elisha',boss:'captain',verse:'“Fear not: for they that be with us are more than they that be with them.”',ref:'2 Kings 6:16 (KJV)',objective:'Protect the servant until his eyes are opened to the horses and chariots of fire.',bossName:'Captain of Syria’s host',tint:0x4a7ac8,prop:'banner',hazard:'Syrian archers press the hill road.'},
 {run:26,key:'esther_palace',name:'Esther',place:'Persian palace · For such a time',world:'jerusalem',hero:'esther',boss:'captain',verse:'“And who knoweth whether thou art come to the kingdom for such a time as this?”',ref:'Esther 4:14 (KJV)',objective:'Guard the palace court and expose the decree against your people.',bossName:'Captain of Haman’s guard',tint:0xc84a7a,prop:'palace',hazard:'Palace guards close the court gates.'},
 {run:27,key:'nehemiah_wall',name:'Nehemiah',place:'Jerusalem wall · Build and watch',world:'jericho',hero:'nehemiah',boss:'captain',verse:'“The God of heaven, he will prosper us; therefore we his servants will arise and build.”',ref:'Nehemiah 2:20 (KJV)',objective:'Defend the builders while the broken wall rises.',bossName:'Sanballat’s raiding captain',tint:0xb08a4a,prop:'wall',hazard:'Raiders strike the unfinished breaches.'},
 {run:28,key:'daniel_furnace',name:'The Fiery Furnace',place:'Babylon · But if not',world:'jerusalem',hero:'daniel',boss:'ched',verse:'“Our God whom we serve is able to deliver us from the burning fiery furnace…”',ref:'Daniel 3:17 (KJV)',objective:'Stand with the three faithful friends and break the furnace guard.',bossName:'Captain of Nebuchadnezzar’s guard',tint:0xd85a22,prop:'fire',hazard:'Furnace heat drives waves of guards forward.'},
 {run:29,key:'ezekiel_bones',name:'Ezekiel',place:'Valley of dry bones · Symbolic restoration',world:'moreh',hero:'ezekiel',boss:'captain',verse:'“O ye dry bones, hear the word of the LORD.”',ref:'Ezekiel 37:4 (KJV)',objective:'Symbolic trial: prophesy life while despair tries to silence the valley.',bossName:'Captain of Despair (symbolic)',tint:0xd8d0b8,prop:'bone',hazard:'Dust and despair gather between the bones.'},
 {run:30,key:'jonah_nineveh',name:'Jonah to Nineveh',place:'Storm sea · Nineveh streets',world:'kishon',hero:'jonah',boss:'captain',verse:'“Arise, go to Nineveh, that great city, and preach unto it…”',ref:'Jonah 3:2 (KJV)',objective:'Survive the storm road and carry the warning through Nineveh.',bossName:'Captain of Nineveh’s gate',tint:0x2a7a8a,prop:'wave',hazard:'Storm gusts and gate guards bar the way.'},
 {run:31,key:'peter_prison',name:'Peter in Prison',place:'Jerusalem prison · Chains fall off',world:'jerusalem',hero:'peter',boss:'captain',verse:'“Arise up quickly. And his chains fell off from his hands.”',ref:'Acts 12:7 (KJV)',objective:'Escape the prison court and reach the iron gate.',bossName:'Captain of the prison guard',tint:0x6a7a9a,prop:'chain',hazard:'Guard patrols sweep the prison court.'},
 {run:32,key:'paul_shipwreck',name:'Paul Shipwrecked',place:'Storm sea · Malta shore',world:'kishon',hero:'paul',boss:'captain',verse:'“Wherefore, sirs, be of good cheer: for I believe God…”',ref:'Acts 27:25 (KJV)',objective:'Protect the shipwreck survivors until all reach shore.',bossName:'Captain of the storm wreckers',tint:0x2a5a7a,prop:'wave',hazard:'Waves and wreckers threaten the survivors.'},
 {run:33,key:'paul_ephesus',name:'Paul at Ephesus',place:'Ephesus theatre · The riot',world:'beth',hero:'paul',boss:'captain',verse:'“For a great door and effectual is opened unto me, and there are many adversaries.”',ref:'1 Corinthians 16:9 (KJV)',objective:'Escape the theatre riot without abandoning your companions.',bossName:'Captain of the Ephesian mob',tint:0x8a5aa8,prop:'banner',hazard:'The mob surges through the theatre exits.'},
 {run:34,key:'stephen_witness',name:'Stephen',place:'Jerusalem · Witness under persecution',world:'jerusalem',hero:'stephen',boss:'captain',verse:'“Lord, lay not this sin to their charge.”',ref:'Acts 7:60 (KJV)',objective:'Non-combat endurance: dodge, parry and stand in prayer; do not strike back.',bossName:'The Persecuting Council Guard',tint:0xf0d88a,prop:'light',hazard:'Stones and guards press in; witness, do not retaliate.',nonCombat:true,endurance:50},
 {run:35,key:'seven_churches',name:'Seven Churches',place:'Lampstands · Symbolic trial',world:'jerusalem',hero:'john',boss:'captain',verse:'“He that hath an ear, let him hear what the Spirit saith unto the churches…”',ref:'Revelation 2:7 (KJV)',objective:'Symbolic trial: guard the seven lampstands through three waves of trial.',bossName:'Captain of Trial (symbolic)',tint:0xe8b84a,prop:'lamp',hazard:'Trial winds threaten the lampstands.'},
 {run:36,key:'new_jerusalem',name:'New Jerusalem',place:'City of light · Symbolic finale',world:'jerusalem',hero:'john',boss:'ched',verse:'“And God shall wipe away all tears from their eyes…”',ref:'Revelation 21:4 (KJV)',objective:'Symbolic finale: defend the gates of light until the last shadow breaks.',bossName:'Captain of the Last Shadow (symbolic)',tint:0x9ad8e8,prop:'crystal',hazard:'Shadows gather outside the crystal gates.'},
];
export const GROWTH_CHAPTERS=[...BOOK2_CHAPTERS,...BOOK3_CHAPTERS];
const OBJECTIVE_BY_RUN={13:'protect',14:'hold',15:'hold',16:'protect',17:'ambush',18:'assault',19:'assault',20:'ambush',21:'hold',22:'protect',23:'assault',24:'hold',25:'protect',26:'protect',27:'hold',28:'hold',29:'assault',30:'ambush',31:'ambush',32:'protect',33:'ambush',35:'hold',36:'hold'};
for(const ch of GROWTH_CHAPTERS)ch.objectiveType=ch.nonCombat?'endurance':(OBJECTIVE_BY_RUN[ch.run]||'assault');
export const BOSS_PROFILES={captain:{hp:3.2,dmg:1.35,speed:1.08,scale:1.18,adds:2},ched:{hp:3.8,dmg:1.45,speed:1.04,scale:1.28,adds:2},egypt:{hp:3.5,dmg:1.55,speed:1.14,scale:1.22,adds:3},goliath:{hp:4.6,dmg:1.65,speed:.96,scale:1.42,adds:2}};
// Objective mechanics are data, not labels: each type changes targeting,
// positioning, timing or recovery in the runtime flow.
export const OBJECTIVE_SPECS={
 protect:{label:'Protect your companions',zoneRadius:7.5,allyBias:2.8,rallySeconds:4,rallyRadius:3.2,standingReward:25},
 hold:{label:'Hold the marked ground or rout the host',zoneRadius:6.5,holdSeconds:32,contestedRate:.45,outsideDecay:.35},
 ambush:{label:'Survive the ambush',revealSeconds:7,flankSpeed:1.18,firstStrikeSpirit:12},
 assault:{label:'Break the host',momentumWindow:9,momentumKills:3,momentumSpirit:18},
 endurance:{label:'Stand and witness',zoneRadius:5.5,composureGain:16,composureDrain:7,timerBoost:1.3},
};
export const objectiveSpec=type=>OBJECTIVE_SPECS[type]||OBJECTIVE_SPECS.assault;
export function objectiveTick(state,input={},dt=.35){
 dt=Math.min(1,Math.max(0,fin(dt,.35))); // spike/NaN cannot complete or poison
 const s={progress:0,composure:60,momentum:0,momentumT:0,rally:0,...(state&&typeof state==='object'?state:{})},spec=objectiveSpec(s.type);
 for(const k of['progress','composure','momentum','momentumT','rally','elapsed'])if(k in s)s[k]=Math.max(0,fin(s[k],k==='composure'?60:0));
 if(s.type==='hold'){
   if(input.inZone)s.progress+=dt*(input.contested?spec.contestedRate:1);
   else s.progress=Math.max(0,s.progress-dt*spec.outsideDecay);
   s.complete=s.progress>=spec.holdSeconds;
 }else if(s.type==='protect'){
   s.rally=input.nearDownAlly?Math.min(spec.rallySeconds,(s.rally||0)+dt):Math.max(0,(s.rally||0)-dt*1.5);
   s.rallyReady=s.rally>=spec.rallySeconds;
 }else if(s.type==='endurance'){
   s.composure=Math.max(0,Math.min(100,s.composure+dt*(input.inZone?spec.composureGain:-spec.composureDrain)));
   s.timerRate=input.inZone?spec.timerBoost:(s.composure>0?.82:.62);
 }else if(s.type==='assault'){
   if(input.kill){s.momentum=(s.momentum||0)+1;s.momentumT=spec.momentumWindow;const cycles=Math.floor(s.momentum/spec.momentumKills);if(cycles){s.momentumCycles=(s.momentumCycles||0)+cycles;s.momentum-=cycles*spec.momentumKills;}s.momentumReady=(s.momentumCycles||0)>0;}
   else{s.momentumT=Math.max(0,(s.momentumT||0)-dt);if(s.momentumT===0)s.momentum=0;}
 }else if(s.type==='ambush'){
   s.elapsed=(s.elapsed||0)+dt;s.revealed=s.elapsed>=spec.revealSeconds;
 }
 return s;
}
// Exported so i18n ratchet tests can expand boss.pattern.<id>.name/tell
// from the real id list instead of a copied one.
export const BOSS_PATTERNS=[
 {id:'guard-caller',name:'Guard Caller',tell:'Calls fresh guards when pressed.',phase2:'adds',phase3:'adds'},
 {id:'shield-wall',name:'Shield Wall',tell:'Raises shield bearers around him.',phase2:'shields',phase3:'charger'},
 {id:'archer-rain',name:'Archer Rain',tell:'Signals archers to loose from the wings.',phase2:'archers',phase3:'archers'},
 {id:'charger',name:'Charger',tell:'Lowers his shoulder and rushes the line.',phase2:'charger',phase3:'charger'},
 {id:'duelist',name:'Duelist',tell:'Quickens his committed strikes.',phase2:'duelist',phase3:'duelist'},
 {id:'zealot',name:'Zealot',tell:'Fury makes him faster and heavier.',phase2:'zealot',phase3:'zealot'},
];
export function bossPatternFor(chapter={}){
 const run=Math.max(13,Math.floor(fin(chapter&&chapter.run,13))||13);
 const preferred={protect:0,hold:1,ambush:2,assault:3,endurance:4}[chapter&&chapter.objectiveType];
 return BOSS_PATTERNS[(preferred==null?run:preferred+Math.floor((run-13)/6))%BOSS_PATTERNS.length];
}
export function effortProfile(kind='swing',intensity=.6,seed=0){
 const i=Math.max(0,Math.min(1,fin(intensity,.6))),vary=((Math.floor(fin(seed))%7)-3)*4; // NaN must not poison WebAudio params
 const base={swing:[132,92,.18],hurt:[96,64,.28],dodge:[118,84,.16],parry:[150,112,.2],execute:[82,52,.42],boss:[74,48,.55],rally:[126,168,.34]}[kind]||[120,88,.2];
 return {kind,f0:Math.round(base[0]*(0.92+i*.28)+vary),f1:Math.round(base[1]*(0.94+i*.18)+vary),duration:+(base[2]*(0.85+i*.35)).toFixed(3),gain:+(0.035+i*.075).toFixed(3),formant:Math.round(520+i*620+Math.abs(vary)*8),breath:+(0.025+i*.06).toFixed(3)};
}
export function perfSummary(samples=[]){
 const clean=(Array.isArray(samples)?samples:[]).map(Number).filter(x=>Number.isFinite(x)&&x>0).sort((a,b)=>a-b);
 if(!clean.length)return {count:0,medianMs:0,p95Ms:0,longFrames:0,worstMs:0};
 const at=q=>clean[Math.min(clean.length-1,Math.floor(q*clean.length))];
 return {count:clean.length,medianMs:+at(.5).toFixed(2),p95Ms:+at(.95).toFixed(2),longFrames:clean.filter(x=>x>33.4).length,worstMs:+clean[clean.length-1].toFixed(2)};
}
export function chapterStages(ch){
 const book=ch.run>=25?1:0, late=ch.run>=31?1:0;
 const byType={
  protect:[['phil','archer','phil','phil'],['shield','archer','phil','captain','archer'],['captain','shield','archer']],
  hold:[['phil','phil','shield','archer'],['shield','phil','captain','archer','phil','shield'],['captain','shield','phil']],
  ambush:[['archer','phil','archer','phil'],['phil','captain','archer','shield','phil'],['captain','archer','shield']],
  assault:[['phil','phil','archer','captain'],['shield','archer','phil','captain','phil'],['captain','shield','archer','phil']],
  endurance:[['phil','archer'],['shield','phil','archer'],['captain','shield','archer']],
 };
 const stages=(byType[ch.objectiveType]||byType.assault).map(x=>[...x]);
 if(book)stages[1].push('archer'); if(late)stages[0].push('shield');
 return stages;
}
export const growthChapter=run=>GROWTH_CHAPTERS.find(c=>c.run===run)||null;

export const ENDLESS_VARIANTS=[
 {id:'laststand',name:'Mighty Men: Last Stand',short:'LAST STAND',world:'elah',hero:'davidking',objective:'Stand with the Mighty Men against escalating waves.',hazard:'Champions every fifth wave.',scoreMult:1,allies:2},
 {id:'adullam',name:'Adullam Defence',short:'ADULLAM DEFENCE',world:'wild',hero:'davidking',objective:'Defend the cave mouth while the four hundred gather.',hazard:'Shield hosts press the cave entrance.',scoreMult:1.1,allies:3,bias:'shield'},
 {id:'valley',name:'Valley of Elah Waves',short:'VALLEY WAVES',world:'elah',hero:'david',objective:'Hold the brook line against Philistine waves.',hazard:'Archers rain from the far slope.',scoreMult:1.05,allies:2,bias:'archer'},
 {id:'lions',name:'Lions’ Den Endurance',short:'LIONS’ DEN',world:'den',hero:'daniel',objective:'No weapons: dodge, parry and endure each timed wave.',hazard:'Lionlike captains circle in the den.',scoreMult:1.35,allies:0,nonCombat:true,timedWave:35,bias:'lionman'},
 {id:'jericho',name:'Jericho Breach',short:'JERICHO BREACH',world:'jericho',hero:'joshua',objective:'Hold the breach while the walls fall around you.',hazard:'Captains counter-attack through dust and rubble.',scoreMult:1.15,allies:3,bias:'captain'},
 {id:'dagon',name:'Dagon’s House',short:'DAGON’S HOUSE',world:'temple',hero:'samson',objective:'Stand between the pillars against the Philistine lords.',hazard:'Pillar tremors shake the house each wave.',scoreMult:1.2,allies:0,bias:'shield'},
];
export const endlessVariant=id=>ENDLESS_VARIANTS.find(v=>v.id===id)||ENDLESS_VARIANTS[0];
export function dailyVariant(date=new Date()){const day=Math.floor(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())/86400000);return ENDLESS_VARIANTS[Math.abs(day)%ENDLESS_VARIANTS.length]}

// SAVE.done also carries hub markers such as adullam_forge; only the
// 36 numeric campaign chapters count toward chapter objectives (§66).
export function finishedChapterCount(done={}){if(!done||typeof done!=='object')return 0;return Object.keys(done).filter(k=>/^(?:[1-9]|[12]\d|3[0-6])$/.test(k)&&done[k]).length}
export function seasonObjectives(stats={}){const st=(stats&&typeof stats==='object')?stats:{};const chapters=Math.max(0,fin(st.chapters)),runs=Math.max(0,fin(st.runs)),best=Math.max(0,fin(st.bestScore)),parries=Math.max(0,fin(st.bestParries)),extractions=Math.max(0,fin(st.extractions)),shares=Math.max(0,fin(st.shares));return [
 {id:'chapters',name:'Finish 12 chapters',progress:Math.min(chapters,12),target:12,title:'Keeper of the Chronicles'},
 {id:'runs',name:'Complete 10 endless runs',progress:Math.min(runs,10),target:10,title:'Mighty Man of the Valley'},
 {id:'score',name:'Score 25,000 in one run',progress:Math.min(best,25000),target:25000,title:'David’s Ten Thousands'},
 {id:'parries',name:'Land 20 perfect parries in one run',progress:Math.min(parries,20),target:20,title:'Watchman’s Eye'},
 {id:'extract',name:'Extract with honour 3 times',progress:Math.min(extractions,3),target:3,title:'Spoils of the Fallen'},
 {id:'share',name:'Share or copy 3 challenges',progress:Math.min(shares,3),target:3,title:'Herald of the Host'},
].map(o=>({...o,done:o.progress>=o.target}))}
export function cosmeticTitle(stats={}){const done=seasonObjectives(stats).filter(o=>o.done);return done.length?done[done.length-1].title:'Recruit of the Spring of Harod'}
export function encodeGroup(g={}){return 'ELAHG1.'+b64url(JSON.stringify({v:1,groupName:cleanName(g.groupName,32),groupCode:String(g.groupCode||'').replace(/[^A-Z0-9-]/gi,'').slice(0,16).toUpperCase(),scores:sortGroupScores(g.groupScores||[])}))}
export function decodeGroup(code){try{if(!String(code).startsWith('ELAHG1.')||String(code).length>16384)return null;const g=JSON.parse(unb64url(String(code).slice(7)));if(!g||typeof g!=='object'||Array.isArray(g)||g.v!==1)return null;return {groupName:cleanName(g.groupName,32),groupCode:String(g.groupCode||'').replace(/[^A-Z0-9-]/gi,'').slice(0,16).toUpperCase(),groupScores:sortGroupScores(g.scores||[])}}catch{return null}}
export function mergeGroupScores(existing=[],imported=[]){const by=new Map();for(const r of [...sortGroupScores(existing),...sortGroupScores(imported)]){const old=by.get(r.name);by.set(r.name,old&&old.score>=r.score?old:r)}return sortGroupScores([...by.values()])}
export function analyticsFunnel(events=[]){const count=t=>events.filter(e=>e&&e.type===t).length;const starts=count('endless_start'),finishes=count('endless_death')+count('endless_extract'),shares=count('share_record')+count('copy_challenge');return {chapterClears:count('chapter_clear'),endlessStarts:starts,endlessFinishes:finishes,extractions:count('endless_extract'),shares,challengeImports:count('challenge_import'),groupSaves:count('group_save'),finishRate:starts?Math.round(finishes/starts*100):0,shareRate:finishes?Math.round(shares/finishes*100):0}}
