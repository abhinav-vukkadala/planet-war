import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const bundle = readFileSync('dist/server/index.js','utf8');
const {createMatch,advance,validateMove,TRAITS,simulate,matches,startingSelection}=await import('data:text/javascript;base64,'+Buffer.from(bundle+'\nexport {createMatch,advance,validateMove,TRAITS,simulate,matches,startingSelection}').toString('base64'));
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

const lean = ["lean-frames", "first-strike"];
for (const family of ["original", "delta", "halo"]) {
  const selection = {family, traits:lean, ships:empty};
  const game = createMatch({p:{...team(empty),family},e:team(empty)},0);
  const check = fn => family === "original"
    ? assert.deepEqual(fn().traits, lean)
    : assert.throws(fn, /Lean Frames/);
  check(() => startingSelection(selection));
  for (const action of ["deploy", "draft"]) {
    check(() => validateMove(game,"p",{...selection,action,round:1}));
  }
  if (family === "original") {
    for (const next of ["delta","halo"])
      assert.throws(() => validateMove(game,"p",{family:next,action:"draft",
        round:1,ships:empty,traits:lean}), /Lean Frames/);
  }
  game.stage="traits";
  game.fleets.p=[[0],[0]];
  check(() => validateMove(game,"p",{action:"traits",round:1,traits:lean}));
}
console.log("Original-only Lean Frames tests passed");

// Exercise the same scheduling and damage code with controlled battlefield states.
import {runInNewContext} from "node:vm";
const rules = ["config","state","util","battle"].map(file =>
  readFileSync("static/js/"+file+".js","utf8")).join("\n");
runInNewContext(rules + `
const headless=true;
const unit=(id,side,fi,ci,family,hp)=>({id,side,fi,ci,family,hp,alive:hp>0});
const escort=unit("w","p",0,0,"delta",100);
const fighter=unit("f","p",0,2,"delta",22);
const high=unit("a","e",0,0,"original",50);
const low=unit("b","e",0,0,"original",20);
ships=[escort,fighter,high,low];
EQUIPPED.p=["spotter"];
function darts(expected,afterSchedule=()=>{}){
  timers=[];tick=0;shots=[];battleEvents=[];
  const rolls=[0.1,0.24,0.25,0.8,0.01];
  R=()=>rolls.shift()??0.9;
  ships=[fighter,escort,high,low];
  volley(["p"],[0]);
  afterSchedule();
  for (const t of timers.sort((a,b)=>a.due-b.due)) t.fn();
  const burst=battleEvents.filter(e=>e.ship==="f");
  assert.equal(burst.length,4);
  assert(burst.every(e=>e.target===expected));
  assert.equal(burst.map(e=>e.damage).join(","),"0,3.5,3.5,0");
}
darts("b");
darts("a",()=>escort.alive=false);
escort.alive=true;escort.fi=1;darts("a");
escort.fi=0;EQUIPPED.p=[];darts("a");
R=()=>0.8;
for(const ci of [0,1,2]){
 const halo=unit("h","p",0,ci,"halo",100);
 const victim=unit("v","e",0,0,"original",1);
 ships=[halo,high,victim,unit("dead","e",0,0,"original",0),
  unit("dead2","e",0,0,"original",0),unit("elsewhere","e",1,0,"original",0),
  unit("friendly","p",0,0,"original",0)];
 EQUIPPED.p=["kill-charge"];round=2;
 const shot=attacksFor(halo,[high])[0];
 const base=getShip(ci,"halo").dmg;
 assert.equal(shot.damage(),Math.round(base*116)/100);
 hit(victim,10,"h");hit(victim,10,"h");
 assert.equal(shot.damage(),Math.round(base*124)/100);
 EQUIPPED.p=[];
 assert.equal(shot.damage(),base);
 EQUIPPED.p=["kill-charge"];round=6;
 assert.equal(attacksFor(halo,[high])[0].damage(),2*base);
}
`,{assert});
for(const [trait,allowed] of [["spotter","delta"],["kill-charge","halo"]]){
 for(const family of ["original","delta","halo"]){
  const selection={family,ships:empty,traits:[trait,"first-strike"]};
  const g=createMatch({p:{...team(empty),family},e:team(empty)},0);
  const check=fn=>family===allowed?assert.doesNotThrow(fn):assert.throws(fn,/only available/);
  check(()=>startingSelection(selection));
  for(const action of ["draft","deploy"])
    check(()=>validateMove(g,"p",{...selection,action,round:1}));
  g.stage="traits";g.fleets.p=[[0],[0]];
  check(()=>validateMove(g,"p",{...selection,action:"traits",round:1}));
 }
}
for(let seed=1;seed<=50;seed++){
 const unit=(id,family,ci)=>({id,family,ci,hp:40,max:40});
 const fleet=f=>[0,1].map(i=>[0,1,2,2].map((ci,k)=>unit(f+i+k,f,ci)));
 const result=simulate({p:fleet("delta"),e:fleet("halo")},seed,
  {p:["spotter","first-strike"],e:["kill-charge","targeting-computers"]});
 assert(result.events.every(e=>e.damage===undefined||Number.isFinite(e.damage)));
 for(const i of [0,1])assert(!result.survivors.p[i].length||!result.survivors.e[i].length);
}
console.log("Spotter and Kill Charge tests passed");
