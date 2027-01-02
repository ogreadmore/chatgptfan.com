import {escapeHTML as e, dateLabel, isWebURL, safeImageURL, canonicalURL} from './lib.mjs';

import {localImage} from './image-delivery.mjs';

const arrow = '<span aria-hidden="true">↗</span>';
export function selectHomeHeadlines(items, {limit=8, days=7, today, exclude=[]}={}) {
  const end = Date.parse(`${today}T23:59:59Z`), start=end-days*86400000;
  const blocked=new Set(exclude.filter(isWebURL).map(canonicalURL));
  const urls=new Set(), titles=new Set(), counts=new Map(), selected=[];
  const candidates=items.filter(n=>isWebURL(n.url) && Date.parse(n.publishedAt)<=end && Date.parse(n.publishedAt)>start && !blocked.has(canonicalURL(n.url)))
    .sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
  // Prefer different publishers, then allow a second item per publisher.
  for (const cap of [1,2]) for (const n of candidates) {
    const key=canonicalURL(n.url), title=n.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu,''), source=n.source || n.sourceId;
    if(selected.length>=limit || urls.has(key) || titles.has(title) || (counts.get(source)||0)>=cap) continue;
    selected.push(n); urls.add(key); titles.add(title); counts.set(source,(counts.get(source)||0)+1);
  }
  return selected.sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
}
export function selectHomeVideos(items,{today,preferred=[],limit=6}={}) {
  const end=Date.parse(today+'T23:59:59Z');
  const candidates=items.filter(n=>n.format==='video'&&isWebURL(n.url)&&Date.parse(n.publishedAt)<=end&&Date.parse(n.publishedAt)>end-30*86400000).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
  const selected=[],seen=new Set(),batches=new Map();
  const add=n=>{const key=canonicalURL(n.url);if(selected.length>=limit||seen.has(key))return;selected.push(n);seen.add(key);const batch=n.sourceId+':'+n.publishedAt.slice(0,10);batches.set(batch,(batches.get(batch)||0)+1);};
  for(const link of preferred){const n=candidates.find(n=>canonicalURL(n.url)===canonicalURL(link));if(n)add(n);}
  // Spread automatic picks across upload days before filling from one batch.
  for(const cap of [1,2,Infinity]) for(const n of candidates) if((batches.get(n.sourceId+':'+n.publishedAt.slice(0,10))||0)<cap)add(n);
  return selected;
}
export function validateHome(config,resources,socialPosts) {
  const ids=new Map(resources.map(r=>[r.id,r])), seen=new Set();
  for(const [key,sections] of [['resources',['learn','tools']],['projects',['projects']],['money',['money']],['safety',['safety']],['safetyFeature',['safety']]]) {
    const values=key==='safetyFeature'?[config[key]]:config[key];
    if(!Array.isArray(values) || !values.length) throw new Error(`Missing homepage selection: ${key}`);
    for(const id of values) {
      if(!sections.includes(ids.get(id)?.section) || seen.has(id)) throw new Error(`Invalid or duplicate homepage resource: ${id}`);
      seen.add(id);
    }
  }
  if(!Array.isArray(config.social) || new Set(config.social).size!==config.social.length || config.social.some(url=>!socialPosts.items.some(p=>p.url===url))) throw new Error('Invalid homepage social selection');
  if(config.videos && (!Array.isArray(config.videos)||config.videos.some(u=>!isWebURL(u)))) throw new Error('Invalid homepage video selection');
  if(!Array.isArray(config.excludeNewsUrls) || config.excludeNewsUrls.some(u=>!isWebURL(u))) throw new Error('Invalid homepage news exclusions');
}
export function briefFigure(brief,url,{hero=false}={}) {
  if(!brief?.image) return '';
  return `<figure class="brief-image ${hero?'brief-image-home':''}">${localImage(brief.image.src,url,{alt:brief.image.alt,width:brief.image.width,height:brief.image.height,eager:true,sizes:hero?'(max-width: 800px) 100vw, 700px':'(max-width: 800px) 100vw, 800px'})}<figcaption>${e(brief.image.credit)}</figcaption></figure>`;
}
// Wire feeds can append the same publisher already shown above the headline.
function headlineTitle({title, source, type}) {
  const suffix = ' - ' + source;
  return type.includes('Google News') && source && title.endsWith(suffix) && title.length > suffix.length
    ? title.slice(0, -suffix.length) : title;
}

