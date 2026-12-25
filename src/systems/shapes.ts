import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hdr, U } from '../world/materials';

/** Half additive, half opaque: effects stay readable against a bright sky. */
export const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const NORMAL = 'vec3 n=normalize((modelViewMatrix*vec4(normal/vec3(dot(modelMatrix[0].xyz,modelMatrix[0].xyz),dot(modelMatrix[1].xyz,modelMatrix[1].xyz),dot(modelMatrix[2].xyz,modelMatrix[2].xyz)),0.0)).xyz);';
/** Paint for a thing made of light. `vU` is where on it, `vF` how squarely it faces the eye, `uK` how far along it is. `bend` may move the point `q`. */
export const lightMat = (frag: string, side: THREE.Side = THREE.DoubleSide, bend = '', more: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new THREE.ShaderMaterial({
    ...BLEND,
    side,
    uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uTime: U.uTime, uDetail: U.uDetail },
    vertexShader: `varying vec2 vU; varying float vF; uniform float uK, uTime; void main(){ vU=uv; vec3 q=position; ${bend} vec4 mv=modelViewMatrix*vec4(q,1.0); ${NORMAL} vF=abs(dot(n,normalize(mv.xyz))); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: hdr(`varying vec2 vU; varying float vF; uniform vec3 uC; uniform float uK,uTime; uniform sampler2D uDetail; void main(){ ${frag} }`, 2.2),
    ...more,
  });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 6) => {
  const q = new THREE.Mesh(g, m);
  q.renderOrder = order;
  q.frustumCulled = false;
  return q;
};
/** Two leaves of light crossed along the way something flies, from `z1` before it to `z0` behind. */
const leaves = (w: number, z0: number, z1: number) =>
  mergeGeometries([0, Math.PI / 2].map((a) => new THREE.PlaneGeometry(w, z1 - z0).rotateX(Math.PI / 2).translate(0, 0, (z0 + z1) / 2).rotateZ(a)));

/** What is let fly, each kind of weapon in its own way. They fly towards +z. */
export const MISSILES = {
  /** A note: rings of sound, one behind the other, that widen as they go. */
  wave: () =>
    mesh(
      mergeGeometries([[0, 1], [-0.42, 0.72], [-0.84, 0.46]].map(([z, s], i) => {
        const g = new THREE.PlaneGeometry(2 * s, 2 * s).translate(0, 0, z);
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) + i * 2);
        return g;
      })),
      lightMat(`float i=floor(vU.x*0.5+0.001); vec2 p=vec2(vU.x-i*2.0,vU.y)*2.0-1.0; float d=length(p), a=atan(p.y,p.x); float w=0.03*sin(a*6.0+uTime*22.0-i*1.7)+0.012*sin(a*13.0-uTime*31.0);
        float r=abs(d-0.84-w); float line=smoothstep(0.045,0.0,r), soft=smoothstep(0.34,0.0,r)*smoothstep(1.0,0.86,d+0.02); float a2=(line+soft*0.42)*(1.0-i*0.24); if(a2<0.01) discard;
        gl_FragColor=vec4(mix(uC,vec3(1.0),line*0.75)*a2*1.35,a2*0.5);`),
    ),
  /** An arrow of starlight: a white needle in a long coloured tail. */
  arrow: () =>
    mesh(
      leaves(0.34, -2.6, 0.7),
      lightMat(`float y=vU.y, x=abs(vU.x-0.5)*2.0; float base=0.9-0.055*min(1.0,x*1.7); float head=smoothstep(base,base+0.008,y)*smoothstep(0.0,0.06,(1.0-y)*4.6-x); float shaft=smoothstep(0.13,0.02,x)*smoothstep(0.1,0.8,y); float n=texture2D(uDetail,vec2(vU.x*0.7,y*0.8+uTime*2.6)).r;
        float glow=pow(max(0.0001,1.0-x),2.4)*pow(max(0.0001,y),1.7)*(0.4+n)*smoothstep(1.0,0.93,y); float a=clamp(head+shaft+glow*0.8,0.0,1.0); if(a<0.01) discard;
        gl_FragColor=vec4(mix(uC,vec3(1.0),clamp(head+shaft*0.85,0.0,1.0))*a*1.6,a*0.5);`),
    ),
  /** A burning feather: a quill, barbs that lick like flames, and an eye of gold. */
  feather: () => {
    const g = mergeGeometries([0, Math.PI / 2].map((a) => new THREE.PlaneGeometry(0.62, 2, 1, 8).rotateX(Math.PI / 2).translate(0, 0, -0.5).rotateZ(a)));
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setXY(i, p.getX(i), p.getY(i) + 0.12 * (p.getZ(i) + 0.5) ** 2);
    return mesh(g, lightMat(`float y=vU.y, x=(vU.x-0.5)*2.0, ax=abs(x); float n=texture2D(uDetail,vec2(ax*0.6-y*1.1,y*1.4+uTime*1.8)).r; float wide=0.92*pow(max(0.0001,sin(3.1416*clamp(y*0.86+0.14,0.0,1.0))),0.75);
        float leaf=smoothstep(wide,wide-0.35,ax+(n-0.5)*0.5); float barb=0.65+0.35*sin((y*34.0+ax*13.0)); float quill=smoothstep(0.07,0.0,ax); float eye=smoothstep(0.2,0.05,length(vec2(x*0.8,(y-0.68)*2.0)));
        float a=clamp(leaf*barb*(0.55+0.6*n)+quill*smoothstep(0.0,0.2,y),0.0,1.0); if(a<0.01) discard; vec3 c=mix(uC*uC*vec3(1.0,0.75,0.7),uC,smoothstep(0.1,0.7,leaf*n*1.6)); c=mix(c,vec3(1.0,0.86,0.42),clamp(eye+quill*0.8,0.0,1.0)); gl_FragColor=vec4(c*a*1.45,a*0.72);`));
  },
  /** A blade that has been thrown and spins about itself. */
  swallow: () =>
    mesh(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      lightMat(`vec2 p=(vU-0.5)*2.0; float t=uTime*26.0, c=cos(t), s=sin(t); vec2 q=vec2(p.x*c-p.y*s,p.x*s+p.y*c); float d=length(p); float ang=atan(q.y,q.x); float g=fract(ang/3.14159+0.5);
        float arc=smoothstep(0.11*(1.0-g)+0.01,0.0,abs(d-0.8))*pow(1.0-g,1.4); float blade=smoothstep(0.055,0.015,abs(q.y+0.09*(q.x*q.x)))*smoothstep(0.86,0.8,abs(q.x)); float disc=smoothstep(0.9,0.5,d)*0.1; float a=clamp(arc+blade+disc,0.0,1.0); if(a<0.01) discard;
        gl_FragColor=vec4(mix(uC,vec3(1.0),blade*0.85+arc*0.4)*a*1.5,a*0.55);`),
    ),
};
export type Missile = keyof typeof MISSILES;

const bell = () => {
  const rim: THREE.Vector2[] = [];
  // Shoulders, waist, and a lip that turns out, as such bells are cast.
  for (const [r, y] of [[0.02, 2.44], [0.3, 2.42], [0.62, 2.32], [0.84, 2.1], [0.95, 1.75], [1, 1.3], [1.04, 0.8], [1.12, 0.36], [1.26, 0.06], [1.3, 0]]) rim.push(new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(new THREE.SplineCurve(rim).getPoints(30), 36);
};
const spikes = (stone: boolean) => {
  const all: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const [a, d] = [i * 2.4, i ? 0.34 + (i % 3) * 0.1 : 0], h = i ? 0.42 + ((i * 7) % 5) * 0.09 : 1;
    const g = new THREE.ConeGeometry(stone ? 0.26 + 0.08 * (i % 2) : 0.17 + 0.05 * (i % 2), h, stone ? 5 : 6, 1).translate(0, h / 2, 0);
    if (stone) {
      const p = g.attributes.position as THREE.BufferAttribute;
      // Broken off rather than sharpened.
      for (let k = 0; k < p.count; k++) if (p.getY(k) > h * 0.9) p.setXYZ(k, p.getX(k) + 0.08 * Math.sin(i * 5), h * 0.86, p.getZ(k) + 0.08 * Math.cos(i * 3));
    }
    all.push(g.rotateY(i * 1.7).rotateZ(i ? -0.42 * Math.cos(a) : 0).rotateX(i ? 0.42 * Math.sin(a) : 0).translate(Math.cos(a) * d, 0, Math.sin(a) * d).toNonIndexed());
  }
  const g = mergeGeometries(all);
  g.computeVertexNormals();
  return g;
};
const vines = () => {
  const all: THREE.BufferGeometry[] = [];
  class Coil extends THREE.Curve<THREE.Vector3> {
    constructor(private a: number, private h: number, private turn: number) {
      super();
    }
    getPoint(t: number, out = new THREE.Vector3()) {
      const a = this.a + t * this.turn, r = 1.05 * (1 - t) ** 1.6 + 0.4 + 0.05 * Math.sin(t * 17);
      return out.set(Math.cos(a) * r, this.h * t ** 1.2, Math.sin(a) * r);
    }
  }
  for (let i = 0; i < 6; i++) all.push(new THREE.TubeGeometry(new Coil(i * 1.05, 0.9 + (i % 3) * 0.42, (i % 2 ? -1 : 1) * (3.4 + (i % 3))), 44, 0.07 - 0.008 * (i % 3), 5));
  // Leaves along the way, each lying at a slant of its own.
  for (let i = 0; i < 6; i++) {
    const coil = new Coil(i * 1.05, 0.9 + (i % 3) * 0.42, (i % 2 ? -1 : 1) * (3.4 + (i % 3)));
    for (let k = 1; k < 9; k++) {
      const t = k / 9.4, at = coil.getPoint(t);
      const leaf = new THREE.PlaneGeometry(0.13, 0.3).translate(0, 0.15, 0).rotateX(0.7 + 0.5 * Math.sin(k * 2.3)).rotateY(k * 2.4 + i).translate(at.x, at.y, at.z);
      const uv = leaf.attributes.uv as THREE.BufferAttribute;
      for (let v = 0; v < uv.count; v++) uv.setXY(v, t, 0.3);
      all.push(leaf);
    }
  }
  return mergeGeometries(all);
};
const links = () => {
  const all: THREE.BufferGeometry[] = [];
  for (const [y, r, tilt] of [[0.45, 0.62, 0.22], [0.95, 0.56, -0.26], [1.4, 0.5, 0.16]]) {
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      all.push(new THREE.TorusGeometry(0.07, 0.02, 5, 10).scale(1.35, 0.72, 1).rotateX((i % 2) * Math.PI / 2).rotateY(Math.PI / 2 - a).translate(Math.cos(a) * r, y + Math.cos(a) * tilt, Math.sin(a) * r));
    }
  }
  return mergeGeometries(all);
};

const ICY = `float n=texture2D(uDetail,vU*vec2(3.0,1.4)).r; float f=1.0-vF; float a=clamp(0.42+0.7*f+n*0.25,0.0,1.0)*smoothstep(0.0,0.12,uK); if(a<0.01) discard; gl_FragColor=vec4(mix(uC*(0.5+0.5*n),vec3(1.0),clamp(pow(f,2.0)*0.9+smoothstep(0.62,0.9,n)*0.5,0.0,1.0))*a*1.1,a*0.86);`;

/** Things that stand in the world for a while. */
export const SHAPES = {
  /** A whirl of flame, one metre tall and one wide at the top. Two sheets turning against each other. */
  twister: () => {
    const wind = (k: number) => {
      const g = new THREE.CylinderGeometry(1, 0.16, 1, 30, 16, true).translate(0, 0.5, 0).scale(k, 1, k);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      if (k < 1) for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 2);
      return g;
    };
    return mesh(mergeGeometries([wind(1), wind(0.58)]), lightMat(`float in_=step(1.5,vU.x), u=vU.x-in_*2.0, y=vU.y; float s=in_*2.0-1.0; float n=texture2D(uDetail,vec2(u*2.0+y*1.6*s+uTime*1.5*s,y*0.8-uTime*0.7)).r, n2=texture2D(uDetail,vec2(u*4.0+y*3.0*s+uTime*2.6*s,y*1.7-uTime*1.4)).r;
        float band=smoothstep(0.34,0.72,n*0.7+n2*0.45); float a=band*(0.4+0.6*vF)*smoothstep(0.0,0.05,y)*smoothstep(1.0,0.6,y)*uK; if(a<0.01) discard; vec3 c=mix(uC*uC*vec3(0.95,0.7,0.7),uC,smoothstep(0.35,0.7,n)); c=mix(c,vec3(1.0,0.84,0.4),smoothstep(0.62,0.9,n2*0.6+n*0.5)*(0.5+0.5*in_)*(1.0-y*0.5)); gl_FragColor=vec4(c*a*1.35,a*0.62);`,
      THREE.DoubleSide, 'float w=q.y*q.y; q.x+=0.22*w*sin(uTime*3.1+q.y*3.0); q.z+=0.22*w*cos(uTime*2.6+q.y*2.4);'), 5);
  },
  /** The moon itself, a metre across the radius, and the shine around it. */
  moon: () => {
    const m = mesh(new THREE.SphereGeometry(1, 40, 26), lightMat(`float n=texture2D(uDetail,vU*vec2(2.0,1.0)).r*0.6+texture2D(uDetail,vU*vec2(5.0,2.6)+0.3).r*0.4; float sea=smoothstep(0.42,0.6,n); float rim=pow(1.0-vF,2.2); vec3 c=mix(uC*0.62,vec3(1.0),0.35+0.5*sea); gl_FragColor=vec4((c*(0.5+0.62*vF)+uC*rim*0.9)*uK*1.05,uK);`, THREE.FrontSide, '', { depthWrite: true }));
    m.add(mesh(new THREE.SphereGeometry(1.7, 28, 18), lightMat('float a=pow(max(0.0001,vF),3.2)*0.62*uK; if(a<0.004) discard; gl_FragColor=vec4(uC*a,a*0.2);', THREE.BackSide), 5));
    return m;
  },
  /** The same with its light gone: a black disc and a ring of fire. */
  dark: () => {
    const m = mesh(new THREE.SphereGeometry(1, 40, 26), lightMat('float rim=pow(1.0-vF,5.0); gl_FragColor=vec4(mix(vec3(0.012,0.008,0.02),uC*1.5,rim)*uK,uK);', THREE.FrontSide, '', { depthWrite: true }));
    m.add(mesh(new THREE.SphereGeometry(1.75, 40, 26), lightMat(`float n=texture2D(uDetail,vec2(vU.x*3.0,vU.y*2.0-uTime*0.2)).r; float a=pow(max(0.0001,vF),2.3)*(0.5+0.9*n)*uK; if(a<0.004) discard; gl_FragColor=vec4(mix(uC,vec3(1.0,0.95,0.8),pow(max(0.0001,vF),5.0)*0.6)*a*1.5,a*0.25);`, THREE.BackSide), 5));
    return m;
  },
  /** A bell of gold to stand in, with bands and rows of knobs. `uK` is how strong it is. */
  bell: () => mesh(bell(), lightMat(`float y=vU.y; float f=pow(1.0-vF,1.8); float band=smoothstep(0.012,0.0,abs(y-0.3))+smoothstep(0.012,0.0,abs(y-0.62))+smoothstep(0.02,0.0,abs(y-0.94)); vec2 g=vec2(fract(vU.x*24.0)-0.5,fract((y-0.32)*13.0)-0.5); float knob=smoothstep(0.3,0.12,length(g))*step(0.33,y)*step(y,0.6);
        float run=smoothstep(0.08,0.0,abs(fract(y-uTime*0.35)-0.5))*0.35; float a=(0.07+f*0.75+band*0.5+knob*0.34+run)*uK; if(a<0.006) discard; gl_FragColor=vec4(mix(uC,vec3(1.0),clamp(f*0.35+band*0.4,0.0,1.0))*a*1.2,a*0.36);`), 5),
  ice: () => mesh(spikes(false), lightMat(ICY, THREE.FrontSide, '', { depthWrite: true })),
  /** Vines that grow round somebody: `uK` is how far they have come. */
  vines: () => mesh(vines(), lightMat(`if(vU.x>uK*1.02) discard; float n=texture2D(uDetail,vec2(vU.x*4.0,vU.y)).r; float tip=smoothstep(uK-0.07,uK,vU.x); gl_FragColor=vec4(mix(uC*(0.34+0.6*vF*n+0.3*vF),vec3(0.85,1.0,0.7),tip*0.8+pow(1.0-vF,3.0)*0.4),0.96);`, THREE.DoubleSide, '', { depthWrite: true })),
  /** Rings of ice links round somebody. */
  links: () => mesh(links(), lightMat(ICY, THREE.FrontSide, '', { depthWrite: true })),
  /** A long flag of light on the shaft of a planted spear. */
  flag: () => mesh(new THREE.PlaneGeometry(1.5, 0.95, 18, 6).translate(0.78, 0, 0), lightMat(`float n=texture2D(uDetail,vec2(vU.x*0.8-uTime*0.35,vU.y*0.6)).r; vec2 e=abs(vU-0.5)*2.0; float torn=smoothstep(1.0,0.78,vU.x+(n-0.5)*0.5+pow(e.y,3.0)*0.1); float rim=smoothstep(0.86,0.92,max(e.y,1.0-vU.x*8.0)); float d=length((vU-vec2(0.42,0.5))*vec2(1.58,1.0)); float seal=smoothstep(0.03,0.0,abs(d-0.3))+smoothstep(0.02,0.0,abs(d-0.2)); float a=torn*(0.42+0.3*n+rim*0.5+seal*0.6)*uK; if(a<0.01) discard; gl_FragColor=vec4(mix(uC,vec3(1.0),clamp(rim*0.6+seal,0.0,1.0)*0.8)*a*1.25,a*0.72);`,
    THREE.DoubleSide, 'float w=smoothstep(0.0,1.5,q.x); q.z+=0.2*w*sin(q.x*4.2-uTime*7.0); q.y+=0.05*w*sin(q.x*3.0-uTime*5.0);')),
};
export type Shape = keyof typeof SHAPES;
/** Rock that comes up out of the ground. It takes the light like the ground it came from. */
export const stoneSpikes = () => spikes(true);
