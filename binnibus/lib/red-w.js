/* Acomoda las líneas de todas las rutas como un mapa de metro (corre en otro hilo).
   Entra: [{c:'RA-02', p:[[x,y],…]}, …]  una por sentido, en unidades del mapa (pixeles al zoom 15).
   Sale:  v   vértices listos para dibujar (12 números por vértice, 4 vértices por tramo)
          cor corredores: por qué calle van, qué rutas llevan y en qué orden
   1. Las líneas que van por la misma calle se pegan a un solo eje.
   2. Cada tramo donde pasan las mismas rutas es un corredor.
   3. En cada corredor las rutas van ordenadas por número, y el orden se conserva al dar vuelta.
   4. Cada ruta sale como una tira que cambia de carril poco a poco. */
(function(){"use strict";
const MPU=2.2835,hyp=Math.hypot,larg=p=>{let s=0;for(let i=1;i<p.length;i++)s+=hyp(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);return s};
function cada(p,paso){const o=[p[0].slice()];let r=paso;for(let i=1;i<p.length;i++){let a=p[i-1],l=hyp(p[i][0]-a[0],p[i][1]-a[1]);while(l>=r){const k=r/l;a=[a[0]+(p[i][0]-a[0])*k,a[1]+(p[i][1]-a[1])*k];o.push(a);l-=r;r=paso}r-=l}const u=p[p.length-1],z=o[o.length-1];if(hyp(u[0]-z[0],u[1]-z[1])>paso*.4)o.push(u.slice());return o}
function simple(p,t){if(p.length<3)return p.slice();const a=p[0],b=p[p.length-1],dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy;let m=0,j=0;for(let i=1;i<p.length-1;i++){const u=L?Math.max(0,Math.min(1,((p[i][0]-a[0])*dx+(p[i][1]-a[1])*dy)/L)):0,d=hyp(p[i][0]-a[0]-dx*u,p[i][1]-a[1]-dy*u);if(d>m){m=d;j=i}}return m<=t?[a,b]:simple(p.slice(0,j+1),t).slice(0,-1).concat(simple(p.slice(j),t))}

/* 1. un solo eje por calle */
function malla(L,R){const X=[],Y=[],NC=[],HX=[],HY=[],g=new Map(),C=24,key=(x,y)=>Math.floor(x/C)*100003+Math.floor(y/C),
  mete=(x,y,h)=>{const i=X.length;X.push(x);Y.push(y);NC.push(1);HX.push(Math.cos(2*h));HY.push(Math.sin(2*h));const k=key(x,y);let a=g.get(k);if(!a)g.set(k,a=[]);a.push(i);return i},
  busca=(x,y,h,r)=>{const c=Math.cos(2*h),s=Math.sin(2*h);let b=-1,bd=r;for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const a=g.get((Math.floor(x/C)+i)*100003+Math.floor(y/C)+j);if(a)for(const n of a){const d=hyp(X[n]-x,Y[n]-y);if(d<bd){const l=hyp(HX[n],HY[n])||1;if((HX[n]*c+HY[n]*s)/l>.42){bd=d;b=n}}}}return b},
  rumbo=(q,i)=>{const a=q[Math.max(0,i-2)],b=q[Math.min(q.length-1,i+2)];return Math.atan2(b[1]-a[1],b[0]-a[0])};
  for(const l of L){const q=l.q;let ux=1e9,uy=1e9;for(let i=0;i<q.length;i++){const[x,y]=q[i],h=rumbo(q,i),n=busca(x,y,h,R);if(n>=0){const k=1/(++NC[n]);if(NC[n]<14){X[n]+=(x-X[n])*k;Y[n]+=(y-Y[n])*k}HX[n]+=Math.cos(2*h);HY[n]+=Math.sin(2*h);ux=X[n];uy=Y[n]}else if(hyp(x-ux,y-uy)>=7.5){mete(x,y,h);ux=x;uy=y}}}
  // los ejes se movieron un poco al promediar: rehacer el índice y volver a pasar cada línea
  g.clear();for(let i=0;i<X.length;i++){const k=key(X[i],Y[i]);let a=g.get(k);if(!a)g.set(k,a=[]);a.push(i)}
  const E=new Map(),V=[];for(let i=0;i<X.length;i++)V.push(new Set());const ek=(a,b)=>a<b?a*1e6+b:b*1e6+a,une=(a,b,c)=>{const k=ek(a,b);let e=E.get(k);if(!e){E.set(k,e={a:Math.min(a,b),b:Math.max(a,b),r:new Map()});V[a].add(b);V[b].add(a)}e.r.set(c,(e.r.get(c)||0)|(a===e.a?1:2))},
  corto=(a,b,m)=>{const Q=[[0,a,-1]],vis=new Map();while(Q.length){let j=0;for(let i=1;i<Q.length;i++)if(Q[i][0]<Q[j][0])j=i;const[d,n,p]=Q.splice(j,1)[0];if(vis.has(n))continue;vis.set(n,p);if(n===b){const o=[];let k=n;while(k!==-1){o.push(k);k=vis.get(k)}return o.reverse()}if(vis.size>60)return null;for(const w of V[n]){const e=d+hyp(X[w]-X[n],Y[w]-Y[n]);if(e<=m&&!vis.has(w))Q.push([e,w,n])}}return null};
  for(const l of L){const q=l.q,s=[];for(let i=0;i<q.length;i++){const n=busca(q[i][0],q[i][1],rumbo(q,i),R+3);if(n<0||n===s[s.length-1])continue;if(s.length>1&&n===s[s.length-2]&&hyp(X[n]-X[s[s.length-1]],Y[n]-Y[s[s.length-1]])<16)continue;s.push(n)}
    for(let i=1;i<s.length;i++){const a=s[i-1],b=s[i],d=hyp(X[a]-X[b],Y[a]-Y[b]);if(E.has(ek(a,b))){une(a,b,l.c);continue}const w=corto(a,b,d*1.35+6);if(w&&w.length>2)for(let j=1;j<w.length;j++)une(w[j-1],w[j],l.c);else une(a,b,l.c)}}
  return{X,Y,E}}

/* 2. corredores */
function corredores({X,Y,E}){let nid=0;const N=new Map(),A=new Set(),nodo=(x,y)=>{const n={i:nid++,x,y,e:new Set()};N.set(n.i,n);return n},m=[];for(let i=0;i<X.length;i++)m.push(null);
  for(const e of E.values()){for(const k of[e.a,e.b])if(!m[k])m[k]=nodo(X[k],Y[k]);const o={a:m[e.a],b:m[e.b],p:[[X[e.a],Y[e.a]],[X[e.b],Y[e.b]]],r:e.r};A.add(o);o.a.e.add(o);o.b.e.add(o)}
  const inv=b=>(b&1)<<1|(b&2)>>1,vuelta=e=>{const t=e.a;e.a=e.b;e.b=t;e.p.reverse();const r=new Map();for(const[c,b]of e.r)r.set(c,inv(b));e.r=r},igual=(a,b)=>{if(a.size!==b.size)return false;for(const[c,k]of a)if(b.get(c)!==k)return false;return true},quita=e=>{A.delete(e);e.a.e.delete(e);e.b.e.delete(e)},
  suma=(a,b)=>{for(const[c,k]of b)a.set(c,(a.get(c)||0)|k)};
  const cadenas=()=>{for(const n of[...N.values()]){if(n.e.size!==2)continue;const[e,f]=n.e;if(e===f||e.a===e.b||f.a===f.b)continue;if(e.b!==n)vuelta(e);if(f.a!==n)vuelta(f);if(!igual(e.r,f.r))continue;quita(e);quita(f);const o={a:e.a,b:f.b,p:e.p.concat(f.p.slice(1)),r:e.r};A.add(o);o.a.e.add(o);o.b.e.add(o);N.delete(n.i)}},
  // tramitos con un sentido de más o de menos por ruido: copian a sus vecinos
  alisa=()=>{let z=0;for(const e of[...A]){if(e.a===e.b||larg(e.p)>55||e.a.e.size!==2||e.b.e.size!==2)continue;const f=[...e.a.e].find(x=>x!==e),h=[...e.b.e].find(x=>x!==e);if(!f||!h||f===h)continue;const rf=f.b===e.a?f.r:new Map([...f.r].map(([c,b])=>[c,inv(b)])),rh=h.a===e.b?h.r:new Map([...h.r].map(([c,b])=>[c,inv(b)]));if(igual(rf,rh)&&!igual(rf,e.r)){e.r=new Map(rf);z++}}return z},
  // cruces partidos en varios puntitos: se juntan en uno
  junta=m=>{let z=0;for(const e of[...A].sort((a,b)=>larg(a.p)-larg(b.p))){if(!A.has(e)||larg(e.p)>m)continue;if(e.a===e.b){quita(e);z++;continue}const a=e.a,b=e.b;if(a.e.size===1||b.e.size===1)continue;quita(e);const wa=a.e.size,wb=b.e.size,x=(a.x*wa+b.x*wb)/(wa+wb),y=(a.y*wa+b.y*wb)/(wa+wb);a.x=x;a.y=y;for(const f of[...b.e]){b.e.delete(f);if(f.a===b)f.a=a;if(f.b===b)f.b=a;a.e.add(f)}N.delete(b.i);for(const f of a.e){const q=f.p;if(f.a===a){while(q.length>2&&hyp(q[1][0]-x,q[1][1]-y)<12)q.splice(1,1);q[0]=[x,y]}if(f.b===a){while(q.length>2&&hyp(q[q.length-2][0]-x,q[q.length-2][1]-y)<12)q.splice(q.length-2,1);q[q.length-1]=[x,y]}}z++}return z},
  // dos corredores casi encimados entre los mismos cruces: uno solo
  gemelos=()=>{let z=0;const k=new Map();for(const e of[...A]){if(e.a===e.b)continue;const id=Math.min(e.a.i,e.b.i)+'_'+Math.max(e.a.i,e.b.i);const l=k.get(id);if(!l){k.set(id,[e]);continue}let ok=false;for(const f of l){const q=cada(e.p,8);let mx=0;for(const s of q){let d=1e9;for(const u of cada(f.p,8))d=Math.min(d,hyp(u[0]-s[0],u[1]-s[1]));mx=Math.max(mx,d)}if(mx<24){const r=f.a===e.a?e.r:new Map([...e.r].map(([c,b])=>[c,inv(b)]));if(e.r.size>f.r.size&&f.a===e.a)f.p=e.p;suma(f.r,r);quita(e);z++;ok=true;break}}if(!ok)l.push(e)}return z};
  for(let v=0;v<5;v++){cadenas();const z=alisa()+junta(v<1?14:26)+gemelos();if(!z&&v)break}cadenas();
  // cabos sueltos muy cortos que solo repiten el corredor vecino
  for(const e of[...A]){if(larg(e.p)<18&&(e.a.e.size===1)!==(e.b.e.size===1)&&A.size>3){const n=e.a.e.size===1?e.a:e.b;quita(e);N.delete(n.i)}}cadenas();
  // el cruce se acomoda sobre la recta de los dos corredores que más rutas comparten
  for(const n of N.values()){if(n.e.size<2)continue;let b=null,w=0;const l=[...n.e];for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++){let k=0;for(const c of l[i].r.keys())if(l[j].r.has(c))k++;const pa=punta(l[i],n,30),pb=punta(l[j],n,30),u=[pa[0]-n.x,pa[1]-n.y],v=[pb[0]-n.x,pb[1]-n.y],cs=(u[0]*v[0]+u[1]*v[1])/((hyp(...u)*hyp(...v))||1);if(cs<-.86&&k*(1-cs)>w){w=k*(1-cs);b=[pa,pb]}}if(b){const[p,q]=b,dx=q[0]-p[0],dy=q[1]-p[1],t=((n.x-p[0])*dx+(n.y-p[1])*dy)/((dx*dx+dy*dy)||1);n.x=p[0]+dx*t;n.y=p[1]+dy*t}for(const f of n.e){if(f.a===n)f.p[0]=[n.x,n.y];if(f.b===n)f.p[f.p.length-1]=[n.x,n.y]}}
  for(const e of A){let q=cada(e.p,9);if(q.length>4)for(let v=0;v<2;v++){const o=q.map(z=>z.slice());for(let i=1;i<q.length-1;i++){o[i][0]=(q[i-1][0]+2*q[i][0]+q[i+1][0])/4;o[i][1]=(q[i-1][1]+2*q[i][1]+q[i+1][1])/4}q=o}e.p=simple(q,2.6);e.l=larg(e.p)}
  return[...A].filter(e=>e.l>1)}
