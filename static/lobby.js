document.querySelector("[data-signout]")?.addEventListener("click", async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try { await api("/logout", {}); location.assign("/"); }
  catch (error) {
    document.querySelector("#notice").textContent = error.message;
    button.disabled = false;
  }
});
const el=id=>document.getElementById(id);
const totals=[2,4,6],split=[1,2,3],draw=[];
let changes=0,active,busy=false,previous='';
function update(){
  draw.forEach(fn=>fn());
  const n=split.reduce((a,b)=>a+b);
  el('summary').textContent='Alpha '+n+'  /  Beta '+(12-n);
}
['Cruiser','Frigate','Fighter'].forEach((name,i)=>{
  const row=document.createElement('div');
  row.className='distribution';
  row.innerHTML='<span>'+name+'</span><button aria-label="Move '+name+' to Alpha"></button><button aria-label="Move '+name+' to Beta"></button>';
  const [plus,minus]=row.querySelectorAll('button');
  plus.onclick=()=>{split[i]++;update()};
  minus.onclick=()=>{split[i]--;update()};
  draw.push(()=>{
    plus.textContent='← '+split[i];minus.textContent=totals[i]-split[i]+' →';
    plus.disabled=split[i]===totals[i]||split.reduce((a,b)=>a+b)===11;
    minus.disabled=!split[i]||split.reduce((a,b)=>a+b)===1;
  });
  el('split').append(row);
});
el('defaults').onclick=()=>{split.splice(0,3,1,2,3);update()};
update();
async function refresh(){
  const revision=changes;
  const data=await api('/rooms');
  if(busy||revision!==changes)return;
  active=data.active;
  if(active?.phase==='live'){location.replace('/games/'+active.id);return}
  document.querySelector('.site').hidden=!!active;
  el('setup').hidden=!!active;
  el('waiting').hidden=!active;
  if(active){
    el('roomTitle').textContent='Waiting for opponent';
    el('code').textContent=active.phase==='private'?'Invite code · '+active.code:'Your room is listed publicly.';
  }
  const key=JSON.stringify(data.rooms);
  if(previous===key)return;
  previous=key;
  el('rooms').textContent=data.rooms.length?'':'No open rooms. Host one to play.';
  for(const room of data.rooms){
    const button=document.createElement('button');
    button.textContent='Join '+room.name;
    button.onclick=()=>submitRoom({mode:'join',id:room.id});
    el('rooms').append(button);
  }
}
async function submitRoom(body){
  if(busy)return;
  changes++;busy=true;el('notice').textContent='';el('setup').inert=true;
  try{
    if(body)await api('/rooms',{...body,split});
    else await api('/rooms/'+active.id,{action:'cancel'});
  }catch(e){el('notice').textContent=e.message}
  finally{busy=false;el('setup').inert=false}
  await refresh().catch(e=>el('notice').textContent=e.message);
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>submitRoom({mode:b.dataset.mode}));
el('join').onsubmit=e=>{e.preventDefault();submitRoom({mode:'join',code:e.target.querySelector('input').value})};
el('cancel').onclick=()=>submitRoom(null);
async function poll(){
  try{if(!busy)await refresh()}catch(e){el('notice').textContent=e.message}
  setTimeout(poll,1500);
}
poll();
