/* Planet War: settings
   Every number you will want to tweak: canvas size, battlefields, fleets, orbits, ship stats, colors. */

// Canvas size in game pixels. The CSS scales it up with hard pixels.
const W=480,H=270;

// Planet sheet: the 6 colors in planet.png, and the two recolor palettes (same order).
const SRC=[[61,41,54],[82,51,63],[143,77,87],[255,137,51],[230,69,57],[173,47,69]];
const PAL={
  enemy:['#1f2a44','#2b3a5c','#4f6fa0','#a8f0ff','#5fb3d9','#3d5a8a'],
  field:['#24242c','#363640','#6e6e78','#c9c9d1','#9a9aa3','#55555f']
};

// Ship hull shades (dark to light) and glow colors per team: p = player, e = enemy.
const HULL={p:['#14131f','#232236','#34334f','#4a4970','#6a69a3'],e:['#1a1218','#2e1f2a','#46303f','#634357','#86607a']};
const GLOW={p:['#3fe0d0','#1d6e69'],e:['#ff5a3c','#7a2a1e']};

// Ship classes. L/H = hull size in pixels used by the sprite generator, hp and dmg = battle stats.
const CLS=[{name:'Cruiser',L:30,H:12,hp:6,dmg:2},{name:'Frigate',L:22,H:9,hp:4,dmg:1},{name:'Fighter',L:13,H:6,hp:2,dmg:1}];

// Battlefield positions, fleets (0 = cruiser, 1 = frigate, 2 = fighter, one list per battlefield),

// and when each class fires within a round (ms).
const FIELDS=[{x:240,y:74,name:'Alpha'},{x:240,y:196,name:'Beta'}];
const PLAN={p:[[0,1,1,2,2,2],[0,1,1,2,2,2]],e:[[0,1,2,2,2,2,2,2],[0,1,2,2,2,2,2,2]]};

const ORBIT={p:{rx:58,ry:17,v:.0065},e:{rx:74,ry:27,v:-.005}};

const FIRE_AT={2:0,1:300,0:160};

const NAMES=['Cruiser','Frigate','Fighter'];
