/* Trabajador de la ciudad en 3D. Se compila con:
     npx esbuild tools/ciudad-w.mjs --bundle --minify --outfile=lib/ciudad-w.js
   Por cada cuadro de ~585 m baja las casas (contornos abiertos de Google, Microsoft y OSM reunidos por VIDA) y la foto de satélite, y con eso:
     1. acomoda los contornos sobre la foto (vienen corridos unos metros)
     2. mide la altura de cada edificio con el largo de su sombra en la foto; donde no se alcanza a medir la estima por el tamaño
     3. toma el color real de cada techo y encuentra los árboles
     4. calcula una sola vez la luz del sol y las sombras (mapa de luz), para que dibujar sea barato
   Coordenadas: enteros de 0 a 8192 por cuadro; M son metros por entero. */
import {PMTiles,FetchSource} from 'pmtiles';import {VectorTile} from '@mapbox/vector-tile';import {PbfReader} from 'pbf';import earcut from 'earcut';
const LADO=584.6,M=LADO/8192,FSOL=[.62,.251,.743]; // FSOL: de dónde viene el sol en la foto (oriente-sureste, 48 grados)
let arch=null,FOTO='';const c15=new Map();
const hash=(x,y)=>{let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
const area=r=>{let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=(r[j].x-r[i].x)*(r[j].y+r[i].y);return a/2};

/* ---------- casas: cada cuadro z15 trae cuatro de los nuestros ---------- */
function tile15(x,y){const k=x+'/'+y;let p=c15.get(k);if(p){c15.delete(k);c15.set(k,p);return p}
  p=arch.getZxy(15,x,y).then(r=>{const o=[[],[],[],[]];if(!r)return o;const vt=new VectorTile(new PbfReader(new Uint8Array(r.data)));
    for(const n in vt.layers){const L=vt.layers[n],E=4096/L.extent;for(let i=0;i<L.length;i++){const f=L.feature(i);if(f.type!==3)continue;let pol=null,sg=0;
      const cierra=()=>{if(!pol)return;const a=pol[0];let cx=0,cy=0;for(const v of a){cx+=v.x;cy+=v.y}cx/=a.length;cy/=a.length;if(cx<0||cy<0||cx>=4096||cy>=4096)return;o[(cx>=2048?1:0)+(cy>=2048?2:0)].push(pol)};
      for(const rg of f.loadGeometry()){const q=rg.map(v=>({x:v.x*E,y:v.y*E}));if(q.length>1&&q[0].x===q[q.length-1].x&&q[0].y===q[q.length-1].y)q.pop();if(q.length<3)continue;const s=Math.sign(area(q));if(!pol||s===sg){cierra();pol=[q];sg=s}else pol.push(q)}cierra()}}return o});
  p.catch(()=>c15.delete(k));c15.set(k,p);if(c15.size>12)c15.delete(c15.keys().next().value);return p}
const estima=(m2,h)=>m2<18?2.3+h*.6:m2<60?(h<.7?2.9+h*.5:5.4+(h-.7)*2):m2<240?(h<.5?3+h*.8:h<.95?5.7+(h-.5)*1.8:8.5+(h-.95)*18):m2<900?4.6+h*3.2:6.4+h*3;
/* deja cada polígono en enteros del cuadro, con su área, su centro y su altura estimada */
function limpia(L,ox,oy,borde){const o=[];for(const pol of L){const R=pol.map(r=>{const q=[];for(const v of r){const x=(v.x-ox)*4,y=(v.y-oy)*4,p=q[q.length-1];if(!p||Math.abs(p[0]-x)+Math.abs(p[1]-y)>5)q.push([x,y])}return q}).filter(r=>r.length>2);if(!R.length)continue;
    const r0=R[0];let a=0,x0=1e9,y0=1e9,x1=-1e9,y1=-1e9,cx=0,cy=0;for(let i=0,j=r0.length-1;i<r0.length;j=i++){const k=r0[j][0]*r0[i][1]-r0[i][0]*r0[j][1];a+=k;cx+=(r0[i][0]+r0[j][0])*k;cy+=(r0[i][1]+r0[j][1])*k;x0=Math.min(x0,r0[i][0]);x1=Math.max(x1,r0[i][0]);y0=Math.min(y0,r0[i][1]);y1=Math.max(y1,r0[i][1])}
    const m2=Math.abs(a)/2*M*M;if(m2<7)continue;if(borde&&(x1<-borde||y1<-borde||x0>8192+borde||y0>8192+borde))continue;
    const h0=hash(Math.round(r0[0][0]-r0[1][0])*7+13+Math.round(m2),Math.round(r0[0][1]-r0[1][1])*3+5);o.push({R,m2,c:a?[cx/(3*a),cy/(3*a)]:r0[0],sg:a>0?1:-1,h0,H:estima(m2,h0),id:Math.floor(hash(Math.round(r0[1][0]-r0[2][0]),Math.round(m2*10))*250)})}return o}
const mueve=(P,x,y)=>{if(x||y)for(const p of P){for(const r of p.R)for(const v of r){v[0]+=x;v[1]+=y}p.c[0]+=x;p.c[1]+=y}};
const dentro=(x,y,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
const alBorde=(x,y,r)=>{let m=1e9;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[j],b=r[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));m=Math.min(m,Math.hypot(a[0]+dx*t-x,a[1]+dy*t-y))}return m};
function pinta(g,P,S,col){for(const p of P){g.fillStyle=col(p);g.beginPath();for(const r of p.R){r.forEach((v,i)=>i?g.lineTo(v[0]*S,v[1]*S):g.moveTo(v[0]*S,v[1]*S));g.closePath()}g.fill('evenodd')}}
const lienzo=n=>{const c=new OffscreenCanvas(n,n),g=c.getContext('2d',{willReadFrequently:true});return g};

