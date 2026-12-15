import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const bundle = readFileSync('dist/server/index.js','utf8');
const {createMatch,advance,validateMove,TRAITS,simulate,matches}=await import('data:text/javascript;base64,'+Buffer.from(bundle+'\nexport {createMatch,advance,validateMove,TRAITS,simulate,matches}').toString('base64'));
const traits=Object.keys(TRAITS);
const team=ships=>({family:'original',traits:traits.slice(0,2),ships});
const empty=[[0,0,0],[0,0,0]], both=[[2,0,0],[2,0,0]], top=[both[0],empty[1]], bottom=[empty[0],both[1]];
function start(p,e){
 const d=createMatch({p:team(p),e:team(e)},0);
 for(const side of ['p','e'])d.moves[side]=validateMove(d,side,{...d.drafts[side],action:'deploy',round:1});
 advance(d,false,1);
 assert.equal(d.stage,'battle');
 advance(d,false,d.deadline);
 return d;
}
function send(d,side,ships){
 d.moves[side]=validateMove(d,side,{action:'attack',round:1,ships});
 advance(d,false,d.deadline-1);
}
for(const [order,limit] of [[empty,2],[top,1],[both,0],[[[1,0,0],[1,0,0]],2]]){
 const d=start(both,empty);
 assert.equal(d.stage,'attack');
 assert.throws(()=>send(d,'p',[[3,0,0],empty[1]]));
 send(d,'p',order);
 assert.deepEqual(d.swapLimit,{p:limit,e:0});
 assert.equal(d.stage,limit?'traits':'deploy');
 assert.equal(d.health.e,30-order.flat().reduce((a,b)=>a+b,0)*5);
 if(limit){
  const change=(side,n)=>validateMove(d,side,{action:'traits',round:1,traits:traits.slice(n,n+2)});
  change('p',limit);
  assert.throws(()=>change('e',1));
  if(limit===1)assert.throws(()=>change('p',2));
 }
}
const d=start(top,bottom);
send(d,'p',top);
assert.equal(d.health.e,30);
send(d,'e',empty);
assert.deepEqual(d.swapLimit,{p:0,e:1});
const tie=start(top,bottom);
tie.health={p:10,e:10};
send(tie,'p',top);send(tie,'e',bottom);
assert.equal(tie.stage,'finished');assert.equal(tie.win,null);
for(let seed=1;seed<=100;seed++){
 const r=simulate({p:[[0],[0,1]],e:[[0],[0,1]]},seed);
 assert.ok(r.rounds>1);
 for(let i=0;i<2;i++)assert.ok(!r.survivors.p[i].length||!r.survivors.e[i].length);
}
console.log('Battle and orders tests passed');
import { DatabaseSync } from 'node:sqlite';
import {readdirSync} from 'node:fs';
const sql=new DatabaseSync(':memory:');
for(const file of readdirSync('drizzle').sort())sql.exec(readFileSync('drizzle/'+file,'utf8'));
const db={prepare(query){
 const stmt=sql.prepare(query);
 return {bind(...args){return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)})}}}
}};
const rooms=(user,body,id='')=>matches(db,user,'/api/rooms'+id,body?'POST':'GET',body).then(r=>r.json());
const {id}=await rooms('Alice',{mode:'open',...team(top)});
assert.equal((await rooms('Bob')).rooms[0].id,id);
await rooms('Bob',{mode:'join',id,...team(bottom)});
const path='/'+id;
for(const [user,ships] of [['Alice',top],['Bob',bottom]])
 await rooms(user,{action:'deploy',round:1,revision:0,ships},path);
const clock=Date.now;
Date.now=()=>clock()+10000;
assert.equal((await rooms('Alice',null,path)).stage,'attack');
await rooms('Alice',{action:'attack',round:1,ships:top},path);
const view=await rooms('Bob',{action:'attack',round:1,ships:empty},path);
assert.equal(view.stage,'traits');assert.equal(view.swapLimit,1);
assert.equal(view.health.e,20);
assert.equal((await rooms('Alice',null,path)).swapLimit,0);
assert.equal((await rooms('Bob',{action:'traits',round:1,traits:traits.slice(1,3)},path)).round,2);
Date.now=clock;
console.log('Two-player room passed');
