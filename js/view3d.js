// Esperia — vista 3D isometrica (Three.js)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const V = window.View = { ready:false };
const cv = document.getElementById('cv');
const renderer = new THREE.WebGLRenderer({ canvas:cv, antialias:true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
renderer.shadowMap.enabled = true; renderer.localClippingEnabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc49a74, 90, 170);
const cam = new THREE.OrthographicCamera(-1,1,1,-1,1,400);
// riflessi: cielo marziano sintetico come mappa d'ambiente
{ const sc=new THREE.Scene(), pm=new THREE.PMREMGenerator(renderer);
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(10,48,24), new THREE.ShaderMaterial({side:THREE.BackSide,
  vertexShader:'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader:'varying vec3 p; void main(){ float y=p.y; vec3 sky=mix(vec3(.95,.68,.48),vec3(.5,.38,.36),clamp(y*1.4,0.,1.)); vec3 c=y>0.?sky:mix(sky*.55,vec3(.32,.16,.09),clamp(-y*5.,0.,1.)); c+=vec3(1.,.88,.7)*pow(max(dot(p,normalize(vec3(-.5,.55,.35))),0.),48.)*6.; gl_FragColor=vec4(c,1.); }'})));
  scene.environment = pm.fromScene(sc,.02).texture; }
const HQ = !(matchMedia('(pointer:coarse)').matches || innerWidth < 820);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType, samples:HQ?4:0}));
composer.addPass(new RenderPass(scene, cam));
let gtao = null;
if(HQ){ gtao = new GTAOPass(scene, cam, 1, 1); gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = .9;
 gtao.updateGtaoMaterial({radius:.6, distanceExponent:1.5, thickness:1, scale:1, samples:12}); gtao.updatePdMaterial({lumaPhi:10, depthPhi:2, normalPhi:3, radius:6, rings:2, samples:12}); composer.addPass(gtao); }
const bloom = new UnrealBloomPass(new THREE.Vector2(1,1), .55, .5, .95); composer.addPass(bloom);
composer.addPass(new OutputPass());
const OFF = new THREE.Vector3(1, .816, 1).multiplyScalar(60);
const target = new THREE.Vector3(SHIP.mid.x, 0, SHIP.mid.y);
let viewH = 15;

// ---------- Rumore ----------
let sd = 99; const rnd = () => (sd = (sd*16807) % 2147483647) / 2147483647;
const PERM = new Uint8Array(512); { const p=[...Array(256).keys()]; for(let i=255;i>0;i--){ const j=Math.floor(rnd()*(i+1)); [p[i],p[j]]=[p[j],p[i]]; } for(let i=0;i<512;i++) PERM[i]=p[i&255]; }
const hsh = (x,y,per) => PERM[(PERM[((x%per)+per)%per] + (((y%per)+per)%per)) & 511] / 255;
function vnoise(x,y,per=256){ const ix=Math.floor(x), iy=Math.floor(y), fx=x-ix, fy=y-iy, u=fx*fx*(3-2*fx), v=fy*fy*(3-2*fy);
 const a=hsh(ix,iy,per), b=hsh(ix+1,iy,per), c=hsh(ix,iy+1,per), d=hsh(ix+1,iy+1,per);
 return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v; }
function fbm(x,y,o=4,per=256){ let s=0,a=.5,f=1,n=0; for(let i=0;i<o;i++){ s+=a*vnoise(x*f,y*f,per*f); n+=a; a*=.5; f*=2; } return s/n; }
const smooth = (a,b,x) => { const t=Math.min(1,Math.max(0,(x-a)/(b-a))); return t*t*(3-2*t); };

// ---------- Terreno ----------
const CRATERS = []; for(let i=0;i<14;i++){ const x=-25+rnd()*95, z=-25+rnd()*95; if(Math.hypot(x-22,z-19)<16) continue; CRATERS.push({x,z,r:2+rnd()*6,dp:.4+rnd()*1}); }
function hAt(x,z){
 let h = (fbm(x*.05+50,z*.05+50,4)-.5)*3 + (fbm(x*.3,z*.3,2)-.5)*.25;
 for(const c of CRATERS){ const d=Math.hypot(x-c.x,z-c.z)/c.r; if(d<2.2) h += d<1 ? c.dp*(d*d-1)+c.dp*.4*d**6 : c.dp*.4*Math.exp(-(d-1)*5); }
 const db = Math.hypot((x-22)*.9, z-18.5);
 return h * smooth(9, 17, db) - .02 + furrow(x,z);
}
function furrow(x,z){ // solco scavato dalla capsula, con argini di regolite ai lati e un cumulo in fondo
 const ax=SHIP.F.x-SHIP.A[0]*24, az=SHIP.F.y-SHIP.A[1]*24, bx=SHIP.F.x+SHIP.A[0], bz=SHIP.F.y+SHIP.A[1], dx=bx-ax, dz=bz-az, L2=dx*dx+dz*dz, t=((x-ax)*dx+(z-az)*dz)/L2;
 if(t<0||t>1.12) return 0; const d=Math.hypot(x-(ax+dx*Math.min(t,1)), z-(az+dz*Math.min(t,1)));
 const w = smooth(0,.35,t)*(t>1 ? Math.max(0,1-(t-1)/.12) : 1);
 return w*(-.28*Math.exp(-d*d/.7) + .16*Math.exp(-(d-1.25)*(d-1.25)/.18)) + (t>.97 ? .3*Math.exp(-((t-1.03)/.04)*((t-1.03)/.04))*Math.exp(-d*d/1.6) : 0);
}
V.hAt = hAt;
function trailDark(x,z){ // scia dello schianto da NE verso il relitto
 const ax=SHIP.F.x-SHIP.A[0]*26, az=SHIP.F.y-SHIP.A[1]*26, bx=SHIP.F.x, bz=SHIP.F.y, dx=bx-ax, dz=bz-az, t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
 const d=Math.hypot(x-(ax+dx*t), z-(az+dz*t)); return Math.exp(-d*d/(1+t*2.5)) * (.35+.65*t);
}
function groundTex(){
 const S=512, cc=document.createElement('canvas'); cc.width=cc.height=S; const c=cc.getContext('2d'), img=c.createImageData(S,S), hgt=new Float32Array(S*S);
 for(let y=0;y<S;y++) for(let x=0;x<S;x++){
  const n=fbm(x/64,y/64,5,8), m=fbm(x/16+9,y/16+3,3,32), g=hsh(x*7,y*13,4096);
  let h = n*.6 + m*.3 + g*.12; const peb = m>.68 ? (m-.68)*3 : 0; h += peb;
  hgt[y*S+x]=h; const k = .78 + n*.35 - peb*.6 + (g-.5)*.12, i=(y*S+x)*4;
  img.data[i]=Math.min(255,176*k); img.data[i+1]=Math.min(255,92*k); img.data[i+2]=Math.min(255,56*k); img.data[i+3]=255;
 }
 c.putImageData(img,0,0);
 const nc=document.createElement('canvas'); nc.width=nc.height=S; const nx=nc.getContext('2d'), ni=nx.createImageData(S,S);
 const H=(x,y)=>hgt[((y+S)%S)*S+((x+S)%S)];
 for(let y=0;y<S;y++) for(let x=0;x<S;x++){ const sx=(H(x+1,y)-H(x-1,y))*6, sy=(H(x,y+1)-H(x,y-1))*6, l=Math.hypot(sx,sy,1), i=(y*S+x)*4;
  ni.data[i]=(-sx/l*.5+.5)*255; ni.data[i+1]=(-sy/l*.5+.5)*255; ni.data[i+2]=(1/l*.5+.5)*255; ni.data[i+3]=255; }
 nx.putImageData(ni,0,0);
 const t1=new THREE.CanvasTexture(cc), t2=new THREE.CanvasTexture(nc);
 for(const t of [t1,t2]){ t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(140/5,140/5); t.anisotropy=8; }
 t1.colorSpace = THREE.SRGBColorSpace; return [t1,t2];
}
{
 const g = new THREE.PlaneGeometry(140,140,240,240); g.rotateX(-Math.PI/2); g.translate(22,0,22);
 const p=g.attributes.position, col=new Float32Array(p.count*3);
 for(let i=0;i<p.count;i++){ const x=p.getX(i), z=p.getZ(i); p.setY(i,hAt(x,z));
  let k = .82 + fbm(x*.04,z*.04,3)*.4; k *= 1 - .6*trailDark(x,z);
  for(const c of CRATERS){ const d=Math.hypot(x-c.x,z-c.z)/c.r; if(d<1) k *= .85+.15*d; else if(d<1.3) k *= 1.12; }
  col[i*3]=k; col[i*3+1]=k*.97; col[i*3+2]=k*.95; }
 g.setAttribute('color', new THREE.BufferAttribute(col,3)); g.computeVertexNormals();
 const [map,nm] = groundTex();
 const gmat = new THREE.MeshStandardMaterial({ map, normalMap:nm, normalScale:new THREE.Vector2(1.4,1.4), vertexColors:true, roughness:.96, metalness:0 });
 const ground = new THREE.Mesh(g, gmat);
 // texture fotografiche Poly Haven (CC0): sostituiscono quelle generate quando sono caricate
 const TL = new THREE.TextureLoader(), rep = t => { t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(140/6,140/6); t.anisotropy=8; return t; };
 Promise.all(['diff','nor','rough'].map(n => TL.loadAsync('tex/ground_'+n+'.jpg').then(rep))).then(([d,n,r]) => {
  d.colorSpace = THREE.SRGBColorSpace; gmat.map=d; gmat.normalMap=n; gmat.roughnessMap=r; gmat.roughness=1; gmat.normalScale.set(1.6,1.6);
  gmat.color.set(0xfff2e6); gmat.needsUpdate=true; }).catch(e => console.warn('texture Poly Haven non caricate', e));
 ground.receiveShadow = true; scene.add(ground);
 // rocce
 const rg = new THREE.IcosahedronGeometry(1,1), rp=rg.attributes.position;
 for(let i=0;i<rp.count;i++){ const v=new THREE.Vector3().fromBufferAttribute(rp,i); v.multiplyScalar(.75+hsh(i*3,i*7,9999)*.5); v.y*=.6; rp.setXYZ(i,v.x,v.y,v.z); }
 rg.computeVertexNormals();
 const rocks = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({color:0x7a4430, roughness:.92, flatShading:true}), 650); V.rockGeoTmp = rg;
 const m=new THREE.Matrix4(), q=new THREE.Quaternion(), e=new THREE.Euler(); let n=0;
 for(let i=0;i<2000 && n<650;i++){ const x=-20+rnd()*85, z=-20+rnd()*85;
  if(Math.hypot(x-22,z-18.5)<10 && rnd()<.9) continue;
  const s=.04+rnd()*rnd()*.14;
  e.set(rnd()*3,rnd()*6,rnd()*3); q.setFromEuler(e);
  m.compose(new THREE.Vector3(x,hAt(x,z)+s*.15,z), q, new THREE.Vector3(s,s*(.6+rnd()*.5),s*(.8+rnd()*.4)));
  rocks.setMatrixAt(n++, m); }
 rocks.count=n; rocks.castShadow=rocks.receiveShadow=true; scene.add(rocks);
}

// ---------- Luci ----------
const sun = new THREE.DirectionalLight(0xffe2c4, 3);
sun.castShadow = true; sun.shadow.mapSize.set(HQ?4096:2048, HQ?4096:2048);
Object.assign(sun.shadow.camera, {left:-20,right:20,top:20,bottom:-20,near:1,far:150}); sun.shadow.bias=-.0004; sun.shadow.normalBias=.02;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xd9b291, 0x5a3020, .9); scene.add(hemi);
const doorLight = new THREE.PointLight(0xffd0a0, 0, 7, 1.6); scene.add(doorLight);
const ghLight = new THREE.PointLight(0xff55cc, 0, 5, 1.6); scene.add(ghLight);

// ---------- Materiali e forme ----------
const std = (color, r=.6, m=0, extra={}) => new THREE.MeshStandardMaterial({color, roughness:r, metalness:m, ...extra});
const MAT = {
 white: std(0xe2e4e6,.45,.15), grey: std(0x8f959c,.5,.6), dark: std(0x33363b,.55,.5), steel: std(0xb5bcc4,.3,.9),
 gold: std(0xd9a93e,.32,1), orange: std(0xd2702a,.55,.1), char: std(0x2b2523,.95,.2), charMetal: std(0x4a4440,.7,.6),
 blue: std(0x3d6fa8,.4,.3), green: std(0x3f8a3c,.8,0), sandbag: std(0x9a5a3a,1,0), board: std(0x1f4d2c,.5,.2),
 glass: new THREE.MeshPhysicalMaterial({color:0xdfeff5, roughness:.06, metalness:0, transparent:true, opacity:.2, depthWrite:false, side:THREE.DoubleSide}),
 algae: new THREE.MeshPhysicalMaterial({color:0x58b84a, roughness:.15, transparent:true, opacity:.75, emissive:0x1d4a12, emissiveIntensity:.4}),
};
MAT.panel = (() => { const c=document.createElement('canvas'); c.width=c.height=128; const x=c.getContext('2d');
 x.fillStyle='#0e1d38'; x.fillRect(0,0,128,128); x.strokeStyle='#8ea0bf'; x.lineWidth=1.2;
 for(let i=0;i<=8;i++){ x.beginPath(); x.moveTo(i*16,0); x.lineTo(i*16,128); x.stroke(); x.beginPath(); x.moveTo(0,i*16); x.lineTo(128,i*16); x.stroke(); }
 const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return std(0xffffff,.28,.15,{map:t, envMapIntensity:.7}); })();