/* ---------- 1. acomodar los contornos: se prueban corrimientos y gana el que cae sobre las orillas que se ven en la foto ---------- */
let voto=null,votos=0;
function ajusta(P,Y,W){const K=W/8192,N=Math.round(5/(LADO/W)),n=2*N+1,s=new Float32Array(n*n),u=1/(LADO/W),q=[];for(const p of P){if(p.m2<28)continue;const r=p.R[0];for(let i=0;i<r.length&&q.length<16000;i++){const a=r[i],b=r[(i+1)%r.length],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);if(l<36)continue;const nx=dy/l*u*1.1,ny=-dx/l*u*1.1;for(let t=.2;t<1;t+=Math.max(.3,60/l)){const x=(a[0]+dx*t)*K,y=(a[1]+dy*t)*K;if(x>N+3&&y>N+3&&x<W-N-3&&y<W-N-3)q.push(x+nx,y+ny,x-nx,y-ny)}}}
  if(q.length<1200)return voto?voto.d:[0,0];let k=0,mx=0;for(let j=-N;j<=N;j++)for(let i=-N;i<=N;i++,k++){let c=0;for(let z=0;z<q.length;z+=4)c+=Math.abs(Y[((q[z+1]+j)|0)*W+((q[z]+i)|0)]-Y[((q[z+3]+j)|0)*W+((q[z+2]+i)|0)]);s[k]=c*4/q.length;mx+=s[k]}mx/=k;
  if(!voto||voto.n!==n)voto={n,s:new Float32Array(n*n),d:[0,0]};let b=0;for(let i=0;i<k;i++){voto.s[i]=voto.s[i]*.8+(s[i]/mx-1);if(voto.s[i]>voto.s[b])b=i}votos++;const z=(n*n-1)/2;if(voto.s[b]<voto.s[z]*1.04+.01)b=z;return voto.d=[(b%n-N)/K,(((b/n)|0)-N)/K]}

