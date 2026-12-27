/**
 * Reference for the battle effects: every weapon family, pulsar ranges and objectives. See ../../visual-design.md.
 * Mockup code on a plain canvas: it shows the intended look, and is not part of the game (which uses PixiJS).
 * Draw a new weapon here first, next to the existing ones.
 */
import s1 from '../../../src/ships/ship1.json';
import s2 from '../../../src/ships/ship2.json';
import s3 from '../../../src/ships/ship3.json';
import { ENEMIES } from '../../../src/campaign/enemies.ts';
import { hullOf } from './hull.ts';
let W=800,H=430,Z=27;const D=2; type G=CanvasRenderingContext2D; type P=[number,number];
let seed=1; const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}; const rr=(a:number,b:number)=>a+(b-a)*rnd();
const col=(h:number,a:number)=>`rgba(${h>>16},${(h>>8)&255},${h&255},${a})`;
const FIRE=0xff9640,HOT=0xffd9a0,BOLT=0x7ab8ff,ACID=0x6df06a,WEB=0xff7a3c,ELEC=0x8cc4ff;
const BLUE={ink:0x5aa0ff,paint:{metal:[158,166,176],trim:[52,92,170]}},RED={ink:0xff5a4c,paint:{metal:[134,118,112],trim:[170,40,48]}};
type Ship={d:any,side:any,x:number,y:number,h:number};
const h2=(x:number,y:number,k:number)=>{let h=Math.imul((x*374761393+y*668265263)^(k*1274126177),1103515245);h^=h>>>13;h=Math.imul(h,1274126177);return((h^(h>>>16))>>>0)/4294967296};
const ns=(x:number,y:number,k:number)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return(h2(i,j,k)*(1-u)+h2(i+1,j,k)*u)*(1-v)+(h2(i,j+1,k)*(1-u)+h2(i+1,j+1,k)*u)*v};
const fbm=(x:number,y:number,k:number)=>.5*ns(x,y,k)+.3*ns(x*2.1,y*2.1,k+1)+.2*ns(x*4.3,y*4.3,k+2);
const sm=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
function sky(g:G){const f=g.createLinearGradient(0,0,W,H*.4);f.addColorStop(0,'#16343c');f.addColorStop(.5,'#1a2433');f.addColorStop(1,'#341632');g.fillStyle=f;g.fillRect(0,0,W,H);seed=7;for(let i=0;i<90;i++){g.fillStyle=col(0xdcecff,rr(.2,.8));g.beginPath();g.arc(rr(0,W),rr(0,H),.4+rnd()**6*1.5,0,7);g.fill()}}
const HC=new Map<string,any>();const IRON:any={b:[98,122,156],r:[156,96,76]};
function hull(s:Ship){const k=s.d.id+(s.side===BLUE?'b':'r');if(!HC.has(k))HC.set(k,hullOf(s.d,IRON[s.side===BLUE?'b':'r']));return HC.get(k)}
function ship(g:G,s:Ship,nu=false){const o=hull(s);g.save();g.translate(s.x,s.y);g.rotate(s.h);g.scale(.3/o.scale,.3/o.scale);g.imageSmoothingQuality='high';g.drawImage(o.c,-(o.cx-o.x)*o.scale,-(o.cy-o.y)*o.scale);g.restore()}
function glow(g:G,x:number,y:number,r:number,c:number,a:number){const f=g.createRadialGradient(x,y,0,x,y,r);for(const[t,k]of[[0,1],[.15,.85],[.4,.28],[1,0]])f.addColorStop(t,col(c,k*a));g.fillStyle=f;g.beginPath();g.arc(x,y,r,0,7);g.fill()}
const line=(g:G,p:P[])=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y))};
const st=(g:G,w:number,c:number,a:number)=>{g.lineWidth=w;g.strokeStyle=col(c,a);g.lineCap=g.lineJoin='round';g.stroke()};
const add=(g:G,f:()=>void)=>{g.save();g.globalCompositeOperation='lighter';f();g.restore()};
const disc=(g:G,x:number,y:number,r:number)=>{g.beginPath();g.arc(x,y,r,0,7)};

