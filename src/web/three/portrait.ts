import * as THREE from 'three';
import { HAIR, SKIN_TONES, type Custom } from './look';

const { abs, sin, cos, sqrt, exp, PI, max, min, pow } = Math;
const smooth = THREE.MathUtils.smoothstep;
const gauss = (x: number) => exp(-x*x);
const noise = (i: number) => Math.abs(Math.sin(i * 124.43 + 1.85) * 43854.18) % 1;

const colour = (hex: string) => new THREE.Color(hex);
const ink = colour('#170f10'), black = colour('#100d10'), hair = colour('#20191a');
const blend = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, t);

// Horizontal sections in mm from the head joint: height, half-width, face and occiput.
const sections = [
  [-83, 1, 76, 74], [-80, 20, 86, 44], [-71, 36, 91, 7], [-56, 51, 90, -30],
  [-40, 60, 91, -54], [-16, 67, 93, -79], [5, 71, 95, -90], [24, 72, 94, -96],
  [46, 73, 98, -96], [67, 72, 96, -90], [88, 67, 88, -80], [105, 57, 72, -63],
  [119, 40, 49, -43], [127, 22, 27, -23], [130, .5, 2, 1],
];
function section(y: number, k: number) {
  const j = max(1, sections.findIndex(row => row[0] >= y));
  const a = sections[j-1], b = sections[j];
  const t = THREE.MathUtils.clamp((y-a[0])/(b[0]-a[0]), 0, 1);
  const left = sections[max(0,j-2)], right = sections[min(sections.length-1,j+1)];
  const m = (b[k]-left[k])/(b[0]-left[0]), n = (right[k]-a[k])/(right[0]-a[0]);
  return a[k]+(b[k]-a[k])*t*t*(3-2*t)+(b[0]-a[0])*t*(1-t)*((1-t)*m-t*n);
}

// Face indices are persisted in saves. Lengths and offsets are millimetres.
const profiles = [
  // jaw, eye spacing/2, eye Y, nose scale, lip scale, mouth half-width, nose tip, cheek, hairline,
  // eye half-width, tilt, lid height, brow height, arch, mouth Y
  [-.02, 31.5, 21, 1, 1.18, 25, 17, 5, 78, 16, .32, 5.5, 15, 4, -40],
  [.075, 31, 18, 1.06, 1.1, 28, 15, 6, 72, 14.4, .58, 4.7, 14, 5, -39],
  [-.065, 29.5, 22, .91, .87, 24, 19, 3, 75, 14.8, .78, 5, 15, 6, -43],
  [.055, 32.5, 20, 1.1, .93, 28, 16, 4, 83, 15.7, .72, 6.4, 17, 3, -41],
  [.018, 30.5, 17, .96, .97, 26, 18, 5, 71, 14.1, .15, 4.4, 13, 4, -40],
  [.115, 32, 19, 1.14, .95, 29, 16, 4, 74, 15, .1, 4.6, 14, 2, -42],
  [-.085, 33, 21, .99, 1.06, 26, 19, 8, 80, 15.8, 1.1, 5.7, 16, 6, -39],
  [-.11, 30, 18, .94, 1.14, 25, 17, 6, 73, 14.7, .85, 4.8, 15, 3, -40],
  [.04, 32, 22, 1.03, .88, 27, 20, 7, 79, 15, 1.25, 4.3, 13, 5, -43],
  [-.035, 29, 23, .88, 1.1, 24, 21, 4, 85, 14.3, .48, 5.8, 16, 3, -44],
  [.025, 33, 17, 1.09, 1.16, 28, 15, 7, 77, 16.1, .6, 6.1, 17, 5, -38],
  [.13, 31, 20, 1.16, 1.02, 30, 18, 5, 82, 15.5, .2, 4.5, 13, 3, -41],
  [.09, 30, 19, .92, .94, 26, 20, 7, 78, 14.5, .8, 4.6, 14, 4, -42],
  [-.105, 32, 20, 1.02, 1.08, 25, 16, 5, 73, 16, 1.2, 5.7, 16, 5, -40],
  [.065, 33, 18, 1.18, 1.2, 30, 16, 6, 81, 15, .15, 4.8, 14, 2, -39],
  [-.045, 30, 23, .96, .92, 26, 18, 9, 76, 14.8, 1, 5, 14, 6, -44],
  [.095, 32, 20, 1.07, 1.03, 29, 17, 6, 74, 15.6, .55, 6, 17, 4, -41],
] as const;