const glow = c => { const m=new THREE.MeshBasicMaterial({color:c, toneMapped:false}); m.color.multiplyScalar(4); return m; };
function mesh(geo, mat, x=0,y=0,z=0, parent){ const o=new THREE.Mesh(geo,mat); o.position.set(x,y,z); o.castShadow=o.receiveShadow=true; if(parent) parent.add(o); return o; }
const box = (w,h,d,mat,x,y,z,p) => mesh(new THREE.BoxGeometry(w,h,d),mat,x,y+h/2,z,p);
const cyl = (r,h,mat,x,y,z,p,seg=20) => mesh(new THREE.CylinderGeometry(r,r,h,seg),mat,x,y+h/2,z,p);
function led(color, x,y,z, p){ const o=new THREE.Mesh(new THREE.SphereGeometry(.035,8,6), glow(color)); o.position.set(x,y,z); p.add(o); return o; }

const softTex = (() => { const c=document.createElement('canvas'); c.width=c.height=64; const x=c.getContext('2d'); const g=x.createRadialGradient(32,32,0,32,32,32);
 g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle=g; x.fillRect(0,0,64,64); return new THREE.CanvasTexture(c); })();

// ---------- Modelli NASA ----------
const models = {};
async function loadModels(){
 const draco = new DRACOLoader(); draco.setDecoderPath('vendor/addons/libs/draco/gltf/');
 const L = new GLTFLoader(); L.setDRACOLoader(draco);
 const get = u => fetch(u.replace('.glb','.b64.txt')).then(r=>{ if(!r.ok) throw r.status; return r.text(); }).then(x=>{ const s=atob(x.trim()), b=new Uint8Array(s.length); for(let i=0;i<s.length;i++) b[i]=s.charCodeAt(i); return L.parseAsync(b.buffer,''); }).then(g=>{ g.scene.animations=g.animations; return g.scene; }).catch(e=>{ console.warn('modello non caricato', u, e); return null; });
 const viking=null; const [r1,r3,r5] = await Promise.all(['models/rock01.glb','models/rock03.glb','models/rock05.glb'].map(get)); const h1=null, h2=null; models.rocks=[r1,r3,r5].filter(Boolean);
 if(h1 && h2){ const g=new THREE.Group(); g.add(h1,h2); models.hab=g; }
 models.viking = viking;
 models.shuttle = await get('models/shuttle.glb'); models.astro = await get('models/astro_tripo.glb');
 const DK={panel:'power_box_01',crate:'metal_tool_chest',seeds:'medical_box',tank:'propane_tank',water:'industrial_pastic_container',batt:'utility_box_02'};
 const dm = await Promise.all(Object.values(DK).map(n=>get('models/deb_'+n+'.glb')));
 const BK={cond:'exterior_aircon_unit',battery:'utility_box_01',cdra:'vintage_spacecraft_instrument',recy:'Barrel_02',elec:'portable_welding_cart',moxie:'old_military_compressor',drill:'old_drill_press',planter:'planter_box_01',crop:'nettle_plant'};
 const CK={bed:'vintage_day_bed',pillow:'throw_pillows_01',drawers:'drawer_cabinet',shelf:'steel_frame_shelves_01',cockpit:'apollo_cm_interior',micro:'vintage_microwave',tank:'small_lpg_tank'};
 const [bm, cm] = await Promise.all([Promise.all(Object.values(BK).map(n=>get('models/bld_'+n+'.glb'))), Promise.all(Object.values(CK).map(n=>get('models/cab_'+n+'.glb')))]);
 models.cab={}; Object.keys(CK).forEach((k,i)=>{ const m=cm[i]; if(!m) return; m.traverse(o=>{ if(o.isMesh){ o.castShadow=false; o.receiveShadow=true; } }); models.cab[k]=m; });
 models.bld={}; Object.keys(BK).forEach((k,i)=>{ const m=bm[i]; if(!m) return; m.traverse(o=>{ if(o.isMesh){ o.castShadow=o.receiveShadow=true; if(k!=='crop') o.material=dusty(o.material.clone(), .25); } }); models.bld[k]=m; });
 models.deb={}; Object.keys(DK).forEach((k,i)=>{ const m=dm[i]; if(!m) return; m.traverse(o=>{ if(o.isMesh){ o.castShadow=o.receiveShadow=true; o.material=dusty(o.material.clone(), .45); } }); models.deb[k]=m; });
}
function fit(obj, sx, sy, sz){ // scala e centra l'oggetto: base a y=0, centro in x/z
 obj.updateMatrixWorld(true); const b=new THREE.Box3().setFromObject(obj), s=new THREE.Vector3(); b.getSize(s);
 const k = Math.min(sx? sx/s.x : 1e9, sy? sy/s.y : 1e9, sz? sz/s.z : 1e9);
 const w = new THREE.Group(); w.add(obj); obj.scale.multiplyScalar(k); obj.updateMatrixWorld(true);
 const b2=new THREE.Box3().setFromObject(obj), c=new THREE.Vector3(); b2.getCenter(c);
 obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= b2.min.y;
 obj.traverse(o=>{ if(o.isMesh){ o.castShadow=o.receiveShadow=true; } });
 return w;
}

// ---------- Indicatori dei macchinari ----------
const waterMat = new THREE.MeshPhysicalMaterial({color:0x4aa8ff, roughness:.1, transparent:true, opacity:.85, emissive:0x0a3a80, emissiveIntensity:.6});
function tankGauge(g,x,z){ const t=new THREE.Group(); t.position.set(x,0,z+.34); g.add(t);   // vaschetta trasparente che si riempie
 const glass=mesh(new THREE.CylinderGeometry(.09,.09,.36,16),MAT.glass,0,.18+.05,0,t); glass.castShadow=false;
 const liq=mesh(new THREE.CylinderGeometry(.08,.08,1,16),waterMat,0,.05,0,t); liq.castShadow=false; liq.geometry.translate(0,.5,0); liq.scale.y=.001; t.userData.liq=liq; return t; }
function bubbles(g,x,y,z,col=0xcfefff){ const pts=[]; for(let i=0;i<6;i++){ const b=mesh(new THREE.SphereGeometry(.025,6,4), glow(col),x,y,z,g); b.castShadow=false; b.userData.o=Math.random(); b.userData.x=x+(Math.random()-.5)*.2; b.userData.z=z+(Math.random()-.5)*.2; b.userData.y=y; pts.push(b); } return pts; }
const iconTex = {};
function iconOf(ch, col){ const k=ch+col; if(iconTex[k]) return iconTex[k]; const c=document.createElement('canvas'); c.width=c.height=128; const x=c.getContext('2d');
 x.fillStyle='rgba(12,14,18,.82)'; x.strokeStyle=col; x.lineWidth=7; x.beginPath(); x.arc(64,58,46,0,6.283); x.fill(); x.stroke();
 x.beginPath(); x.moveTo(50,100); x.lineTo(78,100); x.lineTo(64,122); x.closePath(); x.fillStyle=col; x.fill();
 x.font='54px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign='center'; x.textBaseline='middle'; x.fillStyle='#fff'; x.fillText(ch,64,62);
 const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return iconTex[k]=t; }
const bubbleSpr = new Map();   // id edificio -> sprite "pronto da raccogliere"
function setBubble(b, g, on, ch, col){ let sp=bubbleSpr.get(b.id);
 if(!on){ if(sp) sp.visible=false; return; }
 if(!sp || sp.userData.ch!==ch){ if(sp) scene.remove(sp); sp=new THREE.Sprite(new THREE.SpriteMaterial({map:iconOf(ch,col), depthTest:false, transparent:true})); sp.renderOrder=20; sp.userData.ch=ch; scene.add(sp); bubbleSpr.set(b.id,sp); }
 const D=DEF[b.t], hgt=(D.w||1)>1?1.75:1.35, t=performance.now()/1000;
 sp.position.set(g.position.x, g.position.y+hgt+Math.sin(t*3+b.id)*.06, g.position.z); sp.scale.setScalar(.62*(1+.06*Math.sin(t*6))); sp.visible=true; }
V.pickBubble = (sx,sy) => { let best=null, bd=40; const v=new THREE.Vector3();
 for(const [id,sp] of bubbleSpr){ if(!sp.visible) continue; v.copy(sp.position).project(cam); const px=(v.x+1)/2*innerWidth, py=(1-v.y)/2*innerHeight, d=Math.hypot(px-sx,py-sy); if(d<bd){ bd=d; best=id; } } return best; };
// testo che sale e svanisce: "+2 L", "+6 razioni"
const floats=[];
V.floatText = (x,y,txt,col='#7fd0ff') => { const c=document.createElement('canvas'); let k=c.getContext('2d'); k.font='bold 40px system-ui,sans-serif'; const W=Math.ceil(k.measureText(txt).width+24); c.width=W; c.height=64; k=c.getContext('2d');
 k.font='bold 40px system-ui,sans-serif'; k.textAlign='center'; k.textBaseline='middle'; k.lineWidth=7; k.strokeStyle='rgba(0,0,0,.75)'; k.strokeText(txt,W/2,32); k.fillStyle=col; k.fillText(txt,W/2,32);
 const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:t, depthTest:false, transparent:true})); sp.renderOrder=21; sp.scale.set(.4*W/64,.4,1);
 sp.position.set(x, hAt(x,y)+1.4, y); scene.add(sp); floats.push({sp,age:0,y0:sp.position.y}); };
function updFloats(dt){ for(let i=floats.length-1;i>=0;i--){ const f=floats[i]; f.age+=dt; const a=f.age/1.8; f.sp.position.y=f.y0+a*1.1; f.sp.material.opacity=a<.7?1:Math.max(0,1-(a-.7)/.3);
 if(a>=1){ scene.remove(f.sp); f.sp.material.map.dispose(); f.sp.material.dispose(); floats.splice(i,1); } } }
// segnalatore dell'obiettivo: anello pulsante e freccia che rimbalza
const beacon = new THREE.Group(); beacon.visible=false; scene.add(beacon);
{ const ring=new THREE.Mesh(new THREE.RingGeometry(.55,.68,40).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:0xffb060, transparent:true, opacity:.9, depthWrite:false, toneMapped:false}));
  ring.position.y=.06; ring.renderOrder=5; beacon.add(ring); beacon.userData.ring=ring;
  const arr=new THREE.Mesh(new THREE.ConeGeometry(.16,.34,4).rotateX(Math.PI), glow(0xffa040)); arr.position.y=2; beacon.add(arr); beacon.userData.arr=arr; }
let beaconAt=null; V.setBeacon = p => { beaconAt=p; beacon.visible=!!p; };
function updBeacon(t){ if(!beaconAt) return; const r=beaconAt.r||1; beacon.position.set(beaconAt.x, hAt(beaconAt.x,beaconAt.y), beaconAt.y);
 const k=(t*1.4)%1; beacon.userData.ring.scale.setScalar(r*(.7+k*.7)); beacon.userData.ring.material.opacity=.9*(1-k);
 beacon.userData.arr.position.y=(beaconAt.h||1.6)+Math.abs(Math.sin(t*3))*.35; beacon.userData.arr.rotation.y=t*2; }