/* ---------- 2. altura por la sombra: se camina en contra del sol desde la pared hasta que la foto se aclara ---------- */
function mide(P,px,Y,W,mk){const K=W/8192,q=1/(LADO/W),h=Math.hypot(FSOL[0],FSOL[1]),dx=-FSOL[0]/h,dy=-FSOL[1]/h,tn=FSOL[2]/h,paso=LADO/W,cu=new Uint32Array(256);for(let i=0;i<Y.length;i+=7)cu[Y[i]]++;let ac=0,md=0;while(ac<Y.length/14)ac+=cu[md++];const U=Math.max(34,Math.min(72,md*.56));let nm=0;
  for(const p of P){const r=p.R[0],o=[];let cor=0;for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],ex=b[0]-a[0],ey=b[1]-a[1],l=Math.hypot(ex,ey);if(l<24)continue;const nx=ey/l*p.sg,ny=-ex/l*p.sg;if(nx*dx+ny*dy<.55)continue;const n=Math.min(9,Math.max(1,Math.round(l*M/2)));
      for(let t=0;t<n;t++){const f=(t+.5)/n,x0=(a[0]+ex*f)*K,y0=(a[1]+ey*f)*K;let u=0,luz=0,ver=0,cho=false;for(let s=1;s<Math.round(52/paso);s++){const x=(x0+dx*s)|0,y=(y0+dy*s)|0;if(x<0||y<0||x>=W||y>=W){cho=true;break}const k=y*W+x;if(mk[k*4+3]>200&&mk[k*4+1]===p.id&&s*paso>2)break;if(Y[k]<U){const c=k*4;if(2*px[c+1]-px[c]-px[c+2]>16)ver++;u=s;luz=0}else if(++luz>1+(s*paso<2?1:0))break}
        if(ver>u*.4)continue;const L=u*paso,q=(((y0+dy*u)|0)*W+((x0+dx*u)|0))*4;if(cho&&L*tn<p.H){cor++;continue}o.push(L*tn+(u>1&&mk[q+3]>200&&mk[q+1]!==p.id?mk[q]/4:0))}} // si la sombra acaba sobre otro techo, se suma la altura de ese techo
    if(o.length<2||o.length<cor*.4)continue;o.sort((a,b)=>a-b);let H=o[Math.floor(o.length*.6)];if(H<1.6)continue;H=Math.max(2.5,Math.min(p.m2<30?6.5:p.m2<70?14:46,H));p.H=p.H*.25+H*.75;nm++}return nm}

/* ---------- 3. color de techo y árboles ---------- */
function colores(P,px,W){const K=W/8192;for(const p of P){let a=0,b=0,c=0,n=0;const r=p.R[0];for(let i=-1;i<r.length&&n<22;i++)for(const t of i<0?[0]:[.35,.68]){const x=((p.c[0]+(i<0?0:(r[i][0]-p.c[0])*t))*K)|0,y=((p.c[1]+(i<0?0:(r[i][1]-p.c[1])*t))*K)|0;if(x<0||y<0||x>=W||y>=W)continue;const o=(y*W+x)*4;if(px[o]+px[o+1]+px[o+2]<130)continue;a+=px[o];b+=px[o+1];c+=px[o+2];n++}p.k=n?[a/n,b/n,c/n]:null}}
function arboles(px,mk,W){const G=256,s=W/G,m=new Uint8Array(G*G),col=new Uint8Array(G*G*3);for(let j=0;j<G;j++)for(let i=0;i<G;i++){let r=0,g=0,b=0,l1=0,l2=0,n=0,cs=0;for(let y=0;y<s;y++)for(let x=0;x<s;x++){const o=((j*s+y)*W+i*s+x)*4,R=px[o],V=px[o+1],A=px[o+2],l=(R+V+A)/3;if(mk[o+3]>90)cs++;r+=R;g+=V;b+=A;l1+=l;l2+=l*l;n++}if(cs>n*.6)continue;r/=n;g/=n;b/=n;l1/=n;const sd=Math.sqrt(Math.max(0,l2/n-l1*l1)),k=j*G+i;if(2*g-r-b>11&&g>=r-5&&l1<116&&(sd>5||l1<78||s<3)){m[k]=1;col[k*3]=r;col[k*3+1]=g;col[k*3+2]=b}}
  const d=new Float32Array(G*G);for(let j=0;j<G;j++)for(let i=0;i<G;i++){const k=j*G+i;if(!m[k])continue;d[k]=Math.min(i?d[k-1]+1:1,j?d[k-G]+1:1,i&&j?d[k-G-1]+1.4:1,j&&i<G-1?d[k-G+1]+1.4:1)}for(let j=G-1;j>=0;j--)for(let i=G-1;i>=0;i--){const k=j*G+i;if(!m[k])continue;d[k]=Math.min(d[k],i<G-1?d[k+1]+1:1,j<G-1?d[k+G]+1:1,i<G-1&&j<G-1?d[k+G+1]+1.4:1,j<G-1&&i?d[k+G-1]+1.4:1)}
  const c=[];for(let k=0;k<G*G;k++)if(d[k]>=1.4||d[k]>=1&&hash(k,7)<.2)c.push(k);c.sort((a,b)=>d[b]-d[a]||hash(a,3)-hash(b,3));const oc=new Uint8Array(G*G),cel=LADO/G,T=[];
  for(const k of c){if(oc[k]||T.length>1500)continue;const i=k%G,j=(k/G)|0,h=hash(i*31,j*17),r=Math.min(6.4,Math.max(1.7,d[k]*cel*.95))*(.88+h*.26),H=2.6+r*1.25+h*1.6,rc=Math.ceil(r*.86/cel);for(let y=-rc;y<=rc;y++)for(let x=-rc;x<=rc;x++)if(x*x+y*y<=rc*rc+.5&&i+x>=0&&i+x<G&&j+y>=0&&j+y<G)oc[(j+y)*G+i+x]=1;T.push([(i+.5+(h-.5)*.6)*32,(j+.5+(hash(j,i)-.5)*.6)*32,r,H,col[k*3],col[k*3+1],col[k*3+2],Math.floor(h*255)])}return T}