const INK=0xdfe9f2,R90=Math.PI/2;
function frac(a:P,b:P,rough:number):P[]{let p=[a,b];for(let i=0;i<5;i++){const q:P[]=[p[0]];for(let k=1;k<p.length;k++){const[u,v]=[p[k-1],p[k]],dx=v[0]-u[0],dy=v[1]-u[1],o=(rnd()-.5)*rough;q.push([(u[0]+v[0])/2-dy*o,(u[1]+v[1])/2+dx*o],v)}p=q}return p}
function cArc(g:G,p:P[],w:number,a:number){for(const[k,q]of[[6,.06],[2.6,.22]]){line(g,p);st(g,w*k,ELEC,q*a)}line(g,p);st(g,w,0xdcecff,a)}
/** A plasma web that nothing is touching. */
const calm={
 web(g:G,x:number,y:number,c:number){add(g,()=>{const R=4,k:P[][]=[[[x,y]],[],[]];for(let i=0;i<5;i++){const t=i*1.257+rr(-.2,.2);k[1].push([x+Math.cos(t)*R*.5,y+Math.sin(t)*R*.5])}for(let i=0;i<10;i++){const t=i*.628+rr(-.1,.1);k[2].push([x+Math.cos(t)*R*.96,y+Math.sin(t)*R*.96])}const f=g.createRadialGradient(x,y,0,x,y,R*1.06);f.addColorStop(0,col(ELEC,.07));f.addColorStop(.8,col(ELEC,.05));f.addColorStop(.95,col(c,.2));f.addColorStop(1,col(c,0));g.fillStyle=f;disc(g,x,y,R*1.06);g.fill();const j=(a:P,b:P)=>cArc(g,frac(a,b,.3),.035,.4);k[1].forEach((p,i)=>{j(k[0][0],p);j(p,k[1][(i+1)%5]);j(p,k[2][i*2]);j(p,k[2][(i*2+1)%10])});for(const p of k.flat())glow(g,p[0],p[1],.3,ELEC,.55)})},
};
function pen(g:G,p:P[],w:number,c:number,a:number){const q:P[]=[];for(let i=0;i<p.length-1;i++){const[u,v]=[p[i],p[i+1]],n=Math.max(1,Math.round(Math.hypot(v[0]-u[0],v[1]-u[1])/1.2));for(let k=i?1:0;k<=n;k++)q.push([u[0]+(v[0]-u[0])*k/n+rr(-.04,.04),u[1]+(v[1]-u[1])*k/n+rr(-.04,.04)])}line(g,q);st(g,w,c,a)}
function zone(g:G,x:number,y:number,w:number,h:number,c:number,part:number){const l=x-w/2,t=y-h/2;g.save();g.beginPath();g.rect(l,t,w,h);g.clip();g.fillStyle=col(c,.045);g.fillRect(l,t,w,h);g.fillStyle=col(c,.1);g.fillRect(l,t+h*(1-part),w,h*part);for(let i=-h;i<w;i+=.9)pen(g,[[l+i,t+h],[l+i+h,t]],.05,c,.13);g.restore();for(const[a,b]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const X=x+a*w/2,Y=y+b*h/2;pen(g,[[X-a*1.5,Y],[X,Y],[X,Y-b*1.5]],.15,c,.85)}}
function crate(g:G,x:number,y:number,r:number,s=1){g.save();g.translate(x,y);g.rotate(r);g.scale(s,s);g.fillStyle='#8d8570';g.fillRect(-.5,-.5,1,1);g.fillStyle='#a9a088';g.fillRect(-.42,-.42,.84,.84);g.strokeStyle='#4d4736';g.lineWidth=.07;g.strokeRect(-.5,-.5,1,1);line(g,[[-.22,0],[0,.22],[.22,0]]);st(g,.09,0x4d4736,1);line(g,[[0,-.25],[0,.2]]);st(g,.09,0x4d4736,1);g.restore()}
function flag(g:G,x:number,y:number,c:number,s=1){line(g,[[x,y+1.1*s],[x,y-1.1*s]]);st(g,.13*s,INK,1);g.beginPath();g.moveTo(x,y-1.1*s);g.lineTo(x+1.5*s,y-.6*s);g.lineTo(x,y-.1*s);g.closePath();g.fillStyle=col(c,1);g.fill();st(g,.06*s,INK,.8)}
const label=(g:G,x:number,y:number,t:string)=>{g.font='600 .62px system-ui';g.textAlign='center';g.fillStyle='#dfe9f2';g.fillText(t,x,y)};
// light and soot that follow the plates of a hull
function onHull(g:G,s:Ship,f:(q:G)=>void,soot=false){const c=document.createElement('canvas');c.width=W*D;c.height=H*D;const q=c.getContext('2d')!;q.scale(D*Z,D*Z);
 if(soot){f(q)}else{ship(q,s);q.globalCompositeOperation='multiply';const l=document.createElement('canvas');l.width=c.width;l.height=c.height;const m=l.getContext('2d')!;m.fillStyle='#000';m.fillRect(0,0,l.width,l.height);m.scale(D*Z,D*Z);m.globalCompositeOperation='lighter';f(m);q.save();q.setTransform(1,0,0,1,0,0);q.drawImage(l,0,0);q.restore()}
 q.globalCompositeOperation='destination-in';ship(q,s);g.save();if(!soot)g.globalCompositeOperation='lighter';for(let i=0;i<(soot?1:2);i++)g.drawImage(c,0,0,W/Z,H/Z);g.restore()}