// ---------- Costruttori di oggetti ----------
// modello 3D (Poly Haven, CC0) dentro un ingombro w×h×d, centrato in (x,z)
function M(g,k,w,h,d,x=0,z=0,ry=0){ const m=models.bld?.[k]; if(!m) return null; const c=m.clone(true); c.rotation.y=ry; const o=fit(c,w,h,d); o.position.set(x,0,z); g.add(o); return o; }
const B = {
 solar(g){ cyl(.035,.42,MAT.steel,0,0,0,g); box(.5,.04,.06,MAT.steel,0,.4,0,g);
  const tr=new THREE.Group(); tr.position.y=.52; g.add(tr); const p=mesh(new THREE.BoxGeometry(.8,.03,.7),MAT.panel,0,0,0,tr); p.rotation.z=.5; const f=mesh(new THREE.BoxGeometry(.84,.02,.74),MAT.steel,0,-.015,0,tr); f.rotation.z=.5; g.userData.track=tr; },
 battery(g){ if(M(g,'battery',.38,.72,.5,-.2) && M(g,'battery',.38,.72,.5,.2)){ g.userData.led=led(0x55ff88,.0,.55,.2,g); return; }
  box(.72,.42,.56,MAT.dark,0,0,0,g); box(.74,.05,.58,MAT.grey,0,.42,0,g); g.userData.led=led(0x55ff88,.3,.3,.29,g); },
 cond(g){ if(M(g,'cond',.95,.9,.6,0,-.05)){ g.userData.tank=tankGauge(g,.36,-.05); g.userData.shake=g.children[0]; return; }
  box(.5,.55,.6,MAT.white,-.1,0,0,g); for(let i=0;i<6;i++) box(.02,.45,.55,MAT.steel,.2+i*.045,.04,0,g); cyl(.035,.5,MAT.blue,-.25,.3,.3,g).rotation.z=1.2;
  const fan=new THREE.Group(); fan.position.set(-.1,.58,0); g.add(fan); for(let i=0;i<3;i++){ const b=box(.34,.012,.07,MAT.dark,0,0,0,fan); b.rotation.y=i*Math.PI/3; } cyl(.2,.02,MAT.steel,-.1,.56,0,g);
  g.userData.spin=fan; g.userData.tank=tankGauge(g,-.1,.3); },
 recy(g){ if(M(g,'recy',.4,.7,.4,-.2,-.1) && M(g,'recy',.4,.7,.4,.22,-.05,1.3)){ cyl(.03,.5,MAT.steel,0,.55,-.08,g).rotation.z=Math.PI/2; g.userData.tank=tankGauge(g,0,-.1); return; }
  cyl(.28,.62,MAT.white,-.15,0,0,g); box(.36,.38,.5,MAT.grey,.22,0,0,g); cyl(.04,.3,MAT.steel,-.15,.62,0,g);
  const w=new THREE.Group(); w.position.set(.22,.4,.26); g.add(w); for(let i=0;i<4;i++){ const b=box(.22,.02,.02,MAT.orange,0,0,0,w); b.rotation.z=i*Math.PI/4; b.position.y=0; } w.rotation.x=Math.PI/2;
  g.userData.spinZ=w; g.userData.tank=tankGauge(g,.22,.0); },
 elec(g){ if(M(g,'elec',.8,1.1,.7)){ g.userData.bub=bubbles(g,0,.9,0); g.userData.tank=tankGauge(g,.3,-.1); return; }
  box(.42,.48,.6,MAT.white,-.2,0,0,g); cyl(.13,.75,MAT.steel,.2,0,-.15,g); cyl(.13,.75,MAT.white,.2,0,.17,g); box(.3,.05,.05,MAT.blue,0,.35,0,g);
  g.userData.bub=bubbles(g,-.2,.5,0); g.userData.tank=tankGauge(g,-.2,.3); },
 moxie(g){ if(M(g,'moxie',.8,.8,.9,0,0,Math.PI/2)){ g.userData.hot=box(.12,.04,.12,glow(0xff7a2a),0,.62,0,g); g.userData.shake=g.children[0]; g.userData.tank=tankGauge(g,.35,0); return; }
  box(.7,.5,.7,MAT.gold,0,0,0,g); box(.5,.12,.5,MAT.dark,0,.5,0,g); g.userData.hot=box(.2,.05,.2,glow(0xff7a2a),0,.62,0,g); },
 mof(g){ box(.86,.18,.62,MAT.dark,0,0,0,g); for(let i=0;i<8;i++){ const f=box(.02,.28,.58,MAT.charMetal,-.36+i*.1,.16,0,g); f.rotation.z=.35; } g.userData.tank=tankGauge(g,0,.32); },
 drill(g){ if(M(g,'drill',.8,1.4,.8)){ g.userData.shake=g.children[0]; g.userData.tank=tankGauge(g,.4,.1); return; }
  const top=new THREE.Vector3(0,1.7,0);
  for(const [x,z] of [[-.4,-.35],[.42,-.3],[0,.45]]){ const a=new THREE.Vector3(x,0,z), m=a.clone().add(top).multiplyScalar(.5), l=a.distanceTo(top);
   const leg=mesh(new THREE.CylinderGeometry(.03,.03,l,8),MAT.steel,m.x,m.y,m.z,g); leg.lookAt(top); leg.rotateX(Math.PI/2); }
  const bit=new THREE.Group(); g.add(bit); cyl(.04,1.6,MAT.grey,0,0,0,bit); box(.28,.3,.28,MAT.orange,0,.9,0,bit); cyl(.2,.06,MAT.dark,0,0,0,g);
  g.userData.drill=bit; g.userData.tank=tankGauge(g,.45,.25); },
 green(g){ cyl(.98,.14,MAT.grey,0,0,0,g,40);
  if(models.bld?.planter && models.bld?.crop){ const crops=[], fruits=[], tint=[];
   for(const z of [-.44,0,.44]){ const pl=M(g,'planter',1.25,.26,.4,0,z); pl.position.y=.14;
    const row=new THREE.Group(); row.position.set(0,.38,z); g.add(row); crops.push(row);
    for(const dz of [-.08,.08]){ const c=models.bld.crop.clone(true); c.traverse(o=>{ if(o.isMesh){ o.material=o.material.clone(); tint.push(o.material); } }); if(dz>0) c.rotation.y=Math.PI; const f=fit(c,1.15,0,.3); f.position.z=dz; row.add(f); }
    for(let j=0;j<7;j++){ const f=mesh(new THREE.SphereGeometry(.035,14,10), std([0xd23a22,0xe08a1c,0xd8c040][(j+z*10|0)&1?0:1],.45), -.5+j*.17, .47, z+((j&1)?.05:-.05), g); f.visible=false; fruits.push(f); } }
   const dome = mesh(new THREE.SphereGeometry(.96,48,24,0,Math.PI*2,0,Math.PI/2), MAT.glass, 0,.14,0,g); dome.castShadow=false;
   for(let i=0;i<4;i++){ const r=mesh(new THREE.TorusGeometry(.96,.012,6,48,Math.PI), MAT.steel, 0,.14,0,g); r.rotation.y=i*Math.PI/4; }
   g.userData.crops=crops; g.userData.fruits=fruits; g.userData.tint=tint; return; }
  const beds=new THREE.Group(); g.add(beds);
  g.userData.pms=[]; for(let i=-1;i<=1;i++){ box(1.5,.12,.32,MAT.white,0,.14,i*.48,beds); const pm=std(0x3c8f3a,.85); g.userData.pms.push(pm);
   for(let j=0;j<7;j++){ const s=mesh(new THREE.SphereGeometry(.09+((i+j)&1)*.03,8,6),pm,-.6+j*.2,.32,i*.48,beds); s.scale.y=.8; } }
  const dome = mesh(new THREE.SphereGeometry(.96,40,20,0,Math.PI*2,0,Math.PI/2), MAT.glass, 0,.14,0,g); dome.castShadow=false;
  for(let i=0;i<4;i++){ const r=mesh(new THREE.TorusGeometry(.96,.012,6,40,Math.PI), MAT.steel, 0,.14,0,g); r.rotation.y=i*Math.PI/4; }
  g.userData.grow = beds; },
 algae(g){ box(.8,.08,.4,MAT.grey,0,0,0,g); for(let i=0;i<3;i++){ cyl(.1,.68,MAT.algae,-.25+i*.25,.08,0,g); cyl(.11,.04,MAT.steel,-.25+i*.25,.76,0,g); } g.userData.bub=bubbles(g,0,.2,0,0x9ff07a); },
 cdra(g){ if(M(g,'cdra',.82,.7,.62)){ g.userData.puff=true; return; }
  box(.76,.68,.6,MAT.white,0,0,0,g); for(let i=0;i<3;i++) box(.15,.22,.02,MAT.dark,-.22+i*.22,.32,.3,g); cyl(.05,.3,MAT.steel,.25,.68,-.1,g);
  g.userData.puff=true; },
};
const DB = {
 plate(g,r){ for(let i=0;i<2;i++){ const p=box(.7-i*.2,.035,.5-i*.1,i?MAT.charMetal:MAT.steel,(i-.5)*.15,0,(i-.5)*.1,g); p.rotation.set(r*.4-.2,i*1.3,.25*(i?-1:1)); p.position.y=.1+i*.05; } },
 panel(g){ box(.45,.24,.34,MAT.dark,0,0,0,g); box(.3,.02,.22,MAT.board,0,.24,0,g); led(0x66ff99,.1,.27,.05,g); },
 crate(g){ box(.5,.38,.5,MAT.orange,0,0,0,g); box(.52,.06,.52,MAT.dark,0,.16,0,g); },
 seeds(g){ box(.48,.34,.48,MAT.white,0,0,0,g); box(.5,.08,.5,MAT.green,0,.13,0,g); },
 tank(g){ const t=mesh(new THREE.CapsuleGeometry(.14,.55,6,16),MAT.white,0,.14,0,g); t.rotation.z=Math.PI/2; box(.06,.3,.3,MAT.green,0,0,0,g).scale.set(1,.98,.98); },
 water(g){ const t=mesh(new THREE.CapsuleGeometry(.16,.5,6,16),MAT.blue,0,.16,0,g); t.rotation.z=Math.PI/2; },
 batt(g){ box(.5,.28,.4,MAT.dark,0,0,0,g); box(.52,.05,.1,std(0xe0b030,.5),0,.12,.16,g); },
};

// Modulo abitativo
const hab = new THREE.Group(); scene.add(hab);
const habStatus = led(0xff4433, 0,0,0, scene); habStatus.scale.setScalar(2.2);
const bags = new THREE.Group(); hab.add(bags); bags.visible=false;
let capBags=null;
function buildHab(){
 const H = HAB, cx=H.x+H.w/2, cz=H.y+H.d/2;
 hab.position.set(cx, hAt(cx,cz), cz);
 let body;
 if(models.hab){ models.hab.traverse(o=>{ if(o.isMesh){ const m=o.material; o.material=new THREE.MeshStandardMaterial({color:0xd8dbdf, map:m.map||null, normalMap:m.normalMap||null, roughness:.55, metalness:.25}); } }); body = fit(models.hab, H.w*1.05, 0, H.d*1.15); }
 else { body=new THREE.Group(); const c=mesh(new THREE.CylinderGeometry(.85,.85,2.8,28),MAT.white,0,.85,0,body); c.rotation.z=Math.PI/2; }
 hab.add(body);
 const b=new THREE.Box3().setFromObject(body); hab.userData.h = b.max.y - hab.position.y;
 // sacchi di regolite: argine intorno e copertura
 const bg = new THREE.SphereGeometry(.16,10,6);
 for(let i=0;i<70;i++){ const a=i/70*Math.PI*2, rx=H.w/2+.15, rz=H.d/2+.15;
  const s=mesh(bg,MAT.sandbag,Math.cos(a)*rx,.08+(i%2)*.12,Math.sin(a)*rz,bags); s.scale.set(1.4,.55,1); s.rotation.y=-a; }
 const top = mesh(new THREE.BoxGeometry(H.w*.9,.12,H.d*.8), MAT.sandbag, 0, hab.userData.h+.02, 0, bags);
 // tunnel pressurizzato verso la capsula (il relitto è a nord del modulo)
 doorLight.position.set(cx+.2, hab.position.y+1.2, cz+H.d/2+.6);
 habStatus.position.set(cx+H.w/2-.2, hab.position.y+hab.userData.h+.2, cz);
}

// Relitto
const puffTex = [0,1,2].map(k => { const S=128, c=document.createElement('canvas'); c.width=c.height=S; const x=c.getContext('2d');
 for(let i=0;i<26;i++){ const a=hsh(i,k*31+1,999)*6.28, r=hsh(i,k*31+2,999)*34, px=64+Math.cos(a)*r, py=64+Math.sin(a)*r*.85, rr=14+hsh(i,k*31+3,999)*26;
  const g=x.createRadialGradient(px,py,0,px,py,rr), v=170+hsh(i,k,99)*70|0; g.addColorStop(0,`rgba(${v},${v},${v},.35)`); g.addColorStop(1,`rgba(${v},${v},${v},0)`); x.fillStyle=g; x.fillRect(0,0,S,S); }
 const m=x.createRadialGradient(64,64,30,64,64,64); m.addColorStop(0,'rgba(0,0,0,0)'); m.addColorStop(1,'rgba(0,0,0,1)'); x.globalCompositeOperation='destination-out'; x.fillStyle=m; x.fillRect(0,0,S,S);
 const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t; });
const sparks=[], wreckParts=[], hullPts=[]; let burstAt=0, burstT=-9; const burstP=new THREE.Vector3(); const fireLight=new THREE.PointLight(0xff7a2a, 0, 6, 1.8);
const smokeDark=new THREE.Color(0x231d1a), smokeLight=new THREE.Color(0x9a8a7c);
const hullTex = (() => { const c=document.createElement('canvas'); c.width=512; c.height=256; const x=c.getContext('2d');
 x.fillStyle='#8a8580'; x.fillRect(0,0,512,256);
 for(let i=0;i<4000;i++){ x.fillStyle=`rgba(${Math.random()<.5?'30,25,22':'200,195,190'},${Math.random()*.08})`; x.fillRect(Math.random()*512,Math.random()*256,2+Math.random()*6,1+Math.random()*3); }
 x.strokeStyle='rgba(40,36,34,.7)'; x.lineWidth=1.5; for(let i=0;i<=8;i++){ x.beginPath(); x.moveTo(i*64,0); x.lineTo(i*64,256); x.stroke(); } for(let j=0;j<=4;j++){ x.beginPath(); x.moveTo(0,j*64); x.lineTo(512,j*64); x.stroke(); }
 x.fillStyle='rgba(30,26,24,.6)'; for(let i=0;i<=8;i++) for(let j=0;j<=32;j++) x.fillRect(i*64-1,j*8,2,2);
 const g=x.createLinearGradient(0,0,512,0); g.addColorStop(0,'rgba(15,10,8,.95)'); g.addColorStop(.35,'rgba(20,14,10,.55)'); g.addColorStop(.7,'rgba(20,14,10,.15)'); g.addColorStop(1,'rgba(15,10,8,.85)'); x.fillStyle=g; x.fillRect(0,0,512,256);
 for(let i=0;i<25;i++){ const gx=Math.random()*512, gy=Math.random()*256, r=10+Math.random()*50, rg=x.createRadialGradient(gx,gy,0,gx,gy,r); rg.addColorStop(0,'rgba(10,8,6,.7)'); rg.addColorStop(1,'rgba(10,8,6,0)'); x.fillStyle=rg; x.fillRect(gx-r,gy-r,r*2,r*2); }
 x.fillStyle='rgba(210,112,42,.85)'; x.fillRect(300,20,120,14); x.fillStyle='rgba(230,230,225,.8)'; x.font='bold 20px sans-serif'; x.fillText('CRG-7',320,70);
 const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; return t; })();
