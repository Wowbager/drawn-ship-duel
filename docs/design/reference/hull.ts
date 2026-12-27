/**
 * Reference for the hull style: heatmap, plates, zones and surfaces. See ../../visual-design.md.
 * Mockup code: it shows the intended look, and is not part of the game.
 */
import { cellsOf } from '../../../src/sim/design.ts';
export type RGB=[number,number,number];
export const S=20,PAD=3;
export const sm=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
export const h2=(x:number,y:number,k:number)=>{let h=Math.imul((x*374761393+y*668265263)^(k*1274126177),1103515245);h^=h>>>13;h=Math.imul(h,1274126177);return((h^(h>>>16))>>>0)/4294967296};
const ns=(x:number,y:number,k:number)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return(h2(i,j,k)*(1-u)+h2(i+1,j,k)*u)*(1-v)+(h2(i,j+1,k)*(1-u)+h2(i+1,j+1,k)*u)*v};
export function cv(w:number,h:number):[HTMLCanvasElement,CanvasRenderingContext2D]{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d',{willReadFrequently:true})!]}
/** Component families. Weapons are missing on purpose: they must not show. */
export const ZONES=['plain','power','storage','armour','shield','engine','systems'] as const;
const FAMILY:Record<string,number>={reactor:1,antimatter:1,tank:2,armouredTank:2,armour:3,reactiveArmour:3,energyShield:4,shieldGenerator:4,speedEngine:5,turnEngine:5,titanEngine:5,reloader:6,amplifier:6,rangeExtender:6};
const K=ZONES.length,PLAIN=.17;
function chamfer(D:Float32Array,W:number,H:number){const r=Math.SQRT2;
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(D[i])D[i]=Math.min(D[i],D[i-1]+1,D[i-W]+1,D[i-W-1]+r,D[i-W+1]+r)}
 for(let y=H-2;y>0;y--)for(let x=W-2;x>0;x--){const i=y*W+x;if(D[i])D[i]=Math.min(D[i],D[i+1]+1,D[i+W]+1,D[i+W+1]+r,D[i+W-1]+r)}return D}
