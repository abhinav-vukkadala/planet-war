/* Planet War: main loop
   The 60 fps animation loop (draw order: background, home planets, ships behind each
   battlefield, the planet, ships in front, debris, smoke, shots, explosions) and button wiring. */

function frame(){
  tick++;
  const due=timers.filter(t=>t.due<=tick);
  timers=timers.filter(t=>t.due>tick);
  due.forEach(t=>t.fn());
  const ox=shake?Math.round((Math.random()*2-1)*shake):0,oy=shake?Math.round((Math.random()*2-1)*shake):0;
  shake=shake>.4?shake*.86:0;
  ctx.setTransform(1,0,0,1,ox,oy);
  ctx.fillStyle='#07060d';ctx.fillRect(-10,-10,W+20,H+20);
  drawBackground();
  const live=ships.filter(s=>s.alive);live.forEach(orbit);
  if(PL){planet(PL.home,40,135);planet(PL.enemy,440,135)}
  FIELDS.forEach((fd,i)=>{
    const here=live.filter(s=>s.fi===i).sort((a,b)=>a.y-b.y);
    here.filter(s=>Math.sin(s.a)<0).forEach(drawShip);
    if(PL)planet(PL.field,fd.x,fd.y);
    if(owner[i])ring(fd.x,fd.y,43,GLOW[owner[i]][0]);
    here.filter(s=>Math.sin(s.a)>=0).forEach(drawShip);
  });
  debris=debris.filter(d=>{
    d.x+=d.vx;d.y+=d.vy;d.vx*=.985;d.vy*=.985;d.r+=d.vr;d.life--;
    ctx.save();ctx.globalAlpha=d.life<30?.5:1;ctx.translate(Math.round(d.x),Math.round(d.y));ctx.rotate(Math.round(d.r*8)/8);
    if(d.face<0)ctx.scale(-1,1);
    ctx.drawImage(d.img,d.sx,d.sy,d.sw,d.sh,-d.sw/2|0,-d.sh/2|0,d.sw,d.sh);ctx.restore();
    if(d.life%6===0)px(d.x,d.y,'#ff8933');
    return d.life>0;
  });
  smoke=smoke.filter(m=>{m.life--;m.y-=.05;px(m.x,m.y,m.life>14?'#8a86a8':m.life>7?'#555170':'#2f2c46');return m.life>0});
  shots=shots.filter(stepShot);
  booms=booms.filter(b=>{
    b.t++;const r=b.big?b.t/1.6:b.t/3,max=b.big?24:9;
    const c=b.t<4?'#fff6c2':b.t<10?'#ffb347':b.t<16?'#ff5a3c':'#6a2a3a';
    if(b.t<4){ctx.fillStyle=c;ctx.fillRect(b.x-1,b.y-1,b.big?4:3,b.big?4:3)}
    const n=b.big?16:8;
    for(let i=0;i<n;i++){const a=i/n*TAU+b.t*.05;px(Math.round(b.x+Math.cos(a)*r),Math.round(b.y+Math.sin(a)*r),c)}
    return b.t<max;
  });
  ctx.setTransform(1,0,0,1,0,0);

}

const headless=false,labels={},room='/rooms/'+location.pathname.split('/').pop();
let launched=false,ended=false,starting,syncing=false;
function animate(now){
  if(ended)return;
  if(now<starting)$('status').textContent='Starting in '+Math.ceil((starting-now)/1000);
  if(now>=starting){
    if(state==='ready')start();
    const target=Math.floor((now-starting)*.06);
    for(let i=0;i<30&&tick<target&&state!=='over';i++)frame();
  }
  requestAnimationFrame(animate);
}
async function sync(){
  if(ended||syncing)return;
  syncing=true;
  try{
    const g=await api(room);
    if(g.phase==='ended'){
      document.querySelector('.meta').hidden=true;
      if(!launched){
        document.querySelectorAll('.plan,.front,.atk').forEach(el=>el.hidden=true);
        for(const side of ['p','e'])document.querySelector('.matchbar .'+side).textContent=g.names[side]+(side===g.mine?' (you)':'');
        document.querySelector('.center').style.gridColumn='1 / -1';
      }
      ended=true;
      $('confirm').close();
      $('status').className='pill';$('status').textContent='Battle complete';
      $('overT').textContent=g.result;$('overS').textContent=g.detail;
      $('over').classList.add('on');$('log').textContent='Saved to battle log.';
      return;
    }
    if(g.phase!=='live'){location.replace('/lobby');return}
    if(launched)return;
    for(const side of ['p','e']){
      labels[side]=side===g.mine?'You':'Enemy';
      const name=g.names[side]+(side===g.mine?' (you)':'');
      document.querySelector('.matchbar .'+side).textContent=name;
      const card=document.querySelector('.plan.'+side);
      card.setAttribute('aria-label',name);card.querySelector('h2').textContent=name;
    }
    seed=g.seed;Object.assign(PLAN,g.plan);reset();
    starting=performance.now()+g.start-g.now;
    launched=true;frame();requestAnimationFrame(animate);
  }catch(e){$('log').textContent=e.message}
  finally{syncing=false}
}
setInterval(sync,900);sync();
function back(){
  if(ended){location.replace('/');return}
  if(!$('confirm').open)$('confirm').showModal();
}
history.pushState({},'',location.href);
addEventListener('popstate',()=>{history.pushState({},'',location.href);back()});
$('back').onclick=back;
$('stay').onclick=()=>$('confirm').close();
$('leave').onclick=async()=>{
  $('leave').disabled=true;
  try{await api(room,{action:'leave'});ended=true;location.replace('/')}
  catch(e){$('confirm').close();$('log').textContent=e.message;$('leave').disabled=false}
};