function dusty(mat, amt=.8){
 mat.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
   .replace('#include <project_vertex>','#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normalize(mat3(modelMatrix)*objectNormal);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP; varying vec3 vWN;\nfloat dh(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}\nfloat dn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(dh(i),dh(i+vec3(1,0,0)),f.x),mix(dh(i+vec3(0,1,0)),dh(i+vec3(1,1,0)),f.x),f.y),mix(mix(dh(i+vec3(0,0,1)),dh(i+vec3(1,0,1)),f.x),mix(dh(i+vec3(0,1,1)),dh(i+vec3(1,1,1)),f.x),f.y),f.z);}')
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nfloat dN=dn(vWP*3.)*.6+dn(vWP*11.)*.4; float dU=smoothstep(.5,.95,normalize(vWN).y+(dN-.5)*.8)*'+amt.toFixed(2)+';\ndiffuseColor.rgb=mix(diffuseColor.rgb, vec3(.55,.30,.18)*(.8+dN*.4), clamp(dU,0.,1.)); roughnessFactor=mix(roughnessFactor,1.,dU);');
 }; mat.customProgramCacheKey = () => 'dusty'+amt; return mat; }
const wreck = new THREE.Group(); scene.add(wreck); const smoke=[], embers=[];
// texture capsula: piastrelle termiche chiare, bruciate verso lo scudo
const metalDetail = (() => { const L=new THREE.TextureLoader(), f=u=>{ const t=L.load(u); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(3,2); return t; }; return {nor:f('tex/metal_nor.jpg'), rough:f('tex/metal_rough.jpg')}; })();
function buildWreck(){
 const S=SHIP, K=S.k, M=models.shuttle; if(!M) return;
 // divide il modello per triangoli (baricentro in coordinate del modello): niente piani di taglio, l'ombra e l'occlusione restano corrette
 const split = pred => { const root=M.clone(true); root.traverse(o=>{ if(!o.isMesh) return; const g=o.geometry, P=g.attributes.position, I=g.index ? g.index.array : null, n=I ? I.length : P.count, keep=[];
   for(let i=0;i<n;i+=3){ const a=I?I[i]:i, b=I?I[i+1]:i+1, c=I?I[i+2]:i+2; if(pred((P.getX(a)+P.getX(b)+P.getX(c))/3, (P.getY(a)+P.getY(b)+P.getY(c))/3)) keep.push(a,b,c); }
   const ng=g.clone(); ng.setIndex(keep); o.geometry=ng; o.visible=keep.length>0; }); return root; };
 const skin = (root, dark) => root.traverse(o=>{ if(!o.isMesh) return; o.castShadow=!dark; o.receiveShadow=true; const src=o.material;
  o.material = dark ? new THREE.MeshStandardMaterial({color:0x1f1b19, roughness:.9, metalness:.3, side:THREE.BackSide})
   : dusty(Object.assign(src.clone(), {metalness:.1}), .35); });
 const piece = (c, v, xm, roll, pitch, dy, pred) => {
  const g=new THREE.Group(); g.position.set(c.x, hAt(c.x,c.y)+dy, c.y); g.rotation.order='YXZ'; g.rotation.set(roll, Math.atan2(-v[1],v[0]), pitch); wreck.add(g);
  for(const dark of [false,true]){ const inner=split(pred); skin(inner,dark); inner.rotation.x=-Math.PI/2; inner.scale.setScalar(K); inner.position.set(-xm*K, S.belly*K, 0); g.add(inner); }
  return g; };
 const cut=S.cut;
 // ===== SEZIONE ANTERIORE (la base): dal taglio al muso =====
 const F = piece(S.F, S.A, S.xmF, .05, -.03, -.1, (x,y)=>x>cut);
 // paratia stagna con portello, visibile dal taglio
 const bh=mesh(new THREE.CircleGeometry(1,40), std(0x6a6660,.6,.7,{side:THREE.DoubleSide}), (cut-S.xmF)*K+.25, 1.15, 0, F); bh.rotation.y=Math.PI/2; bh.scale.set(1.0,.95,1);
 const ht=mesh(new THREE.CylinderGeometry(.36,.36,.06,24), std(0x8a857c,.45,.8), (cut-S.xmF)*K+.22, 1.0, 0, F); ht.rotation.z=Math.PI/2;
 for(let i=0;i<9;i++){ const a=i/9*6.28, tr=box(.35+hsh(i,2,99)*.4,.03,.18, MAT.charMetal, (cut-S.xmF)*K+.05, 1.1+Math.sin(a)*1.0, Math.cos(a)*1.05, F); tr.rotation.set(a, .6*(hsh(i,3,99)-.5), .5); }   // lamiere strappate sul bordo
 cabin.mats.length=0; F.traverse(o=>{ if(o.isMesh && o.material && !cabin.mats.includes(o.material) && o.material!==MAT.charMetal) cabin.mats.push(o.material); });
 buildCabin(F);
 // ===== SEZIONE POSTERIORE: stiva, ala lontana, coda e motori =====
 const R = piece(S.R, S.B, S.xmR, -.07, .04, -.12, (x,y)=>x<=cut && y>-150);
 // ===== ALA VICINA: staccata e finita a terra =====
 const W = piece(S.wing, S.wingV, S.xmR, .1, -.05, -.06, (x,y)=>x<=cut && y<=-150);
 wreckParts.length=0; wreckParts.push({g:F,k:'hab'},{g:R,k:'rear'},{g:W,k:'rear'});
 // punti casuali sullo scafo, per le scintille
 wreck.updateMatrixWorld(true); hullPts.length=0; let pi=0;
 [F,R,W].forEach(G=>G.traverse(o=>{ if(!o.isMesh||o.material.side===THREE.BackSide) return; const P=o.geometry.attributes.position, I=o.geometry.index; if(!P) return;
  const n=I?I.count:P.count; for(let q=0;q<60;q++){ const vi=I?I.getX(Math.floor(hsh(q,pi,77)*n)):Math.floor(hsh(q,pi,77)*n); hullPts.push(new THREE.Vector3().fromBufferAttribute(P,vi).applyMatrix4(o.matrixWorld)); } pi++; }));
 // paracadute di frenata, ancora agganciato alla coda
 const chG = new THREE.PlaneGeometry(2.6,1.5,48,30), ch=chG.attributes.position;
 for(let i=0;i<ch.count;i++){ const X=ch.getX(i), Y=ch.getY(i), u=(X+1.3)/2.6; ch.setZ(i, .04 + Math.abs(Math.sin(Y*5.5+X*.8))*.1*(1-u*.6) + Math.sin(X*2.3+Y*1.3)*.06 + Math.max(0,Math.sin(X*1.4-1))*.2*Math.exp(-Y*Y*1.2)); ch.setY(i, Y*(.45+u*.75)); }
 chG.computeVertexNormals();
 const cc=document.createElement('canvas'); cc.width=512; cc.height=256; const cx2=cc.getContext('2d');
 for(let i=0;i<10;i++){ cx2.fillStyle = i%2 ? '#e9e3d6' : '#cf5c27'; cx2.fillRect(0,i*25.6,512,25.6); }
 for(let i=0;i<5000;i++){ cx2.fillStyle=`rgba(140,70,35,${Math.random()*.14})`; cx2.fillRect(Math.random()*512,Math.random()*256,3,2); }
 const ac=document.createElement('canvas'); ac.width=256; ac.height=128; const ax=ac.getContext('2d'); ax.fillStyle='#000'; ax.fillRect(0,0,256,128); ax.fillStyle='#fff'; ax.beginPath();
 for(let i=0;i<=40;i++){ const u=i/40; ax.lineTo(4+u*248, 4+Math.sin(u*31)*3+hsh(i,1,99)*5); } for(let i=40;i>=0;i--){ const u=i/40; ax.lineTo(4+u*248, 124-Math.sin(u*27)*3-hsh(i,2,99)*5); } ax.fill();
 const chTex=new THREE.CanvasTexture(cc); chTex.colorSpace=THREE.SRGBColorSpace;
 const chute = mesh(chG, new THREE.MeshStandardMaterial({color:0xa89f94, map:chTex, alphaMap:new THREE.CanvasTexture(ac), alphaTest:.5, roughness:.92, side:THREE.DoubleSide}), 0,0,0, wreck);
 chute.position.set(S.chute.x, hAt(S.chute.x,S.chute.y)+.12, S.chute.y); chute.rotation.set(-Math.PI/2,0,S.chute.r);
 // argine di sacchi intorno alla cabina (isolamento)
 const cb=new THREE.Group(); scene.add(cb); capBags=cb; cb.visible=false; const bgG=new THREE.SphereGeometry(.16,10,6), P=[S.A[1],-S.A[0]];
 for(let i=0;i<70;i++){ const a=i/70*Math.PI*2, ca=Math.cos(a)*3.2, sa=Math.sin(a)*1.75, sx=S.F.x+S.A[0]*ca+P[0]*sa, sz=S.F.y+S.A[1]*ca+P[1]*sa;
  const sb=mesh(bgG,MAT.sandbag,sx,hAt(sx,sz)+.08+(i%2)*.12,sz,cb); sb.scale.set(1.4,.55,1); sb.rotation.y=-a; }
 const V3w=(p,y)=>new THREE.Vector3(p.x, hAt(p.x,p.y)+y, p.y), WS=[V3w(SHIP.rearBreak,1.2), V3w(SHIP.engines,1.1), V3w(SHIP.frontBreak,.9)];
 for(let i=0;i<46;i++){ const src=i%7===6?2:i%3===2?1:0, sp=new THREE.Sprite(new THREE.SpriteMaterial({map:puffTex[i%3],transparent:true,depthWrite:false,opacity:0}));
  sp.renderOrder=2; scene.add(sp); smoke.push({sp, src:WS[src], big:src===0?1:src===1?.7:.45, life:7+hsh(i,4,99)*6, o:hsh(i,9,99), spin:(hsh(i,2,99)-.5)*.4, dx:(hsh(i,6,99)-.5)*.5, dz:(hsh(i,8,99)-.5)*.5}); }
 for(let i=0;i<14;i++){ const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:softTex,color:new THREE.Color(0xff8a30).multiplyScalar(5),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
  sp.scale.setScalar(.08); scene.add(sp); sp.visible=false; sparks.push({sp, v:new THREE.Vector3(), p:new THREE.Vector3(), life:1}); }
 fireLight.position.copy(WS[0]).add(new THREE.Vector3(0,-.3,.6)); scene.add(fireLight);
}

