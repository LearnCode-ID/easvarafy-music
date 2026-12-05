import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWrapped, shouldWelcome, welcomeKey, wrappedMonth, wrappedStories } from './model';
import type { TasteSignal } from '../recommendation/engine';
const track={videoId:'real-song',title:'Lagu nyata',artist:'Artis nyata',artists:[],duration:200,thumbnail:'',type:'SONG' as const};
const now=new Date('2026-12-01T02:00:00Z');
const month=wrappedMonth(now,true);
function event(id:string,kind:TasteSignal['kind'],seconds:number,at=month.start+500000):TasteSignal{return {id,kind,seconds,at,track,origin:'explicit'};}
test('completed calendar month uses Jakarta midnight across years and leap February',()=>{
 assert.equal(month.key,'2026-11');assert.equal(month.start,Date.parse('2026-10-31T17:00:00Z'));assert.equal(month.end,Date.parse('2026-11-30T17:00:00Z'));
 assert.equal(wrappedMonth(new Date('2027-01-01T00:00:00Z'),true).key,'2026-12');
 assert.equal(wrappedMonth(new Date('2024-03-01T00:00:00Z'),true).end-wrappedMonth(new Date('2024-03-01T00:00:00Z'),true).start,29*86400000);
});
test('only playback checkpoints count; completion/long/replay never inflate sessions',()=>{
 const events=[event('one:listen','listen',30),event('one:long','listen',90),event('one:complete','complete',170),event('one:replay','replay',30),event('tap','select',300),event('like','like',200),event('one:complete','complete',170),event('two:listen','listen',30)];
 const snapshot=JSON.stringify(events);const data=buildWrapped(events,month);
 assert.equal(data.plays,2);assert.equal(data.seconds,200);assert.equal(data.minutes,3);assert.equal(data.uniqueTracks,1);assert.equal(data.songs[0].plays,2);assert.equal(JSON.stringify(events),snapshot);
});
test('month boundaries and cumulative checkpoint carryover exclude previous time and future events',()=>{
 const data=buildWrapped([event('old:listen','listen',30,month.start-1000),event('old:complete','complete',100,month.start+1000),event('future:listen','listen',30,month.end),event('wrong','listen',NaN),event('prior:listen','listen',30,month.start-50000)],month);
 assert.equal(data.seconds,70);assert.equal(data.plays,1);
});
test('empty data stays empty, ranks tie deterministically and no invented age/genre/global stats',()=>{
 const empty=buildWrapped([],month);assert.equal(empty.plays,0);assert.equal(empty.minutes,0);assert.deepEqual(empty.songs,[]);
 const stories=wrappedStories(empty,'Rani');assert.equal(stories[0].title,'Siap-siap, Rani');assert.equal(stories[2].title,'0');
 assert.ok(!JSON.stringify(stories).includes('177.930'));assert.ok(!stories.some(s=>/age|genre|global/.test(s.id)));
});
test('monthly invitation is account scoped, early-month only and does not repeat after dismissal',()=>{
 assert.equal(shouldWelcome('a',null,now),true);assert.equal(shouldWelcome('a','seen',now),false);assert.equal(shouldWelcome(null,null,now),false);
 assert.equal(shouldWelcome('a',null,new Date('2026-12-08T01:00:00Z')),false);
 assert.equal(shouldWelcome('a',null,new Date('2026-11-30T18:00:00Z')),true);
 assert.notEqual(welcomeKey('a',now),welcomeKey('b',now));assert.notEqual(welcomeKey('a',now),welcomeKey('a',new Date('2027-01-02T00:00:00Z')));
});