// The face is one continuous surface. Eyelids and lips follow its depth so that
// their outlines still sit on the cheeks when viewed in profile.
export function sculpt(look: Custom, lightweight = false) {
  const id = look.face, style = HAIR[look.hair], skin = colour(SKIN_TONES[look.skin]);
  const [jaw, eye, eyeY, nose, lips, mouth, projection, cheekbone, hairY,
    eyeWidth, tilt, lidHeight, brow, arch, mouthY] = profiles[id];
  const smile = id === 3 || id === 10 || id === 16;
  const width = (y: number) => section(y, 1) * (1 + jaw*gauss((y+39)/39));
  function depth(x: number, y: number) {
    const u = abs(x), r = u / width(y), a = section(y, 2), b = section(y, 3);
    const z = (a+b)/2+(a-b)*.5*pow(max(0, 1-r*r), .36);
    const bridge = (6*gauss((y-10)/25)+4*gauss((y+3)/14))*gauss(x/10);
    const tip = projection*gauss((y+12)/12)*gauss(x/(13*nose));
    const wing = 11*gauss((u-14*nose)/7.3)*gauss((y+16)/8);
    const sockets = -5*gauss((u-eye)/18)*gauss((y-eyeY)/12);
    const ridge = 4*gauss((u-eye)/23)*gauss((y-eyeY-16)/10);
    const cheek = cheekbone*gauss((u-41)/21)*gauss((y+2)/16);
    const muzzle = 6*gauss(x/30)*gauss((y+40)/15)+4*gauss(x/23)*gauss((y+68)/10);
    return z + (bridge+tip+wing+sockets+ridge+cheek+muzzle)*(1-smooth(r,.76,1));
  }
  const pos: number[] = [], rgb: number[] = [], idx: number[] = [], uv: number[] = [];
  const moves: number[][] = [[],[],[],[]];
  function point(x: number, y: number, z: number, tint: THREE.Color, blink = 0, u = .02, v = .02) {
    pos.push(x*.001,y*.001,z*.001);
    rgb.push(tint.r,tint.g,tint.b);
    uv.push(u,v);
    const lip = smooth(z, 69, 87)*gauss(x/34)*gauss((y-mouthY)/15);
    const cheek = smooth(z,45,80)*gauss((abs(x)-38)/21)*gauss((y+14)/20);
    const browLift = smooth(z,55,83)*gauss((abs(x)-eye)/20)*gauss((y-eyeY-brow)/8);
    const corners = smooth(z,68,85)*gauss((abs(x)-mouth)/14)*gauss((y-mouthY)/20);
    moves[0].push(0,blink*.001,0);
    moves[1].push(0, -.012*lip*smooth(mouthY-y,-2,3)+.002*browLift,0);
    moves[2].push(.002*corners*Math.sign(x), .0045*corners+.002*cheek, .001*corners+.0015*cheek);
    moves[3].push(0,-.004*corners-.0025*browLift,0);
  }
  function grid(cols: number, rows: number, fn: (u: number,v: number)=>void, reverse=false) {
    if (lightweight && cols <= 36) {
      cols = max(6, Math.ceil(cols / 2));
      if (rows > 5) rows = Math.ceil(rows / 2);
    }
    const start = pos.length/3;
    for (let j=0;j<=rows;j++) for (let i=0;i<=cols;i++) {
      fn(i/cols,j/rows);
      if (!i || !j) continue;
      const d=start+j*(cols+1)+i, a=d-cols-2, b=a+1, c=d-1;
      if (reverse) idx.push(a,c,b,b,c,d); else idx.push(a,b,c,b,d,c);
    }
  }
  function oval(cx:number,cy:number,cz:number,w:number,h:number,d:number,tint:THREE.Color,n=12) {
    grid(n, n/2, (u,v)=>{
      const a=(u-.5)*2*PI, b=(v-.5)*3.132;
      point(cx+w*sin(a)*cos(b),cy+h*sin(b),cz+d*cos(a)*cos(b),tint);
    });
  }
  const curly = style === 'Coils' || style === 'Afro';
  const hairline = (a: number) => {
    const t=abs(Math.atan2(sin(a),cos(a)));
    return hairY - 8*min(t,1)**2 - 23*smooth(t,.79,.89)
      - 28*smooth(t,1.03,1.30) - 49*smooth(t,1.56,2.27);
  };
  // Sample the centre of the face more densely than the rear of the skull.
  grid(lightweight?40:80,lightweight?35:76,(u,v)=>{
    const q=u*2-1, a=q*(1.12+2.021592654*q*q);
    const y=-83+213*v, x=width(y)*sin(a), front=cos(a)>0;
    const z=front?depth(x,y):(section(y,2)+section(y,3))/2-(section(y,2)-section(y,3))*.5*abs(cos(a));
    const dx=abs(x)-eye, dy=y-eyeY;
    const orbit=front?gauss(dx/21)*gauss(dy/13):0;
    const side=front?gauss((abs(x)-10)/7)*gauss((y-5)/23):0;
    const lowerLid = front ? gauss(dx/15)*gauss((dy+7-.009*dx*dx)/1.9) : 0;
    const philtrum = front ? gauss(x/3)*gauss((y-mouthY-10)/5) : 0;
    const shade = 1-.11*lowerLid-.09*philtrum-.2*orbit-.07*side-.3*gauss((y+22)/3.5)*gauss((abs(x)-9*nose)/6)-.16*gauss((y+24)/4)*gauss(x/19)-.24*gauss((y+55)/4)*gauss(x/18);
    const tone=skin.clone().multiplyScalar(shade*(1+.035*(noise(pos.length)-.5)));
    if (front) {
      tone.lerp(colour('#cb7050'),.055*gauss((abs(x)-43)/18)*gauss((y+2)/14));
      const chin = smooth(-y, id===3?65:67,76)*(1-smooth(abs(x),12,27));
      const line = smooth(-y+abs(x)*.62,68,80)*smooth(z,15,50);
      const stubble = id===12?line*.98:id===15?chin*.93:id===11?smooth(-y+abs(x)*.65,52,68)*smooth(z,10,44):
        id===9?max(chin,line*.45):id===5?line*.72:id===8?chin*.8:id===4?line*.94:id===3?chin*.92:id===2?chin*.52:.05*line;
      // a beard of your choosing takes the place of the face's own shadow
      const grown = look.beard === 1 ? 0 : look.beard === 2 ? line*.6 : look.beard === 3 ? chin : look.beard === 4 ? line : stubble;
      tone.lerp(ink,grown*(.91+.09*noise(pos.length)));
    }
    const fade = smooth(y-hairline(a)+5*(noise(pos.length+7)-.5), -5, 5+20*smooth(abs(a),.8,1.6));
    point(x,y,z,tone.lerp(black,fade*.98));
  });
  // A short neck insert bridges the moving jaw to the skinned collar below.
  grid(28, 4,(u,v)=>{
    const a=2*PI*u, radius=36+9*smooth(v,0,.55)+6*sin(v*PI);
    point(radius*sin(a), -107+77*v, -28+radius*cos(a), skin.clone().multiplyScalar(.84-.32*v));
  });
  for (const side of [-1,1]) {
    // Helix, recessed concha and inner fold.
    grid(24,8,(u,v)=>{
      const a=u*PI*2, r=.005+.995*v;
      const y=3+21*cos(a)*r, x=side*(72+8*sin(a)*r+2*cos(a)*r);
      const rim=gauss((r-.81)/.15), fold=gauss((r-.49)/.12);
      point(x,y,8+7*rim+4*fold-3*r+4*sin(a)*r,skin.clone().multiplyScalar(.45+.62*rim+.41*fold));
    },side<0);
    oval(side*71,2,3,8,19,6,skin);
    // Nostrils and lower alar rim.
    grid(12,3,(u,v)=>{
      const x=side*(5+12*u)*nose, y=-19+2.4*sin(u*PI)+3.5*(v-.5)*sin(PI*u);
      point(x,y,depth(x,y)+1.15,blend(ink,skin,.08+.32*v));
    },side<0);
    // The almond-shaped eye closes along the lower lid when blinking.
    function lid(t:number) {
      const x=side*(eye+t*eyeWidth*.86), w=pow(max(.0001,1-t*t),.67);
      const centre=eyeY+t*tilt;
      return {x,w,low:centre-3*w,high:centre+lidHeight*.76*w};
    }
    grid(24,8,(u,v)=>{
      const t=u*2-1,{x,w,low,high}=lid(t), y=low+(high-low)*v;
      const z=depth(x,y)+1.05+w*(1.45+1.3*sin(PI*v));
      const pale=colour('#e9dcd3').multiplyScalar((.46+.33*sin(PI*v))*(.55+.45*w)*(1-.42*v*v));
      point(x,y,z,pale,low-y, .5+(x-side*eye)/31,.5+(y-eyeY-.5)/31);
    },side<0);
    for (const upper of [false,true]) {
      grid(24,5,(u,v)=>{
        const {x,w,low,high}=lid(2*u-1);
        const y=(upper?high:low)+(upper?1:-1)*v*(upper?8:5)*w;
        const shadow=upper?[.02,.16,.74,.9,.72,.98]:[.5,.8,.9,.95,.99,1];
        point(x,y,depth(x,y)+(1.21+w*1.45)*(1-v*v)+.55*sin(v*PI)*w,
          skin.clone().multiplyScalar(shadow[Math.round(v*5)]),upper?(low-high)*(1-v):0);
      },upper?side<0:side>0);
    }
    // Arched brows with tapered tails.
    grid(24,4,(u,v)=>{
      const x=side*(13.5+43*u), h=(3.2+.6*sin(u*PI))*(1-smooth(u,.62,1))*(.55+.45*smooth(u,0,.13))*(.84+.23*noise(u*201));
      const y=eyeY+brow+arch*sin(PI*u)-u*2+(2*v-1)*h;
      point(x,y,depth(x,y)+.65+.8*sin(PI*v),blend(ink,skin,v===0||v===1?.24:.015));
    },side<0);
  }
  const opening=smile?4.4:.92;
  for (const layer of [-1,0,1]) {
    grid(36,6,(u,v)=>{
      const t=u*2-1, x=t*mouth, f=pow(max(.0001,1-t*t),1.1);
      const y0=mouthY+(smile?3:.15)*t*t-.3*cos(t*PI*2)*f;
      const thick=layer===1?8.6-2.3*gauss(t/.23):9.8;
      const y=y0+f*(layer===0?(v-.5)*opening:layer*(opening*.5+v*thick*lips));
      const z=depth(x,y)+.65+f*(layer===0?2.1:2.3*(1-v)+3.4*sin(PI*v));
      const lip=blend(skin,colour(layer===1?'#602f2c':'#cf6962'),layer===1?.45:.38);
      lip.multiplyScalar(.72+.43*sin(v*PI));
      point(x,y,z,layer===0?(smile&&abs(t)<.78&&v>.12?colour('#f7ede5'):ink):lip);
    },layer<0);
  }
  if (look.beard ? look.beard > 2 : [2,3,4,5,8,9,11,12,14,15].includes(id)) {
    for (const side of [-1,1]) grid(24,3,(u,v)=>{
      const x=side*(2+24*u),y=-28-8*u*u+v*(2.6+sin(PI*u));
      point(x,y,depth(x,y)+.56,blend(skin,ink,.45+.37*noise(pos.length)));
    },side<0);
  }
  if (id===3) {
    // Rounded adhesive strip under the right eye.
    grid(16,4,(u,v)=>{
      const x=-54+24*u, y=-8-6*u+(v-.5)*7*sqrt(min(1,16*u,16*(1-u)));
      point(x,y,depth(x,y)+.8,colour('#ebb47d').multiplyScalar(.94+noise(pos.length)*.07));
    });
  }
  // Textured scalp cap. The outline follows the temples and dips behind the ears.
  const lift=style==='Afro'?34:curly?21:style==='Short twists'?9:4;
  grid(lightweight?32:64,lightweight?9:16,(u,v)=>{
    const a=(u-.5)*PI*2,h=hairline(a), y=h+(129.97-h)*v;
    const k=1+lift*.008*(1-v*v)+(curly?.05*noise(pos.length)*smooth(v,0,.15):.009*noise(pos.length));
    const x=width(y)*sin(a), z=cos(a)>0?depth(x,y):(section(y,2)+section(y,3))/2+(section(y,2)-section(y,3))*.5*cos(a);
    point(x*k,y+lift*(2*v-v*v),z*k,blend(black,hair,noise(pos.length)),0,.02+u*.96,.012+v*.24);
  });
  if (curly && !lightweight) {
    for(let i=0;i<1000;i++){
      const a=i*2.39996+.5*noise(i+11), t=(i+.5)/1000;
      const y=hairline(a)+1.5+(127-hairline(a))*t;
      const x=width(y)*sin(a), z=cos(a)>0?depth(x,y):(section(y,2)+section(y,3))/2+(section(y,2)-section(y,3))*.5*cos(a);
      // the edge curls are the smallest, so the hairline reads as hair and not as a rim
      const k=1.012+lift*.008*(1-t*t), r=(2.6+noise(i)*2.6)*(.6+.4*smooth(t,0,.14));
      oval(x*k,y+lift*(2*t-t*t)+2*noise(i+14),z*k,r,r,r,blend(black,hair,.4+.9*noise(i+10)),4);
    }
  }
  if (style === 'Short twists') { // grown from this head, so they sit on it: short strands leaning out from the scalp
    const n=lightweight?80:520; // in play the head is small: few, larger strands
    for(let i=0;i<n;i++){
      const a=i*2.39996+.5*noise(i+3), t=(i+.5)/n;
      const y=hairline(a)+3+(126-hairline(a))*t;
      const x=width(y)*sin(a), z=cos(a)>0?depth(x,y):(section(y,2)+section(y,3))/2+(section(y,2)-section(y,3))*.5*cos(a);
      const k=1.035+lift*.008*(1-t*t), r=(lightweight?6.5:3)+noise(i)*1.6;
      oval(x*k,y+lift*(2*t-t*t)+2+2*noise(i+14),z*k,r,r*1.7,r,blend(black,hair,.3+.9*noise(i+10)),4);
    }
  }
  if (look.extra === 1 || look.extra === 5) { // a sweat band round the head, under the hairline at the front
    const band = colour('#f4f4f0');
    grid(48,3,(u,v)=>{
      const a=(u-.5)*PI*2, y=hairY-9+13*v-10*smooth(abs(a),1.2,3.1);
      const k=1.045+lift*.008;
      const x=width(y)*sin(a), z=cos(a)>0?depth(x,y):(section(y,2)+section(y,3))/2+(section(y,2)-section(y,3))*.5*cos(a);
      point(x*k,y,z*k+(cos(a)>0?1.2:0),band.clone().multiplyScalar(.86+.1*sin(PI*v)));
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx); g.computeVertexNormals();
  g.morphTargetsRelative=true;
  g.morphAttributes.position=moves.map(m=>new THREE.Float32BufferAttribute(m,3));
  return g;
}

export function eyeMap() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const c=canvas.getContext('2d');
  if (!c) return null;
  c.fillStyle='#fff';c.fillRect(0,0,256,256);
  // A small woven area for the close crop, separate from the iris.
  for (let i=0;i<4100;i++){
    c.fillStyle=i%2?'#777':'#bdbdbd';
    c.fillRect(10+noise(i)*242,191+noise(i+7)*63,1.5,1.5);
  }
  for (const [r,hex] of [[46,'#21181a'],[41,'#56331e'],[28,'#351c13'],[22,'#09080c']] as const){
    c.fillStyle=hex;c.beginPath();c.arc(128,128,r,0,2*PI);c.fill();
  }
  for(let i=0;i<110;i++){
    const a=i*2.4,r=32+noise(i)*9;
    c.strokeStyle=i%2?'#1b0d0a6e':'#ce8c5938';
    c.beginPath();c.moveTo(128+24*sin(a),128+24*cos(a));c.lineTo(128+r*sin(a),128+r*cos(a));c.stroke();
  }
  c.fillStyle='white';
  for(const [x,y,r] of [[115,111,5],[125,108,2],[148,143,1.5]]){
    c.beginPath(); c.arc(x,y,r,0,2*PI); c.fill();
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  return map;
}