// Astronauta (articolato e animato)
// ===== Cabina in sezione: quando l'astronauta è dentro (o tocchi la cabina) lo scafo si taglia e si vede l'interno =====
const cabin = { mats:[], g:null, F:null, on:false, plane:new THREE.Plane(new THREE.Vector3(0,-1,0), 0), CUT:1.24, FL:.74 };
function buildCabin(F){
 const g=new THREE.Group(); g.visible=false; F.add(g); cabin.g=g; cabin.F=F; const fl=cabin.FL, x0=(SHIP.cut-SHIP.xmF)*SHIP.k+.3, x1=1.35, xe=models.cab?.cockpit ? x1-1.2 : x1;
 const wall=std(0xc9c4ba,.7,.15), dark=std(0x4a4f57,.6,.4), soft=std(0x3f6e9e,.9), foam=std(0x5a4636,.95);
 box(xe-x0,.04,1.66,std(0x8c8a86,.8,.3),(x0+xe)/2,fl-.04,0,g);                               // pavimento
 for(let x=x0+.2;x<xe;x+=.42) box(.02,.005,1.6,dark,x,fl,0,g);                                // giunture
 box(xe-x0,.5,.05,wall,(x0+xe)/2,fl,-.82,g); box(xe-x0,.12,.05,wall,(x0+xe)/2,fl,.82,g);     // parete lontana intera, quella verso di te tagliata bassa
 if(xe===x1) box(.05,.5,1.66,wall,x1,fl,0,g);
 const CM=(k,w,h,d,x,z,ry=0,y=fl,p=g)=>{ const m=models.cab?.[k]; if(!m) return null; const c=m.clone(true); c.rotation.y=ry; const o=fit(c,w,h,d); o.position.set(x,y,z); p.add(o); return o; };
 // zona notte: branda contro la parete lontana (cuscini con la cuccetta imbottita)
 const bunk=new THREE.Group(); g.add(bunk); bunk.position.set(x0+.62,0,-.5);
 CM('bed',.82,0,.36,0,0,0,fl,bunk); cabin.pil=CM('pillow',.3,0,.2,-.24,0,0,fl+.12,bunk);
 cabin.mat=box(.7,.03,.28,soft,.02,fl+.11,0,bunk);   // materassino (si ispessisce con la cuccetta)
 cabin.bag=mesh(new THREE.CapsuleGeometry(.1,.4,4,10),std(0x2e5fa0,.85),.04,fl+.24,0,bunk); cabin.bag.rotation.z=Math.PI/2; cabin.bag.visible=false;
 cabin.head=mesh(new THREE.SphereGeometry(.085,12,10),std(0xe9e6e0,.4,.2),-.3,fl+.25,0,bunk); cabin.head.visible=false;
 // dispensa e magazzino: cassettiera con microonde, scaffali in acciaio
 CM('drawers',.36,.3,.2,x0+1.28,-.68); CM('micro',.24,0,.16,x0+1.28,-.68,0,fl+.3);
 CM('shelf',.4,.46,.16,x0+1.62,-.7); CM('shelf',.4,.46,.16,x0+2.04,-.7);
 // bombole di ossigeno vicino alla paratia
 for(const z of [.25,.5]) CM('tank',.16,.3,.16,x0+.2,z);
 // postazione verso il muso: scrivania, monitor, radio, sgabello
 // cabina di pilotaggio nel muso: l'interno vero del modulo di comando dell'Apollo 11 (scansione Smithsonian, CC0)
 if(models.cab?.cockpit){ const c=models.cab.cockpit.clone(true); c.rotation.y=-Math.PI/2; const o=fit(c,1.25,0,1.3); const hh=new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y;
  o.position.set(x1-.62, cabin.CUT-.55*hh, 0); g.add(o); }
 cabin.scr=[];
 // pannelli fonoassorbenti
 cabin.foam=new THREE.Group(); g.add(cabin.foam); for(let i=0;i<6;i++) box(.3,.26,.03,foam,x0+.25+i*.42,fl+.2,-.79,cabin.foam); box(.03,.26,.9,foam,x0+.03,fl+.2,-.3,cabin.foam);
 // luce
 cabin.lamp=mesh(new THREE.SphereGeometry(.05,10,8),new THREE.MeshBasicMaterial({color:0xffffff}),x0+1.3,cabin.CUT-.12,0,g);
 cabin.light=new THREE.PointLight(0xdce8ff,0,3.2,1.4); cabin.light.position.set(x0+1.3,cabin.CUT-.2,0); g.add(cabin.light);
 cabin.astroAt=new THREE.Vector3(x1-1.55,fl,.45); cabin.astroLook=new THREE.Vector3(x1,fl,.15);
 g.traverse(o=>{ if(o.isMesh){ o.castShadow=false; o.receiveShadow=true; for(const m of [].concat(o.material)){ m.clippingPlanes=[cabin.plane]; m.side=THREE.DoubleSide; } } });
}
function updCabin(s, night){ if(!cabin.g) return;
 const want = !!(s.inside || (typeof sel!=='undefined' && sel && sel.k==='hab'));
 if(want!==cabin.on){ cabin.on=want; cabin.g.visible=want;
  for(const m of cabin.mats){ m.clippingPlanes = want ? [cabin.plane] : null; m.clipShadows=true; m.needsUpdate=true; } }
 if(!want) return;
 cabin.F.updateMatrixWorld(); cabin.plane.constant = cabin.F.position.y + cabin.CUT;
 const L=s.hab.rest||0, asleep=s.inside && s.q[0]?.k==='sleep', pw=s.hab.sealed && s.pow?.hab;
 cabin.mat.material.color.setHex(L>=1?0x3f6e9e:0x8d9196); cabin.mat.scale.y=L>=1?1.6:.6; cabin.foam.visible=L>=3; if(cabin.pil) cabin.pil.visible=L>=1;
 cabin.bag.visible=cabin.head.visible=asleep;
 const warm=L>=2; cabin.light.color.setHex(warm?0xffc27a:0xdce8ff); cabin.lamp.material.color.setHex(warm?0xffd9a0:0xeef4ff);
 cabin.light.intensity = (pw?1:.25)*(asleep?.35:1)*(.8+night*2.2)*(warm?1.15:1);
 const tt=performance.now()/1000; cabin.scr.forEach((m,i)=>m.material.color.setHex(!pw?0x203040:(Math.sin(tt*1.3+i*2)>.85?0x9fffd0:0x58d0ff)));
}
const astro = new THREE.Group(); scene.add(astro); let spark; const rig = {};
function limb(r, len, mat, parent, x, y, z){ const piv=new THREE.Group(); piv.position.set(x,y,z); parent.add(piv);
 mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat, 0, -len/2-r*.5, 0, piv); return piv; }