/* ---------- 4. mapa de luz: R altura hasta donde llega la sombra, G qué tan encerrado está el lugar, B sol en el piso ---------- */
function luz(P,V,T,Cu,sol,N){const S=N/8192,g=lienzo(N),co=p=>`rgb(${Math.min(255,Math.round((p.H-(p.pt||0))*4))},0,0)`;g.fillStyle='#000';g.fillRect(0,0,N,N);g.globalCompositeOperation='lighten';pinta(g,V,S,co);pinta(g,P,S,co);pinta(g,Cu,S,co);
  const D=g.getImageData(0,0,N,N).data,A=new Float32Array(N*N);for(let i=0;i<A.length;i++)A[i]=D[i*4]/4;const B=A.slice(); // B además lleva los árboles, que dan sombra pero no encierran
  for(const t of T){const x=t[0]*S,y=t[1]*S,r=t[2]*.9*N/LADO,h=t[3]*.86;for(let j=Math.max(0,Math.ceil(y-r));j<=Math.min(N-1,y+r);j++)for(let i=Math.max(0,Math.ceil(x-r));i<=Math.min(N-1,x+r);i++){const q=((i-x)**2+(j-y)**2)/(r*r);if(q<1){const k=j*N+i,z=h*(1-.3*q);if(z>B[k])B[k]=z}}}
  const h=Math.hypot(sol[0],sol[1]),dx=-sol[0]/h,dy=-sol[1]/h,X=Math.abs(dx)>=Math.abs(dy),m=X?dy/Math.abs(dx):dx/Math.abs(dy),baja=Math.hypot(1,m)*LADO/N*sol[2]/h,F=new Float32Array(N*N),at=(p,q)=>X?q*N+p:p*N+q,av=(X?dx:dy)>0?1:-1; // barrido: la sombra avanza una columna (o renglón) a la vez
  for(let c=1;c<N;c++){const p=av>0?c:N-1-c,p0=p-av;for(let q=0;q<N;q++){const s=q-m,a=Math.max(0,Math.min(N-1,Math.floor(s))),b=Math.min(N-1,a+1),f=Math.max(0,Math.min(1,s-a)),k0=at(p0,a),k1=at(p0,b),v=Math.max(B[k0],F[k0])*(1-f)+Math.max(B[k1],F[k1])*f-baja;if(v>0)F[at(p,q)]=v}}
  const t=new Float32Array(N*N),caja=(Z,r)=>{for(let e=0;e<2;e++){const a=e?t:Z,b=e?Z:t,n=2*r+1;for(let j=0;j<N;j++){let s=0;const o=e?j:j*N,p=e?N:1;for(let i=-r;i<=r;i++)s+=a[o+Math.max(0,Math.min(N-1,i))*p];for(let i=0;i<N;i++){b[o+i*p]=s/n;s+=a[o+Math.min(N-1,i+r+1)*p]-a[o+Math.max(0,i-r)*p]}}}},E=A,r=Math.max(1,Math.round(1.7*N/LADO));caja(E,r);caja(E,r);
  const L=new Float32Array(N*N);for(let i=0;i<L.length;i++)L[i]=F[i]>.5?0:1;caja(L,1);const o=new Uint8Array(N*N*4);for(let i=0;i<L.length;i++){o[i*4]=Math.min(255,F[i]*4);o[i*4+1]=Math.min(255,E[i]*8);o[i*4+2]=L[i]*255;o[i*4+3]=255}return o}