const EMBER=0xff7a2a,PALE=0xa9cdf0,OLIVE=0x9be35a,TB=0x7fa6cf,TR=0xd08a6c;
const fit={
 scorch(g:G,s:Ship,x:number,y:number,r:number,hot=0){onHull(g,s,q=>{for(let i=0;i<9;i++){const t=rr(0,6.28),k=rr(0,.55)*r,z=r*rr(.35,.8),f=q.createRadialGradient(x+Math.cos(t)*k,y+Math.sin(t)*k,0,x+Math.cos(t)*k,y+Math.sin(t)*k,z);f.addColorStop(0,'rgba(10,8,8,.4)');f.addColorStop(1,'rgba(10,8,8,0)');q.fillStyle=f;q.fillRect(x-9,y-9,18,18)}},true);if(hot)onHull(g,s,q=>glow(q,x,y,r*1.5,EMBER,hot))},
 sparks(g:G,x:number,y:number,a:number,n:number,c:number,l=1){add(g,()=>{for(let i=0;i<n;i++){const t=a+rr(-1,1),k=rr(.1,.5)*l,z=k+rr(.12,.6)*l;line(g,[[x+Math.cos(t)*k,y+Math.sin(t)*k],[x+Math.cos(t)*z,y+Math.sin(t)*z]]);st(g,rr(.03,.06),c,rr(.4,.95))}})},
 fire(g:G,s:Ship,x:number,y:number,c:number){onHull(g,s,q=>glow(q,x,y,1.8,c,.95));add(g,()=>{glow(g,x,y,.42,c,.7);glow(g,x,y,.16,0xfff4e4,.9)})},
 slug(g:G,x:number,y:number,h:number,l:number){const s=Math.sin(h),c=-Math.cos(h);add(g,()=>{for(let k=0;k<5;k++){line(g,[[x-s*l*(1-k/5),y-c*l*(1-k/5)],[x,y]]);st(g,.09+.03*k,EMBER,.2)}line(g,[[x-s*l*.3,y-c*l*.3],[x,y]]);st(g,.15,0xffd9a8,.95);glow(g,x,y,.45,EMBER,.45)})},
 rocket(g:G,x:number,y:number,h:number,team:any,long:number,len=.5,acid=false){const s=Math.sin(h),c=-Math.cos(h),bx=x-s*len,by=y-c*len;
  for(let i=46;i>0;i--){const t=i/46,q=t*long,w=(.1+t*.36)*(len/.5),o=rr(-1,1)*w*.6,px=bx-s*q-c*o,py=by-c*q+s*o,f=g.createRadialGradient(px,py,0,px,py,w*1.5),k=acid?0x8b9560:0x8a8782;f.addColorStop(0,col(k,.13*(1-t)));f.addColorStop(1,col(k,0));g.fillStyle=f;disc(g,px,py,w*1.5);g.fill()}
  add(g,()=>{glow(g,bx,by,len*.95,acid?OLIVE:EMBER,.7);glow(g,bx-s*len*.2,by-c*len*.2,len*.38,0xfff0d8,.95)});
  line(g,[[bx,by],[x+s*len*.5,y+c*len*.5]]);st(g,len*.46,0x2a2a2e,1);st(g,len*.3,team===BLUE?0x6f9bd6:0xcf6a4c,1);line(g,[[x+s*len*.42,y+c*len*.42],[x+s*len*.52,y+c*len*.52]]);st(g,len*.3,acid?OLIVE:0xd8b48c,1)},
 beam(g:G,s:Ship,a:P,b:P,t:Ship){fit.fire(g,s,a[0],a[1],PALE);add(g,()=>{line(g,[a,b]);st(g,.3,PALE,.09);st(g,.11,PALE,.4);st(g,.04,0xf6faff,.95)});fit.scorch(g,t,b[0]+.2,b[1],.8);onHull(g,t,q=>glow(q,b[0],b[1],1.7,EMBER,.9));add(g,()=>glow(g,b[0],b[1],.3,0xfff2dc,.95));fit.sparks(g,b[0],b[1],Math.atan2(a[1]-b[1],a[0]-b[0]),9,0xffc890)},
 bolt(g:G,s:Ship,a:P,b:P,t:Ship){fit.fire(g,s,a[0],a[1],PALE);onHull(g,t,q=>glow(q,b[0],b[1],3.6,PALE,1));fit.scorch(g,t,b[0],b[1],.7);add(g,()=>{const p=frac(a,b,.4);cArc(g,p,.075,.95);for(const at of[9,20]){const v=p[at],u=Math.atan2(b[1]-a[1],b[0]-a[0])+(rnd()<.5?-1:1)*rr(.5,.9),l=rr(.6,1);cArc(g,frac(v,[v[0]+Math.cos(u)*l,v[1]+Math.sin(u)*l],.5),.03,.5)}glow(g,b[0],b[1],.3,0xffffff,.85)});onHull(g,t,q=>{for(let i=0;i<4;i++){const u=Math.atan2(b[1]-a[1],b[0]-a[0])+rr(-1.2,1.2),l=rr(1.2,2.4),p=frac(b,[b[0]+Math.cos(u)*l,b[1]+Math.sin(u)*l],.7);line(q,p);st(q,.13,PALE,1);line(q,p);st(q,.05,0xffffff,1)}})},
 acid(g:G,cs:P[],t:Ship,team:number){const k=document.createElement('canvas');k.width=W;k.height=H;const q=k.getContext('2d')!,im=q.createImageData(W,H);for(let j=0;j<H;j++)for(let i=0;i<W;i++){const x=i/Z,y=j/Z;let d=9;for(const[a,b]of cs)d=Math.min(d,Math.hypot(x-a,y-b)/3);if(d>1.2)continue;const e=d+(fbm(x*.7,y*.7,4)-.5)*.12,w=sm(.25,.8,fbm(x*.42+fbm(x*.35,y*.35,11)*1.3,y*.42+fbm(x*.35+5,y*.35,12)*1.3,20)),a=sm(1.02,.74,e)*(.08+.34*w)+.12*Math.exp(-(((e-.9)/.08)**2)),own=.13*Math.exp(-(((e-1.02)/.05)**2)),m=own/(own+a+1e-6),o=(j*W+i)*4,c=[70+75*w,142+100*w,54+38*w];for(let z=0;z<3;z++)im.data[o+z]=c[z]+(((team>>(16-8*z))&255)-c[z])*m;im.data[o+3]=255*Math.max(a,own)}q.putImageData(im,0,0);g.drawImage(k,0,0,W/Z,H/Z);return()=>{onHull(g,t,z=>{for(let i=0;i<16;i++){const c=cs[i%cs.length];glow(z,c[0]+rr(-2.2,2.2),c[1]+rr(-2.2,2.2),rr(.25,.7),OLIVE,.75)}});for(let i=0;i<4;i++){const c=cs[i%cs.length];fit.scorch(g,t,c[0]+rr(-1.6,1.6),c[1]+rr(-1.6,1.6),.45)}g.save();g.globalAlpha=.22;g.drawImage(k,0,0,W/Z,H/Z);g.restore();add(g,()=>{for(const[x,y]of cs)for(let i=0;i<5;i++){const u=rr(0,6.28),v=Math.sqrt(rnd())*2.4;glow(g,x+Math.cos(u)*v,y+Math.sin(u)*v,rr(.12,.24),OLIVE,.55)}})}},
 blast(g:G,t:Ship,x:number,y:number,r:number,a:number){fit.scorch(g,t,x,y,r*.55);onHull(g,t,q=>glow(q,x,y,r*1.7,EMBER,1));for(let i=0;i<14;i++){const u=rr(0,6.28),k=rr(.2,.75)*r,z=r*rr(.18,.34),X=x+Math.cos(u)*k,Y=y+Math.sin(u)*k,f=g.createRadialGradient(X,Y,0,X,Y,z);f.addColorStop(0,'rgba(70,62,58,.4)');f.addColorStop(1,'rgba(70,62,58,0)');g.fillStyle=f;disc(g,X,Y,z);g.fill()}add(g,()=>{glow(g,x,y,r*.6,EMBER,.85);glow(g,x,y,r*.24,0xfff0d8,.95)});fit.sparks(g,x,y,a,16,0xffc890,r*.6)},
};
const R3=(x:number,y:number)=>({d:s3,side:RED,x,y,h:-R90}),B1=(x:number,y:number,h=R90)=>({d:s1,side:BLUE,x,y,h}),R2=(x:number,y:number,h=-R90)=>({d:s2,side:RED,x,y,h}),B2=(x:number,y:number,h=R90)=>({d:s2,side:BLUE,x,y,h});
type Bub={x:number,y:number,r:number};
const SB=0x7fb2e8,SR=0xe8745c;
/** Every range: a thin rim and one step of tint per layer. The shared outside edge: one strong line. */
function ranges(g:G,bs:Bub[],c:number){const k=document.createElement('canvas'),q0=2;k.width=W*q0;k.height=H*q0;const q=k.getContext('2d')!,im=q.createImageData(k.width,k.height),z=Z*q0;
 for(let j=0;j<k.height;j++)for(let i=0;i<k.width;i++){const x=i/z,y=j/z;let out=1e9,layers=0,rim=0;for(const b of bs){const e=Math.hypot(x-b.x,y-b.y)-b.r;out=Math.min(out,e);if(e<0){layers++;rim=Math.max(rim,.1*sm(-1.1,0,e))}rim=Math.max(rim,.34*Math.exp(-((e/.045)**2)))}
  if(out>.6)continue;const n=.8+.2*sm(.3,.7,ns(x*.6,y*.6,31)),edge=.85*n*Math.exp(-((out/.075)**2))+.2*Math.exp(-((out/.28)**2)),a=Math.min(.95,Math.max(edge,(out<0?rim:0)+layers*.035)),o=(j*k.width+i)*4,l=edge>.4?.25*edge:0;for(let t=0;t<3;t++){const v=(c>>(16-8*t))&255;im.data[o+t]=v+(255-v)*l}im.data[o+3]=255*a}
 q.putImageData(im,0,0);g.drawImage(k,0,0,W/Z,H/Z)}