function buildAstro(){
 const suit = std(0xeceae4,.75,0), dk = std(0x6c7076,.6,.3), visor = std(0xc89a3a,.08,1,{envMapIntensity:2.2});
 const body = new THREE.Group(); astro.add(body); body.scale.setScalar(.95); rig.body = body;
 rig.lL = limb(.055,.2,suit,body,-.07,.42,0); rig.lR = limb(.055,.2,suit,body,.07,.42,0);
 for(const l of [rig.lL,rig.lR]) box(.1,.07,.16,dk,0,-.36,.02,l);
 mesh(new THREE.CapsuleGeometry(.12,.17,4,12), suit, 0,.56,0, body).scale.set(1,1,.8);
 box(.2,.05,.17,std(0xd2702a,.6),0,.5,.005,body).scale.set(1.05,1,1);
 box(.24,.3,.12,suit,0,.44,-.13,body); box(.18,.06,.1,dk,0,.72,-.13,body);
 rig.aL = limb(.04,.19,suit,body,-.16,.68,0); rig.aR = limb(.04,.19,suit,body,.16,.68,0);
 for(const a of [rig.aL,rig.aR]) mesh(new THREE.SphereGeometry(.045,10,8),dk,0,-.3,0,a);
 const head = new THREE.Group(); head.position.set(0,.86,0); body.add(head); rig.head=head;
 mesh(new THREE.SphereGeometry(.105,24,16), suit, 0,0,0, head);
 const v = mesh(new THREE.SphereGeometry(.095,24,16,-Math.PI*.42,Math.PI*.84,Math.PI*.22,Math.PI*.45), visor, 0,0,.025, head);
 cyl(.075,.04,dk,0,-.11,0,head);
 const lamp = new THREE.Mesh(new THREE.SphereGeometry(.018,8,6), glow(0xfff2d0)); lamp.position.set(.08,.05,.06); head.add(lamp); rig.lamp=lamp;
 if(models.astro){ body.visible=false; rig.sk = models.astro.animations?.length ? setupTripo(models.astro) : rigAstro(models.astro); astro.add(rig.sk.holder); }
 rig.torch = new THREE.SpotLight(0xfff0d8, 0, 6, .55, .6, 1.5); rig.torch.position.set(.08,.9,.08); rig.torch.target.position.set(0,0,1.6); astro.add(rig.torch, rig.torch.target);
 // scintille di lavoro: brevi strisce incandescenti che schizzano e ricadono
 { const N=48, G=new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N*6),3)); G.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N*6),3));
  spark = new THREE.LineSegments(G, new THREE.LineBasicMaterial({vertexColors:true, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, toneMapped:false}));
  spark.frustumCulled=false; spark.userData.P=Array.from({length:N},()=>({p:new THREE.Vector3(), v:new THREE.Vector3(), age:9, life:1})); spark.userData.i=0; scene.add(spark); }
}
// Astronauta 3D (modello NASA) con scheletro costruito qui e camminata a piedi piantati (IK a due ossa)
// Tuta NASA Z2 (tuta planetaria): giunti in coordinate del modello (alto 1,93, piedi a 0, fronte +z)
const ASC=.47, STEP=.58, DUTY=.6, J={hips:[0,.92,.03], chest:[0,1.08,0], head:[0,1.55,.06], thigh:[.16,.88,.04], knee:[.17,.50,.05], ankle:[.17,.12,.03], toe:[.17,.04,.22], sh:[.29,1.42,.06], el:[.30,1.20,.33], wr:[.31,1.03,.60]};
const L1=J.thigh[1]-J.knee[1], L2=J.knee[1]-J.ankle[1], ARM0=.62;
function rigAstro(root){
 let src=null; root.updateMatrixWorld(true); root.traverse(o=>{ if(o.isMesh && !src) src=o; });
 const g=src.geometry.clone(); g.applyMatrix4(src.matrixWorld);
 const X=(p,sd)=>[p[0]*sd,p[1],p[2]];
 const D=[['root',-1,[0,0,0]], ['hips',0,J.hips], ['chest',1,J.chest], ['head',2,J.head]];
 for(const sd of [1,-1]){ const q=sd>0?'P':'N';
  D.push(['thigh'+q,1,X(J.thigh,sd)], ['shin'+q,-2,X(J.knee,sd)], ['foot'+q,-2,X(J.ankle,sd)], ['uarm'+q,2,X(J.sh,sd)], ['farm'+q,-2,X(J.el,sd)]); }
 const bones=[], idx={}, wp=[];
 D.forEach((d,i)=>{ const b=new THREE.Bone(); b.name=d[0]; const par = d[1]===-2 ? i-1 : d[1]; idx[d[0]]=i; wp.push(new THREE.Vector3(...d[2]));
  if(par>=0){ b.position.copy(wp[i]).sub(wp[par]); bones[par].add(b); } else b.position.copy(wp[i]); bones.push(b); });
 const V=a=>new THREE.Vector3(...a), seg={hips:[V([0,.78,.03]),V(J.chest)], chest:[V(J.chest),V(J.head)], head:[V(J.head),V([0,1.9,.06])]};
 for(const sd of [1,-1]){ const q=sd>0?'P':'N'; seg['thigh'+q]=[V(X(J.thigh,sd)),V(X(J.knee,sd))]; seg['shin'+q]=[V(X(J.knee,sd)),V(X(J.ankle,sd))]; seg['foot'+q]=[V(X([.17,.06,-.06],sd)),V(X(J.toe,sd))];
  seg['uarm'+q]=[V(X(J.sh,sd)),V(X(J.el,sd))]; seg['farm'+q]=[V(X(J.el,sd)),V(X(J.wr,sd))]; }
 const P=g.attributes.position, n=P.count, si=new Uint16Array(n*4), sw=new Float32Array(n*4), v=new THREE.Vector3(), ln=new THREE.Line3(), c=new THREE.Vector3();
 for(let i=0;i<n;i++){ v.fromBufferAttribute(P,i); const q=v.x>0?'P':'N', ax=Math.abs(v.x);
  let cand = v.y<.86 && ax>.03 ? ['thigh'+q,'shin'+q,'foot'+q].concat(v.y>.74?['hips']:[]) : ax>.21 && v.y>.92 && v.y<1.52 && v.z>-.1 ? ['uarm'+q,'farm'+q].concat(v.y>1.3?['chest']:[]) : ['hips','chest','head'];
  const ws=cand.map(k=>{ ln.set(...seg[k]); ln.closestPointToPoint(v,true,c); return [idx[k], 1/Math.pow(c.distanceTo(v)+.03,4)]; }).sort((a,b)=>b[1]-a[1]).slice(0,4);
  const tot=ws.reduce((a,b)=>a+b[1],0); ws.forEach((w,j)=>{ si[i*4+j]=w[0]; sw[i*4+j]=w[1]/tot; }); }
 g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si,4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw,4));
 const mat=src.material.clone(); mat.side=THREE.FrontSide; mat.roughness=.85; mat.metalness=0;
 const sk=new THREE.SkinnedMesh(g, mat); sk.add(bones[0]); sk.updateMatrixWorld(true); sk.bind(new THREE.Skeleton(bones)); sk.castShadow=true; sk.frustumCulled=false;
 const holder=new THREE.Group(); holder.scale.setScalar(ASC); holder.add(sk);
 const B={}; bones.forEach(b=>B[b.name]=b); return {holder, B, wk:0, wo:0};
}
function legIK(B, q, dy, dz, toe){
 const d=Math.min(L1+L2-.002, Math.max(.25, Math.hypot(dy,dz))), ph=Math.atan2(dz,-dy);
 const al=Math.acos(Math.min(1,(L1*L1+d*d-L2*L2)/(2*L1*d))), be=Math.PI-Math.acos(Math.max(-1,Math.min(1,(L1*L1+L2*L2-d*d)/(2*L1*L2))));
 const th=ph+al; B['thigh'+q].rotation.x=-th; B['shin'+q].rotation.x=be; B['foot'+q].rotation.x=th-be+toe;
}
function animSk(t, walking, working, dt){
 const R=rig.sk, B=R.B, e=Math.min(1,dt*6); R.wk+=((walking?1:0)-R.wk)*e; R.wo+=((working&&!walking?1:0)-R.wo)*e;
 const w=R.wk, wo=R.wo, half=STEP*DUTY, foot={};
 const hipY = J.hips[1] - .05*w - .12*wo + Math.sin(t*1.6)*.004*(1-w), hj=J.thigh[1]-J.hips[1];
 for(const [q,off] of [['P',0],['N',.5]]){ const f=(walkPh+off)%1; let z, lift=0, toe=0;
  if(f<DUTY){ z=half*(1-2*f/DUTY); } else { const u=(f-DUTY)/(1-DUTY), sm=u*u*(3-2*u); z=-half+2*half*sm; lift=.11*Math.sin(Math.PI*u); toe=.35*Math.sin(Math.PI*u)*(1-u); }
  z = z*w + (q==='P'?.07:-.05)*wo; foot[q]=z;
  legIK(B, q, J.ankle[1]+lift*w-(hipY+hj), z, toe*w); }
 // bacino che oscilla appena tra un appoggio e l'altro
 const ph2=Math.cos(walkPh*Math.PI*4);
 B.hips.position.y = hipY - .012*ph2*w; B.hips.rotation.y = -.10*Math.sin(walkPh*Math.PI*2)*w; B.hips.rotation.z = .025*Math.sin(walkPh*Math.PI*2)*w;
 B.chest.rotation.y = .16*Math.sin(walkPh*Math.PI*2)*w; B.chest.rotation.x = .06*w + .28*wo + .015*Math.sin(t*1.5)*(1-w);
 B.head.rotation.x = -.04*w + .25*wo; B.head.rotation.y = -.1*Math.sin(walkPh*Math.PI*2)*w;
 for(const [q,o,sd] of [['P','N',1],['N','P',-1]]){ const sw=-foot[o]/half;   // il braccio va avanti con la gamba opposta
  const wr = Math.sin(t*7+(sd>0?0:1.7))*.12*wo;
  B['uarm'+q].rotation.x = ARM0*(1-wo) - .45*sw*w + (-.25+wr)*wo; B['uarm'+q].rotation.z = sd*(.1+.05*(1-w))*(1-wo) + sd*-.1*wo;
  B['farm'+q].rotation.x = -(.05+.2*Math.max(0,-sw))*w - .3*wo; }
}
// Astronauta «Tripo Astronaut (animated)» (Jungle Jim, CC-BY 4.0): scheletro e camminata originali, sincronizzata coi metri percorsi
const TRIPO_CYCLE=1.69;   // metri del modello percorsi in un ciclo della camminata (misurati sul piede in appoggio)
function setupTripo(root){
 root.updateMatrixWorld(true); const bb=new THREE.Box3().setFromObject(root), sc=.92/(bb.max.y-bb.min.y);
 root.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.frustumCulled=false; o.material.metalness=.15; o.material.roughness=.75; o.material.side=THREE.FrontSide; } });
 const holder=new THREE.Group(); holder.scale.setScalar(sc); holder.add(root);
 const bonesAll=[]; root.traverse(o=>{ if(o.isBone) bonesAll.push([o,o.position.clone(),o.quaternion.clone(),o.scale.clone()]); });
 const N={}; root.traverse(o=>{ if(o.isBone) N[o.name.replace(/_\d+$/,'').replace(/_0+$/,'')]=o; });
 const find=k=>Object.keys(N).find(n=>n===k);
 const mixer=new THREE.AnimationMixer(root), clip=root.animations[0], act=mixer.clipAction(clip); act.play(); act.setEffectiveWeight(0);
 const arm=sd=>({ua:N[`CC_Base_${sd}_Upperarm`], fa:N[`CC_Base_${sd}_Forearm`], hd:N[`CC_Base_${sd}_Hand`], th:N[`CC_Base_${sd}_Thigh`], ca:N[`CC_Base_${sd}_Calf`], ft:N[`CC_Base_${sd}_Foot`]});
 return {tripo:true, bonesAll, holder, mixer, act, dur:clip.duration, cycle:TRIPO_CYCLE*sc, A:{L:arm('L'), R:arm('R')}, spine:N['CC_Base_Spine02'], wk:0, wo:0, footRest:(N['CC_Base_L_Foot'].getWorldPosition(new THREE.Vector3()).y-bb.min.y)*sc};
}
const _q1=new THREE.Quaternion(), _q2=new THREE.Quaternion(), _q3=new THREE.Quaternion(), _v1=new THREE.Vector3(), _v2=new THREE.Vector3(), _v3=new THREE.Vector3();
function aimBone(b, child, dirLocal, k, holder){   // gira l'osso perché punti verso una direzione (nello spazio del personaggio)
 if(!b||!child||k<=.001) return; b.updateWorldMatrix(true,true);
 const p0=b.getWorldPosition(_v1), p1=child.getWorldPosition(_v2), cur=p1.sub(p0).normalize(), want=_v3.copy(dirLocal).normalize().applyQuaternion(holder.getWorldQuaternion(_q3));
 const bw=b.getWorldQuaternion(_q1), d=_q2.setFromUnitVectors(cur,want); const target=d.multiply(bw); bw.slerp(target,k);
 b.parent.getWorldQuaternion(_q3).invert(); b.quaternion.copy(_q3.multiply(bw)); b.updateWorldMatrix(false,true);
}
function animTripo(t, walking, working, dt){
 const R=rig.sk, e=Math.min(1,dt*6); R.wk+=((walking?1:0)-R.wk)*e; R.wo+=((working&&!walking?1:0)-R.wo)*e;
 const w=R.wk, wo=R.wo;
 for(const [b,p,q,sc] of R.bonesAll){ b.position.copy(p); b.quaternion.copy(q); b.scale.copy(sc); }   // ogni fotogramma riparte dalla posa base: niente rotazioni che si accumulano
 R.act.setEffectiveWeight(w); R.mixer.setTime(((walkPh%1)+1)%1*R.dur*.999);   // il fotogramma segue i metri percorsi: niente piedi che scivolano
 const rest=1-w; R.holder.position.y=0;
 // da fermo: immobile, braccia lungo i fianchi. Al lavoro: gomiti piegati, mani davanti al petto, ginocchia flesse
 for(const sd of ['L','R']){ const a=R.A[sd], x=sd==='L'?1:-1, ham=Math.sin(t*6+(x>0?0:2.2))*.22*wo;
  aimBone(a.ua, a.fa, new THREE.Vector3(x*(.22+.08*wo), -1, .1+.35*wo), rest, R.holder);
  aimBone(a.fa, a.hd, new THREE.Vector3(x*(.08-.22*wo), -1+1.05*wo+ham, .3+.75*wo), rest, R.holder);
  if(wo>.01){ aimBone(a.th, a.ca, new THREE.Vector3(x*.1, -1, .6), wo*rest, R.holder); aimBone(a.ca, a.ft, new THREE.Vector3(x*.03, -1, -.32), wo*rest, R.holder); } }
 if(R.spine && wo>.01) R.spine.rotation.x += .2*wo*rest;
 if(wo>.01){ R.holder.updateMatrixWorld(true); const fy=R.A.L.ft.getWorldPosition(_v1).y - astro.position.y; R.holder.position.y = (R.footRest - fy)*Math.min(1,wo*rest*1.2); }
}
function animAstro(t, walking, working, night){
 if(rig.sk?.tripo){ animTripo(t, walking, working, Math.min(.05, animAstro.dt||.016)); rig.torch.intensity = night*14; rig.lamp.visible = false; return; }
 if(rig.sk){ animSk(t, walking, working, Math.min(.05, animAstro.dt||.016)); rig.torch.intensity = night*14; rig.lamp.visible = false; return; }
 if(!rig.body) return;
 const w = walking ? Math.sin(walkPh*Math.PI*2) : 0;
 rig.lL.rotation.x = w*.55; rig.lR.rotation.x = -w*.55;
 rig.body.position.y = walking ? Math.abs(Math.cos(walkPh*Math.PI*2))*.03 : Math.sin(t*1.6)*.004;
 if(working){ const k=Math.sin(t*9)*.25; rig.aL.rotation.x = -1.25+k; rig.aR.rotation.x = -1.1-k; rig.aL.rotation.z = rig.aR.rotation.z = 0; rig.head.rotation.x = .35; rig.body.rotation.x = .12; }
 else { rig.aL.rotation.x = -w*.5; rig.aR.rotation.x = w*.5; rig.aL.rotation.z = -.12; rig.aR.rotation.z = .12; rig.head.rotation.x = 0; rig.body.rotation.x = walking ? .06 : 0; }
 rig.torch.intensity = night*14; rig.lamp.visible = night>.2;
}
// Astronauta a immagini: 8 direzioni (3 specchiate), fotogrammi intermedi + dissolvenza nello shader
const SPR = {}; let aSpr = null;
const FALL = {E:['E','SE','S'], SE:['SE','E','S'], S:['S','SE'], NE:['NE','E','SE','S'], N:['N','S','SE']};
const SU = { tCur:{value:null}, tPrev:{value:null}, fA:{value:0}, fB:{value:0}, mAB:{value:0}, flipC:{value:0}, fP:{value:0}, flipP:{value:0}, wP:{value:0}, tint:{value:new THREE.Color(1,1,1)} };
async function loadSprites(){
 const TL = new THREE.TextureLoader();
 await Promise.all(['S','SE','E','NE','N'].map(d => TL.loadAsync('sprites/astro2_'+d+'.webp').then(tx => { tx.colorSpace=THREE.SRGBColorSpace; tx.anisotropy=4; SPR[d]=tx; }).catch(()=>{})));
 if(!Object.keys(SPR).length) return;
 SU.tCur.value = SU.tPrev.value = Object.values(SPR)[0];
 const mat = new THREE.ShaderMaterial({ uniforms:SU, transparent:true,
  vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader:`uniform sampler2D tCur,tPrev; uniform float fA,fB,mAB,flipC,fP,flipP,wP; uniform vec3 tint; varying vec2 vUv;
   vec4 samp(sampler2D t,float f,float fl){ vec2 u=vUv; if(fl>.5) u.x=1.-u.x; u.x=clamp(u.x,.004,.996);
    float c=mod(f,8.), r=floor(f/8.); vec4 s=texture2D(t, vec2((c+u.x)/8., 1.-(r+1.-u.y)/4.)); s.rgb*=s.a; return s; }
   void main(){ vec4 a=mix(samp(tCur,fA,flipC),samp(tCur,fB,flipC),mAB); if(wP>.001) a=mix(a,samp(tPrev,fP,flipP),wP);
    if(a.a<.08) discard; gl_FragColor=vec4(a.rgb/a.a*tint,a.a); }` });
 const g = new THREE.PlaneGeometry(.8,1.07); g.translate(0, 1.07/2 - 1.07*8/256, 0);
 aSpr = new THREE.Mesh(g, mat); aSpr.frustumCulled=false;
 aSpr.isSprite = true; // così l'occlusione ambientale lo ignora come gli altri sprite
 scene.add(aSpr);
 rig.body.traverse(o => o.layers.set(1)); sun.shadow.camera.layers.enable(1);
}
const NAMES=['E','SE','S','SW','W','NW','N','NE']; let sec=2, stKey='', fade=0, lastF=0, curTx=null, curFlip=0;
function spriteAstro(t, walking, working, ry, SF, dt, wph){
 if(!aSpr) return;
 aSpr.visible = astro.visible; aSpr.position.copy(astro.position); aSpr.quaternion.copy(cam.quaternion);
 // direzione con isteresi: cambia solo dopo una svolta netta
 const vx=Math.sin(ry), vz=Math.cos(ry), ang=Math.atan2(vx+vz, vx-vz)*180/Math.PI;
 let diff=((ang - sec*45) % 360 + 540) % 360 - 180; if(Math.abs(diff) > 32) sec=((Math.round(ang/45)%8)+8)%8;
 const d=NAMES[sec], flip = (d==='SW'||d==='W'||d==='NW') ? 1 : 0, base = flip ? {SW:'SE',W:'E',NW:'NE'}[d] : d;
 const tx = SPR[FALL[base].find(k => SPR[k])];
 let fA=0, fB=0, m=0;
 if(walking){ const ph=(wph%1)*16; fA=1+Math.floor(ph); fB=1+(Math.floor(ph)+1)%16; m=ph%1; }
 const key=(walking?'m':'i')+d;
 if(key!==stKey){ if(stKey){ SU.tPrev.value=curTx; SU.fP.value=lastF; SU.flipP.value=curFlip; fade=1; } stKey=key; }
 fade=Math.max(0, fade-dt/.22);
 curTx=tx; curFlip=flip; lastF = m<.5 ? fA : fB;
 Object.assign(SU, {}); SU.tCur.value=tx; SU.fA.value=fA; SU.fB.value=fB; SU.mAB.value=m; SU.flipC.value=flip; SU.wP.value=fade*fade*(3-2*fade);
 const l=.32+.78*SF; SU.tint.value.setRGB(l*1.02, l*.98, l*.95);
}
// Rocce Poly Haven (moon rock, tinte di rosso marziano)
function addRocks(){ V.rocks=[];
 if(!models.rocks?.length) return;
 const m=new THREE.Matrix4(), q=new THREE.Quaternion(), e=new THREE.Euler();
 models.rocks.forEach((r,ri)=>{
  let src=null; r.traverse(o=>{ if(o.isMesh && !src) src=o; }); if(!src) return;
  const geo=src.geometry.clone(); geo.computeBoundingBox(); const bb=geo.boundingBox, sz=new THREE.Vector3(); bb.getSize(sz);
  geo.translate(-(bb.min.x+bb.max.x)/2, -bb.min.y, -(bb.min.z+bb.max.z)/2); geo.scale(1/sz.x,1/sz.x,1/sz.x);
  const mat=src.material.clone(); mat.color=new THREE.Color(0xd08a66); 
  const N=90, im=new THREE.InstancedMesh(geo, mat, N); let n=0;
  for(let i=0;i<800 && n<N;i++){ const x=-22+rnd()*90, z=-22+rnd()*90, d=Math.hypot(x-22,z-18.5);
   if(d<11 && rnd()<.93) continue;
   const big=rnd()<.12, s=big ? 1+rnd()*1.8 : .2+rnd()*.5;
   e.set((rnd()-.5)*.4, rnd()*6.28, (rnd()-.5)*.4); q.setFromEuler(e);
   m.compose(new THREE.Vector3(x, hAt(x,z)-s*.08, z), q, new THREE.Vector3(s, s*(.7+rnd()*.6), s*(.8+rnd()*.4)));
   im.setMatrixAt(n++, m); if(s>.4) V.rocks.push({x, y:z, r:s*.45}); }
  im.count=n; im.castShadow=im.receiveShadow=true; scene.add(im);
 });
}
// Cavi dalla base alle strutture alimentate
const cables = new THREE.Group(); scene.add(cables); let cableSig='';
const cableMat = std(0x1c1d20,.7,.2);
function updateCables(s){
 const list = s.bld.filter(b=>b.st==='on'), sig = list.map(b=>b.id).join(',')+(s.hab.x?'x':'');
 if(sig===cableSig) return; cableSig=sig;
 cables.children.forEach(c=>c.geometry.dispose()); cables.clear();
 const H = {x:SHIP.F.x-1,y:SHIP.F.y-1,w:2,d:2};
 for(const b of list){ const D=DEF[b.t], bx=b.x+(D.w||1)/2, bz=b.y+(D.d||1)/2;
  const sx = Math.max(H.x-.1, Math.min(H.x+H.w+.1, bx)), sz = Math.max(H.y-.1, Math.min(H.y+H.d+.1, bz));
  const pts=[]; for(let i=0;i<=12;i++){ const k=i/12, x=sx+(bx-sx)*k + Math.sin(k*Math.PI)*.25*Math.sin(b.id), z=sz+(bz-sz)*k + Math.sin(k*Math.PI*2)*.15; pts.push(new THREE.Vector3(x, hAt(x,z)+.025, z)); }
  const c=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .016, 5), cableMat); c.receiveShadow=true; cables.add(c); }
}
// Selezione e fantasma
const selLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([0,1,2,3].map(()=>new THREE.Vector3())), new THREE.LineBasicMaterial({color:0xe8823a})); scene.add(selLine); selLine.visible=false;
const ghost = new THREE.Group(); scene.add(ghost); ghost.visible=false;
const ghostPad = new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:0x5cc28a,transparent:true,opacity:.4,depthWrite:false})); ghost.add(ghostPad);
let ghostType=null, ghostModel=null;