/* ---------- geometría: 20 bytes por vértice ---------- */
class Buf{constructor(){this.n=0;this.cap=65536;this.b=new ArrayBuffer(this.cap*20);this.v=new DataView(this.b);this.i=[];this.k=[0,0,0,0]}
  p(x,y,z,s,nx,ny,nz,id,h,k,w){if(this.n===this.cap){const b=new ArrayBuffer(this.cap*40);new Uint8Array(b).set(new Uint8Array(this.b));this.b=b;this.v=new DataView(b);this.cap*=2}const o=this.n*20,v=this.v,c=this.k;v.setInt16(o,Math.max(-32000,Math.min(32000,x)),true);v.setInt16(o+2,Math.max(-32000,Math.min(32000,y)),true);v.setUint16(o+4,z*100,true);v.setUint16(o+6,Math.min(65000,s*100),true);v.setInt8(o+8,nx*127);v.setInt8(o+9,ny*127);v.setInt8(o+10,nz*127);v.setUint8(o+11,id);v.setUint16(o+12,h*100,true);v.setUint8(o+14,k);v.setUint8(o+15,Math.min(255,w*4));v.setUint8(o+16,c[0]);v.setUint8(o+17,c[1]);v.setUint8(o+18,c[2]);v.setUint8(o+19,c[3]);return this.n++}}
function levanta(P,B,z0=0,liso=0){for(const p of P){const b=p.z||z0,H=p.H,Z=H-(p.pt||0),fl=[],ho=[];B.k=p.k?[p.k[0],p.k[1],p.k[2],liso?255:128]:[0,0,0,liso?254:0];p.R.forEach((r,k)=>{if(k)ho.push(fl.length/2);for(const v of r)fl.push(v[0],v[1])});const b0=B.n;for(let i=0;i<fl.length;i+=2)B.p(fl[i],fl[i+1],Z,0,0,0,1,p.id,H,0,0);for(const t of earcut(fl,ho))B.i.push(b0+t);
    p.R.forEach((r,k)=>{let ar=0;for(let i=0,j=r.length-1;i<r.length;j=i++)ar+=r[j][0]*r[i][1]-r[i][0]*r[j][1];const sg=(ar>0?1:-1)*(k?-1:1);for(let i=0;i<r.length;i++){const a=r[i],q=r[(i+1)%r.length],dx=q[0]-a[0],dy=q[1]-a[1],l=Math.hypot(dx,dy);if(l<4)continue;const nx=dy/l*sg,ny=-dx/l*sg,w=l*M,n=B.n;B.p(a[0],a[1],b,0,nx,ny,0,p.id,H,1,w);B.p(q[0],q[1],b,w,nx,ny,0,p.id,H,1,w);B.p(q[0],q[1],H,w,nx,ny,0,p.id,H,1,w);B.p(a[0],a[1],H,0,nx,ny,0,p.id,H,1,w);B.i.push(n,n+1,n+2,n,n+2,n+3)}})}}
/* azoteas: tinacos y cubos de escalera, como en las casas de aquí */
function azoteas(P){const tin=[],cub=[];for(const p of P){if(p.m2<34||p.m2>520)continue;const r=p.R[0],e=1/M,f=hash(p.id*7+3,Math.round(p.m2*3)),g=hash(p.id*13+1,Math.round(p.m2*5)),busca=(t,mg)=>{for(let q=0;q<4;q++){const v=r[(Math.floor(t*r.length)+q)%r.length],x=p.c[0]+(v[0]-p.c[0])*.52,y=p.c[1]+(v[1]-p.c[1])*.52;if(dentro(x,y,r)&&alBorde(x,y,r)>mg*e)return[x,y,v]}return null};
    if(f<.6){const q=busca(g,.95);if(q)tin.push([q[0],q[1],p.H-(p.pt||0),(.52+g*.16),f<.36?0:f<.5?1:2,Math.floor(g*255)])}
    if(g<.2&&p.m2>55&&p.H>4.8){const q=busca(f,1.9);if(q){const a=Math.atan2(r[1][1]-r[0][1],r[1][0]-r[0][0]),c=Math.cos(a)*1.25*e,s=Math.sin(a)*1.25*e,R=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[q[0]+u*c-v*s*1.2,q[1]+u*s+v*c*1.2]);cub.push({R:[R],m2:7,c:[q[0],q[1]],sg:1,H:p.H+1.9,z:p.H-(p.pt||0),id:p.id,k:p.k,pt:0})}}}return[tin,cub]}

