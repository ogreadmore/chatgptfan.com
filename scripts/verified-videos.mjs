import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {deduplicate} from './refresh-feeds.mjs';

// Explicit, private review evidence supplements a rolling feed. It never marks a
// failed feed healthy and is not a substitute for editorial or pixel inspection.
export function videoId(url) {
  const u=new URL(url);
  if(u.protocol!=='https:' || !['www.youtube.com','youtube.com','youtu.be'].includes(u.hostname) || u.username || u.password || u.port) throw Error('Invalid YouTube URL');
  const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/shorts\/([\w-]{11})$/)?.[1];
  if(!/^[\w-]{11}$/.test(id||''))throw Error('Invalid video ID');
  return id;
}
const day=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
const requireCheck=(ok,why)=>{if(!ok)throw Error(why);};
export function mergeVerifiedVideos(snapshot,feeds,reviews,now=Date.now()) {
  requireCheck(Array.isArray(reviews),'Reviews must be an array');
  const ids=new Set(),candidates=[];
  for(const r of reviews){
    const id=videoId(r.url),source=feeds.find(s=>s.id===r.sourceId);
    requireCheck(!ids.has(id),'Duplicate video review');ids.add(id);
    requireCheck(source?.category==='Videos','Unconfigured video source');
    const channel=new URL(source.url).searchParams.get('channel_id');
    requireCheck(/^UC[\w-]{22}$/.test(channel||''),'Unconfigured channel');
    const checked=Date.parse(r.checkedAt),published=Date.parse(r.watch?.publishedAt);
    requireCheck(Number.isFinite(checked)&&checked<=now&&now-checked<=86400000&&day(checked)===day(now),'Review is not from current editorial date');
    requireCheck(Number.isFinite(published)&&published<=now&&now-published<=30*86400000,'Video date outside retention window');
    requireCheck(r.editorialReviewed===true&&r.thumbnailInspected===true&&typeof r.rationale==='string'&&r.rationale.trim().length>=20,'Missing editorial or thumbnail review');
    const w=r.watch,o=r.oembed,t=r.thumbnail;
    requireCheck(w?.status===200&&w.available===true&&w.videoId===id&&w.channelId===channel,'Watch identity or availability mismatch');
    requireCheck(o?.status===200&&o.title===w.title&&o.author_name===w.author&&typeof w.title==='string'&&w.title.trim()&&typeof w.author==='string'&&w.author.trim(),'oEmbed identity mismatch');
    const thumb=new URL(t?.url||'https://invalid/');
    requireCheck(t?.status===200&&t.decoded===true&&/^image\//.test(t.contentType||'')&&t.width>=480&&t.height>=270&&thumb.protocol==='https:'&&thumb.hostname==='i.ytimg.com'&&thumb.pathname===`/vi/${id}/${t.width>=1000?'maxresdefault':'hqdefault'}.jpg`&&!thumb.search,'Invalid thumbnail evidence');
    requireCheck(!/(?:^|\s)#(?:ad|sponsored)(?=$|[\s.,:;!?])|\bpresented by\s+@/i.test(w.title),'Sponsored video');
    requireCheck(!source.include||new RegExp(source.include,'i').test(w.title+' '+(w.description||'')),'Video outside source topic');
    const native=snapshot.items.find(i=>i.sourceId===source.id&&videoId(i.url)===id);
    // Keep selected Shorts links stable; only shorten tracking-bearing aliases.
    const link=new URL(native?.url||r.url);
    const url=link.pathname.startsWith('/shorts/')?`https://www.youtube.com/shorts/${id}`:`https://www.youtube.com/watch?v=${id}`;
    candidates.push({title:w.title,url,publishedAt:new Date(published).toISOString(),sourceId:source.id,source:source.name,type:source.type,topic:source.topic,image:t.url,format:'video'});
  }
  const affected=new Set(candidates.map(c=>c.sourceId));
  let items=snapshot.items.filter(i=>!affected.has(i.sourceId));
  for(const sourceId of affected){
    const selected=candidates.filter(c=>c.sourceId===sourceId),cap=Math.max(1,Math.min(40,feeds.find(s=>s.id===sourceId).maxItems??20));
    requireCheck(selected.length<=cap,'Selected videos exceed source cap');
    const selectedIds=new Set(selected.map(v=>videoId(v.url)));
    const rest=snapshot.items.filter(i=>i.sourceId===sourceId).filter(i=>!selectedIds.has(videoId(i.url))).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
    items.push(...selected,...rest.slice(0,cap-selected.length));
  }
  return {...snapshot,items:deduplicate(items)};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const evidence=process.argv.find(a=>a.startsWith('--evidence='))?.slice(11);
  if(!evidence)throw Error('Use --evidence=private-review.json; add --write only after inspecting the proposed selection');
  const read=async p=>JSON.parse(await fs.readFile(p,'utf8'));
  const before=await read('content/news.json');
  const result=mergeVerifiedVideos(before,await read('content/feeds.json'),await read(evidence));
  console.log({before:before.items.length,after:result.items.length,added:result.items.filter(i=>!before.items.some(b=>b.url===i.url)).map(i=>({title:i.title,url:i.url})),feedHealthPreserved:JSON.stringify(before.sources)===JSON.stringify(result.sources)});
  if(process.argv.includes('--write')){const tmp='content/news.json.verified.tmp';await fs.writeFile(tmp,JSON.stringify(result,null,2)+'\n');await fs.rename(tmp,'content/news.json');}
}