/** Where a ship's pulsars are, from its drawing. `grow` is how far each bubble has opened. */
function bubbles(s:Ship,grow:number[]=[1]):Bub[]{const o=hull(s),ps=s.d.blocks.filter((b:any)=>b.type==='pulsar');return ps.map((b:any,i:number)=>{const u=(b.x+b.w/2-o.cx)*.3,v=(b.y+b.h/2-o.cy)*.3;return{x:s.x+u*Math.cos(s.h)-v*Math.sin(s.h),y:s.y+u*Math.sin(s.h)+v*Math.cos(s.h),r:((b.mark??1)===2?7:5)*grow[i%grow.length]}})}
const emit=(g:G,s:Ship,bs:Bub[],c:number)=>onHull(g,s,q=>bs.forEach(b=>glow(q,b.x,b.y,1.4,c,.75)));
const lay=(g:G,s:Ship,c:number,grow?:number[])=>{const bs=bubbles(s,grow);ranges(g,bs,c);return()=>{ship(g,s);emit(g,s,bs,c)}};
const SD={...ENEMIES.compass} as any;
const goals=(g:G)=>{zone(g,9,8,10,9.4,SB,.6);zone(g,51,8,9,9.4,SR,1);
 g.save();g.translate(30,8);g.rotate(Math.PI/4);zone(g,0,0,7.6,7.6,INK,0);g.fillStyle=col(SB,.2);g.fillRect(-3.8,1.2,7.6,2.6);g.restore();
 const cs:P[]=[[39.6,11.4],[41.8,9.8]];const hit=R2(40.6,10.4,0),over=fit.acid(g,cs,hit,0x5aa0ff);
 for(const[x,y,r]of[[5.6,4.9,.1],[7,4.7,-.2],[5.7,6.2,.3]])crate(g,x,y,r,1.05);
 ship(g,{d:s1,side:BLUE,x:11,y:8.8,h:R90});for(const x of[7.4,6.2])crate(g,x,8.8,.05,.9);line(g,[[8.8,8.8],[6,8.8]]);st(g,.05,INK,.6);
 const foe=R2(30,8,.3),own=B1(23.2,4.8,R90+.25);ship(g,foe);ship(g,own);
 ship(g,hit);over();
 flag(g,51,8,0xd8434a,1.5);ship(g,{d:s1,side:RED,x:42,y:3.6,h:-R90});flag(g,42.4,2.9,0x4f8fe8,.95);
 for(const x of[26,27.2])fit.slug(g,x,x*.25-.95,R90+.25,1.2);fit.bolt(g,foe,[28.6,9.3],[24.9,6],own);
 label(g,9,14,'Unload area: 60% delivered');label(g,30,14.6,'Capture point: being taken');label(g,51,14,'Flag base');label(g,41,1.2,'Red ship carrying the blue flag')};
