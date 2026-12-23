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
export function blessingChoices(seed,wave,owned=[]){const rng=seededRng(`${seed}:blessing:${wave}`);const pool=BLESSINGS.filter(b=>!owned.includes(b.id)||['heal','spoils','endure'].includes(b.id));const out=[];while(out.length<3&&pool.length){out.push(pool.splice(Math.floor(rng()*pool.length),1)[0])}return out}
export function endlessWavePlan(seed,wave,bossKind=null){
  const rng=seededRng(`${seed}:wave:${wave}`);const boss=wave%5===0, elite=wave%3===0&&!boss;
  const count=boss?5:Math.min(18,4+Math.floor(wave*1.35)+(elite?2:0));const list=[];
  if(boss){list.push([bossKind||(wave<=5?'goliath':wave<=10?'ched':'egypt'),0,-32]);for(let i=0;i<4;i++)list.push([i%2?'archer':'captain',(i%2?1:-1)*(8+i*3),-27-i*2])}
  else for(let i=0;i<count;i++){let kind='phil';if(elite&&i===0)kind='captain';else if(wave>=2&&i%3===0)kind='archer';else if(wave>=3&&i%4===0)kind='shield';else if(wave>=6&&rng()<.16)kind='captain';list.push([kind,((i%4)-1.5)*8+(rng()-.5)*6,-24-Math.floor(i/4)*8-rng()*6])}
  const modifiers=['None','Swift host','Armoured host','Archers’ rain','Champion’s pride','Dust storm'];
  return {wave,boss,elite,modifier:wave<3?'None':modifiers[Math.floor(rng()*(modifiers.length-1))+1],list,name:`${boss?'CHAMPION':elite?'ELITE':'MIGHTY MEN'} WAVE ${wave}`};
}
export function runScore({kills=0,wave=1,seconds=0,parries=0,extracted=false}={}){return Math.max(0,Math.round(kills*100+Math.max(0,wave-1)*750+seconds*12+parries*180+(extracted?1500+wave*250:0)))}
export function masteryStars({done=false,seconds=0,kills=0,deaths=0}={}){if(!done)return 0;let s=1;if(seconds>0&&seconds<=900)s++;if(deaths===0||kills>=20)s++;return Math.min(3,s)}
const b64url=s=>{const b=typeof btoa==='function'?btoa(unescape(encodeURIComponent(s))):Buffer.from(s,'utf8').toString('base64');return b.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const unb64url=s=>{s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return typeof atob==='function'?decodeURIComponent(escape(atob(s))):Buffer.from(s,'base64').toString('utf8')};
export function encodeChallenge(c){return 'ELAH1.'+b64url(JSON.stringify({v:1,mode:c.mode||'laststand',seed:String(c.seed||'').slice(0,64),score:Math.max(0,Math.floor(c.score||0)),wave:Math.max(1,Math.floor(c.wave||1)),kills:Math.max(0,Math.floor(c.kills||0)),seconds:Math.max(0,Math.floor(c.seconds||0)),name:String(c.name||'A Mighty Man').slice(0,24)}))}
export function decodeChallenge(code){try{if(!String(code).startsWith('ELAH1.'))return null;const c=JSON.parse(unb64url(String(code).slice(6)));if(c.v!==1||!c.seed)return null;return {...c,score:Math.max(0,Math.floor(c.score||0)),wave:Math.max(1,Math.floor(c.wave||1)),kills:Math.max(0,Math.floor(c.kills||0)),seconds:Math.max(0,Math.floor(c.seconds||0)),name:String(c.name||'A Mighty Man').slice(0,24)}}catch{return null}}
export function weeklyBoss(date=new Date()){const bosses=[['goliath','Goliath of Gath'],['ched','Chedorlaomer'],['egypt','The Egyptian Champion'],['captain','Captain of the Host']];const week=Math.floor(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())/604800000);const [kind,name]=bosses[Math.abs(week)%bosses.length];return {week,kind,name,seed:`elah-week-${week}`}}
export function seasonFor(date=new Date()){const start=Date.UTC(2026,11,23);const n=Math.max(1,Math.floor((date.getTime()-start)/(90*86400000))+1);return {id:n,name:n===1?'Season 1 · The Sifting of Gideon':`Season ${n} · Chronicles of the Covenant`,ends:new Date(start+n*90*86400000).toISOString().slice(0,10)}}
export function sortGroupScores(rows=[]){return rows.filter(r=>r&&typeof r.name==='string').map(r=>({name:r.name.slice(0,24),score:Math.max(0,Math.floor(r.score||0)),wave:Math.max(1,Math.floor(r.wave||1))})).sort((a,b)=>b.score-a.score).slice(0,50)}
export function analyticsEvent(type,data={},now=Date.now()){return {type:String(type).replace(/[^a-z0-9_-]/gi,'').slice(0,40),at:Math.floor(now/1000),data:Object.fromEntries(Object.entries(data).filter(([,v])=>['string','number','boolean'].includes(typeof v)).slice(0,12).map(([k,v])=>[String(k).slice(0,24),typeof v==='string'?v.slice(0,64):v]))}}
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