async function foto(x,y,z){const k=2**(z-16),W=k*256,g=lienzo(W);let ok=0;await Promise.all([...Array(k*k).keys()].map(async i=>{const u=i%k,v=(i/k)|0;try{const r=await fetch(FOTO.replace('{z}',z).replace('{y}',y*k+v).replace('{x}',x*k+u));if(!r.ok)return;const b=await createImageBitmap(await r.blob());g.drawImage(b,u*256,v*256);b.close&&b.close();ok++}catch(e){}}));if(ok<=k*k*.6)return null;const p=g.getImageData(0,0,W,W).data;let s=0;for(let i=1;i<40;i++){const o=Math.floor(p.length/160*i)*4;s+=p[o]+p[o+1]+p[o+2]}return s>200?{p,W}:null} // pixeles directos: en Safari pasar la imagen ya armada a veces llega en negro
/* todo lo de un cuadro; vec: casas de los cuadros vecinos que alcanzan a echar sombra */
export function arma(L,vec,f,sol,N){const P=limpia(L.l,L.x,L.y),V=[];for(const v of vec)V.push(...limpia(v.l,v.x,v.y,520));let T=[],med=0,mk=null,d=[0,0];
  if(f){const W=f.W,px=f.p,Y=new Uint8Array(W*W);for(let i=0,o=0;i<Y.length;i++,o+=4)Y[i]=(px[o]*77+px[o+1]*151+px[o+2]*28)>>8;d=ajusta(P,Y,W);mueve(P,d[0],d[1]);mueve(V,d[0],d[1]);const g=lienzo(W);const cm=p=>`rgb(${Math.min(255,Math.round(p.H*4))},${p.id},0)`;pinta(g,V,W/8192,cm);pinta(g,P,W/8192,cm);mk=g.getImageData(0,0,W,W).data;med=mide(P,px,Y,W,mk);colores(P,px,W);T=arboles(px,mk,W)}
  for(const p of P)p.pt=p.m2>=20&&p.H>2.7?p.m2>500?.7:.45:0;const[tin,cub]=azoteas(P),lz=luz(P,V,T,cub,sol,N),B=new Buf();levanta(P,B);levanta(cub,B,0,1);
  const ar=new ArrayBuffer(T.length*12),av=new DataView(ar);T.forEach((t,i)=>{const o=i*12;av.setInt16(o,t[0],true);av.setInt16(o+2,t[1],true);av.setUint8(o+4,Math.min(255,t[2]*20));av.setUint8(o+5,Math.min(255,t[3]*15));av.setUint8(o+6,t[7]);av.setUint8(o+7,0);for(let c=0;c<3;c++)av.setUint8(o+8+c,t[4+c])});
  const tb=new ArrayBuffer(tin.length*12),tv=new DataView(tb);tin.forEach((t,i)=>{const o=i*12;tv.setInt16(o,t[0],true);tv.setInt16(o+2,t[1],true);tv.setUint16(o+4,t[2]*100,true);tv.setUint8(o+6,t[3]*200);tv.setUint8(o+7,t[4]);tv.setUint8(o+8,t[5])});
  const ix=new Uint32Array(B.i);return{v:B.b.slice(0,B.n*20),ix:ix.buffer,n:ix.length,ar,na:T.length,tb,nt:tin.length,lz,lw:N,casas:P.length,med,corr:d,P}}
let cola=Promise.resolve();
if(typeof self!=='undefined'&&typeof document==='undefined')onmessage=e=>{const d=e.data;if(d.t==='base'){arch=new PMTiles(new FetchSource(d.casas));FOTO=d.foto;return}
  cola=cola.then(async()=>{try{if(d.t==='foto'){const f=await foto(d.x,d.y,d.z);if(f)postMessage({t:'foto',id:d.id,z:d.z,im:{p:f.p,w:f.W}},[f.p.buffer]);else postMessage({t:'foto',id:d.id,z:d.z});return}
    const pide=(x,y)=>tile15(x>>1,y>>1).then(q=>({l:q[(x&1)+(y&1)*2],x,y})),ve=[];for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(i||j)ve.push(pide(d.x+i,d.y+j).catch(()=>null));
    const[q,f,vs]=await Promise.all([pide(d.x,d.y),foto(d.x,d.y,d.sat?18:17),Promise.all(ve)]);
    // cada cuadro z15 mide 4096: el vecino se escribe con el origen corrido
    const rel=v=>({l:v.l,x:(d.x-(v.x&~1))*2048,y:(d.y-(v.y&~1))*2048}),r=arma(rel(q),vs.filter(Boolean).map(rel),f,d.sol,d.lm),im=f&&d.sat?{p:f.p,w:f.W}:null;delete r.P;postMessage({t:'quad',id:d.id,...r,im},[r.v,r.ix,r.ar,r.tb,r.lz.buffer,...(im?[im.p.buffer]:[])])}catch(err){postMessage({t:'mal',id:d.id,e:String(err&&err.message||err)})}})};
