import {T,rendererFor,lighting,shipHull} from "/static/space.js";

const canvas=document.querySelector(".menu-diorama");
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const renderer=canvas && rendererFor(canvas);
if (renderer) createDiorama().catch(()=>{});

async function createDiorama() {
  const scene=new T.Scene();
  lighting(scene);
  const camera=new T.PerspectiveCamera(33,1,.1,130);
  camera.position.set(0,3.2,27);
  camera.lookAt(0,0,0);
  const formation=await Promise.all(["warship","cruiser","frigate"].map(shipHull));
  const formations=[
    {x:4.5,y:-1.0,z:4,scale:10.4,yaw:-1.04},
    {x:7.2,y:-3.5,z:0,scale:4.5,yaw:-1.15},
    {x:1.6,y:-3.8,z:-4,scale:4.9,yaw:-1.14},
  ];
  for(const [index,ship] of formation.entries()) {
    ship.scale.setScalar(formations[index].scale);
    scene.add(ship);
  }
  let width,height;
  const world=canvas.closest(".menu-world");
  function draw(time){
    if (!document.hidden){
      const narrow=width<700;
      const shift=narrow?-1:0;
      for(const [i,ship] of formation.entries()){
        const {x,y,z,yaw}=formations[i];
        const phase=reduced.matches?0:time*.00022+i*.7;
        ship.position.set(x+Math.sin(phase)*.45+shift,y+Math.cos(phase*1.7)*.2+(narrow?3.8:0),z);
        ship.rotation.set(.14, yaw+Math.sin(phase)*.12, -.11);
      }
      renderer.render(scene,camera);
    }
    if(!reduced.matches) requestAnimationFrame(draw);
  }
  new ResizeObserver(()=>{
    width=canvas.clientWidth;height=canvas.clientHeight;
    renderer.setSize(width,height,false);
    camera.aspect=width/Math.max(1,height);
    camera.fov=width<700?48:33;
    camera.updateProjectionMatrix();
    if(reduced.matches)draw(0);
  }).observe(canvas);
  world.classList.add("diorama-ready");
  requestAnimationFrame(draw);
}
