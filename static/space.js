import * as T from "/static/three.js";
export {T};

export function rendererFor(canvas) {
  try {
    const renderer = new T.WebGLRenderer({canvas, antialias: true, alpha: true});
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
    renderer.setClearColor(0x000000, 0);
    return renderer;
  } catch {
    return null;
  }
}

export function lighting(scene) {
  scene.add(new T.HemisphereLight(0xe7f2ff, 0x443647, 2.05));
  const sun = new T.DirectionalLight(0xffca9c, 2.7);
  sun.position.set(-22, 40, -30);
  scene.add(sun);
}

export function stars(scene, count = 1100) {
  let seed = 41;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const positions = [];
  for (let i = 0; i < count; i++) positions.push((random() - .5) * 420, -30 - random() * 145, (random() - .5) * 420);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  scene.add(new T.Points(geometry, new T.PointsMaterial({size: .35, color: 0xc2bdc7, transparent:true, opacity:.65})));
}

export function planet(radius, tint) {
  const texture = new T.TextureLoader().load("/static/art/umbra-surface.webp");
  texture.colorSpace = T.SRGBColorSpace;
  const mesh = new T.Mesh(new T.SphereGeometry(radius, 38, 26),new T.MeshStandardMaterial({
    map:texture,color:tint,roughness:1,emissive:0x210e0c,emissiveIntensity:.32,
  }));
  return mesh;
}

export function ring(radius, color, width = .17) {
  const out = new T.Mesh(new T.RingGeometry(radius - width, radius, 70), new T.MeshBasicMaterial({
    color, side:T.DoubleSide, transparent:true, opacity:.8,
  }));
  out.rotation.x = -Math.PI / 2;
  return out;
}

const models = new Map();
export async function shipHull(name) {
  if (!models.has(name)) {
    models.set(name,fetch("/static/ships/" + name + ".json").then(response => {
      if(!response.ok) throw new Error("Ship mesh unavailable");
      return response.json();
    }).then(groups => {
      const model = new T.Group();
      for(const group of groups) {
        const raw = Uint8Array.from(atob(group.positions), byte => byte.charCodeAt(0));
        const view = new DataView(raw.buffer);
        const positions = new Float32Array(raw.length / 2);
        for(let i=0;i<positions.length;i++) positions[i]=view.getInt16(i*2,true)/16000;
        const geometry = new T.BufferGeometry();
        geometry.setAttribute("position",new T.BufferAttribute(positions,3));
        geometry.computeVertexNormals();
        const material = new T.MeshStandardMaterial({
          color:group.color,roughness:.75,metalness:.22,
          emissive:group.glow ? group.color : 0x000000,emissiveIntensity:group.glow ? 1.35 : 0,
        });
        model.add(new T.Mesh(geometry,material));
      }
      return model;
    }).catch(error => {
      models.delete(name);
      throw error;
    }));
  }
  return (await models.get(name)).clone();
}
