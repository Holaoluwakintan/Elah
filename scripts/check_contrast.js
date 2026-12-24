// WCAG contrast gate for key UI text pairs (declared from style.css).
// Alpha backgrounds are composited over the darkest scene tone (#140a02)
// as a worst case. Text pairs must reach 4.5:1, large/UI pairs 3:1.
const pairs = [
  // [name, fg, bg, min]
  ['body ink on bg', '#f6ead2', '#140d07', 4.5],
  ['gold button text', '#2a1a07', '#c18f3c', 4.5],
  ['gold button text (light stop)', '#2a1a07', '#f1d08f', 4.5],
  ['ghost button gold on dark', '#e8c27a', '#140d07', 4.5],
  ['prompt cream on pill over bright scene', '#fff2c8', '#443e3a', 4.5],
  ['growth summary on pill over bright scene', '#ffe2a0', '#443e3a', 4.5],
  ['toast ink on toast bg', '#f5e9cf', '#0f0802', 4.5],
  ['toast accent gold', '#e8c27a', '#0f0802', 4.5],
  ['settings seg text', '#f1e1bf', '#241708', 4.5],
  ['settings note (75% opacity over panel)', '#c9b896', '#241708', 4.5],
  ['next-goal text', '#ffe9b8', '#140a02', 4.5],
  ['next-goal small', '#e8cfa0', '#140a02', 4.5],
  ['beta diagnostics', '#d8f3dc', '#000000', 4.5],
  ['beta action button', '#ffe2a0', '#2a1a07', 4.5],
  ['feat card body', '#d2c4aa', '#241708', 4.5],
  ['focus outline vs dark', '#ffd36a', '#140d07', 3.0],
  // P1-3 weak spots fixed in the accessibility batch. Pill backings are
  // rgba(15,8,2,.78) composited over a white (brightest) scene = #443e3a.
  ['cinema skip on black', '#f3e2c0', '#000000', 4.5],
  ['cinema location on black', '#e8cfa0', '#000000', 4.5],
  ['pwa dismiss on banner', '#f1e1bf', '#1a0e04', 4.5],
  ['pwa note on banner', '#d8c6aa', '#1a0e04', 4.5],
  ['wave gold on pill over bright scene', '#e8c27a', '#443e3a', 4.5],
  ['goal cream on pill over bright scene', '#f3e2c0', '#443e3a', 4.5],
  ['fps badge ok', '#44ff88', '#0f0802', 4.5],
  ['fps badge warn', '#ffcc44', '#0f0802', 4.5],
  ['fps badge crit', '#ff7777', '#0f0802', 4.5],
  ['season small text', '#a8b8c8', '#131c28', 4.5],
  ['season claimed small', '#7ee2a8', '#1e2838', 4.5],
  ['leaderboard muted', '#c9b896', '#1a0e04', 4.5],
];
function lum(hex){const c=hex.replace('#','');const f=i=>{const v=parseInt(c.substr(i,2),16)/255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);};return 0.2126*f(0)+0.7152*f(2)+0.0722*f(4);}
function ratio(a,b){const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+0.05)/(y+0.05);}
let fail=0;
for(const [name,fg,bg,min] of pairs){const r=ratio(fg,bg);const ok=r>=min;if(!ok)fail++;console.log(`${ok?'PASS':'FAIL'} ${name}: ${r.toFixed(2)}:1 (min ${min})`);}
if(fail){console.error(`contrast gate: ${fail} pair(s) below minimum`);process.exit(1);}
console.log(`contrast gate: ${pairs.length} pairs pass`);