function projectArt(r,url) {
  if(r.image) return localImage(r.image,url,{width:1536,height:1024,sizes:'(max-width: 700px) 100vw, 420px'});
  const diagrams={
  "public-data-import": '<rect x="63" y="37" width="251" height="150" rx="8"/><path d="M63 75h251M63 112h251M147 37v75M232 37v75"/>' +
    '<path d="M64 75h249v37H64z" fill="currentColor" fill-opacity=".18"/><path d="M64 150h249M147 112v74M232 112v74" stroke-dasharray="6 7"/>' +
    '<circle cx="377" cy="112" r="34"/><rect x="364" y="99" width="26" height="26" rx="2" fill="currentColor" fill-opacity=".55"/>',
  "rook-fit": '<path d="M164 39h32v22h28V39h32v22h28V39h32v44l-18 16H182l-18-16Z" fill="currentColor" fill-opacity=".2"/>' +
    '<path d="M195 99q0 45-19 54h128q-19-9-19-54M176 153l-14 15v10h156v-10l-14-15M162 193v12m156-12v12m-156-6h156"/>' +
    '<path d="M349 39h18m-9 0v139m-9 0h18M112 39v139m0-139h16m-16 139h16m-16-111h9m-9 27h16m-16 28h9m-9 28h16"/>',
  "incident-clock": '<circle cx="161" cy="110" r="72"/><circle cx="161" cy="110" r="5" fill="currentColor"/><path d="M161 50v8m60 52h-8m-52 60v-8m-60-52h8"/>' +
    '<path d="M161 71v39l29 17" stroke-width="6"/><path d="M271 56v108M292 56h93m-93 54h63m-63 54h109"/>' +
    '<g fill="currentColor"><circle cx="271" cy="56" r="6"/><circle cx="271" cy="110" r="6"/><circle cx="271" cy="164" r="6"/></g>',
  "rocket-preview": '<rect x="185" y="16" width="110" height="188" rx="16"/><path d="M228 28h24m-28 164h32" stroke-width="5"/>' +
    '<path d="M240 45q-22 25-13 67h26q9-42-13-67Z" fill="currentColor" fill-opacity=".22"/><circle cx="240" cy="78" r="7"/><path d="M224 90l-14 16v16l17-10m29-22 14 16v16l-17-10m-20 7 7 20 7-20M141 92v20m-10-10h20m181-42v14m-7-7h14"/>' +
    '<circle cx="215" cy="162" r="7" fill="currentColor"/><circle cx="240" cy="162" r="7" fill="currentColor"/><circle cx="265" cy="162" r="7" fill="currentColor"/>',
  "fare-shortlist": '<path d="M71 49h338v40a19 19 0 0 0 0 38v40H71v-40a19 19 0 0 0 0-38Z"/><path d="M294 49v118" stroke-dasharray="6 7"/>' +
    '<path d="m112 102 16 1 12-19h8l-5 19h35l36-38h14l-22 38h37q20 0 23 7-3 7-23 7h-37l22 38h-14l-36-38h-35l5 19h-8l-12-19-16 1 5-8Z" fill="currentColor" fill-opacity=".22"/><path d="M318 87h51m-51 22h31m-31 22h42" stroke-width="6"/>',
  "video-observation-check": '<rect x="66" y="32" width="348" height="125" rx="9"/><circle cx="240" cy="94" r="29" fill="currentColor" fill-opacity=".52"/>' +
    '<path d="M66 183h348M66 178v10M414 178v10"/><path d="M136 183h104m70 0h35" stroke-width="10"/><path d="M188 166v30"/>',
  "sound-cue": '<path d="M61 146H253M80 56Q113 57 148 139M176 136Q210 57 248 57" stroke-dasharray="6 9"/><circle cx="162" cy="123" r="23" fill="currentColor" fill-opacity=".28"/><path d="M139 162l-10 10m33-10v15m23-15 10 10M283 110h21M316 97v26M329 79v62M342 50v120M355 62v96M368 84v52M381 97v26M394 105v10M407 110h14"/>',
  "shift-patterns": '<rect x="69" y="56" width="42" height="44" rx="6" fill="currentColor" fill-opacity=".32"/><rect x="119" y="56" width="42" height="44" rx="6" fill="currentColor" fill-opacity=".32"/><rect x="169" y="56" width="42" height="44" rx="6" fill="currentColor" fill-opacity=".32"/><rect x="219" y="56" width="42" height="44" rx="6" fill="currentColor" fill-opacity=".32"/><rect x="269" y="56" width="42" height="44" rx="6" fill="currentColor" fill-opacity=".32"/><rect x="319" y="56" width="42" height="44" rx="6" fill="currentColor" fill-opacity=".32"/><rect x="369" y="56" width="42" height="44" rx="6"/><rect x="69" y="120" width="42" height="44" rx="6" fill="currentColor" fill-opacity=".32"/><rect x="119" y="120" width="42" height="44" rx="6" fill="currentColor" fill-opacity=".32"/><rect x="169" y="120" width="42" height="44" rx="6" fill="currentColor" fill-opacity=".32"/><rect x="219" y="120" width="42" height="44" rx="6"/><rect x="269" y="120" width="42" height="44" rx="6" fill="currentColor" fill-opacity=".32"/><rect x="319" y="120" width="42" height="44" rx="6" fill="currentColor" fill-opacity=".32"/><rect x="369" y="120" width="42" height="44" rx="6" fill="currentColor" fill-opacity=".32"/>',
  "translation-deadline": '<path d="M56 51h101q14 0 14 14v63q0 14-14 14h-57l-28 25v-25H56q-14 0-14-14V65q0-14 14-14ZM323 51h101q14 0 14 14v63q0 14-14 14h-16v25l-28-25h-57q-14 0-14-14V65q0-14 14-14Z"/>' +
    '<path d="M65 79h83M65 97h49M65 115h70M332 79h62M332 97h83M332 115h40M187 101h15m76 0h15"/><circle cx="240" cy="101" r="38"/><path d="M240 73v28h-20M230 156l7 7 16-18"/>',
  "split-shipment": '<rect x="62" y="52" width="94" height="116" rx="6"/><path d="M80 76h42M80 95h58M80 115h58M80 135h36M156 110h65M221 57v106M221 57h68m-9-9 9 9-9 9M221 163h68m-9-9 9 9-9 9"/>' +
    '<path d="M310 36h94v64h-94zM310 36l16-16h62l16 16M357 20v16M343 67l10 10 20-21"/><path stroke-dasharray="6 6" d="M310 142h94v64h-94zM310 142l16-16h62l16 16M357 126v16"/><path d="M346 165c0-14 22-14 22 0 0 10-11 8-11 16"/><circle cx="357" cy="190" r="1"/>',
  "weather-ensemble": '<path d="M48 94h64a16 16 0 1 0-16-16M36 110h112a23 23 0 1 0-18-37M60 126h72a18 18 0 1 1-18 18"/><circle cx="198" cy="110" r="6"/>' +
    [40,60,80,100,120,140,160,180].map(y => `<path d="M204 110C290 110 321 ${y} 416 ${y}"/><circle cx="422" cy="${y}" r="4"/>`).join(''),
  "cohere-transcript-comparison": '<rect x="42" y="62" width="106" height="96" rx="10"/><path d="M59 102v16m14-35v54m14-66v78m14-52v26m14-40v54m14-35v16M148 110h38M186 67v86M186 67h50m-8-8 8 8-8 8M186 153h50m-8-8 8 8-8 8"/><rect x="254" y="30" width="168" height="74" rx="6"/><rect x="254" y="120" width="168" height="74" rx="6"/><path d="M273 51h129M273 70h80M273 89h112M273 141h129M273 160h58M273 179h112"/><rect x="360" y="64" width="42" height="12" rx="2"/><rect x="340" y="154" width="62" height="12" rx="2"/>',
  "pillowfort-game-remix": '<rect x="48" y="40" width="270" height="148" rx="10"/><path d="M48 66h270M67 53h3m10 0h3m10 0h3M68 166h68v-24h61v24h101M210 120h52"/><circle cx="124" cy="116" r="10"/><path d="M345 82h69v68h-69zM368 99l22 17-22 17zM318 116h27"/>',
  "research-search-sandbox": '<rect x="58" y="48" width="114" height="132" rx="6"/><path d="M79 72h72M79 91h60M79 110h72M79 129h48M79 148h59M191 110h48m-10-9 10 9-10 9"/><circle cx="314" cy="96" r="46"/><path d="m347 129 55 55m-47-63 55 55M291 80h46M291 96h34M291 112h39"/>',
  "docling-page-conversion": '<path d="M59 40h88l30 30v110H59zM147 40v30h30M77 89h82M77 107h51M77 125h82M77 143h63M201 110h47m-10-9 10 9-10 9"/><rect x="275" y="52" width="146" height="116" rx="5"/><path d="M275 81h146M275 110h146M275 139h146M323 52v116M372 52v116"/>',
  "data-analyst": "<ellipse cx=\"110\" cy=\"66\" rx=\"43\" ry=\"14\"/><path d=\"M67 66v80c0 19 86 19 86 0V66M67 106c0 19 86 19 86 0M181 110h55m-10-9 10 9-10 9\"/><rect x=\"268\" y=\"46\" width=\"145\" height=\"126\" rx=\"8\"/><path d=\"M286 151h109M299 150v-30h19v30M338 150V96h19v54M377 150V72h19v78\"/>",
  "sop-voice": "<rect x=\"42\" y=\"62\" width=\"94\" height=\"96\" rx=\"12\"/><path d=\"M57 108v12m12-30v48m12-66v84m12-60v36m12-48v60m12-36v12M151 110h40m-9-9 9 9-9 9\"/><rect x=\"210\" y=\"48\" width=\"86\" height=\"124\" rx=\"6\"/><path d=\"m223 72 5 5 10-12M247 73h34m-58 22 5 5 10-12M247 96h34m-58 22 5 5 10-12M247 119h34M224 145h57M313 110h37m-9-9 9 9-9 9\"/><path d=\"m367 89 31-13 30 13v47l-30 14-31-14Zm0 0 31 14 30-14M398 103v47\"/>",
  "robot-pick-place": "<path d=\"M55 183h365M76 181v-26h64v26M108 155v-44\"/><circle cx=\"108\" cy=\"99\" r=\"12\"/><path d=\"m117 90 58-44m10 17-65 46\"/><circle cx=\"185\" cy=\"51\" r=\"12\"/><path d=\"m196 49 95 38m-102-24 96 41\"/><circle cx=\"299\" cy=\"98\" r=\"12\"/><path d=\"M299 110v15m-22 0h44m-44 0v21h7m37-21v21h-7\"/><ellipse cx=\"299\" cy=\"137\" rx=\"11\" ry=\"4\"/><path d=\"M288 137v30c0 5 22 5 22 0v-30\"/><ellipse cx=\"383\" cy=\"175\" rx=\"21\" ry=\"6\" stroke-dasharray=\"4 4\"/><path d=\"M333 100q54 0 54 44m-7-7 7 7 7-7\" stroke-dasharray=\"4 5\"/>"
};
  if(diagrams[r.id]) return '<svg viewBox="0 0 480 220" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">'+diagrams[r.id]+'</g></svg>';
  const voice=r.kind==='Voice';
  return `<svg viewBox="0 0 480 220" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2">${voice ? Array.from({length:31},(_,i)=>{const h=18+Math.abs(Math.sin(i*.68)*Math.cos(i*.17))*112;return `<path d="M${60+i*12} ${110-h/2}v${h}"/>`;}).join('') : '<rect x="62" y="64" width="72" height="90" rx="6"/><path d="M82 84h32M82 100h32M82 116h20M145 110h66m-8-8 8 8-8 8"/><rect x="223" y="76" width="62" height="68" rx="8"/><path d="M299 110h45m-8-8 8 8-8 8"/><rect x="355" y="82" width="64" height="56" rx="6"/><path d="M370 100h33M370 116h24"/>'}</g></svg>`;
}
export function renderHome({config,resources,news,social,socialPosts,briefs,today,url,timezone='UTC'}) {
  validateHome(config,resources,socialPosts);
  const byId=new Map(resources.map(r=>[r.id,r])), latest=briefs[0];
  const head=(title,path,label='View all')=>`<div class="section-head"><h2>${title}</h2><a class="small-link" href="${url(path)}">${label} →</a></div>`;
  const detail=r=>url(r.section==='safety'?`safety/#${r.id}`:`resources/${r.section}/#${r.id}`);
  const facts=r=>`<div class="home-facts">${[r.kind,r.cost,r.level].filter(Boolean).map(v=>`<span>${e(v)}</span>`).join('')}</div>`;
  const sourceDate=r=>r.publishedAt ? '<div class="meta">Source published <time datetime="'+e(r.publishedAt)+'">'+dateLabel(r.publishedAt)+'</time></div>' : '';
  const resource=id=>{const r=byId.get(id);return `<article class="home-resource"><div class="meta">${e(r.provider)}</div>${sourceDate(r)}<h3><a href="${e(r.url)}">${e(r.title)}&nbsp;${arrow}</a></h3><p>${e(r.bestFor || r.safety?.readFirst || r.description)}</p>${facts(r)}<a class="home-detail" href="${detail(r)}">Details →</a></article>`;};
  const headlines=selectHomeHeadlines(news.items.filter(n=>n.topic==='News'&&n.format!=='video'),{today,exclude:[...config.excludeNewsUrls,...(latest?.sources.map(s=>s.url)||[])]});
  const videos=selectHomeVideos(news.items,{today,preferred:config.videos});
  const posts=config.social.map(u=>socialPosts.items.find(p=>p.url===u));
  const image=(n,cls='')=>safeImageURL(n.image)?`<img class="${cls}" src="${e(safeImageURL(n.image))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-home-image>`:'';
  return `<div class="home-publication"><div class="home-lead-grid"><section class="brief-feature"><div class="section-head"><h1>${latest?.date===today?'Today’s brief':'Latest brief'}</h1>${latest?`<time class="meta" datetime="${latest.date}">${dateLabel(latest.date)}</time>`:''}</div>${latest?`<div class="eyebrow"><span class="status-square"></span> Daily edition</div><h2><a href="${url('brief/'+latest.slug+'/')}">${e(latest.title)}</a></h2><p class="standfirst">${e(latest.excerpt)}</p><a class="text-link" href="${url('brief/'+latest.slug+'/')}">Read the brief →</a>${briefFigure(latest,url,{hero:true})}`:'<p>The first edition is on its way.</p>'}</section>
    <aside class="home-headlines">${head('Latest news','news/')}<div>${headlines.map(n=>`<article class="home-headline"><div><div class="meta">${e(n.source)}${n.type.includes('Google News')?' · via Google News':''} · <time datetime="${e(n.publishedAt)}">${dateLabel(n.publishedAt,{year:undefined,timeZone:timezone})}</time></div><h3><a href="${e(n.url)}">${e(headlineTitle(n))}&nbsp;${arrow}</a></h3></div>${image(n)}</article>`).join('')||'<p>No recent headlines. Browse the reader for the last available snapshot.</p>'}</div><p class="home-note">From the feeds · ${news.updatedAt?'Checked '+dateLabel(news.updatedAt,{timeZone:timezone}):'Awaiting refresh'}</p></aside></div>
    <section class="home-section home-social">${head('Social','news/social/')}<p class="home-note">Selected summaries · OpenAI people</p><div class="home-social-grid">${posts.map(p=>{const account=social.find(a=>a.id===p.accountId);const date=p.publishedAt||p.coveredAt;return `<article><div class="meta">${e(account?.name||p.accountId)} · ${p.publishedAt?'':'Covered '}${dateLabel(date,{year:undefined})}</div><h3><a href="${e(p.url)}">${e(p.title)}&nbsp;${arrow}</a></h3><p>${e(p.summary)}</p>${p.sourceUnavailable ? `<span class="meta">Source: ${e(p.sourceName)} · currently unavailable</span>` : `<a class="home-detail" href="${e(p.sourceUrl)}">Source: ${e(p.sourceName)} ↗</a>`}</article>`;}).join('')}</div></section>
    <section class="home-section home-videos">${head('Videos','news/?category=Videos')}<div class="home-video-grid">${videos.map(n=>`<article><a class="home-video-art" href="${e(n.url)}" tabindex="-1" aria-hidden="true">${image(n)}<span>▶</span></a><div class="meta">${e(n.source)} · ${dateLabel(n.publishedAt,{year:undefined,timeZone:timezone})}</div><h3><a href="${e(n.url)}">${e(n.title)}&nbsp;${arrow}</a></h3></article>`).join('')||'<p>No recent videos in the feed.</p>'}</div></section>
    <section class="home-section">${head('Projects','resources/projects/')}<div class="home-project-grid">${config.projects.slice(0,3).map(id=>{const r=byId.get(id);return `<article class="home-project"><div class="home-project-art">${projectArt(r,url)}<span>Editorial illustration</span></div><div class="meta">${e(r.kind)} · ${e(r.provider)}</div>${sourceDate(r)}<h3><a href="${e(r.url)}">${e(r.title)}&nbsp;${arrow}</a></h3><p>${e(r.description)}</p><div class="home-facts"><span>${e(r.cost)}</span><span>${e(r.level)}</span></div><a class="home-detail" href="${detail(r)}${r.needs?'-instructions':''}">Before you start →</a></article>`;}).join('')}</div>${config.projects.length>3?`<div class="home-resource-grid home-project-more">${config.projects.slice(3).map(resource).join('')}</div>`:''}</section>
    <section class="home-section">${head('Money','resources/money/')}<div class="home-money-grid">${config.money.map(id=>{const r=byId.get(id);return `<article class="home-resource"><div class="eyebrow">${e(r.kind)}</div><h3><a href="${e(r.url)}">${e(r.title)}&nbsp;${arrow}</a></h3><p>${e(r.description)}</p><div class="meta">${e(r.provider)}</div><a class="home-detail" href="${detail(r)}">Details →</a></article>`;}).join('')}</div></section>
    <section class="home-section">${head('Resources','resources/','Explore the library')}<div class="home-resource-grid">${config.resources.map(resource).join('')}</div></section>
    <section class="home-section home-previous">${head('Previous editions','brief/','Archive')}<div>${briefs.slice(1,4).map(b=>`<a href="${url('brief/'+b.slug+'/')}"><time class="meta" datetime="${b.date}">${dateLabel(b.date)}</time><span>${e(b.title)} →</span></a>`).join('')||'<p>Previous editions will collect here.</p>'}</div></section></div>`;
}