// Tempesta
const dustN=2200, dustG=new THREE.BufferGeometry(), dustP=new Float32Array(dustN*3);
for(let i=0;i<dustN;i++){ dustP[i*3]=(rnd()-.5)*60; dustP[i*3+1]=rnd()*8; dustP[i*3+2]=(rnd()-.5)*60; }
dustG.setAttribute('position', new THREE.BufferAttribute(dustP,3));
const dust = new THREE.Points(dustG, new THREE.PointsMaterial({color:0xd8a070,size:.08,transparent:true,opacity:.7,depthWrite:false})); scene.add(dust);

// ---------- Sincronizzazione con lo stato ----------
const objs = new Map(); // chiave -> {o, sig}
// barra di avanzamento: il riempimento parte dal bordo sinistro della barra vuota, sullo schermo (il centro dello sprite si sposta, non lo sprite)
function bar(){ const g=new THREE.Group();
 const bg=new THREE.Sprite(new THREE.SpriteMaterial({color:0x111111,depthTest:false,transparent:true,opacity:.85})); bg.scale.set(.96,.1,1);
 const fg=new THREE.Sprite(new THREE.SpriteMaterial({color:0xe8823a,depthTest:false})); fg.scale.set(.001,.06,1);
 bg.renderOrder=10; fg.renderOrder=11; g.add(bg,fg); g.userData.fg=fg; return g; }
function setBar(fg,p){ p=Math.max(.002,Math.min(1,p)); fg.scale.x=.9*p; fg.center.set(.5/p,.5); }
function makeBld(b){
 const D=DEF[b.t], w=D.w||1, d=D.d||1, g=new THREE.Group();
 const cx=b.x+w/2, cz=b.y+d/2; g.position.set(cx,hAt(cx,cz),cz);
 if(b.st==='build'){
  const ln=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w*.9,.9,d*.9)), new THREE.LineBasicMaterial({color:0xcfcfc4})); ln.position.y=.45; g.add(ln);
  for(const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]]) cyl(.015,.9,MAT.steel,x*w*.45,0,z*d*.45,g,6);
  g.userData.core = box(w*.6,1,d*.6,MAT.grey,0,0,0,g); g.userData.core.scale.y=.05;
  const br=bar(); br.position.y=1.2; g.add(br); g.userData.bar=br.userData.fg;
 } else {
  B[b.t](g); const red=led(0xff3322,0,1.25,0,g); red.scale.setScalar(2.5); red.visible=false; g.userData.red=red;
 }
 return g;
}
const DSZ={panel:.5,crate:.6,seeds:.5,tank:.75,water:.5,batt:.5};
function makeDeb(d){ const g=new THREE.Group(), m=models.deb?.[d.k];
 if(m){ const c=m.clone(); if(d.k==='tank'){ c.rotation.z=Math.PI/2; } g.add(fit(c, DSZ[d.k], 0, DSZ[d.k])); }
 else if(d.k==='plate'){ const pm=hsh(d.id,2,99)<.6 ? std(0xd6d2ca,.7,.25,{normalMap:metalDetail.nor}) : std(0x2a2a2e,.85,.1); for(let i=0;i<2;i++){ const p=box(.7-i*.2,.035,.5-i*.1,pm,(i-.5)*.15,0,(i-.5)*.1,g); const r=hsh(d.id,3,999); p.rotation.set(r*.4-.2,i*1.3,.25*(i?-1:1)); p.position.y=.1+i*.05; } }
 else DB[d.k](g, hsh(d.id,3,999)); g.rotation.y=hsh(d.id,11,999)*6.28; g.position.set(d.x+.5,hAt(d.x+.5,d.y+.5)-(d.bur?.1:0),d.y+.5);
 if(d.bur){ g.rotation.x=(hsh(d.id,5,99)-.5)*.5; g.rotation.z=(hsh(d.id,6,99)-.5)*.5;   // mezzo sepolto: un cumulo di sabbia intorno
  const m=mesh(new THREE.SphereGeometry(.42,14,8), std(0x9a5032,.97), 0,-.05,0, g); m.scale.set(1.15,.28,1.05); m.rotation.set(-g.rotation.x,0,-g.rotation.z); }
 return g; }
function sync(s){
 const seen=new Set();
 for(const b of s.bld){ const k='b'+b.id, sig=b.st; seen.add(k); let e=objs.get(k);
  if(!e || e.sig!==sig){ if(e) scene.remove(e.o); e={o:makeBld(b),sig}; objs.set(k,e); scene.add(e.o); }
  const u=e.o.userData;
  if(b.st==='build'){ const q=s.q.find(q=>q.id===b.id && q.k==='build'), p=q?q.p/q.h:0; setBar(u.bar,p); u.core.scale.y=.05+p*.6; }
  else { if(u.red) u.red.visible = ((DEF[b.t].kw>0 && b.pw===false) || !!b.fault) && (Date.now()/400|0)%2===0;
   if(u.hot) u.hot.visible = !!b.pw; if(u.led) u.led.visible = (Date.now()/900|0)%3>0;
   if(u.grow){ const cyc=cropCyc(), f=Math.min(1,(b.g||0)/cyc), k=.25+.75*f, rp=b.ready?1+.08*Math.sin(performance.now()/180):1; u.grow.children.forEach(c=>{ if(c.geometry.type==='SphereGeometry') c.scale.set(k*rp,k*.8*rp,k*rp); });
    u.pms.forEach((m,i)=>m.color.setHex(b.ready ? [0xd8a032,0xc0482c,0x9fc03a][i] : 0x3c8f3a)); }
   if(u.crops){ const f=Math.min(1,(b.g||0)/cropCyc()), k=.15+.85*f, rp=b.ready?1+.05*Math.sin(performance.now()/200):1;
    u.crops.forEach(r=>r.scale.set(.85+.15*k, 2.1*k*rp, 1.2+.6*k)); u.fruits.forEach(x=>x.visible=!!b.ready); u.tint.forEach(m=>m.color.setHex(b.ready?0xd8e070:(b.wet??100)<=0?0x9a7448:(b.wet??100)<30?0xd8c890:0xffffff)); }
   const run = b.pw && (DEF[b.t].kw===0 || b.pw), t=performance.now()/1000, O=OUT[b.t];
   if(u.shake){ u.shake.position.x = b.pw ? Math.sin(t*47)*.006 : 0; u.shake.position.z = b.pw ? Math.cos(t*39)*.004 : 0; }
   if(u.spin && b.pw) u.spin.rotation.y += .25;
   if(u.spinZ && b.pw) u.spinZ.rotation.z += .08;
   if(u.drill){ if(b.pw){ u.drill.rotation.y += .3; u.drill.position.y = -.06*(1+Math.sin(t*9))/2; } }
   if(u.track){ const h=s.t%SOL; u.track.rotation.y = -(h-12.3)/12.3*1.1; }
   if(u.bub) u.bub.forEach(p=>{ const k=((t*.7)+p.userData.o)%1; p.visible=!!b.pw; p.position.set(p.userData.x, p.userData.y+k*.5, p.userData.z); p.scale.setScalar(1-k*.6); });
   if(u.tank && O){ u.tank.userData.liq.scale.y = Math.max(.001,.34*Math.min(1,(b.buf||0)/O.cap)); }
   const rd = bldIcon(b); setBubble(b, e.o, !!rd, rd?.ic, rd?.col); }
 }
 for(const d of s.deb){ const k='d'+d.id; seen.add(k); if(!objs.has(k)){ const o=makeDeb(d); objs.set(k,{o,sig:''}); scene.add(o); } }
 for(const [k,e] of objs) if(!seen.has(k)){ scene.remove(e.o); objs.delete(k); }
 for(const [id,sp] of bubbleSpr) if(!s.bld.some(b=>b.id===id&&b.st==='on')) sp.visible=false;
}

// ---------- API ----------
let lastWH='';
function resize(){ const w=innerWidth, h=innerHeight; if(w+'x'+h===lastWH) return; lastWH=w+'x'+h; renderer.setSize(w,h,false); cv.style.width=w+'px'; cv.style.height=h+'px';
 composer.setSize(w,h); composer.setPixelRatio(Math.min(2, devicePixelRatio||1)); const a=w/h; cam.left=-viewH*a/2; cam.right=viewH*a/2; cam.top=viewH/2; cam.bottom=-viewH/2; cam.updateProjectionMatrix(); }
addEventListener('resize', resize);
// iPhone: dopo una rotazione le misure arrivano in ritardo, si ricontrolla un paio di volte
addEventListener('orientationchange', () => { setTimeout(resize, 150); setTimeout(resize, 600); });
window.visualViewport?.addEventListener('resize', resize);
new ResizeObserver(() => resize()).observe(document.documentElement);
const ray=new THREE.Raycaster(), plane=new THREE.Plane(new THREE.Vector3(0,1,0),0), tmp=new THREE.Vector3();
function placeCam(){ cam.position.copy(target).add(OFF); cam.lookAt(target); cam.updateMatrixWorld(); }
V.pickShip = (sx,sy) => { placeCam(); ray.setFromCamera(new THREE.Vector2(sx/innerWidth*2-1, -(sy/innerHeight)*2+1), cam);
 let best=null; for(const w of wreckParts){ const h=ray.intersectObject(w.g,true)[0]; if(h && (!best||h.distance<best.d)) best={d:h.distance,k:w.k}; } return best?.k||null; };
V.pick = (sx,sy) => { placeCam(); ray.setFromCamera(new THREE.Vector2(sx/innerWidth*2-1, -(sy/innerHeight)*2+1), cam); return ray.ray.intersectPlane(plane,tmp) ? {x:tmp.x, y:tmp.z} : {x:-1,y:-1}; };
V.pan = (dx,dy) => { const upp = viewH/cam.zoom/innerHeight; target.x += (-dx - dy*2)*upp/Math.SQRT2; target.z += (dx - dy*2)*upp/Math.SQRT2;
 target.x=Math.max(-5,Math.min(48,target.x)); target.z=Math.max(-5,Math.min(48,target.z)); };
V.zoomAt = (sx,sy,f) => { const a=V.pick(sx,sy); cam.zoom=Math.max(.45,Math.min(3,cam.zoom*f)); cam.updateProjectionMatrix(); const b=V.pick(sx,sy); target.x+=a.x-b.x; target.z+=a.y-b.y; };
V.getZoom = () => cam.zoom;
V.center = (x,y) => { target.set(x,0,y); };
V.setGhost = (type,x,y,ok) => {
 if(!type){ ghost.visible=false; return; }
 const D=DEF[type], w=D.w||1, d=D.d||1;
 if(type!==ghostType){ if(ghostModel) ghost.remove(ghostModel); ghostModel=new THREE.Group(); B[type](ghostModel);
  ghostModel.traverse(o=>{ if(o.isMesh){ o.material=o.material.clone(); o.material.transparent=true; o.material.opacity=.55; o.castShadow=false; } }); ghost.add(ghostModel); ghostType=type; }
 ghostPad.scale.set(w,1,d); ghostPad.material.color.set(ok?0x5cc28a:0xea5a50); ghostPad.position.y=.03;
 ghost.position.set(x+w/2,hAt(x+w/2,y+d/2),y+d/2); ghost.visible=true;
};
V.setSel = r => { if(!r){ selLine.visible=false; return; }
 const p=selLine.geometry.attributes.position, pts=[[r.x,r.y],[r.x+r.w,r.y],[r.x+r.w,r.y+r.d],[r.x,r.y+r.d]];
 pts.forEach(([x,z],i)=>p.setXYZ(i,x,hAt(x,z)+.04,z)); p.needsUpdate=true; selLine.visible=true; };