function punta(e,n,m){const q=e.a===n?e.p:e.p.slice().reverse();let s=0;for(let i=1;i<q.length;i++){const l=hyp(q[i][0]-q[i-1][0],q[i][1]-q[i-1][1]);if(s+l>=m){const k=(m-s)/l;return[q[i-1][0]+(q[i][0]-q[i-1][0])*k,q[i-1][1]+(q[i][1]-q[i-1][1])*k]}s+=l}return q[q.length-1]}

/* 3. orden: por número, y de qué lado empieza cada corredor para que al dar vuelta no se crucen */
function ordena(A){A.forEach((e,i)=>{e.i=i;e.o=[...e.r.keys()].sort()});const P=A.map((_,i)=>i),D=A.map(()=>0),raiz=i=>{let p=0,k=i;while(P[k]!==k){p^=D[k];k=P[k]}return[k,p]},W=[];const no=new Map();for(const e of A)for(const n of[e.a,e.b]){let l=no.get(n);if(!l)no.set(n,l=new Set());l.add(e)}
  for(const[n,s]of no){const l=[...s];for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++){const e=l[i],f=l[j];let k=0;for(const c of e.o)if(f.r.has(c))k++;if(k)W.push([k*k+Math.min(1,(e.l+f.l)/4e3),e.i,f.i,(e.b===n?0:1)^(f.a===n?0:1)])}}
  W.sort((a,b)=>b[0]-a[0]);for(const[,a,b,x]of W){const[ra,pa]=raiz(a),[rb,pb]=raiz(b);if(ra!==rb){P[ra]=rb;D[ra]=pa^pb^x}}
  const T=new Map();for(const e of A){const[r,p]=raiz(e.i);e.g=p;let s=0;for(let i=1;i<e.p.length;i++)s+=(e.p[i][0]-e.p[i-1][0])-(e.p[i][1]-e.p[i-1][1]);T.set(r,(T.get(r)||0)+(p?-s:s)*e.o.length)}for(const e of A)if(T.get(raiz(e.i)[0])<0)e.g^=1; // de izquierda a derecha y de arriba a abajo, como en el letrero
  for(const e of A){const n=e.o.length;e.q=new Map(e.o.map((c,i)=>[c,(i-(n-1)/2)*(e.g?-1:1)]))}}

