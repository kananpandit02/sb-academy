import test from 'node:test';
import assert from 'node:assert/strict';
import {youtubeId,validVideo,groupLessons} from '../apps/web/lib/video-library.ts';
import {channelId,parseFeed} from '../apps/web/lib/video-feed.ts';

test('only permitted YouTube URLs and IDs reach the player',()=>{
 const id='C51E1uIpvTk';
 for(const url of [id,'https://youtu.be/'+id+'?t=3','https://www.youtube.com/watch?v='+id,'https://youtube.com/shorts/'+id])
   assert.equal(youtubeId(url),id);
 for(const url of ['https://fake.youtube.com/watch?v='+id,'https://youtube.com.example.org/watch?v='+id,id+'?']) assert.equal(youtubeId(url),'');
 const playlist='PLyqbFzgPn7VSZDBsAD3AJF6ftmzrdHV1h';
 assert.equal(youtubeId('https://www.youtube.com/playlist?list='+playlist,true),playlist);
});
test('imports are deduplicated, unassigned and have no publish flags',()=>{
 const entry='<entry><yt:channelId>'+channelId+'</yt:channelId><yt:videoId>C51E1uIpvTk</yt:videoId><title>One &amp; two</title></entry>';
 const xml='<feed xmlns:yt="urn:yt"><yt:channelId>'+channelId+'</yt:channelId>'+entry+entry+'</feed>';
 assert.deepEqual(parseFeed(xml),[{video_id:'C51E1uIpvTk',title:'One & two'}]);
 assert.throws(()=>parseFeed(xml.replace(channelId,'wrong')));
 assert.deepEqual(parseFeed(xml.replace(channelId,channelId.slice(2))),parseFeed(xml));
 const list='PLyqbFzgPn7VSZDBsAD3AJF6ftmzrdHV1h';
 const playlist=xml.replace('<entry>','<yt:playlistId>'+list+'</yt:playlistId><entry>');
 assert.deepEqual(parseFeed(playlist,list),parseFeed(xml));
 assert.throws(()=>parseFeed(playlist,'wrong'));
 assert.throws(()=>parseFeed('<!DOCTYPE feed>'+xml));
});
test('publishing requires valid class paths, date and order',()=>{
 const first={grade:'6',category:'Maths',chapter:'Numbers'};
 const video={video_id:'C51E1uIpvTk',title:'Numbers',status:'published',position:2,publish_at:'2026-01-01',package_ids:[],placements:[first]};
 assert.ok(validVideo(video));
 const packages=['10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002'];
 assert.ok(validVideo({...video,package_ids:packages}));
 for(const ids of [null,undefined,['bad'],[packages[0],packages[0]]])
   assert.equal(validVideo({...video,package_ids:ids}),false);
 for(const changes of [{placements:[]},{placements:[{...first,grade:'  '}]},{publish_at:''},{position:-1},{video_id:''}])
   assert.equal(validVideo({...video,...changes}),false);
 const groups=groupLessons([{...video,id:video.video_id,placements:[first,first,{...first,grade:'7'}]}]);
 assert.deepEqual([...groups.keys()],['6 › Maths › Numbers','7 › Maths › Numbers']);
 assert.equal(groups.get('6 › Maths › Numbers').length,1);
});
