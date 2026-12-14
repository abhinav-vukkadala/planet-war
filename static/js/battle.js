/* Planet War: battle logic
   Rounds, targeting, firing, damage, ship destruction (breakup into 4 pieces) and the final result.
   In the full game the server decides results; this demo simulates them in the browser. */

function reset(){
  if(!headless)deployment();timers=[];

  R=mulberry(seed);
  ships=[];shots=[];smoke=[];booms=[];debris=[];owner=[null,null];round=0;shake=0;
  FIELDS.forEach((fd,fi)=>{for(const side of ['p','e'])PLAN[side][fi].forEach((ci,k,arr)=>{
    const c=CLS[ci];
    ships.push({side,ci,fi,k,a:k*TAU/arr.length+(side==='e'?Math.PI/4:0)+fi,x:fd.x,y:fd.y,face:side==='p'?1:-1,
      hp:c.hp,max:c.hp,alive:true,flash:0,kick:0});
  })});
  if(!headless)for(let i=0;i<3;i++)ships.forEach(orbit);
  state='ready';if(headless)return;$('over').classList.remove('on');
  ui('Both warplans are locked in.');hud();
}
const alive=(side,fi)=>ships.filter(s=>s.alive&&s.side===side&&(fi===undefined||s.fi===fi));
function start(){if(state!=='ready')return;state='running';ui('Fleets engaged.');later(nextRound,300)}
const contested=()=>[0,1].filter(i=>alive('p',i).length&&alive('e',i).length);
function nextRound(){
  const open=contested();
  if(!open.length)return finish();
  round++;let longest=0;
  open.forEach(fi=>{
    for(const side of ['p','e']){
      const foe=side==='p'?'e':'p',n={0:0,1:0,2:0};
      alive(side,fi).forEach(s=>{
        const pick=R();
        const d=FIRE_AT[s.ci]+n[s.ci]++*120+(side==='e'?70:0);longest=Math.max(longest,d);
        later(()=>{
          const tg=alive(foe,fi);if(!tg.length||!s.alive)return;
          fire(s,tg[Math.floor(pick*tg.length)]);
        },d);
      });
    }
  });
  ui('Round '+round+': both fleets open fire.');
  later(()=>{setOwner();hud();nextRound()},longest+1500);
}
function fire(s,t){
  const col=GLOW[s.side][0];
  if(s.ci===2)for(let k=0;k<3;k++)shots.push({kind:'bolt',s,t,col,age:-k*5,dur:9,dmg:k===2?CLS[2].dmg:0});
  if(s.ci===1)for(let k=0;k<2;k++)shots.push({kind:'missile',s,t,col,age:-k*9,dur:38,bend:(k?1:-1)*(14+Math.random()*10),dmg:k===0?CLS[1].dmg:0});
  if(s.ci===0)shots.push({kind:'beam',s,t,col,age:0,charge:30,dur:20,dmg:CLS[0].dmg});
}
function setOwner(){owner=FIELDS.map((_,i)=>{const p=alive('p',i).length,e=alive('e',i).length;return p&&!e?'p':e&&!p?'e':null})}
function finish(){
  setOwner();
  const pf=owner.filter(o=>o==='p').length,ef=owner.filter(o=>o==='e').length;
  const pAll=alive('p').length,eAll=alive('e').length;
  const win=pf!==ef?(pf>ef?'p':'e'):pAll===eAll?null:pAll>eAll?'p':'e';
  state='over';
  if(headless){outcome={win,frames:tick,rounds:round,left:{p:pAll,e:eAll}};return}
  ui('Battle complete.');hud();
  sync();
}
function hit(t,dmg){
  if(!t.alive)return;
  t.hp=Math.max(0,t.hp-dmg);if(headless){t.alive=t.hp>0;return}
  t.flash=12;t.kick=-4;later(hud,0);
  booms.push({x:Math.round(t.x),y:Math.round(t.y),t:0,big:false});
  if(!t.hp)die(t);
}
function die(t){
  window.dispatchEvent(new CustomEvent('planetwar:cue',{detail:'impact'}));
  t.alive=false;
  booms.push({x:Math.round(t.x),y:Math.round(t.y),t:0,big:true});
  shake=Math.max(shake,t.ci===0?7:t.ci===1?4:2.5);
  const img=SPR[t.side][t.ci][0],w2=Math.ceil(img.width/2),h2=Math.ceil(img.height/2);
  for(const [sx,sy] of [[0,0],[w2,0],[0,h2],[w2,h2]]){
    const dir=(sx?1:-1)*t.face;
    debris.push({img,face:t.face,sx,sy,sw:w2,sh:h2,x:t.x+(sx?w2/2:-w2/2)*t.face,y:t.y+(sy?h2/2:-h2/2),
      vx:dir*(.3+Math.random()*.6),vy:(sy?1:-1)*(.2+Math.random()*.5),r:0,vr:(Math.random()-.5)*.15,life:90});
  }
}
