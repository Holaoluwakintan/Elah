// Public-bundle QA strip (delight guardrails: strict locking, public online
// hidden, realism dev-only). Source keeps the QA bot/hook for browser tests;
// the shipped web/mobile bundles must not: ?bot / ?qaSpeed / ?qaRender /
// ?botMenu / direct ?l=N level jump / window.__elah / ?online=1 /
// ?realism=1 / ?dev=1 are all inert after this transform. Builders accept
// --dev-qa to retain the source behaviour for local QA builds only.
'use strict';

// §66: verification must not depend on one spelling. Any shipped JS
// reading a known QA/dev query key, or probing location.search directly,
// fails the public build. URLSearchParams itself is allowed only in the
// two gate files whose exact stripped assignments are asserted below.
const FORBIDDEN = [
  /\.(?:get|has)\s*(?:\?\.)?\s*\(\s*['"`](?:bot|online|realism|dev|l|hd|shotx|qaSpeed|qaRender|botMenu)['"`]\s*\)/, // §70 optional-chaining get?.('online')
  /['"]qaSpeed['"]/, /['"]qaRender['"]/, /['"]botMenu['"]/,
  /window(?:\.__elah|\[['"]__elah['"]\])/,
  /(?:location|document\s*\.\s*location|window\s*\.\s*location)\s*\.\s*search\s*(?:\.|\[)/,
  // §67 alternate spellings
  /\blocation\s*(?:\.href\s*\.\s*(?:includes|indexOf|match|search)|\[\s*['"](?:search|href)['"]\s*\])/, // §67 probing, not navigation
  /\bdocument\s*\.\s*URL\b/,
  /\.(?:get|has)\s*\[|\[\s*['"](?:get|has)['"]\s*\]\s*\(/,
  /['"](?:bo|onli|real|de|qaSpe|qaRen|botMe)['"]\s*\+/,
  /(?:globalThis|self|window)\s*(?:\.__elah|\[\s*['"]__elah['"]\s*\])/,
  /\.search\s*(?:\.|\[|\?\.)/, // §70 u.search.includes('online=1') (uri.search(regex) stays allowed)
  /\b(?:params|Q)\s*\.\s*toString\s*\(\s*\)\s*\.\s*(?:includes|indexOf|match|search)\b/, // §71 alias query probe
  /['"`](?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)=/, // §71 includes('online=1') any receiver
  /\\u00(?:62|6c|6f|72|64)/i, // §71 unicode-escaped gate letters in shipped JS
  /\[\s*['"`](?:__el|__ela)['"`]\s*\+/, // §71 window['__el'+'ah']
  /=\s*(?:window\s*\.\s*|document\s*\.\s*)?location\s*\.\s*search\b/, // §71 const s=location.search
  /\.(?:get|has)\s*\.\s*bind\s*\(/, // §72 bound alias: params.get.bind(params)('online')
  /\b(?:window|document|globalThis|self)\s*\[\s*['"`][^'"`]*['"`]\s*\+/, // §72 window['loc'+'ation']
  /\[\s*['"`](?:loc|loca|locat|sea|sear|searc|href)['"`]\s*\+/, // §72/§86 concatenated location/search member (sea+rch too)
  /['"`](?:onl|rea|qaS|qaR|botM)['"`]\s*\+/, // §72 'onl'+'ine=1' gate-name concat
  /\[\s*`(?:get|has|__elah)`\s*\]/, // §73 params[`get`] / window[`__elah`]
  /\.(?:get|has)\s*(?:\?\.)?\s*\(\s*`[^`]*\$\{/, // §73 params.get(`on${'line'}`)
  /['"`](?:b|o|on|onlin|r|re|reali|realis|d|q|qa|qaSp|qaSpe|qaSpee|qaRe|qaRen|qaRend|qaRende|botMe|botMen)['"`]\s*\+/, // §73 any-prefix gate concat
  /\blocation\s*\.\s*search\s*=(?!=)/, // §78 inline script must not rewrite the query into a gate (?online'+'=1)
  /\b(?:baseURI|documentURI)\b/, // §81 document.baseURI carries ?online=1
  /getEntriesByType\s*\(\s*['"`]navigation['"`]\s*\)[^\n;]{0,256}\.\s*name\b/, // §81 navigation entry name is full URL (duration stays allowed)
  /getEntriesByType\s*\(\s*['"`]navigation['"`]\s*\)\s*\[\s*\d+\s*\]\s*\.\s*name\b/, // §86 newline before [0].name
  /\bString\s*\(\s*(?:window\.|document\.)?location\s*\)|\blocation\s*\.\s*toString\s*\(|\$\{\s*(?:window\.|document\.)?location\s*\}|['"`]\s*\+\s*(?:window\.|document\.)?location(?![\w$.])|\b(?:window\.|document\.)?location\s*\+\s*['"`]/, // §86 stringifying location carries the full query URL
  /Reflect\s*\.\s*get\s*\([^)]{0,256}\blocation\b/, // §81 Reflect.get(location,'search'); §84 bounded (was quadratic on repeated Reflect.get(x,)
  /getOwnPropertyDescriptor\s*\([^)]{0,256}\blocation\b/, // §81 descriptor getter spelling; §84 bounded
  /\[\s*['"`](?:baseURI|documentURI)['"`]\s*\]/,
  /(?<!URLSearchParams\s*)\(\s*(?:window\s*\.\s*|document\s*\.\s*)?location\s*\.\s*search\s*\)/, // §89 parenthesised raw query alias
  /\.searchParams\s*\.\s*(?:toString|entries|keys|values|forEach)\b/, // §89 raw query enumeration in gate files
  /\b\w+\s*\.\s*toString\s*\(\s*\)\s*\.\s*(?:includes|indexOf|match|search)\s*\(\s*['"`](?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)\b/,
  // §96 dynamically constructed member names read the raw query around
  // the frozen gate: window[String.fromCharCode(108,...)].search,
  // atob/decodeURIComponent spellings, Reflect.get(window, computed).
  // Shipped code has zero computed window/document/globalThis/self
  // member access, so non-literal computed access on those receivers
  // is refused outright (literal ['name'] folds to .name in the norm).
  /\b(?:window|document|globalThis|self|top|parent)\s*\[\s*(?!['"`])/,
  /\bString\s*\.\s*(?:fromCharCode|fromCodePoint)\s*\(\s*\d|\b(?:atob|decodeURIComponent)\s*\(\s*['\"`]/,
  /Reflect\s*\.\s*get\s*\(\s*(?:window|document|globalThis|self|top|parent)\b/,
  /getOwnPropertyDescriptor\s*\(\s*(?:window|document|globalThis|self|top|parent)\b/,
  // §98 shipped JS must not load off-origin even if a surface drops
  // the CSP: absolute-URL fetch/import/beacon/Image-src/static-from.
  /\b(?:fetch|sendBeacon)\s*\(\s*['\"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i, // §99 https:evil, leading space, /\evil spellings
  /\bimport\s*\(\s*['\"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i,
  /\b(?:import|export)\b[^;]{0,200}?\bfrom\s*['"`](?:[a-z][a-z0-9+.-]*:)?[\\/]{2}/i, // §109 backslash spelling, server parity
  /\bimport\s*['"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i, // §109 side-effect static import loads off-origin too
  /\.src\s*=\s*['\"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i,
  /\bnew\s+(?:WebSocket|Worker|SharedWorker)\s*\(\s*['\"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i, // §99 literal off-origin socket/worker (shipped ws URL is a variable)
  /\b(?:fetch|sendBeacon|import)\s*\(\s*['\"`](?!(?:data|blob):)[a-z][a-z0-9+.-]*:['\"`]\s*\+/i, // §99 'https:' + '//evil' concatenation
  /\.open\s*\(\s*['\"`][A-Za-z]+['\"`]\s*,\s*['\"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i, // §99 xhr.open off-origin
  /\.setAttribute\s*\(\s*['"`](?:src|href|action|formaction|poster|background|ping)['"`]\s*,\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i, // §104 setAttribute('src', absolute)
  /\b(?:insertAdjacentHTML|document\s*\.\s*write|document\s*\.\s*writeln)\s*\([^)]{0,512}?(?:src|href|action|formaction)\s*=\s*['"]?\s*(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}/i, // §104 injected markup load
  /\bserviceWorker\s*\.\s*register\s*\(\s*['"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i, // §104 off-origin SW register
  // §105 aliased/dynamic-code gate probes + external-load spellings one
  // step past §104. Shipped JS has no eval/Function/string timers and
  // every dynamic import is a literal relative/bare specifier.
  /\beval\b|\bFunction\s*\(|[)\]]\s*\.\s*constructor\b|\b(?:setTimeout|setInterval)\s*\(\s*['"`]/,
  /\bimport\s*\(\s*(?!['"`])/, // non-literal dynamic import
  /\bimport\s*\(\s*['"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i, // data:/blob: import too (was excepted)
  /\.\s*(?:innerHTML|outerHTML)\s*\+?=\s*[^;]{0,512}?(?:src|href|action|formaction)\s*=\s*['"]?\s*(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}/i, // §105 innerHTML markup load
  /\b(?:fetch|sendBeacon|import)\s*\(\s*['"`][^'"`]{0,32}['"`]\s*\+\s*['"`][^'"`]{0,64}?(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}/i, // split-scheme concat
  /\b(?:fetch|sendBeacon|import)\s*\(\s*`[^`]{0,32}\$\{/i, // template-interpolated load URL
  /\bnew\s+URL\s*\(\s*['"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i, // fetch(new URL('https://...'))
  /\.\s*(?:action|formaction|srcset|poster|data|href|ping)\s*=\s*['"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i, // property-assignment loads
  /\.setAttribute(?:NS)?\s*\([^)]{0,128}?['"\`]\s*(?:[a-z][a-z0-9+.-]*:[\\/]{2}|[\\/]{2}|(?:javascript|data|vbscript):)/i, // split attr name / NS variant
  /\bReflect\s*\.\s*set\s*\([^)]{0,128}?['"`](?:src|href|action|formaction|poster|srcset|ping)['"`]/,
  /\.style\s*\.\s*setProperty\s*\([^)]{0,256}?(?:url\s*\(\s*['"]?\s*(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}|@import)/i,
  /\b(?:insertRule|replaceSync)\s*\([^)]{0,256}?(?:url\s*\(\s*['"]?\s*(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}|@import)/i,
  /\bnew\s+(?:FontFace|Audio)\s*\([^)]{0,128}?['"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i,
  /\.\s*srcdoc\b/, // iframe srcdoc script surface
  // §106 remaining literal off-origin load APIs (shipped cache.add takes
  // a variable Request; importScripts/EventSource have zero shipped uses)
  /\bimportScripts\s*\(\s*['"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i,
  /\bnew\s+(?:EventSource|Request)\s*\(\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i,
  /\.\s*(?:add|addAll)\s*\(\s*\[?\s*['"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i, // cache.add/addAll literal absolute (addAll array form too)
  // §107 ordinary-syntax spellings: parenthesised literals fold in the
  // normalised scan below; these cover split-slash concat, tagged
  // templates, Object.assign/defineProperty load props, and WebRTC
  // (zero shipped uses; STUN is an off-origin load CSP does not govern).
  /\b(?:fetch|sendBeacon|import)\s*\(\s*['"`]\/[\/"'`]*['"`]\s*\+\s*['"`]\//i,
  /\.\s*(?:src|href|action|formaction|poster|srcset|ping)\s*=\s*['"`]\/[\/"'`]*['"`]\s*\+\s*['"`]\//i,
  /\b(?:fetch|sendBeacon)\s*`\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i,
  /\bObject\s*\.\s*assign\s*\([^)]{0,256}?\b(?:src|href|action|formaction|poster|srcset|ping)\s*:\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i,
  /\bObject\s*\.\s*defineProperty\s*\([^)]{0,256}?['"`](?:src|href|action|formaction|poster|srcset|ping)['"`][^)]{0,128}?\bvalue\s*:\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i,
  /\bRTCPeerConnection\b|\biceServers\b/,
];
const QUERY_ALLOWLIST = new Set(['js/game.js', 'js/features.js']);
// §90 normalised gate scan: spelling accumulation kept missing equivalent
// forms (self/top/parent.location, computed members, \x/\u escapes in
// strings and identifiers, .get.call/apply, new URL(location.href).search,
// navigation-entry name). Decode escapes and fold ['name']/[`name`] to
// .name, then run FORBIDDEN plus these on the normalised text too.
function normalizeGateScan(src) {
  let out = String(src)
    .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => { const n = parseInt(h, 16); return n <= 0x10FFFF ? String.fromCodePoint(n) : '\uFFFD'; })
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  out = out.replace(/\[\s*['"`]([A-Za-z_$][A-Za-z0-9_$]*)['"`]\s*\]/g, '.$1');
  // §91 ordinary spellings the §90 scan missed: optional chaining,
  // parenthesised receiver, template-interpolated member, href alias.
  out = out.replace(/\?\.\s*\(/g, '(') // §107 fetch?.('https://…') optional call
    .replace(/\(\s*\(\s*(['"`][^'"`\n]{0,512}['"`])\s*\)/g, '($1').replace(/=\s*\(\s*(['"`][^'"`\n]{0,512}['"`])\s*\)/g, '=$1') // §107 fetch(('https://…')) parenthesised literal
    .replace(/\?\./g, '.')
    .replace(/\(\s*((?:window|document|self|top|parent|globalThis)\s*\.\s*location|location)\s*\)/g, ' $1 ') /* §105 keep token boundary: new URL(location) must not fold to URLlocation */
    .replace(/\[\s*`([A-Za-z_$][A-Za-z0-9_$]*)?\$\{\s*['"`]([A-Za-z0-9_$]*)['"`]\s*\}([A-Za-z0-9_$]*)`\s*\]/g,
      (_, a, b, c) => '.' + (a || '') + b + (c || ''));
  // Exact shipped href uses stay allowed; any other href read is an
  // aliasable raw-query probe (const h = location.href; h.split('?')).
  // §105 deleting every new URL(location.href) let u.href/String(u)/
  // {href}=u read the raw query; exact shipped constructions are
  // removed per-label in assertNoQa, everything else refuses below.
  out = out.replace(/\blocation\.href\s*=(?!=)/g, 'location.assign=');
  return out;
}
const EXTRA_FORBIDDEN = [
  /\blocation\s*\.\s*search\b/, // any receiver chain ending in location.search (exact live construction removed by caller)
  /\b(?:self|top|parent|window|document|globalThis)\s*\.\s*location\s*\.\s*href\s*\.\s*(?:includes|indexOf|match|search|split)\b/,
  /\blocation\s*\.\s*href\s*\.\s*split\b/,
  /new\s+URL\s*\([^)]{0,256}\blocation\b[^)]{0,256}\)\s*\.\s*(?:search|searchParams)\b/,
  /\{[^}]{0,256}\bsearchParams\b[^}]{0,256}\}\s*=\s*new\s+URL\b/,
  /\.(?:get|has)\s*\.\s*(?:call|apply)\s*\(/,
  /getEntries(?:ByType)?\s*\([^)]{0,128}\)\s*(?:\[[^\]]{0,32}\]\s*)?\.\s*name\b/,
  /\blocation\s*\.\s*href\b/, // §91 bare href read outside exact shipped constructions
  /\blocation\s*\[\s*`[^`]*\$\{/, // §91 template member on location that did not fold
  /(?:^|[=(:,;]|\breturn\s+|\bcase\s+)\s*(?:window\s*\.\s*|document\s*\.\s*|self\s*\.\s*|top\s*\.\s*|parent\s*\.\s*|globalThis\s*\.\s*)?location\s*(?=[;,)\]}]|\|\||&&|\?)/, // §92 const L=location two-step alias (property names/cp.location stay allowed)
  /(?:^|[=(:,;]|\breturn\s+|\bcase\s+)\s*document\s*(?=[;,)\]}]|\|\||&&|\?)/, // §92 const d=document; d.URL alias
  /(?:&&|\|\||\?\?|\?|\[)\s*(?:window\s*\.\s*|document\s*\.\s*|self\s*\.\s*|top\s*\.\s*|parent\s*\.\s*|globalThis\s*\.\s*)?location\s*(?=[;,)\]}?:]|&&|\|\|)/, // §94 expression-position alias: true&&location, 1?location:null, [location], location||null
  /(?:&&|\|\||\?\?|\?|\[)\s*document\s*(?=[;,)\]}?:]|&&|\|\|)/, // §94 [document] / true&&document alias
  /\b\w+\s*\[\s*\d+\s*\]\s*\.\s*name\b/, // §94 aliased navigation entry e[0].name is the full query URL
  /\bimport\s*\.\s*meta\b/, // §92 import.meta.url carries the query
  /\.(?:includes|indexOf|match|search)\s*\(\s*['"`]#?(?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)\b/, // §92 gate-name probe on any alias (hash/nav/href); #coop= stays allowed
  /\.hash\s*===?\s*['"`]#(?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)\b/, // §92 location.hash==='#bot'
  /\.hash\s*\.\s*(?:slice|substring|substr|endsWith|includes|indexOf|match|search|split)\b/, // §100 hash.slice(1)==='online' / hash.endsWith('bot')
  /\.hash\s*\.\s*startsWith\s*\(\s*(?!['"`]#coop=)/, // §100 only the shipped #coop= invite probe stays allowed
  /\.(?:endsWith|startsWith)\s*\(\s*['"`]#?(?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)\b/, // §100 alias h.endsWith('bot')
  /\.(?:slice|substring|substr)\s*\([^)]{0,32}\)\s*===?\s*['"`]#?(?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)\b/, // §100 alias h.slice(1)==='online'
  /\.hash\s*===?\s*['"`]#['"`]\s*\+/, // §100 '#'+'online' concatenation
  // §102 bare global alias: const w=window / return globalThis / ()=>self /
  // [window] / {x:window} then w.location.search evaded every member scan.
  // if(window) and typeof window stay allowed (no value capture).
  /(?:^|[=(:,;]|\breturn\s+|\bcase\s+|=>\s*)\s*(?:window|globalThis|self|parent)\s*(?=[;,)\]}]|\|\||&&|\?)/,
  /(?:&&|\|\||\?\?|\?|\[)\s*(?:window|globalThis|self|parent)\s*(?=[;,)\]}?:]|&&|\|\|)/,
  /\b(?:window|globalThis|self|parent)\s*\.\s*(?:location|document)\s*(?=[;,)\]}]|\|\||&&|\?)/, // const l=window.location / const d=window.document
  /\.search\b(?!\s*(?:=(?!=)|\())/, // §104 bare .search read on an aliased URL (u.search='' write and uri.search() call stay allowed; exact game.js reads removed by caller)
  /Reflect\s*\.\s*get\s*\([^)]{0,256}['"`](?:search|href|searchParams)['"`]/, // §104 Reflect.get(u,'search')
  /\.toString\s*\(\s*\)\s*\.\s*split\s*\(\s*['"`]\?/, // §104 u.toString().split('?')[1] raw query
  /new\s+URL\b[^;]{0,256}?\blocation\b/, // §105 URL built from location outside exact shipped shapes
  /(?:=>|\byield)\s*(?:window\s*\.\s*|document\s*\.\s*|self\s*\.\s*|top\s*\.\s*|parent\s*\.\s*|globalThis\s*\.\s*)?location\s*(?=[;,)\]}]|\|\||&&|\?)/, // §105 ()=>location alias
  /getEntries(?:ByType)?\s*\([^)]{0,128}\)[\s\S]{0,256}?\.\s*name\b/, // §105 aliased nav entry .name
  /\{[^}]{0,256}\bname\b[^}]{0,256}\}\s*=\s*[^;]{0,128}?getEntries/, // §105 {name:n}=navEntry
];
// §87 destructured-location gate as a linear brace-segment scan: the
// regex backtracked quadratically on '{search search search…' with no
// closing brace (2.3s at 112KB), hanging builder/server verification.
function hasDestructuredLocation(src) {
  const text = String(src); let segStart = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '{') segStart = i + 1;
    else if (c === '}' && segStart >= 0) {
      const seg = text.slice(segStart, i); segStart = -1;
      if (/\b(?:search|searchParams|href)\b/.test(seg) &&
          /^\s*=\s*(?:window\.|document\.)?location\b/.test(text.slice(i + 1, i + 65))) return true;
      if (/\bsearch\b/.test(seg) && /^\s*=(?!\s*(?:params|Q)\b)/.test(text.slice(i + 1, i + 65))) return true; /* §104 const {search:s}=urlObject */
      if (/\b(?:href|toString)\b/.test(seg) && /^\s*=/.test(text.slice(i + 1, i + 65))) return true; /* §105 {href:h}=urlObject */
      if (/\b(?:location|document)\b/.test(seg) &&
          /^\s*=\s*(?:window|globalThis|self|parent)\b/.test(text.slice(i + 1, i + 65))) return true; /* §102 const {location:l}=window */
    }
  }
  return false;
}


// §95 string/regex-aware comment strip + literal blanking. A comment
// between object and member (location/*x*/.search) defeated every
// member-access pattern, and a string/regex literal containing the
// exact stripped gate text satisfied the exact-shape checks while
// computed keys enabled the gates. Scans therefore also run on a
// comment-stripped copy, and exact/count/shape checks run on code
// with literal contents blanked (template ${…} code kept).
function stripJsComments(src) {
  const s = String(src); let out = '', i = 0, prev = '';
  const regexAllowed = () => !prev || '(,=:[!&|?{};+-*%<>^~'.includes(prev) ||
    /(?:^|\W)(?:return|typeof|case|in|of|new|delete|void|instanceof|yield|await)$/.test(prev);
  while (i < s.length) {
    const c = s[i], n = s[i + 1];
    if (c === '/' && n === '/') { const nl = s.indexOf('\n', i); i = nl < 0 ? s.length : nl; out += ' '; continue; }
    if (c === '/' && n === '*') { const close = s.indexOf('*/', i + 2); i = close < 0 ? s.length : close + 2; out += ' '; continue; }
    if (c === "'" || c === '"' || c === '`') {
      out += c; i++;
      while (i < s.length && s[i] !== c) { if (s[i] === '\\') { out += s.slice(i, i + 2); i += 2; continue; } out += s[i]; i++; }
      if (i < s.length) { out += s[i]; i++; }
      prev = c; continue;
    }
    if (c === '/' && regexAllowed()) { // regex literal: copy whole, // inside is not a comment
      let j = i + 1, inClass = false;
      while (j < s.length && s[j] !== '\n') {
        if (s[j] === '\\') { j += 2; continue; }
        if (s[j] === '[') inClass = true;
        else if (s[j] === ']') inClass = false;
        else if (s[j] === '/' && !inClass) break;
        j++;
      }
      if (j < s.length && s[j] === '/') { out += s.slice(i, j + 1); i = j + 1; prev = '/'; continue; }
    }
    out += c;
    if (!/\s/.test(c)) prev = /[\w$]/.test(c) ? (prev + c).slice(-12) : c;
    i++;
  }
  return out;
}
function blankLiteralContents(code) {
  const s = String(code); let out = '', i = 0, prev = '';
  const regexAllowed = () => !prev || '(,=:[!&|?{};+-*%<>^~'.includes(prev) ||
    /(?:^|\W)(?:return|typeof|case|in|of|new|delete|void|instanceof|yield|await)$/.test(prev);
  while (i < s.length) {
    const c = s[i];
    if (c === "'" || c === '"') {
      out += c; i++;
      while (i < s.length && s[i] !== c && s[i] !== '\n') { if (s[i] === '\\') i++; out += ' '; i++; }
      if (i < s.length && s[i] === c) { out += c; i++; }
      prev = c; continue;
    }
    if (c === '`') { // blank template text, keep ${…} expression code
      out += c; i++;
      while (i < s.length && s[i] !== '`') {
        if (s[i] === '\\') { out += '  '; i += 2; continue; }
        if (s[i] === '$' && s[i + 1] === '{') {
          let depth = 0, j = i + 1;
          while (j < s.length) { if (s[j] === '{') depth++; else if (s[j] === '}' && --depth === 0) break; j++; }
          out += '${' + blankLiteralContents(s.slice(i + 2, j)) + '}';
          i = j + 1; continue;
        }
        out += s[i] === '\n' ? '\n' : ' '; i++;
      }
      if (i < s.length) { out += '`'; i++; }
      prev = '`'; continue;
    }
    if (c === '/' && regexAllowed()) {
      let j = i + 1, inClass = false;
      while (j < s.length && s[j] !== '\n') {
        if (s[j] === '\\') { j += 2; continue; }
        if (s[j] === '[') inClass = true;
        else if (s[j] === ']') inClass = false;
        else if (s[j] === '/' && !inClass) break;
        j++;
      }
      if (j < s.length && s[j] === '/' && j > i + 1) { out += '/' + ' '.repeat(j - i - 1) + '/'; i = j + 1; prev = '/'; continue; }
    }
    out += c;
    if (!/\s/.test(c)) prev = /[\w$]/.test(c) ? (prev + c).slice(-12) : c;
    i++;
  }
  return out;
}

// §84 quote-aware bounded tag scan (meta/base): the old [^>]* regexes
// were quadratic on crafted repeated '<meta '/'<base ' input, hanging
// the builder. An unclosed tag fails closed after 8 KiB.
function scanTags(src, tag, label) {
  const out = [];
  let prevEnd = -1; /* §85 a '<meta' inside a previous tag's attrs is not a tag: skipping overlaps kills the quadratic rescan */
  for (const m of String(src).matchAll(new RegExp('<' + tag + '\\b', 'gi'))) {
    if (m.index < prevEnd) continue;
    let i = m.index + m[0].length, quote = null;
    const tagEnd = Math.min(src.length, i + 8192);
    while (i < tagEnd) {
      const c = src[i];
      if (quote) { if (c === quote) quote = null; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
      i++;
    }
    if (i >= tagEnd && src[i] !== '>') throw new Error(`strip_qa: unclosed ${tag} tag in ${label}`);
    prevEnd = i;
    out.push({ attrs: src.slice(m.index + m[0].length, i), index: m.index, end: i });
  }
  return out;
}
function scanTagAttrs(src, tag, label) { return scanTags(src, tag, label).map(t => t.attrs); }
const decodeEntities = (s) => String(s).replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(Math.min(0x10FFFF, parseInt(h, 16))))
  .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Math.min(0x10FFFF, Number(d))))
  .replace(/&(colon|sol|Tab|NewLine);/gi, (_, n) => ({ colon: ':', sol: '/', tab: '\t', newline: '\n' })[n.toLowerCase()]);
// §84 linear CSS comment strip (regex replace was quadratic on
// repeated unterminated '/*'); an unterminated comment eats the rest,
// matching CSS tokenisation.
function stripCssComments(src) {
  const s = String(src); let out = '', i = 0;
  while (i < s.length) {
    const open = s.indexOf('/*', i);
    if (open < 0) { out += s.slice(i); break; }
    out += s.slice(i, open);
    const close = s.indexOf('*/', open + 2);
    if (close < 0) break;
    i = close + 2;
  }
  return out;
}


// §97 external-reference normalisation: CSS escapes (\68ttps, u\72l,
// @\69mport, \/\/) and image-set() string forms passed the plain regexes,
// and manifest URLs hid behind backslashes/C0/tab that the WHATWG URL
// parser strips. Decode first, then check; collect manifest URL fields
// recursively so future fields fail closed (related_applications is
// external by design and skipped).
function decodeCssEscapes(src) {
  return String(src).replace(/\\([0-9a-fA-F]{1,6})[ \t\r\n\f]?/g, (_, h) => {
    const n = parseInt(h, 16);
    return n === 0 || n > 0x10FFFF ? '\uFFFD' : String.fromCodePoint(n);
  }).replace(/\\([\s\S])/g, (_, c) => (c === '\n' || c === '\r' || c === '\f' ? '' : c));
}
function cssHasExternal(src) {
  const css = decodeCssEscapes(src).replace(/\s+/g, ' ');
  return /@import\b/i.test(css)
    || /url\(\s*['"]?\s*(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}/i.test(css)
    || /url\(\s*['"]?\s*(?!data:)[a-z][a-z0-9+.-]*:/i.test(css)
    || /(?:-webkit-)?image-set\(\s*['"]\s*(?:(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}|(?!data:)[a-z][a-z0-9+.-]*:)/i.test(css);
}
function manifestHasExternal(m) {
  // §105 prefer_related_applications + external related app is an
  // off-origin install prompt the recursive walk skipped entirely.
  if (m && m.prefer_related_applications === true && Array.isArray(m.related_applications) &&
      m.related_applications.some(a => a && typeof a.url === 'string' && urlIsExternal(a.url, false))) return true;
  const urls = []; let overflow = false; // §107 cap truncation failed open: later external URLs were never examined
  const walk = (v, depth) => {
    if (!v || typeof v !== 'object') return;
    if (depth > 8 || urls.length > 512) { overflow = true; return; }
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    for (const [k, val] of Object.entries(v)) {
      if (k === 'related_applications') continue;
      if (typeof val === 'string' && ['url', 'src', 'action', 'start_url', 'scope', 'id'].includes(k)) urls.push(val);
      else walk(val, depth + 1);
    }
  };
  walk(m, 0);
  if (overflow) return true;
  return urls.some(u => {
    const t = u.replace(/[\t\r\n]/g, '').replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, '');
    return t.includes('\\') || /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(t) || /^[a-z][a-z0-9+.-]*:/i.test(t);
  });
}
function htmlAttrUrl(attrs, name) {
  // §99 quote-aware attribute tokenizer, first duplicate wins: the
  // regex found attribute-looking text inside another attribute's
  // quoted value (data-x="src=js/game.js " src=https://evil) before
  // the real attribute, hiding external script/img/base URLs and
  // faking the CSP meta. Entities decode after tokenising, matching
  // browser parsing (&quot; never ends a value).
  const s = String(attrs), want = name.toLowerCase(); let i = 0;
  while (i < s.length) {
    while (i < s.length && /[\s/]/.test(s[i])) i++;
    if (i >= s.length) break;
    let j = i; while (j < s.length && !/[\s=/>]/.test(s[j])) j++;
    const attr = s.slice(i, j).toLowerCase(); i = j;
    while (i < s.length && /\s/.test(s[i])) i++;
    let value = '';
    if (s[i] === '=') {
      i++; while (i < s.length && /\s/.test(s[i])) i++;
      const q = s[i];
      if (q === '"' || q === "'") { const end = s.indexOf(q, i + 1); value = end < 0 ? s.slice(i + 1) : s.slice(i + 1, end); i = end < 0 ? s.length : end + 1; }
      else { let k = i; while (k < s.length && !/[\s>]/.test(s[k])) k++; value = s.slice(i, k); i = k; }
    }
    if (attr === want) return decodeEntities(value).replace(/[\t\r\n]/g, '').trim();
    if (!attr) i++;
  }
  return '';
}
function urlIsExternal(u, allowData) {
  const t = String(u).replace(/[\t\r\n]/g, '').replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, '');
  if (!t) return false;
  if (allowData && /^(?:data|blob):/i.test(t)) return false;
  return /^[\\/]{2}/.test(t) || /^[a-z][a-z0-9+.-]*:/i.test(t); // §99 /\evil and https:evil are off-origin under WHATWG parsing
}

// §98 CSP meta was a substring search: the exact string inside an HTML
// comment, <template> or after load-bearing content satisfied builder
// and server verification while applying no policy, and unscanned
// attributes (srcset/poster/ping/use/image) then loaded externally on
// header-less surfaces (Capacitor www, generic static preview). Parse
// real meta tags in comment-blanked text, require the pinned policy
// before the first load-bearing element, scan the extra attributes,
// and scan <style> bodies linearly (the lazy regex was quadratic on
// repeated unclosed <style> tags, hanging verification).
const CSP_META_CONTENT = "default-src 'self'; script-src 'self' 'sha256-ysRZfogXlxawiIWfKBuUvk70uo71lbSjpW3k4AQhWl8='; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' blob:; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-src 'none'";
function blankHtmlComments(src) {
  const s = String(src); let out = '', i = 0;
  while (i < s.length) {
    const open = s.indexOf('<!--', i);
    if (open < 0) { out += s.slice(i); break; }
    out += s.slice(i, open);
    const close = s.indexOf('-->', open + 4);
    const end = close < 0 ? s.length : close + 3;
    out += ' '.repeat(end - open);
    i = end;
  }
  return out;
}
function styleBodies(src) { // null = unclosed/oversized, fail closed
  const s = String(src), lower = s.toLowerCase(), out = [];
  let i = 0;
  while (true) {
    const open = lower.indexOf('<style', i);
    if (open < 0) return out;
    const after = s[open + 6];
    if (after !== undefined && /[\w-]/.test(after)) { i = open + 6; continue; }
    let j = open + 6, quote = null;
    const tagEnd = Math.min(s.length, j + 8192);
    while (j < tagEnd) {
      const c = s[j];
      if (quote) { if (c === quote) quote = null; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
      j++;
    }
    if (j >= tagEnd && s[j] !== '>') return null;
    const close = lower.indexOf('</style', j + 1);
    if (close < 0 || close - j > 1048576) return null;
    out.push(s.slice(j + 1, close));
    const gt = s.indexOf('>', close);
    i = gt < 0 ? s.length : gt + 1;
  }
}
function multiUrlHasExternal(v, allowData) {
  // srcset/imagesrcset candidates and ping URL lists; data: URLs
  // contain commas, so check the first token of each comma part and
  // also any whitespace-separated absolute URL anywhere in the value.
  const t = String(v || '');
  if (/(?:^|[\s,])(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}/i.test(t)) return true;
  return t.split(',').some(part => {
    const tok = part.trim().split(/\s+/)[0] || '';
    return tok && urlIsExternal(tok, allowData);
  });
}
const LOAD_BEARING_ATTRS = { link: ['href', 'src', 'imagesrcset'], img: ['src', 'srcset'],
  video: ['src', 'poster'], audio: ['src'], source: ['src', 'srcset'], track: ['src'],
  input: ['src', 'formaction'], button: ['formaction'], frame: ['src'], form: ['action'],
  body: ['background'], table: ['background'], td: ['background'], th: ['background'],
  use: ['href', 'xlink:href'], image: ['href', 'xlink:href', 'src', 'srcset'], mglyph: ['src'], a: ['ping'], // §107 <image src> parses as <img>; MathML mglyph loads
  feimage: ['href', 'xlink:href'], area: ['ping'], tr: ['background'] }; /* §104 frame/background/formaction parity */

function hasPinnedCspMeta(src, label) {
  const text = blankHtmlComments(String(src)).replace(/[\t\r\n]/g, ' ');
  const load = text.search(/<(?:script|link|img|style|video|audio|source|track|input|iframe|object|embed|form|base|template|noscript|title|textarea|xmp|svg|math|plaintext)\b/i); // §99 meta inside RCDATA/foreign content is text, not a policy
  return scanTags(text, 'meta', label).some(t => {
    if (load >= 0 && t.index > load) return false;
    return htmlAttrUrl(t.attrs, 'http-equiv').toLowerCase() === 'content-security-policy'
      && htmlAttrUrl(t.attrs, 'content') === CSP_META_CONTENT;
  });
}

function replaceExact(src, from, to, label) {
  if (!src.includes(from)) throw new Error(`strip_qa: expected source not found (${label}): ${from.slice(0, 80)}`);
  return src.replace(from, to);
}

function stripGameJs(src) {
  let s = src;
  s = replaceExact(s, "const Q = new URLSearchParams(location.search);",
    "const Q = (() => { const raw = new URLSearchParams(location.search); const out = new URLSearchParams(); for (const k of ['q','challenge','nomusic','intro']) if (raw.has(k)) out.set(k, raw.get(k)); return out; })(); // §73 public query allowlist only", 'public query allowlist');
  s = replaceExact(s, "const BOT = Q.has('bot');",
    'const BOT = false; // QA bot stripped from public bundle (scripts/strip_qa.js)', 'BOT');
  s = replaceExact(s, "const QA_SPEED = BOT ? Math.max(1, Math.min(4, +Q.get('qaSpeed') || 1)) : 1;",
    'const QA_SPEED = 1;', 'QA_SPEED');
  s = replaceExact(s, "const BOT_MENU = BOT && Q.has('botMenu');",
    'const BOT_MENU = false;', 'BOT_MENU');
  s = replaceExact(s, "const QA_RENDER = BOT ? Math.max(1, Math.min(6, +Q.get('qaRender') || 1)) : 1;",
    'const QA_RENDER = 1;', 'QA_RENDER');
  s = replaceExact(s, "const HD = +(Q.get('hd') || 0);", 'const HD = 0;', 'HD');
  s = replaceExact(s, "const LQ = BOT ? Q.get('l') : null, LQO = qaLevel(LQ);",
    'const LQ = null, LQO = qaLevel(LQ); // no direct level jump: strict locking', 'level jump');
  s = replaceExact(s, "const SHOT_X = Math.max(0.2, +(Q.get('shotx') || 1));   // QA only: ?shotx=4 holds each shot 4× longer for screenshots",
    'const SHOT_X = 1;', 'SHOT_X');
  s = s.split("Q.get('dev')").join('null'); // bot dev jumps inert in public bundle
  s = replaceExact(s, "const baseUrl = location.origin + location.pathname + (new URLSearchParams(location.search).get('online') === '1' ? '?online=1' : ''); // preserve dev gate only, never QA params",
    "const baseUrl = location.origin + location.pathname; // public bundle: no dev gate in invite links", 'invite online');
  // window.__elah is one huge multi-line object assignment in source
  // (faceshot/lineup/... methods span several lines). Removing only its
  // first line orphans the rest and the public bundle stops parsing, so
  // scan to the matching closing brace (skipping strings/comments) and
  // remove the whole assignment statement.
  const start = s.indexOf('window.__elah = ');
  if (start < 0) throw new Error('strip_qa: window.__elah assignment not found');
  const open = s.indexOf('{', start);
  let depth = 0, i = open, end = -1;
  while (i < s.length) {
    const c = s[i], next = s[i + 1];
    if (c === '/' && next === '/') { const nl = s.indexOf('\n', i); i = nl < 0 ? s.length : nl; continue; }
    if (c === '/' && next === '*') { const close = s.indexOf('*/', i + 2); if (close < 0) break; i = close + 2; continue; }
    if (c === "'" || c === '"' || c === '`') {
      i++;
      while (i < s.length && s[i] !== c) { if (s[i] === '\\') i++; i++; }
      i++; continue;
    }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) { end = i + 1; break; }
    i++;
  }
  if (end < 0) throw new Error('strip_qa: window.__elah assignment not terminated');
  if (s[end] === ';') end++;
  s = s.slice(0, start) +
    '// QA hook stripped from public bundle (scripts/strip_qa.js); source retains it for browser tests.' +
    s.slice(end);
  return s;
}

function stripFeaturesJs(src) {
  let s = src;
  s = replaceExact(s, "const params = new URLSearchParams(location.search);",
    'const params = new URLSearchParams(); // §73 no live query object in public bundle', 'empty params');
  s = replaceExact(s, "const devOnline = params.get('online') === '1';",
    'const devOnline = false; // public bundle: online stays hidden (scripts/strip_qa.js)', 'online');
  s = replaceExact(s, "proceduralArena: params.get('dev') === '1',",
    'proceduralArena: false,', 'dev arena');
  s = replaceExact(s, `realismPreview: params.get('realism') === '1' &&
    !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()),`,
    'realismPreview: false, // public bundle excludes realism pending provenance', 'realism');
  return s;
}

function assertNoQa(label, src) {
  if (/\.webmanifest$/i.test(label)) { // §81 external start_url/scope/icons escape the shell
    let m; try { m = JSON.parse(String(src)); } catch (e) { throw new Error(`strip_qa: manifest is not JSON in ${label}`); }
    if (manifestHasExternal(m)) throw new Error(`strip_qa: external manifest URL in ${label}`); // §97 recursive + backslash/C0/tab
    if (/online=1|__elah|qaSpeed|botMenu/.test(src)) throw new Error(`strip_qa: forbidden QA pattern in ${label}`);
    return;
  }
  if (/\.css$/i.test(label)) { // §81 @import/external url() load off-origin
    if (cssHasExternal(stripCssComments(src))) throw new Error(`strip_qa: external CSS reference in ${label}`); // §97 escape-decoded + image-set
    return;
  }
  if (/\.(?:html?|svg)$/i.test(label)) { // §80 CSP meta is not the only gate (preview/Capacitor have no header CSP)
    const decoded = String(src).replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(Math.min(0x10FFFF, parseInt(h, 16))))
      .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Math.min(0x10FFFF, Number(d))))
      .replace(/&(colon|sol|Tab|NewLine);/gi, (_, n) => ({ colon: ':', sol: '/', tab: '\t', newline: '\n' })[n.toLowerCase()]);
    const norm = decoded.replace(/[\t\r\n]/g, '');
    const spaced = decoded.replace(/[\t\r\n]/g, ' '); // §81 deleting newline joined <svg onload> into <svgonload>
    const bad = (re) => re.test(norm) || re.test(spaced);
    const metaRefresh = scanTagAttrs(String(src).replace(/[\t\r\n]/g, ' '), 'meta', label).some(attrs => htmlAttrUrl(attrs, 'http-equiv').toLowerCase() === 'refresh'); /* §84 bounded scan; §99 tokenizer on raw attrs */
    if ((/\.svg$/i.test(label) && bad(/<script\b/i)) || bad(/[\s/]on[a-z]+\s*=/i)
      || bad(/(?:href|src|action)\s*=\s*['"]?\s*javascript:/i)
      || metaRefresh
      || bad(/<(?:iframe|frameset|frame|form|object|embed)\b/i)
      || (/\.svg$/i.test(label) && bad(/(?:href|xlink:href)\s*=\s*['"]?\s*(?:[a-z][a-z0-9+.-]*:)?\/\//i)))
      throw new Error(`strip_qa: inline handler/javascript:/refresh/frame/form or scripted SVG in ${label}`);
    // §97 load-bearing HTML/SVG references were unscanned in plain
    // spelling (<style>@import, <link>, <img>, style=): CSP blocked the
    // loads, but the scan must not claim coverage it does not have.
    // <a href> stays allowed (credits links out legitimately).
    const bodies = styleBodies(String(src)); // §99 raw: entity-decoding first let &quot; fake attribute boundaries
    if (!bodies) throw new Error(`strip_qa: unclosed/oversized style body in ${label}`);
    for (const body of bodies)
      if (cssHasExternal(stripCssComments(body))) throw new Error(`strip_qa: external CSS reference in ${label}`);
    for (const [tag, names] of Object.entries(LOAD_BEARING_ATTRS)) {
      for (const attrs of scanTagAttrs(String(src).replace(/[\t\r\n]/g, ' '), tag, label)) {
        const dec = attrs; // §99 htmlAttrUrl tokenises raw attrs, decodes the value
        for (const name of names) {
          const u = htmlAttrUrl(dec, name);
          const multi = name === 'srcset' || name === 'imagesrcset' || name === 'ping';
          if (u && (multi ? multiUrlHasExternal(u, tag !== 'a') : urlIsExternal(u, tag !== 'link')))
            throw new Error(`strip_qa: external ${tag} reference in ${label}`);
        }
        const st = htmlAttrUrl(dec, 'style');
        if (st && cssHasExternal(st)) throw new Error(`strip_qa: external CSS reference in ${label}`);
      }
    }
    for (const m of String(src).matchAll(/\bstyle\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))/gi))
      if (cssHasExternal(decodeEntities(m[1] ?? m[2] ?? m[3] ?? ''))) throw new Error(`strip_qa: external CSS reference in ${label}`); // §99 unquoted style= too
    for (const tag of ['animate', 'set']) // §107 SMIL can retarget href/src to an external URL
      for (const attrs of scanTagAttrs(String(src).replace(/[\t\r\n]/g, ' '), tag, label)) {
        const an = htmlAttrUrl(attrs, 'attributeName').toLowerCase();
        if (!['href', 'xlink:href', 'src'].includes(an)) continue;
        for (const name of ['values', 'to', 'from', 'by']) {
          const u = htmlAttrUrl(attrs, name);
          if (u && u.split(';').some(part => urlIsExternal(part.trim(), false)))
            throw new Error(`strip_qa: external SMIL ${tag} reference in ${label}`);
        }
      }
    if (/\.svg$/i.test(label)) {
      if (/online=1|__elah|qaSpeed|botMenu/.test(src)) throw new Error(`strip_qa: forbidden QA pattern in ${label}`);
      return;
    }
  }
  if (/\.html?$/i.test(label)) { // §71 inline/added scripts in HTML scanned too
    // Quote-aware tag scan: src may be unquoted, and a quoted attribute
    // may contain '>' before src (both bypassed the old [^>]* regex).
    const html = String(src);
    const htmlLower = html.toLowerCase(); let nextClose = -2; // §77 single-pass close-tag scan (was quadratic on many <script>)
    let prevScriptEnd = -1; /* §85 '<script' inside a previous tag's attrs is not a tag */
    for (const m of html.matchAll(/<script\b/gi)) {
      if (m.index < prevScriptEnd) continue;
      let i = m.index + m[0].length, quote = null;
      const tagEnd = Math.min(html.length, i + 8192); // §77 unclosed-tag scan bounded (was quadratic)
      while (i < tagEnd) {
        const c = html[i];
        if (quote) { if (c === quote) quote = null; }
        else if (c === '"' || c === "'") quote = c;
        else if (c === '>') break;
        i++;
      }
      if (i >= tagEnd && html[i] !== '>') throw new Error(`strip_qa: unclosed script tag in ${label}`);
      prevScriptEnd = i;
      const attrs = html.slice(m.index + m[0].length, i);
      const scriptSrc = htmlAttrUrl(attrs, 'src'); // §99 tokenizer: data-x="src=js/game.js " cannot hide the real src
      if (urlIsExternal(scriptSrc, false)) throw new Error(`strip_qa: external script in ${label}`); // §73/§99 entity/space/tab/backslash-normalised
      // §95 script src allowlist: a non-JS bundle file (credits.txt,
      // style.css, an SVG) is never JS-scanned, yet a classic script
      // tag would execute it where nosniff is not guaranteed
      // (Capacitor www, generic static preview).
      if (scriptSrc && !/^(?:\.\/)?(?:(?:js|vendor)\/[\w./-]+\.js|sw\.js)$/.test(scriptSrc.replace(/\\/g, '/')) || scriptSrc.split('/').includes('..')) throw new Error(`strip_qa: script src outside shipped JS allowlist in ${label}`);
      if (nextClose !== -1 && nextClose < i) nextClose = htmlLower.indexOf('</script>', i); // -1 cached: no close tag anywhere
      const close = nextClose;
      const body = close < 0 ? '' : html.slice(i + 1, close);
      if (htmlAttrUrl(attrs, 'type').toLowerCase() === 'importmap') { // §98 external importmap repoints bare imports off-origin
        let map; try { map = JSON.parse(body); } catch (e) { throw new Error(`strip_qa: importmap is not JSON in ${label}`); }
        const vals = [];
        const walkMap = (v, d) => { if (!v || typeof v !== 'object' || d > 4) return; for (const x of Object.values(v)) { if (typeof x === 'string') vals.push(x); else walkMap(x, d + 1); } };
        walkMap(map, 0);
        if (vals.some(u => urlIsExternal(u, false))) throw new Error(`strip_qa: external importmap in ${label}`);
      }
      prevScriptEnd = close < 0 ? html.length : close + 9; /* §86 nested '<script' text is body, already scanned whole; rescanning each suffix was quadratic */
      if (body.trim()) assertNoQa(label + '.js', body);
    }
    for (const attrs of scanTagAttrs(html.replace(/[\t\r\n]/g, ' '), 'base', label)) { /* §84 bounded scan, was quadratic on repeated '<base ' */
      if (urlIsExternal(htmlAttrUrl(attrs, 'href'), false)) throw new Error(`strip_qa: external base in ${label}`); // §73/§99 <base> cannot repoint relative scripts
    }
    if (/online=1|__elah|qaSpeed|botMenu/.test(src)) throw new Error(`strip_qa: forbidden QA pattern in ${label}`);
    if ((label === 'index.html' || label === 'credits.html') && !hasPinnedCspMeta(src, label))
      throw new Error(`strip_qa: CSP meta missing/weakened in ${label}`);
    return;
  }
  const flat = String(src).replace(/\s+/g, ' '); /* §92 .get<16k spaces>( was quadratic; exact gate checks below keep raw src */
  // §95 comment between object and member (location/*x*/.search,
  // window/*x*/.__elah) defeated every member pattern: also scan a
  // comment-stripped copy (raw scan kept: several patterns match
  // string literals on purpose).
  const flatCode = stripJsComments(String(src)).replace(/\s+/g, ' ');
  for (const text of [flat, flatCode]) {
    for (const re of FORBIDDEN) {
      if (re.test(text)) throw new Error(`strip_qa: forbidden QA pattern ${re} still present in ${label}`);
    }
    // §90 normalised scan; the one exact stripped live construction in
    // game.js is removed first (count asserted below), everything else
    // touching location.search in any spelling refuses.
    let norm = normalizeGateScan(text).replace(/\bif\s*\(\s*(?:window|globalThis|self|parent)\s*\)/g, 'if(true)').replace(/\.setContext\(self\)/g, '.setContext(x)'); /* §102 condition check / Three setContext(self) are not alias captures */
    if (String(label).replace(/\\/g, '/') === 'js/game.js') norm = norm.replace('new URLSearchParams(location.search)', 'new URLSearchParams()').split('location.pathname + location.search').join('location.pathname')
      .replace(/const u\s*=\s*new URL\(location\.href\);\s*(?:u\.(?:searchParams\.(?:delete|set|has)\([^)]{0,64}\)|search\s*=\s*'')|if\(u\.searchParams\.has\([^)]{0,64}\)\))/g, 'const u = new URL(); u.searchParams.delete()'); // exact challenge-link constructions only
    if (String(label).replace(/\\/g, '/') === 'js/pwa.js') norm = norm.replace("new URL('.', location.href).pathname", 'new URL().pathname'); // §105 exact scope construction
    for (const re of [...FORBIDDEN, ...EXTRA_FORBIDDEN]) {
      if (re.test(norm)) throw new Error(`strip_qa: forbidden QA pattern ${re} still present in ${label}`);
    }
    if (hasDestructuredLocation(norm) || hasDestructuredLocation(text)) throw new Error(`strip_qa: forbidden QA pattern destructured location still present in ${label}`);
  }
  const rel = String(label).replace(/\\/g, '/');
  if (!QUERY_ALLOWLIST.has(rel) && /URLSearchParams|\bsearchParams\b/.test(src)) {
    throw new Error(`strip_qa: URLSearchParams query access outside gate files in ${label}`); /* §78 new URL(location.href).searchParams spelling too */
  }
  // Exact stripped gate values, not just absence of known spellings.
  // §77 a comment must not satisfy the check while real code enables the
  // gate (online: true, // online: devOnline,): the exact text must appear
  // in code position (no // before it on its line) and the enabled form
  // must not appear in code position either.
  /* §78 block comments satisfied the §77 line check and duplicate
     properties (online: devOnline, online: !false) silently won.
     Gate checks now run on comment-stripped code, each gate key and
     gate constant must be assigned exactly once, and any gate value
     other than the stripped wiring is rejected. */
  const rawCode = stripJsComments(String(src));
  // §95 exact/count/shape checks run on literal-blanked code: a string
  // or regex containing the stripped gate text must not satisfy them
  // while computed keys (['online']: true) enable the gates. The one
  // allowlist exact containing string literals is checked on rawCode.
  const code = blankLiteralContents(rawCode);
  const codeHas = (exact) => (exact.includes("'") ? rawCode : code).includes(exact);
  const count = (re) => (code.match(re) || []).length;
  if (QUERY_ALLOWLIST.has(rel)) { /* §89 only exact stripped constructions may touch the live query */
    if (/\.searchParams(?![\s]*\.\s*(?:delete|set|has)\s*\()/.test(code)) throw new Error(`strip_qa: raw searchParams access in ${label}`);
    const liveParams = count(/new\s+URLSearchParams\s*\(\s*(?:window\.|document\.)?location\.search\s*\)/g);
    if (liveParams !== (rel === 'js/game.js' ? 1 : 0)) throw new Error(`strip_qa: extra live URLSearchParams(location.search) in ${label}`);
  }
  if (rel === 'js/game.js') {
    for (const exact of ["for (const k of ['q','challenge','nomusic','intro'])", 'const BOT = false;', 'const QA_SPEED = 1;', 'const BOT_MENU = false;',
      'const QA_RENDER = 1;', 'const HD = 0;', 'const LQ = null,', 'const SHOT_X = 1;']) {
      if (!codeHas(exact)) throw new Error(`strip_qa: expected stripped assignment ${exact} in ${label}`);
    }
    for (const name of ['BOT', 'BOT_MENU', 'QA_SPEED', 'QA_RENDER', 'HD', 'SHOT_X']) {
      if (count(new RegExp('\\b' + name + '\\s*=(?!=)', 'g')) !== 1) throw new Error(`strip_qa: gate constant ${name} must be assigned exactly once in ${label}`);
    }
  }
  if (rel === 'js/features.js') {
    for (const exact of ['const params = new URLSearchParams();', 'const devOnline = false;', 'online: devOnline,', 'multiplayer: devOnline,', 'leaderboard: devOnline,', 'proceduralArena: false,', 'realismPreview: false,']) {
      if (!codeHas(exact)) throw new Error(`strip_qa: expected stripped assignment ${exact} in ${label}`);
    }
    for (const key of ['online', 'multiplayer', 'leaderboard', 'proceduralArena', 'realismPreview']) {
      if (count(new RegExp('\\b' + key + '\\s*:', 'g')) !== 1) throw new Error(`strip_qa: gate ${key} must appear exactly once in ${label}`);
    }
    if (count(/\bdevOnline\s*=(?!=)/g) !== 1 || count(/\bparams\s*=(?!=)/g) !== 1) {
      throw new Error(`strip_qa: devOnline/params must be assigned exactly once in ${label}`);
    }
    if (/\b(?:online|multiplayer|leaderboard)\s*:(?!\s*devOnline\b)/.test(code) ||
        /\b(?:proceduralArena|realismPreview)\s*:(?!\s*false\b)/.test(code)) {
      throw new Error(`strip_qa: gate wired to a non-stripped value in ${label}`);
    }
    // §79 exact frozen shape: a computed/spread/quoted duplicate
    // (['online']: true) is invisible to the literal-key counts above
    // and wins by duplicate-property semantics.
    if (!/export\s+const\s+FEATURES\s*=\s*Object\.freeze\(\{\s*online:\s*devOnline,\s*multiplayer:\s*devOnline,\s*leaderboard:\s*devOnline,\s*proceduralArena:\s*false,\s*realismPreview:\s*false,?\s*\}\);/.test(code)) {
      throw new Error(`strip_qa: FEATURES must keep the exact frozen gate shape in ${label}`);
    }
  }
}

function stripBundleFile(rel, src) {
  let out = src;
  if (rel === 'js/game.js') out = stripGameJs(src);
  else if (rel === 'js/features.js') out = stripFeaturesJs(src);
  else return src;
  assertNoQa(rel, out);
  return out;
}

// A stripped file that no longer parses is worse than no strip at all:
// builders run this on every stripped file so a transform drift fails the
// build instead of shipping a dead bundle. (node --check handles the
// ESM syntax these files use.)
function assertFileParses(file, source) {
  /* §82 parse the already-read bytes via stdin: re-opening by path let a
     swapped-in FIFO hang the build. --input-type=module matches game.js. */
  if (typeof source === 'string') {
    require('child_process').execFileSync(process.execPath, ['--input-type=module', '--check'], { input: source, stdio: ['pipe', 'pipe', 'pipe'] });
    return;
  }
  require('child_process').execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
}

module.exports = { stripGameJs, stripFeaturesJs, stripBundleFile, assertNoQa, assertFileParses, FORBIDDEN, EXTRA_FORBIDDEN, normalizeGateScan, hasDestructuredLocation, stripJsComments, blankLiteralContents };
