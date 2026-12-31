import {DOMParser} from '@xmldom/xmldom';
export const channelId='UC758NzNdQuU-ShrU8bDpdng';
export function parseFeed(xml:string,playlist=''){
  if(xml.length>2000000||/<!DOCTYPE/i.test(xml))throw Error('Invalid feed');
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  const feed=doc.documentElement;
  // YouTube can omit the UC prefix in the feed header but include it on entries.
  const matches=(id:string|null|undefined)=>id===channelId||id===channelId.slice(2);
  if(feed.localName!=='feed'||!matches(feed.getElementsByTagName('yt:channelId')[0]?.textContent))
    throw Error('Wrong channel');
  if(playlist&&feed.getElementsByTagName('yt:playlistId')[0]?.textContent!==playlist)
    throw Error('Wrong playlist');
  const videos=new Map<string,string>();
  for(const entry of Array.from(feed.getElementsByTagName('entry'))){
    if(!matches(entry.getElementsByTagName('yt:channelId')[0]?.textContent))continue;
    const video=entry.getElementsByTagName('yt:videoId')[0]?.textContent??'';
    const title=entry.getElementsByTagName('title')[0]?.textContent?.trim();
    if(/^[\w-]{11}$/.test(video)&&title)videos.set(video,title.slice(0,200));
  }
  return Array.from(videos,([video_id,title])=>({video_id,title}));
}