const guns=(g:G)=>{const a=B1(5,4),b=B1(5,12),t=R3(24.2,8);[a,b,t].forEach(s=>ship(g,s));fit.fire(g,a,7,4,EMBER);for(const[x,y]of[[10,3.9],[13.2,4.6],[16.2,5.2]])fit.slug(g,x,y,R90+.2,1.5);fit.scorch(g,t,19.4,6.7,.7,.9);fit.sparks(g,19.1,6.6,Math.PI,8,0xffc890);fit.fire(g,t,18.9,8.4,EMBER);for(let i=0;i<8;i++){const u=-R90+(i-3.5)*.085,r=3+rr(0,2);fit.slug(g,18.2+Math.sin(u)*r,8.4-Math.cos(u)*r,u,.8)}fit.beam(g,b,[7,12],[19.6,9.9],t)};
const area=(g:G)=>{const a=B1(4.6,5),t=R2(22.6,5.4),b=R2(18.8,12.2),v=B1(9.6,12),over=fit.acid(g,[[21.4,4.8],[23.4,6.6]],t,0x5aa0ff);[a,t,b,v].forEach(s=>ship(g,s));over();fit.rocket(g,14.4,4,R90,BLUE,4.4,.5,true);fit.rocket(g,11,6.6,R90,BLUE,3.4,.75);fit.bolt(g,b,[16.6,12.1],[11.6,11.5],v);fit.blast(g,b,19.4,10.6,2.3,-1.6)};
const pulsar=(g:G)=>{const s={d:s2,side:RED,x:15,y:9.5,h:0};lay(g,s,SR)()};
const web=(g:G)=>{const v=B1(16,10,-R90);ship(g,v);calm.web(g,15.4,6.2,SR);onHull(g,v,q=>glow(q,15.4,8.4,2.6,PALE,.8))};
/** Replace this scene with the weapon you are designing. */
const yours=(g:G)=>{const a=B1(6,8),t=R2(23,8);ship(g,a);ship(g,t);fit.fire(g,a,8,8,EMBER);fit.slug(g,15,8,R90,1.5)};
const compass=(g:G)=>{lay(g,{d:SD,side:RED,x:15,y:9.5,h:0},SR)()};

type Scene={name:string,wide?:boolean,h?:number,f:(g:G)=>void};
const SCENES:Scene[]=[{name:'Your weapon goes here',f:yours},{name:'Fire and electricity: cannon, shotgun, laser',f:guns},{name:'Acid, rockets, lightning, explosion',f:area},{name:'Plasma web',f:web},{name:'Pulsars, four on one ship',h:520,f:pulsar},{name:'Pulsars, two on one ship',h:520,f:compass},{name:'Objectives',wide:true,f:goals}];
const host=document.getElementById('scenes')!;
SCENES.forEach((r,i)=>{const box=document.createElement('figure'),t=document.createElement('figcaption'),c=document.createElement('canvas');if(r.wide)box.style.gridColumn='1/-1';t.textContent=r.name;W=r.wide?1614:800;H=r.h??430;c.width=W*D;c.height=H*D;c.style.width=W+'px';const g=c.getContext('2d')!;g.scale(D,D);sky(g);g.scale(Z,Z);seed=60+i;r.f(g);box.append(t,c);host.append(box)});