/* 4. tiras */
function tiras(A,cods){const F=[],K=1/MPU,idx=new Map(cods.map((c,i)=>[c,i])),sm=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};let nt=0;
  for(const c of cods){const M=A.filter(e=>e.r.has(c)),no=new Map();for(const e of M)for(const n of[e.a,e.b]){let l=no.get(n);if(!l)no.set(n,l=[]);l.push(e)}
    // en cada cruce se unen las dos puntas más derechas
    const sig=new Map(),ek=(e,n)=>e.i+(e.a===n?'a':'b');for(const[n,l]of no){const u=[];for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++){if(l[i]===l[j])continue;const p=punta(l[i],n,18),q=punta(l[j],n,18),a=[p[0]-n.x,p[1]-n.y],b=[q[0]-n.x,q[1]-n.y];u.push([(a[0]*b[0]+a[1]*b[1])/((hyp(...a)*hyp(...b))||1),l[i],l[j]])}u.sort((a,b)=>a[0]-b[0]);const us=new Set();for(const[cs,e,f]of u){if(us.has(e)||us.has(f)||cs>.8)continue;us.add(e);us.add(f);sig.set(ek(e,n),[f,n]);sig.set(ek(f,n),[e,n])}}
    const ya=new Set(),lg=M.reduce((s,e)=>s+e.l,0)||1;let hecho=0;const camina=(e0,n0)=>{const o=[];let e=e0,n=n0;for(;;){if(ya.has(e))break;ya.add(e);o.push([e,e.a===n?1:-1]);const m=e.a===n?e.b:e.a,s=sig.get(ek(e,m));if(!s)break;e=s[0];n=m}return o};
    const ini=[];for(const e of M)for(const n of[e.a,e.b])if(!sig.has(ek(e,n)))ini.push([e,n]);for(const e of M)ini.push([e,e.a]);
    for(const[e0,n0]of ini){if(ya.has(e0))continue;const S=camina(e0,n0),pt=[]; // [x,y,desvío,cuántas,tramo,s]
      S.forEach(([e,d],k)=>{const p=d>0?e.p:e.p.slice().reverse(),off=e.q.get(c)*d,n=e.o.length,pr=S[k-1],su=S[k+1],f=(x,l)=>x?Math.min(48,.42*l,.42*x[0].l):0,t0=f(pr,e.l),t1=f(su,e.l),o0=pr?pr[0].q.get(c)*pr[1]:off,o1=su?su[0].q.get(c)*su[1]:off,n0=pr?pr[0].o.length:n,n1=su?su[0].o.length:n,
          cu=[0];for(let i=1;i<p.length;i++)cu.push(cu[i-1]+hyp(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));const T=cu[cu.length-1],ps=new Set(cu);if(t0&&(o0!==off||n0!==n))for(const q of[.2,.4,.6,.8,1])ps.add(t0*q);if(t1&&(o1!==off||n1!==n))for(const q of[.2,.4,.6,.8,1])ps.add(T-t1*q);
          const l=[...ps].sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>.4||cu.includes(v));let j=0;for(const s of l){while(j<cu.length-2&&cu[j+1]<s)j++;const w=(s-cu[j])/((cu[j+1]-cu[j])||1),x=p[j][0]+(p[j+1][0]-p[j][0])*w,y=p[j][1]+(p[j+1][1]-p[j][1])*w;let of=off,nn=n;if(t0&&s<t0){const z=sm(.5+.5*s/t0);of=o0+(off-o0)*z;nn=n0+(n-n0)*z}else if(t1&&T-s<t1){const z=sm(.5+.5*(T-s)/t1);of=o1+(off-o1)*z;nn=n1+(n-n1)*z}pt.push([x,y,of,nn,e,d>0?s:T-s,hecho+s,d])}hecho+=T});
      // normales con esquina a inglete
      const Q=pt.length,nr=[];for(let i=0;i<Q;i++){let a=i-1,b=i+1;while(a>=0&&hyp(pt[a][0]-pt[i][0],pt[a][1]-pt[i][1])<.3)a--;while(b<Q&&hyp(pt[b][0]-pt[i][0],pt[b][1]-pt[i][1])<.3)b++;let ux=0,uy=0,vx=0,vy=0;if(a>=0){const l=hyp(pt[i][0]-pt[a][0],pt[i][1]-pt[a][1]);ux=(pt[i][0]-pt[a][0])/l;uy=(pt[i][1]-pt[a][1])/l}if(b<Q){const l=hyp(pt[b][0]-pt[i][0],pt[b][1]-pt[i][1]);vx=(pt[b][0]-pt[i][0])/l;vy=(pt[b][1]-pt[i][1])/l}if(a<0){ux=vx;uy=vy}if(b>=Q){vx=ux;vy=uy}let tx=ux+vx,ty=uy+vy;const l=hyp(tx,ty);if(l<.3){tx=ux;ty=uy}else{tx/=l;ty/=l}const k=Math.min(2.6,1/Math.max(.38,tx*ux+ty*uy));nr.push([-ty*k,tx*k])}
      for(let i=1;i<Q;i++){const a=pt[i-1],b=pt[i];if(a[4]!==b[4]||hyp(a[0]-b[0],a[1]-b[1])<.05)continue;const e=b[4],bt=e.r.get(c);for(const[z,w]of[[a,nr[i-1]],[b,nr[i]]])for(const s of[-1,1])F.push(z[0]*K,z[1]*K,w[0],w[1],z[2],z[3],s,z[5]*K,lg*K,idx.get(c),b[7]>0||bt===3?bt:3-bt,z[6]*K);nt++}}}
  return{v:new Float32Array(F),nt}}

function red(L){const t0=Date.now(),l=L.map(x=>({c:x.c,q:cada(x.p.map(p=>[p[0]*MPU,p[1]*MPU]),4)})).filter(x=>x.q.length>3).sort((a,b)=>b.q.length-a.q.length),cods=[...new Set(l.map(x=>x.c))].sort(),A=corredores(malla(l,15));ordena(A);const r=tiras(A,cods),K=1/MPU;return{v:r.v,nt:r.nt,cods,ms:Date.now()-t0,cor:A.map(e=>({p:e.p.map(p=>[p[0]*K,p[1]*K]),l:e.l*K,o:e.g?e.o.slice().reverse():e.o,b:(e.g?e.o.slice().reverse():e.o).map(c=>e.r.get(c))}))}} // o: de izquierda a derecha caminando de p[0] al final
if(typeof module!=='undefined'&&module.exports)module.exports=red;
else if(typeof document==='undefined')self.onmessage=e=>{try{const r=red(e.data.l);postMessage({id:e.data.id,r},[r.v.buffer])}catch(x){postMessage({id:e.data.id,mal:String(x&&x.stack||x)})}};
})();