function blur(z:Float32Array,W:number,H:number,R:number,times=3){for(let q=0;q<times;q++)for(const[a,b,s,t]of[[H,W,1,W],[W,H,W,1]]){const o:any=new Float32Array(z.length);for(let j=0;j<a;j++){let u=0;for(let i=-R;i<b;i++){if(i+R<b)u+=z[j*t+(i+R)*s];if(i-R-1>=0)u-=z[j*t+(i-R-1)*s];if(i>=0)o[j*t+i*s]=u/(2*R+1)}}z=o}return z}
export function hullOf(d:any,mat:RGB){
 const P=d.hull.flat(),xs=P.map((p:any)=>p[0]),ys=P.map((p:any)=>p[1]),L=Math.min(...xs),T=Math.min(...ys),w=Math.max(...xs)-L,h=Math.max(...ys)-T,mid=L+w/2,ox=L-PAD,oy=T-PAD,W=Math.ceil((w+2*PAD)*S),H=Math.ceil((h+2*PAD)*S),N=W*H;
 // 1. outline. Rounding it also removes the little gun notches at the sides.
 const[,g]=cv(W,H);g.setTransform(S,0,0,S,-ox*S,-oy*S);g.beginPath();for(const p of d.hull){p.forEach(([x,y]:any,i:number)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath()}g.fill();for(const b of d.blocks)if(Math.abs(b.angle??0)>30){const right=b.angle>0;g.clearRect(right?b.x+b.w+.02:b.x-2.02,b.y-.2,2,b.h+.4)}
 const M=g.getImageData(0,0,W,H).data,D=new Float32Array(N);for(let i=0;i<N;i++)D[i]=M[i*4+3]>127?1e4:0;chamfer(D,W,H);let d0=0;for(const v of D)if(v>d0)d0=v;
 const r=Math.min(.62*S,d0*.45),O=new Float32Array(N);for(let i=0;i<N;i++)O[i]=D[i]>r?0:1e4;chamfer(O,W,H);
 const al=new Float32Array(N),E0=new Float32Array(N);let cells=0;for(let i=0;i<N;i++){al[i]=Math.min(1,Math.max(0,r-O[i]+.5));E0[i]=al[i]>.5?1e4:0;if(E0[i])cells+=1/S/S}chamfer(E0,W,H);const E=E0.map(v=>v/S);let deep=0;for(const v of E)if(v>deep)deep=v;
 const at=(x:number,y:number)=>Math.min(H-1,Math.max(0,Math.round((y-oy)*S)))*W+Math.min(W-1,Math.max(0,Math.round((x-ox)*S)));const inside=(x:number,y:number)=>E[at(x,y)]>0;
 // 2. heatmap: every component spreads into its surroundings. Left and right are averaged.
 const q=5,GW=Math.ceil((w+2*PAD)*q),GH=Math.ceil((h+2*PAD)*q),sig=Math.min(1.9,Math.max(.75,.085*Math.sqrt(cells)));let heat:any[]=[];
 for(let k=0;k<K;k++)heat.push(new Float32Array(GW*GH));
 for(const b of d.blocks){const k=FAMILY[b.type];if(!k||b.asleep)continue;for(const[i,j]of cellsOf(b))for(let y=0;y<q;y++)for(let x=0;x<q;x++)heat[k][Math.round((j-oy)*q+y)*GW+Math.round((i-ox)*q+x)]=1}
 heat=heat.map((m,k)=>{if(!k)return m.fill(PLAIN);const b=blur(m,GW,GH,Math.max(1,Math.round(sig*q))),o=new Float32Array(b.length),cx=(mid-ox)*q;for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){const mi=Math.min(GW-1,Math.max(0,Math.round(2*cx-x-1)));o[y*GW+x]=(b[y*GW+x]+b[y*GW+mi])/2}return o});
 const H_=(k:number,x:number,y:number)=>{const u=Math.min(GW-2,Math.max(0,(x-ox)*q-.5)),v=Math.min(GH-2,Math.max(0,(y-oy)*q-.5)),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,m=heat[k],o=j*GW+i;return(m[o]*(1-a)+m[o+1]*a)*(1-b)+(m[o+GW]*(1-a)+m[o+GW+1]*a)*b};
 // 3. plates: irregular, mirrored
 const hw=w/2+.6,PW=Math.ceil(hw*S)+2,PH=Math.ceil((h+1.2)*S),pan=new Int16Array(PW*PH);let id=0,seed=Math.round(w*31+h*17+d.blocks.length);const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296},size=Math.min(9,Math.max(1.6,cells/52));
 const cut=(x0:number,y0:number,x1:number,y1:number)=>{const a=x1-x0,b=y1-y0;if((a*b>size*(.7+.8*rnd())||Math.max(a,b)>3*Math.min(a,b))&&Math.max(a,b)>1){const k=.35+.3*rnd();if(a>b*(.7+.6*rnd())){cut(x0,y0,x0+a*k,y1);cut(x0+a*k,y0,x1,y1)}else{cut(x0,y0,x1,y0+b*k);cut(x0,y0+b*k,x1,y1)}return}id++;for(let y=Math.floor(y0*S);y<Math.min(PH,y1*S);y++)for(let x=Math.floor(x0*S);x<Math.min(PW,x1*S);x++)pan[y*PW+x]=id};
 cut(0,0,hw+.1,h+1.2);const pid=(x:number,y:number)=>pan[Math.min(PH-1,Math.max(0,Math.round((y-T+.6)*S)))*PW+Math.min(PW-1,Math.round(Math.abs(x-mid)*S))];
 // 4. zones: every plate takes the strongest family. Zones that are too small join a neighbour.
 const sum=Array.from({length:id+1},()=>new Float32Array(K)),area=new Float32Array(id+1),near=Array.from({length:id+1},()=>new Map<number,number>());
 for(let y=0;y<H;y+=3)for(let x=0;x<W;x+=3){if(!E[y*W+x])continue;const X=x/S+ox,Y=y/S+oy,p=pid(X,Y);area[p]+=9/S/S;for(let k=0;k<K;k++)sum[p][k]+=H_(k,X,Y);for(const o of[pid(X+3/S,Y),pid(X,Y+3/S)])if(o!==p){near[p].set(o,(near[p].get(o)??0)+1);near[o].set(p,(near[o].get(p)??0)+1)}}
 const zone=Array.from(sum,s=>s.indexOf(Math.max(...s))),least=Math.max(5,cells*.055);
 for(let round=0;round<12;round++){const seen=new Set<number>();let small:number[]|null=null,sa=1e9;for(let p=1;p<=id;p++){if(!area[p]||seen.has(p))continue;const g=[p];seen.add(p);let a=0;for(let i=0;i<g.length;i++){a+=area[g[i]];for(const o of near[g[i]].keys())if(area[o]&&!seen.has(o)&&zone[o]===zone[p]){seen.add(o);g.push(o)}}if(a<least&&a<sa&&g.some(m=>[...near[m].keys()].some(o=>area[o]&&zone[o]!==zone[p]))){small=g;sa=a}}
  if(!small)break;const vote=new Float32Array(K);for(const p of small)for(const[o,n]of near[p])if(area[o]&&zone[o]!==zone[p])vote[zone[o]]+=n;const to=vote.indexOf(Math.max(...vote));for(const p of small)zone[p]=to}
 const Zn=new Uint8Array(N),pp=new Int16Array(N);for(let i=0;i<N;i++)if(E[i]){pp[i]=pid(i%W/S+ox,Math.floor(i/W)/S+oy);Zn[i]=zone[pp[i]]}
 const B=new Float32Array(N).fill(1e4);for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(!E[i]||E[i]<.8||Zn[i]!==Zn[i+1]&&E[i+1]||Zn[i]!==Zn[i+W]&&E[i+W])B[i]=0}chamfer(B,W,H);for(let i=0;i<N;i++)B[i]/=S;
 // 5. overall shape, smoothed so no block shows
 const Rd=deep*.62;let vol:any=new Float32Array(N);for(let i=0;i<N;i++)if(E[i])vol[i]=.5*Rd*Math.sqrt(1-(1-Math.min(1,E[i]/Rd))**2);vol=blur(vol,W,H,Math.round(S*.34));
 // 6. bridge, then one or two large machines at the hottest places of the power and shield zones
 let hx=mid;while(hx<mid+w/2&&E[at(hx+.1,T+h*.5)])hx+=.1;const bw0=2*(hx-mid);const kind=deep>4.5?'tower':bw0>h*.85&&deep<3?'dome':'canopy',fr=Math.min(1.1,Math.max(.45,deep*(kind==='dome'?.24:.21))),fl=kind==='dome'?1:kind==='tower'?.8:1.9;let fy=T+h*.1;while(fy<T+h*.6&&E[at(mid,fy)]<fr+.95)fy+=.1;fy+=fr*fl*.55;if(kind==='dome')fy=Math.max(fy,T+h*.3);const bridge=deep>1.2;
 type Unit={x:number,y:number,r:number,k:number};const units:Unit[]=[];
 for(const k of[1,4,6]){let a=0;for(let p=1;p<=id;p++)if(zone[p]===k)a+=area[p];if(!a)continue;const r=Math.min(k===1?2.7:1.4,Math.max(.6,Math.sqrt(a)*(k===1?.21:.13)));
  for(let n=0;n<1;n++){let best=0,bx=0,by=0;for(let y=T;y<T+h;y+=.2)for(let x=mid;x<mid+w/2;x+=.2){const X=x-mid<r*1.15?mid:x,i=at(X,y);if(Zn[i]!==k||B[i]<r*.92&&!(X===mid&&B[at(mid+.2,y)]>r*.9))continue;if(bridge&&Math.hypot(X-mid,(y-fy)/fl)<fr+r+.35)continue;if(units.some(u=>Math.hypot(u.x-X,u.y-y)<(u.r+r)*1.25))continue;const v=H_(k,X,y)*(X===mid?1.3:1);if(v>best){best=v;bx=X;by=y}}
   if(!best)break;units.push({x:bx,y:by,r,k});if(bx!==mid)units.push({x:2*mid-bx,y:by,r,k})}}
 // 7. paint
 const Z=new Float32Array(N),C=new Float32Array(N*3),mix=(a:RGB,b:RGB,t:number):RGB=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t],bone:RGB=[158,154,142],deck=mix(mat,bone,.2),steel:RGB=[92,92,96],pale=mix(mat,[186,192,194],.42),burnt=mix(mat,[92,70,58],.35);
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x,e=E[i];if(!e)continue;const cx=x/S+ox,cy=y/S+oy,mx=Math.abs(cx-mid),p=pp[i],k=e<.8?0:Zn[i],b=B[i],hq=h2(p,3,7);let z=vol[i],tone=.84+.34*sm(0,1,e/deep),col=deck,dark=0,wear=.42;
  const ln=(pp[i+1]!==p&&mx>.08&&E[i+1])||(pp[i+W]!==p&&E[i+W]);const up=sm(.66,.86,e);z+=.34*up;
  if(e<.8){col=mat;tone*=.6;if((cy*1.15)%1<.09||e>.62)dark=.35}
  else{
   const frame=sm(.05,.3,b),zb=k?frame:0;if(k&&b<.05)dark=.45;
   if(k===0){tone*=.95+.12*hq;z+=.05*hq;if(ln)dark=.42;if(hq>.82&&b>.4){const u=(cy*2.4)%1;if((mx*.8)%1<.55&&u<.4){dark=.4}}}
   else if(k===1){col=mix(deck,steel,.3);tone*=.9+.08*hq;z+=.1*zb;if(ln)dark=.35;if(hq>.55&&b>.35&&(cy*1.7)%1<.3&&(mx*.62)%1>.18&&(mx*.62)%1<.8)dark=.5}
   else if(k===2){ // long tanks lying side by side, held by straps
    const wd=cells>250?1.9:1.25,u=(mx/wd)%1,c=Math.sqrt(Math.max(0,1-(2*u-1)**2));z+=zb*(.42*wd*.5*c-.1);col=mix(mat,bone,.32);tone*=1-.3*zb*(1-c);const v=((cy-T)/(wd*1.7))%1;if(v<.13&&zb>.9){z+=.07;tone*=.8}}
   else if(k===3){ // thick plates overlapping like scales, riveted
    const st=cells>250?2.6:1.7,u=((cy-T)/st+.12*mx/st)%1;z+=zb*(.3*(1-u));col=mix(mat,steel,.12);tone*=1.02-.14*u;wear=.6;if(u<.05)dark=.5;if(u>.1&&u<.2&&(mx*1.5)%1<.2){z+=.06;tone*=1.15}}
   else if(k===4){ // smooth pale skin of six-sided tiles
    const s=.62,a=cx/s,f=cy/s/1.1547,rw=Math.floor(f/1.5*1.1547),hx=((mx/s+(rw&1)*.5)%1+1)%1-.5,hy=(f/1.5*1.1547-rw)-.5,hex=Math.max(Math.abs(hx),Math.abs(hx)*.5+Math.abs(hy)*.75);col=pale;wear=.22;z+=.12*zb;if(hex>.44&&zb>.7)dark=.2;tone*=.98+.05*h2(Math.floor(mx/s+(rw&1)*.5),rw,3)}
   else if(k===5){ // cooling ribs, scorched towards the back
    const u=(cy*1.05)%1;z+=zb*(.2*sm(0,.25,u)*sm(1,.7,u)-.1);col=mix(mat,burnt,sm(T+h*.45,T+h,cy));tone*=.86;if(u<.13)dark=.45;if(Math.abs((mx%2.6)-1.3)<.09){z+=.1;dark=.1}}
   else{col=mix(deck,steel,.45);const u=(mx*1.3)%1,v=(cy*1.3)%1;z+=.12*zb;if(b>.35&&h2(Math.floor(mx*1.3),Math.floor(cy*1.3),4)>.45&&u>.15&&u<.85&&v>.15&&v<.85){z+=.12;tone*=1.08}}
   if(k&&b>.06&&b<.26){tone*=1.05;z+=.05}
  }
  for(const u of units){const dx=Math.abs(cx-u.x),dy=Math.abs(cy-u.y),o=Math.max(dx,dy,(dx+dy)*.73)/u.r;if(o>1.12)continue;
   if(u.k===1){z=vol[i]+.45;col=mix(mat,steel,.5);tone=.95;dark=0;if(o>1.04){dark=.5}else if(o>.8){z+=.28*sm(1.04,.96,o)}else if(o>.72){dark=.55}else if(o>.3){z+=.02;tone=.62;const t=(cy/u.r*4.2+20)%1;if(t<.42)dark=.62;else z+=.08}else{z+=.3*sm(.3,.22,o);tone=.95;if(o<.13){col=[150,112,78];tone=1.05}}}
   else{const R=Math.hypot(dx,dy)/u.r;if(R>1)continue;z=vol[i]+.4;dark=0;col=mix(pale,steel,.4);if(R>.8){z+=.16;tone=.95}else if(R>.68)dark=.5;else{col=u.k===4?[104,128,142]:steel;tone=.8+.35*(1-R);z+=.42*Math.sqrt(1-(R/.7)**2)}}}
  if(bridge){const dx=mx/fr,dy=(cy-fy)/(fr*fl);
   if(kind==='tower'){const bw=1.9,o=Math.max(dx/bw,Math.abs(dy),(dx/bw+Math.abs(dy))*.68);if(o<1.1){z=vol[i]+.4;dark=0;col=deck;tone=1.02;if(o>1){dark=.5}else{z+=.55*sm(1,.86,o);if(dy<-.28&&dy>-.62&&dx<bw*.74){col=[34,46,58];tone=.85+.5*sm(.5,0,Math.abs(dy+.5));if((dx*2.2)%1<.12)dark=.4}else if(dy>.05&&dy<.6&&dx<bw*.5&&(dy*5+5)%1<.35)dark=.4}}}
   else{const taper=kind==='canopy'?1+.28*dy:1,R=Math.hypot(dx/taper,dy);if(R<1.16){dark=0;if(R>1){col=deck;tone=1.05;z=vol[i]+.45}else{col=[36,46,56];z=vol[i]+.4+.4*fr*Math.sqrt(1-R*R);tone=.8+.6*sm(.8,.1,Math.hypot(dx-.1,dy+.4));if(kind==='canopy'&&(Math.abs(dy-.25)<.05||Math.abs(dy+.35)<.05))dark=.35}}}}
  const n=ns(mx*.42,cy*.42,3),m=ns(mx*2,cy*1.2,4),f=ns(mx*6.5,cy*6.5,5);tone*=1-wear*(.55*(1-n)+.28*(1-m)+.17*(1-f));if(wear>.3&&ns(mx*1.4,cy*.45,9)*.65+f*.35>.68)tone*=.84;
  Z[i]=z-dark*.07;for(let c=0;c<3;c++)C[i*3+c]=col[c]*tone*(1-dark)}
 const out=new ImageData(W,H);for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(!E[i])continue;let nx=-(Z[i+1]-Z[i-1])*S*.55,ny=-(Z[i+W]-Z[i-W])*S*.55;if(E[i]<2.1/S){nx*=.3;ny*=.3}const l=Math.hypot(nx,ny,1),nz=1/l;nx/=l;ny/=l;const lt=.18+1.16*Math.max(0,-.3*nx-.48*ny+.82*nz),sh=Math.max(0,-.16*nx-.3*ny+.94*nz)**18*16,ao=.35+.65*sm(0,.45,E[i]);for(let c=0;c<3;c++)out.data[i*4+c]=(C[i*3+c]*lt+sh)*ao;out.data[i*4+3]=255*al[i]}
 const[hc,hg]=cv(W,H);hg.putImageData(out,0,0);const[o,g2]=cv(W,H);g2.setTransform(S,0,0,S,-ox*S,-oy*S);
 for(const b of d.blocks)if(b.type==='speedEngine'||b.type==='titanEngine'){const x=b.x+b.w/2;let y=b.y+b.h-.5;while(inside(x,y)&&y<b.y+b.h+2.2)y+=.1;if(inside(x,y))continue;const a=Math.min(b.w,2.6)*.38,f=g2.createLinearGradient(x-a,0,x+a,0);f.addColorStop(0,'#232324');f.addColorStop(.4,'#76726e');f.addColorStop(1,'#1c1c1e');g2.fillStyle=f;g2.beginPath();g2.moveTo(x-a*.8,y-.9);g2.lineTo(x+a*.8,y-.9);g2.lineTo(x+a,y+.6);g2.lineTo(x-a,y+.6);g2.fill();g2.fillStyle='#0008';for(let k=0;k<2;k++)g2.fillRect(x-a,y+.05+k*.26,2*a,.08)}
 g2.setTransform(1,0,0,1,0,0);g2.drawImage(hc,0,0);
 return{c:o,scale:S,x:ox,y:oy,cx:mid,cy:T+h/2,w,h,T,L,heat:H_,inside,zoneAt:(x:number,y:number)=>Zn[at(x,y)],zones:[...new Set(zone.filter((_,p)=>area[p]))]}}
