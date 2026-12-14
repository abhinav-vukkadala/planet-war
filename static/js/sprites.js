/* Planet War: sprites
   Planet sheet loading and recoloring, and the ship sprite generator. Ships are drawn in code,
   2 animation frames per class per team, stored in SPR[team][class][frame]. */

// ---------- planets ----------
function recolor(img,pal){
  const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
  const x=c.getContext('2d');x.drawImage(img,0,0);
  try{
    const d=x.getImageData(0,0,c.width,c.height),p=d.data,to=pal.map(hex);
    for(let i=0;i<p.length;i+=4){
      if(!p[i+3])continue;
      let b=0,bd=1e9;
      for(let k=0;k<SRC.length;k++){const s=SRC[k],dd=(p[i]-s[0])**2+(p[i+1]-s[1])**2+(p[i+2]-s[2])**2;if(dd<bd){bd=dd;b=k}}
      p[i]=to[b][0];p[i+1]=to[b][1];p[i+2]=to[b][2];
    }
    x.putImageData(d,0,0);
  }catch(e){}
  return c;
}
const sheet=new Image();let PL=null,F=80,N=1;
sheet.onload=()=>{F=sheet.height;N=Math.max(1,Math.floor(sheet.width/F));PL={home:sheet,enemy:recolor(sheet,PAL.enemy),field:recolor(sheet,PAL.field)}};
sheet.src='assets/planet.png';
function planet(img,cx,cy){
  if(!PL)return;const f=Math.floor(tick/16)%N;
  ctx.drawImage(img,f*F,0,F,F,Math.round(cx-F/2),Math.round(cy-F/2),F,F);
}

// ---------- ships ----------
function grid(c,ci){
  const {L,H:Hh}=c,top=ci<2?3:1,w=L+2,h=Hh+top+1;
  const g=Array.from({length:h},()=>Array(w).fill(null));
  const cy=top+Hh/2,y0s=[];
  for(let i=0;i<L;i++){
    const t=i/(L-1);
    const prof=t<.12?.55+t/.12*.45:t<.55?1:1-((t-.55)/.45)*.8;
    const half=Math.max(1,Math.round(prof*Hh/2));
    const y0=Math.round(cy-half),y1=Math.round(cy+half)-1;y0s[i]=y0;
    for(let y=y0;y<=y1;y++){
      const r=(y-y0)/(y1-y0+1);
      let v=r<.3?3:r<.6?2:1;
      if(y===y0)v=4;if(y===y1||i===L-1)v=0;
      g[y][i+2]=v;
    }
    if(i%6===5&&i<L*.8)for(let y=y0+1;y<Math.round(cy);y++)g[y][i+2]=1;
  }
  if(ci<2){
    const a=Math.round(L*.4),b=Math.round(L*.68);
    for(let i=a;i<=b;i++){
      const t2=(i-a)/(b-a),dh=(t2<.2||t2>.85)?1:(ci===0?3:2);
      for(let k=1;k<=dh;k++){const y=y0s[i]-k;if(y>=0)g[y][i+2]=k===dh?4:3}
    }
    const mid=Math.round((a+b)/2);g[y0s[mid]-1][mid+2]='g';
  }
  const ly=Math.round(cy)+1;
  for(let i=3;i<L*.78;i+=3)if(g[ly]&&g[ly][i+2]!==null)g[ly][i+2]='L'+((i/3|0)%2);
  for(const y of [Math.round(cy)-1,Math.round(cy)]){g[y][1]='E';g[y][0]='e'}
  return {g,w,h};
}
function paint(G,side,f){
  const c=document.createElement('canvas');c.width=G.w;c.height=G.h;const x=c.getContext('2d');
  const hu=HULL[side],gl=GLOW[side];
  G.g.forEach((row,y)=>row.forEach((v,i)=>{
    if(v===null)return;let col;
    if(typeof v==='number')col=hu[v];
    else if(v==='g'||v==='E')col=gl[0];
    else if(v==='e'){if(f)return;col=gl[1]}
    else col=(+v[1]===f)?gl[0]:gl[1];
    x.fillStyle=col;x.fillRect(i,y,1,1);
  }));
  return c;
}
const SPR={p:[],e:[]};
CLS.forEach((c,ci)=>{const G=grid(c,ci);for(const s of ['p','e'])SPR[s][ci]=[paint(G,s,0),paint(G,s,1)]});

// Front tip of a ship, where its weapons fire from.
const nose=s=>[Math.round(s.x+s.face*SPR[s.side][s.ci][0].width/2),Math.round(s.y)];