const C = { day:new THREE.Color(0xcfa27a), dusk:new THREE.Color(0x6e5a6a), night:new THREE.Color(0x0c0f1a), storm:new THREE.Color(0xa86f45), sunHi:new THREE.Color(0xfff0dc), sunLo:new THREE.Color(0xff9a5a) };
const tc=new THREE.Color(); let lastT=performance.now(), prevA={x:0,y:0}, walkPh=0, heading=0, lastStep=0;
// impronte: restano sul terreno (su Marte non c'è pioggia a cancellarle, solo il vento)
const fpTex = (() => { const c=document.createElement('canvas'); c.width=32; c.height=64; const x=c.getContext('2d'); x.fillStyle='rgba(25,10,4,.75)';
 x.beginPath(); x.ellipse(16,20,9,15,0,0,6.283); x.fill(); x.beginPath(); x.ellipse(16,50,7,10,0,0,6.283); x.fill();
 x.strokeStyle='rgba(10,4,2,.5)'; x.lineWidth=2; for(let y=8;y<60;y+=6){ x.beginPath(); x.moveTo(8,y); x.lineTo(24,y); x.stroke(); } return new THREE.CanvasTexture(c); })();
const FPN=260, fpMesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(.17,.3).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({map:fpTex, transparent:true, depthWrite:false, opacity:.9, polygonOffset:true, polygonOffsetFactor:-4}), FPN);
fpMesh.count=0; fpMesh.renderOrder=1; fpMesh.frustumCulled=false; scene.add(fpMesh); let fpI=0; const fpM=new THREE.Matrix4(), fpQ=new THREE.Quaternion(), fpS=new THREE.Vector3(1,1,1);
function footprint(x,z,ang,side){ const ox=Math.cos(ang)*.07*side, oz=-Math.sin(ang)*.07*side, px=x+ox, pz=z+oz;
 fpQ.setFromAxisAngle(new THREE.Vector3(0,1,0), ang); fpM.compose(new THREE.Vector3(px, hAt(px,pz)+.07, pz), fpQ, fpS);
 fpMesh.setMatrixAt(fpI, fpM); fpI=(fpI+1)%FPN; fpMesh.count=Math.min(FPN, fpMesh.count+1); fpMesh.instanceMatrix.needsUpdate=true; kick(px,pz); }
// sbuffi di polvere sollevati dagli stivali
const kicks=[]; for(let i=0;i<14;i++){ const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:puffTex[i%3], color:0xc08060, transparent:true, depthWrite:false, opacity:0})); sp.renderOrder=2; scene.add(sp); kicks.push({sp, age:9}); }
let kickI=0; function kick(x,z){ const k=kicks[kickI++%kicks.length]; k.age=0; k.x=x; k.z=z; k.y=hAt(x,z); }
function updKicks(dt){ for(const k of kicks){ if(k.age>1.2){ k.sp.material.opacity=0; continue; } k.age+=dt; const a=k.age/1.2;
 k.sp.position.set(k.x, k.y+.05+a*.18, k.z); k.sp.scale.setScalar(.12+a*.35); k.sp.material.opacity=.35*(1-a)*(1-a); } }
V.render = () => {
 const s=getS(), now=performance.now(), dt=Math.min(.1,(now-lastT)/1000); lastT=now; const t=now/1000;
 updFloats(dt); updBeacon(t);
 const h = s.t % SOL, SF = sunF(), storm = s.storm.on;
 // sole
 const ang = Math.PI*(h-6)/12.33, sy=Math.sin(ang);
 sun.position.set(target.x - Math.cos(ang)*45, Math.max(2, sy*50), target.z + 18);
 sun.target.position.copy(target); sun.shadow.camera.updateProjectionMatrix();
 sun.intensity = 3.2*Math.max(0,SF)*(storm?.3:1);
 sun.color.copy(C.sunLo).lerp(C.sunHi, Math.min(1,SF*1.6));
 // cielo e nebbia
 if(SF>.25) tc.copy(C.dusk).lerp(C.day, Math.min(1,(SF-.25)/.35)); else tc.copy(C.night).lerp(C.dusk, SF/.25);
 if(storm) tc.lerp(C.storm, .6*(SF>.05?1:.3));
 scene.background = tc; scene.fog.color.copy(tc); scene.fog.near = storm?55:90; scene.fog.far = storm?120:180;
 hemi.intensity = .6 + .7*SF; hemi.color.setHex(SF>.1?0xd9b291:0x4a5a80); hemi.groundColor.setHex(SF>.1?0x5a3020:0x1a1520);
 // modulo
 const night = 1-Math.min(1,SF*3);
 hab.visible = !!s.hab.x;
 if(s.hab.x){ doorLight.position.set(HAB.x+1.7, hab.position.y+1.2, HAB.y+HAB.d+.6); habStatus.position.set(HAB.x+HAB.w-.2, hab.position.y+hab.userData.h+.2, HAB.y+1); }
 else { const d=SHIP.door, f=SHIP.F; doorLight.position.set(d.x, hAt(d.x,d.y)+1.3, d.y); habStatus.position.set(f.x, hAt(f.x,f.y)+2.3, f.y); }
 doorLight.intensity = s.hab.sealed && s.pow?.hab ? night*3.5 : 0;
 bags.visible = s.hab.ins && !!s.hab.x; if(capBags) capBags.visible = s.hab.ins;
 habStatus.material.color.setHex(!s.hab.sealed ? 0xff4433 : s.pow?.hab ? 0x55ff88 : 0xffaa33); habStatus.material.color.multiplyScalar(4);
 habStatus.visible = false;
 // serra (solo la prima ha la luce vera)
 const gh = s.bld.find(b=>b.t==='green'&&b.st==='on'&&b.pw);
 if(gh){ ghLight.position.set(gh.x+1,hAt(gh.x+1,gh.y+1)+.6,gh.y+1); ghLight.intensity=night*5; } else ghLight.intensity=0;
 sync(s); updateCables(s); updCabin(s, night);
 // relitto
 { const wind=storm?2.2:.45, lit=.3+.7*SF;
  smoke.forEach(m=>{ const k=((t/m.life)+m.o)%1, age=k*m.life, rise=Math.sqrt(age)*1.6*m.big;
   m.sp.position.set(m.src.x+age*wind*.55+m.dx*age*.3, m.src.y+rise, m.src.z+age*wind*.2+m.dz*age*.3);
   m.sp.scale.setScalar((.6+k*4.6)*m.big); m.sp.material.rotation+=m.spin*dt;
   m.sp.material.color.copy(smokeDark).lerp(smokeLight,Math.min(1,k*1.6)).multiplyScalar(lit);
   m.sp.material.opacity=(storm?.35:.5)*(.4+.6*SF)*Math.min(1,k*8)*Math.pow(1-k,1.4); });
  // scintille: brevi raffiche casuali in un punto qualsiasi del relitto
  if(t>burstAt && hullPts.length){ burstT=t; burstAt=t+1.5+Math.random()*5; burstP.copy(hullPts[Math.random()*hullPts.length|0]);
   sparks.forEach(p=>{ p.p.copy(burstP); p.v.set((Math.random()-.5)*2.4, .6+Math.random()*1.8, (Math.random()-.5)*2.4); p.life=.35+Math.random()*.6; }); }
  const ba=t-burstT, fdt=Math.min(dt,.05);
  sparks.forEach(p=>{ const k=ba/p.life; p.sp.visible=k<1; if(k>=1) return; p.v.y-=3.7*fdt; p.p.addScaledVector(p.v,fdt); p.sp.position.copy(p.p); p.sp.material.opacity=(1-k)*(Math.random()>.25?1:.4); });
  fireLight.position.copy(burstP).y+=.2; fireLight.intensity = ba<.6 ? (1-ba/.6)*(1.5+Math.random())*(.5+night*1.5) : 0; }
 // astronauta
 const a=s.a;
 astro.visible = !s.inside;
 const ax=a.x, az=a.y; astro.position.set(ax, hAt(ax,az), az);
 let inCab=false; if(s.inside && cabin.on && s.q[0]?.k!=='sleep'){ inCab=true; astro.visible=true; cabin.F.localToWorld(astro.position.copy(cabin.astroAt)); }
 const vx=ax-prevA.x, vz=az-prevA.y, mv=Math.hypot(vx,vz); prevA={x:ax,y:az};
 if(mv>.0005 && mv<1){ const want=Math.atan2(vx,vz); let d=want-heading; d=Math.atan2(Math.sin(d),Math.cos(d)); heading+=d*Math.min(1,dt*9);   // svolta morbida
  walkPh += mv/(rig.sk?.cycle || 2*STEP*ASC);   // un ciclo (due passi) ogni 1,05 m: il passo segue la velocità reale, niente piedi che scivolano
  const stepN=Math.floor(walkPh*2); if(stepN!==lastStep){ lastStep=stepN; if(astro.visible) footprint(ax,az,heading,stepN%2?1:-1); } }
 astro.rotation.y = heading; updKicks(dt);
 if(inCab){ const lk=cabin.F.localToWorld(cabin.astroLook.clone()); astro.rotation.y=Math.atan2(lk.x-astro.position.x, lk.z-astro.position.z); }
 const q=s.q[0], tg=q&&tgt(q), working=q&&!a.refill&&tg&&Math.hypot(ax-tg.x,az-tg.y)<.2;
 if(working){ let o=null;   // guarda l'oggetto su cui lavora
  if(q.k==='deb'){ const d=s.deb.find(d=>d.id===q.id); if(d) o={x:d.x+.5,y:d.y+.5}; }
  else if(BLDQ.includes(q.k) && q.id){ const b=s.bld.find(b=>b.id===q.id); if(b) o={x:b.x+(DEF[b.t].w||1)/2, y:b.y+(DEF[b.t].d||1)/2}; }
  else o = tg===SHIP.door ? SHIP.F : SHIP.R;
  if(o){ let d=Math.atan2(o.x-ax,o.y-az)-heading; d=Math.atan2(Math.sin(d),Math.cos(d)); heading+=d*Math.min(1,dt*5); astro.rotation.y=heading; } }
 { const U=spark.userData, pa=spark.geometry.attributes.position.array, ca=spark.geometry.attributes.color.array, fdt=Math.min(dt,.05);
  if(working && astro.visible && Math.random()<.45){ const n=1+(Math.random()*4|0), hx=astro.position.x+Math.sin(astro.rotation.y)*.32, hz=astro.position.z+Math.cos(astro.rotation.y)*.32, hy=astro.position.y+.5;
   for(let j=0;j<n;j++){ const P=U.P[U.i++%U.P.length], a=Math.random()*6.28, sp=.8+Math.random()*2.2; P.p.set(hx,hy,hz); P.v.set(Math.cos(a)*sp, .4+Math.random()*1.6, Math.sin(a)*sp); P.age=0; P.life=.25+Math.random()*.45; } }
  U.P.forEach((P,j)=>{ const o=j*6; if(P.age>=P.life){ for(let q=0;q<6;q++){ pa[o+q]=0; ca[o+q]=0; } return; }
   P.age+=fdt; P.v.y-=3.7*fdt; P.p.addScaledVector(P.v,fdt); if(P.p.y<hAt(P.p.x,P.p.z)+.02){ P.p.y=hAt(P.p.x,P.p.z)+.02; P.v.y*=-.3; P.v.x*=.5; P.v.z*=.5; }
   const k=1-P.age/P.life, L=.035;
   pa[o]=P.p.x; pa[o+1]=P.p.y; pa[o+2]=P.p.z; pa[o+3]=P.p.x-P.v.x*L; pa[o+4]=P.p.y-P.v.y*L; pa[o+5]=P.p.z-P.v.z*L;
   ca[o]=3*k; ca[o+1]=(2.4*k*k); ca[o+2]=1.2*k*k*k; ca[o+3]=1.2*k; ca[o+4]=.4*k*k; ca[o+5]=0; });
  spark.geometry.attributes.position.needsUpdate=true; spark.geometry.attributes.color.needsUpdate=true; }
 animAstro.dt=dt; animAstro(t, !!a.mv, !!working, night); spriteAstro(t, !!a.mv, !!working, astro.rotation.y, SF, dt, walkPh);
 // polvere
 dust.material.opacity = storm?.7:.35; dust.material.size = storm?.08:.035; dustG.setDrawRange(0, storm?dustN:500);
 { const sp=storm?1:.12; for(let i=0;i<dustN;i++){ dustP[i*3]+=dt*(3+(i%5))*sp; dustP[i*3+2]+=dt*.8; if(dustP[i*3]>30){ dustP[i*3]-=60; } if(dustP[i*3+2]>30) dustP[i*3+2]-=60; }
  dustG.attributes.position.needsUpdate=true; dust.position.set(target.x,0,target.z); }
 scene.environmentIntensity = .15 + .6*SF*(storm?.5:1);
 placeCam(); composer.render();
};

resize(); placeCam();
loadModels().then(async ()=>{ V._rig=rig; buildHab(); buildWreck(); buildAstro(); addRocks(); if(!rig.sk) await loadSprites(); V.ready=true; document.getElementById('loading')?.remove(); });
