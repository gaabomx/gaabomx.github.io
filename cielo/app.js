'use strict';
const $=i=>document.getElementById(i),A=Astronomy,RAD=Math.PI/180,{sin,cos,atan2,asin,hypot,min,max,abs,round,PI}=Math;
const esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],norm=a=>{const n=hypot(...a)||1;return a.map(x=>x/n)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eq=(ra,de)=>[cos(de*RAD)*cos(ra*RAD),cos(de*RAD)*sin(ra*RAD),sin(de*RAD)];
const mul=(M,v)=>M.map(r=>dot(r,v)),altaz=v=>({alt:asin(max(-1,min(1,v[2])))/RAD,az:(atan2(v[0],v[1])/RAD+360)%360});
const dirv=(az,alt)=>[cos(alt*RAD)*sin(az*RAD),cos(alt*RAD)*cos(az*RAD),sin(alt*RAD)];
const ang=(a,b)=>Math.acos(max(-1,min(1,dot(a,b))))/RAD;
const PC=['N','NE','E','SE','S','SO','O','NO'],PL=['norte','noreste','este','sureste','sur','suroeste','oeste','noroeste'],rumbo=(az,L=PL)=>L[round(az/45)%8];
const guarda=(k,v)=>{try{localStorage.setItem('cielo-'+k,JSON.stringify(v))}catch{}},lee=k=>{try{return JSON.parse(localStorage.getItem('cielo-'+k))}catch{return null}};
const hora=t=>t.toLocaleTimeString('es-MX',{hour:'numeric',minute:'2-digit'});

/* ---------- estado ---------- */
let lat=17.06,lon=-96.72,ubicado=false,obs,D,W,H,dpr;
let R=[1,0,0],F=dirv(180,35),U=cross(R,F),fov=68;            // cámara: derecha, frente, arriba (este, norte, cenit)
{R=norm(cross(F,[0,0,1]));U=cross(R,F)}
let sensor=false,rum0=null,prec=null,decl=0,aj=lee('ajuste')||{yaw:0,pitch:0},ult=null,mAz=180,mAlt=35,giro=0;
let camOn=false,vr=false,cazando=false,ajusteOn=false,meta=null,centro=null,dt=0,lineas=true;
let sats=[],satEdo='cargando',av={on:false,l:[],edo:''},caps=[];
const O=[],ahora=()=>new Date(Date.now()+dt*36e5);
let M,Msun,G; // J2000 -> horizonte
function matriz(t){const r=A.Rotation_EQJ_HOR(t,obs).rot,v=j=>[-r[j][1],r[j][0],r[j][2]],a=v(0),b=v(1),c=v(2);return [0,1,2].map(i=>[a[i],b[i],c[i]])}
const PLA=[['Moon','Luna','#fff7e6',9],['Sun','Sol','#ffd36b',10],['Mercury','Mercurio','#d9cbb8',4],['Venus','Venus','#fff6dc',7],['Mars','Marte','#ff9a6b',5],['Jupiter','Júpiter','#ffe3bd',7],['Saturn','Saturno','#f3d9a0',5],['Uranus','Urano','#a8ecec',3],['Neptune','Neptuno','#8db4ff',3]];
const PDES={Moon:'A simple vista ya se notan sus mares oscuros.',Sun:'Nunca lo mires directo, ni con binoculares ni a través de un telescopio.',Mercury:'Solo se ve cerca del amanecer o del anochecer.',Venus:'El punto más brillante después de la Luna. Mucha gente lo confunde con un ovni.',Mars:'Se reconoce por su color rojizo.',Jupiter:'Con binoculares alcanzas a ver sus cuatro lunas grandes.',Saturn:'Con un telescopio pequeño ya se ven los anillos.',Uranus:'Necesitas binoculares.',Neptune:'Necesitas telescopio.'};
function planetas(){const t=ahora();for(const o of O)if(o.cuerpo){const e=A.Equator(o.cuerpo,t,obs,false,true);o.v=norm([e.vec.x,e.vec.y,e.vec.z]);try{const i=A.Illumination(o.cuerpo,t);o.mag=i.mag;if(o.cuerpo=='Moon'){o.fase=i.phase_fraction;o.tipo=`Luna, ${round(o.fase*100)}% iluminada`}else if(o.cuerpo!='Sun')o.dist=`${round(e.dist*149.6)} millones de km`}catch{}}}
function sitio(){obs=new A.Observer(lat,lon,ubicado?200:1500);try{decl=declinacion(lat,lon,new Date())}catch{decl=0}reloj()}
function reloj(){M=matriz(ahora());planetas();const n=mul(M,eq(192.859,27.128)),c=mul(M,eq(266.405,-28.936));G=[c,cross(n,c),n];for(const o of O)if(o.v)o.h=mul(M,o.v)}

/* ---------- sensores ---------- */
function orienta(e){
  if(e.alpha==null||e.beta==null)return;
  const ios=e.webkitCompassHeading!=null&&e.webkitCompassHeading>=0;
  if(e.type=='deviceorientation'&&!ios&&orienta.abs)return;
  if(e.type=='deviceorientationabsolute')orienta.abs=true;
  const a=e.alpha*RAD,b=e.beta*RAD,g=e.gamma*RAD,ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b),cg=cos(g),sg=sin(g);
  const X=[ca*cg-sa*sb*sg,sa*cg+ca*sb*sg,-cb*sg],Y=[-sa*cb,ca*cb,sb],Z=[ca*sg+sa*sb*cg,sa*sg-ca*sb*cg,cb*cg];
  if(ios){prec=e.webkitCompassAccuracy;if(abs(e.gamma)<40&&e.beta>-20&&e.beta<80){const d=((e.webkitCompassHeading+e.alpha)%360+360)%360;
    if(rum0==null)rum0=d;else{const k=e.beta<45?.04:.004;rum0+=(((d-rum0)%360+540)%360-180)*k}}}
  const th=((screen.orientation&&screen.orientation.angle)??window.orientation??0)*RAD,ct=cos(th),st=sin(th);
  let r=X.map((x,i)=>x*ct-Y[i]*st),u=X.map((x,i)=>x*st+Y[i]*ct),f=Z.map(z=>-z);
  const p=aj.pitch*RAD,f2=f.map((x,i)=>x*cos(p)+u[i]*sin(p)),u2=u.map((x,i)=>x*cos(p)-f[i]*sin(p));
  const h=((ios?rum0||0:0)+decl+aj.yaw)*RAD,ch=cos(h),sh=sin(h),y=v=>[v[0]*ch+v[1]*sh,-v[0]*sh+v[1]*ch,v[2]];
  const n={r:y(r),u:y(u2),f:y(f2)},t=performance.now();
  if(ult){const w=ang(n.f,ult.f)/max(.008,(t-ult.t)/1000);giro+=(w-giro)*.15}
  ult={...n,t};if(!sensor){sensor=true;R=n.r;U=n.u;F=n.f;chip()}
}
function suaviza(){
  if(sensor&&ult){const d=ang(F,ult.f),k=min(.6,.1+d*.05);F=norm(F.map((x,i)=>x+(ult.f[i]-x)*k));R=R.map((x,i)=>x+(ult.r[i]-x)*k);const s=dot(R,F);R=norm(R.map((x,i)=>x-s*F[i]));U=cross(R,F)}
  else{F=dirv(mAz,mAlt);R=dirv(mAz+90,0);U=cross(R,F)}
}
function chip(){const b=$('est');b.textContent=dt?`${dt>0?'+':''}${dt} h`:!sensor?'Mueve con el dedo':prec!=null&&(prec<0||prec>25)?'Calibrar brújula':'Calibrar'}

/* ---------- fondo (WebGL) ---------- */
const gl=$('gl').getContext('webgl',{antialias:false,alpha:false});let pr,un={};
if(gl){const S=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(x));return x};
pr=gl.createProgram();gl.attachShader(pr,S(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 q;void main(){q=p;gl_Position=vec4(p,0.,1.);}'));
gl.attachShader(pr,S(gl.FRAGMENT_SHADER,`precision highp float;varying vec2 q;uniform vec3 R,U,F,S,ga,gb,gc;uniform vec2 T;
float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.1+3.7;a*=.5;}return s;}
void main(){vec3 d=normalize(F+R*q.x*T.x+U*q.y*T.y);
vec3 g=vec3(dot(d,ga),dot(d,gb),dot(d,gc));float b=asin(clamp(g.z,-1.,1.)),l=atan(g.y,g.x);
float c=exp(-l*l*.9),w=.13+.13*c,cl=fb(g*7.+20.),cf=fb(g*19.);
float m=exp(-b*b/(w*w))*(.3+.9*c)*(.35+1.1*cl);m+=.55*exp(-(l*l/.05+b*b/.022));
float lane=smoothstep(.42,.68,fb(g*9.+5.))*exp(-pow((b+.015)/(w*.42),2.));m*=1.-.82*lane;
vec3 col=vec3(.018,.021,.042)+vec3(.016,.012,.03)*fb(g*3.);
col+=1.75*m*mix(vec3(.17,.21,.33),vec3(.46,.32,.23),clamp(c*.9+cf*.3-.15,0.,1.))*(.55+.6*cf);
float e=max(d.z,0.);col+=vec3(.05,.085,.1)*exp(-e*9.)+vec3(.13,.07,.03)*exp(-e*26.);
float az=atan(d.x,d.y),ri=.018+.05*n(vec3(cos(az)*3.,sin(az)*3.,1.))+.012*n(vec3(cos(az)*17.,sin(az)*17.,4.));
float s=smoothstep(-.0025,.0025,d.z-ri);vec3 su=vec3(.012,.015,.02)+col*.16;col=mix(su,col,s);
gl_FragColor=vec4(col+(h(vec3(gl_FragCoord.xy,1.))-.5)*.008,1.);}`));
gl.linkProgram(pr);gl.useProgram(pr);const B=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,B);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.bindAttribLocation(pr,0,'p');gl.vertexAttribPointer(gl.getAttribLocation(pr,'p'),2,gl.FLOAT,false,0,0);
for(const k of['R','U','F','S','ga','gb','gc','T'])un[k]=gl.getUniformLocation(pr,k)}
function fondo(x,w,tx,ty){if(!gl)return;const e=$('gl').width/W;gl.viewport(x*e,0,w*e,$('gl').height);for(const[k,v]of[['R',R],['U',U],['F',F],['ga',G[0]],['gb',G[1]],['gc',G[2]]])gl.uniform3fv(un[k],v);gl.uniform2f(un.T,tx,ty);gl.drawArrays(gl.TRIANGLES,0,3)}

/* ---------- dibujo 2D ---------- */
const c=$('c').getContext('2d');
function tam(){W=innerWidth;H=innerHeight;dpr=min(devicePixelRatio||1,2.5);$('c').width=W*dpr;$('c').height=H*dpr;$('gl').width=W*.75;$('gl').height=H*.75}
const col=bv=>bv<-.05?'#b9cdff':bv<.3?'#e2eaff':bv<.6?'#fffaf0':bv<1?'#ffeccb':bv<1.4?'#ffd2a1':'#ffb585';
const brillo={};function halo(k){if(brillo[k])return brillo[k];const x=document.createElement('canvas');x.width=x.height=64;const g=x.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,k);r.addColorStop(.12,k+'aa');r.addColorStop(.35,k+'28');r.addColorStop(1,k+'00');g.fillStyle=r;g.fillRect(0,0,64,64);return brillo[k]=x}
let E=null; // estrellas
function letra(t,x,y,k,s=13,w=500){c.font=`${w} ${s}px "Red Hat Text",system-ui`;c.fillStyle='#07080fa0';c.fillText(t,x+1,y+1);c.fillStyle=k;c.fillText(t,x,y)}
function ojo(x0,w){
  const fo=vr?80:fov,L=max(w,H),foc=L/2/Math.tan(fo*RAD/2),cx=x0+w/2,cy=H/2;
  if(!camOn||vr)fondo(x0,w,w/2/foc,H/2/foc);
  c.save();c.beginPath();c.rect(x0,0,w,H);c.clip();
  const pj=h=>{const z=dot(h,F);if(z<.12)return null;return[cx+dot(h,R)/z*foc,cy-dot(h,U)/z*foc,z]};
  const Q=[R,U,F].map(r=>[0,1,2].map(j=>r[0]*M[0][j]+r[1]*M[1][j]+r[2]*M[2][j])),pe=v=>{const z=dot(v,Q[2]);return z<.12?null:[cx+dot(v,Q[0])/z*foc,cy-dot(v,Q[1])/z*foc,z]};
  const usados=[],cabe=(x,y,a)=>{if(x<x0-20||x>x0+w||y<0||y>H)return false;for(const u of usados)if(abs(u[1]-y)<17&&x<u[0]+u[2]&&u[0]<x+a)return false;usados.push([x,y,a]);return true};
  // horizonte
  c.lineWidth=1.200;c.strokeStyle='#8fe3d955';c.beginPath();let on=false;for(let a=0;a<=360;a+=4){const p=pj(dirv(a,0));if(p){on?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]);on=true}else on=false}c.stroke();
  c.textAlign='center';for(let i=0;i<8;i++){const p=pj(dirv(i*45,0));if(p)letra(i%2?PC[i]:PL[i][0].toUpperCase()+PL[i].slice(1),p[0],p[1]+20,'#8fe3d9',i%2?13:16,600)}
  // constelaciones
  if(lineas){c.strokeStyle=camOn&&!vr?'#ffffff50':'#b8c7ff38';c.beginPath();for(const l of D.lv){let a=null;for(const v of l){const p=pe(v);if(a&&p){c.moveTo(a[0],a[1]);c.lineTo(p[0],p[1])}a=p}}c.stroke();
}
  // estrellas
  const lim=fo>75?5.2:fo>50?6:7,q0=Q[0],q1=Q[1],q2=Q[2],es=min(2.2,Math.sqrt(68/fo)),bajo=camOn&&!vr;
  for(let i=0,n=E.length;i<n;i+=5){const m=E[i+3];if(m>lim)break;const x=E[i],y=E[i+1],z=E[i+2],d=x*q2[0]+y*q2[1]+z*q2[2];if(d<.12)continue;
    const X=cx+(x*q0[0]+y*q0[1]+z*q0[2])/d*foc,Y=cy-(x*q1[0]+y*q1[1]+z*q1[2])/d*foc;if(X<x0-20||X>x0+w+20||Y<-20||Y>H+20)continue;
    const al=x*M[2][0]+y*M[2][1]+z*M[2][2],r=max(.62,(6.500-m)*.52)*es;c.globalAlpha=(al<0?.28:1)*min(1,max(.5,(8.200-m)/4));const k=D.co[i/5];
    if(m<3.2){const s=r*(m<1.500?12:8);c.drawImage(halo(k),X-s/2,Y-s/2,s,s)}
    c.fillStyle=k;if(r<1)c.fillRect(X-r,Y-r,r*2,r*2);else{c.beginPath();c.arc(X,Y,r*.75,0,7);c.fill()}}
  c.globalAlpha=1;c.textAlign='left';
  // objetos
  let mejor=null,mp=99;const cap=7*fo/68;
  const ver=(o,p,h)=>{const a=ang(h,F),pes=o.cuerpo||o.sat||o.avion?-1.5:o.raro||o.des?-.6:o.estrella?(o.mag>2?1.200:.4):.3;if(a<cap&&a+pes<mp){mp=a+pes;mejor=o}};
  for(const o of O){if(!o.h||o.oculto&&fo>40)continue;const p=pj(o.h);if(!p)continue;const[x,y]=p;if(x<x0-30||x>x0+w+30||y<-30||y>H+30)continue;
    if(o.estrella){if(o.mag<(fo>60?2.1:fo>35?3.500:6)&&(o.h[2]>0||fo<50)){if(cabe(x+9,y+4,o.n.length*7.500))letra(o.n,x+9,y+4,'#e9e6df',13)}ver(o,p,o.h);continue}
    const imp=o.cuerpo||o.des||o.raro||o==meta;if(!imp&&(fo>60?o.mag>4.500:fo>40&&o.mag>7.500))continue;
    c.globalAlpha=o.h[2]<0?.4:1;
    if(o.cuerpo){const s=o.cuerpo=='Sun'||o.cuerpo=='Moon'?max(13,.27*RAD*foc):o.t*es;const kk=o.k;c.drawImage(halo(kk),x-s*3.500,y-s*3.500,s*7,s*7);c.fillStyle=kk;c.beginPath();c.arc(x,y,o.cuerpo=='Sun'||o.cuerpo=='Moon'?s:s*.75,0,7);c.fill();
      if(o.cuerpo=='Moon')luna(x,y,s,o);if(o.cuerpo=='Saturn'){c.strokeStyle=kk;c.lineWidth=1.500;c.beginPath();c.ellipse(x,y,s*1.700,s*.5,-.4,0,7);c.stroke()}
      if(cabe(x+s+6,y+5,o.n.length*9))letra(o.n,x+s+6,y+5,'#ffe6bf',15,600)}
    else{const k=o.raro?'#ff8a72':o.gal?'#8fe3d9':'#c4b8f5';c.strokeStyle=k;c.fillStyle=k;c.lineWidth=1.500;
      if(o.gal){c.drawImage(halo('#8fe3d9'),x-15,y-15,30,30);c.beginPath();c.ellipse(x,y,9,3.500,-.5,0,7);c.stroke()}
      else if(o.raro){c.beginPath();c.moveTo(x,y-7);c.lineTo(x+7,y);c.lineTo(x,y+7);c.lineTo(x-7,y);c.closePath();c.stroke();c.fillRect(x-1.200,y-1.200,2.400,2.400)}
      else{c.beginPath();c.arc(x,y,5,0,7);c.setLineDash([2,2.500]);c.stroke();c.setLineDash([])}
      if((o.des||o.raro||fo<45||o==meta)&&cabe(x+13,y+4,o.n.length*7.200))letra(o.n,x+13,y+4,k,13)}
    c.globalAlpha=1;ver(o,p,o.h)}
  for(const s of sats)if(s.vis){const p=pj(s.h);if(!p)continue;c.strokeStyle='#fff';c.lineWidth=1.500;c.strokeRect(p[0]-4,p[1]-4,8,8);c.beginPath();c.moveTo(p[0]-10,p[1]);c.lineTo(p[0]-4,p[1]);c.moveTo(p[0]+4,p[1]);c.lineTo(p[0]+10,p[1]);c.stroke();if((s.iss||fo<60)&&cabe(p[0]+14,p[1]+4,s.n.length*7))letra(s.n,p[0]+14,p[1]+4,'#fff',13);ver(s,p,s.h)}
  if(av.on&&!dt)for(const s of av.l){if(!s.h||s.h[2]<0)continue;const p=pj(s.h);if(!p)continue;c.fillStyle='#ffe066';c.beginPath();c.moveTo(p[0],p[1]-7);c.lineTo(p[0]+6,p[1]+6);c.lineTo(p[0]-6,p[1]+6);c.fill();if(cabe(p[0]+10,p[1]+4,s.n.length*7))letra(s.n,p[0]+10,p[1]+4,'#ffe066',13);ver(s,p,s.h)}
  if(lineas){c.textAlign='center';for(const k of D.cv)if(k.r<3||fo<45){const p=pe(k.v),a=k.n.length*7;if(p&&cabe(p[0]-a/2,p[1],a))letra(k.n,p[0],p[1],'#aab4dcb0',13,400)}c.textAlign='left'}
  // mira y guía
  c.strokeStyle='#ffffffb0';c.lineWidth=1.500;const r=20;for(let i=0;i<4;i++){c.beginPath();c.arc(cx,cy,r,i*PI/2+.35,i*PI/2+PI/2-.35);c.stroke()}
  if(meta&&meta.h){const a=ang(meta.h,F);if(a>3){let x=dot(meta.h,R),y=-dot(meta.h,U);const n=hypot(x,y)||1;x/=n;y/=n;const d=min(w,H)*.24,X=cx+x*d,Y=cy+y*d,t=atan2(y,x);c.save();c.translate(X,Y);c.rotate(t);c.fillStyle=meta.raro?'#ff8a72':'#8fe3d9';c.beginPath();c.moveTo(20,0);c.lineTo(-10,-13);c.lineTo(-4,0);c.lineTo(-10,13);c.fill();c.restore();c.textAlign='center';letra(`${meta.n} · ${round(a)}°`,cx,cy+d+48<H*.7?cy+d+48:cy+50,'#fff',16,600);c.textAlign='left';meta.ya=false}
    else{const p=pj(meta.h);if(p){c.strokeStyle=meta.raro?'#ff8a72':'#8fe3d9';c.lineWidth=2.500;c.beginPath();c.arc(p[0],p[1],30+3*sin(performance.now()/250),0,7);c.stroke()}if(!meta.ya){meta.ya=true;navigator.vibrate&&navigator.vibrate(60)}mejor=meta}}
  if(cazando&&!vr)for(const k of pistas){if(k.p.length<3)continue;const u=k.p[k.p.length-1];c.strokeStyle='#ff8a72';c.lineWidth=2;c.strokeRect(u[0]-16,u[1]-16,32,32);c.beginPath();k.p.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.stroke()}
  if(vr&&mejor){c.textAlign='center';letra(mejor.n,cx,cy+52,'#fff',16,600);letra(mejor.tipo||'',cx,cy+72,'#a9abb8',13);c.textAlign='left'}
  c.restore();return mejor}
function luna(x,y,s,o){const sol=O.find(q=>q.cuerpo=='Sun');if(!sol||o.fase==null)return;const vx=dot(sol.h,R)-dot(o.h,R)*dot(sol.h,o.h),vy=-(dot(sol.h,U)-dot(o.h,U)*dot(sol.h,o.h)),t=atan2(vy,vx),k=1-2*o.fase;
  c.save();c.translate(x,y);c.rotate(t);c.fillStyle='#14161ff0';c.beginPath();c.arc(0,0,s+.5,PI/2,PI*1.500);c.ellipse(0,0,abs(k)*s,s,0,-PI/2,PI/2,k<0);c.fill();c.restore()}

/* ---------- satélites ---------- */
const TJ=36525;
function pos(s,t,g=satellite.gstime(t)){let p;try{p=satellite.propagate(s.rec,t).position}catch{}if(!p||isNaN(p.x))return null;
  const la=satellite.ecfToLookAngles({latitude:lat*RAD,longitude:lon*RAD,height:.2},satellite.eciToEcf(p,g));return{h:[cos(la.elevation)*sin(la.azimuth),cos(la.elevation)*cos(la.azimuth),sin(la.elevation)],km:la.rangeSat,p}}
function solEci(t){const e=A.Equator('Sun',t,obs,true,true);return norm([e.vec.x,e.vec.y,e.vec.z])}
function luz(p,s){const v=[p.x,p.y,p.z],d=dot(v,s);return d>0||hypot(...v.map((x,i)=>x-d*s[i]))>6371}
function mueve(){const t=ahora(),g=satellite.gstime(t),s=solEci(t);for(const k of sats){const a=pos(k,t,g);k.vis=!!a&&a.h[2]>.05;if(a){k.h=a.h;k.km=a.km;k.sol=luz(a.p,s);k.dist=`${round(a.km).toLocaleString('es-MX')} km`;k.dd=k.sol?'Le está pegando el Sol: si es de noche, se ve como un punto que cruza parejo y sin parpadear.':'Está en la sombra de la Tierra, así que ahora no se ve.'}else k.vis=false}
  const T=Date.now();for(const a of av.l){const q=(T-a.t)/1000,d=a.v*q/111320;const la=a.lat+d*cos(a.rum*RAD),lo=a.lon+d*sin(a.rum*RAD)/cos(la*RAD),n=(la-lat)*111.32,e=(lo-lon)*111.32*cos(lat*RAD),z=a.alt/1000-(n*n+e*e)/12742,l=hypot(n,e,z);a.h=[e/l,n/l,z/l];a.dist=`${round(l)} km`}}
function usaTle(x){const l=x.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),r=[];for(let i=0;i+2<l.length+0||i+2==l.length-0;i++)if(l[i+1]?.startsWith('1 ')&&l[i+2]?.startsWith('2 ')){const iss=/^ISS \(ZARYA|^iss$/i.test(l[i]);r.push({n:iss?'Estación Espacial':l[i],sat:1,iss,tipo:iss?'Estación Espacial Internacional':/R\/B/.test(l[i])?'Resto de cohete en órbita':'Satélite',rec:satellite.twoline2satrec(l[i+1],l[i+2])});i+=2}return r}
async function bajaSats(){const g=lee('tle');if(g&&Date.now()-g.t<6*36e5&&(sats=usaTle(g.x)).length)return satEdo='ok';
  try{const r=await fetch('https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=tle');const x=await r.text();sats=usaTle(x);if(!sats.length)throw 0;guarda('tle',{t:Date.now(),x});satEdo='ok'}
  catch{try{const j=await(await fetch('https://api.wheretheiss.at/v1/satellites/25544/tles')).json();sats=usaTle(`iss\n${j.line1}\n${j.line2}`);satEdo=sats.length?'iss':'no'}catch{if(g){sats=usaTle(g.x);satEdo='viejo'}else satEdo='no'}}}
function paso(){const s=sats.find(x=>x.iss);if(!s)return null;const t0=Date.now();let a=null;
  for(let i=0;i<10*2880;i++){const t=new Date(t0+i*3e4),p=pos(s,t);if(!p)return null;const alt=asin(p.h[2])/RAD;if(alt<12){if(a)return a;i+=alt<-30?8:0;continue}
    const e=A.Equator('Sun',t,obs,true,true),hs=A.Horizon(t,obs,e.ra,e.dec,null);if(hs.altitude>-6||!luz(p.p,norm([e.vec.x,e.vec.y,e.vec.z]))){if(a)return a;continue}
    if(!a)a={t,az:altaz(p.h).az,max:alt};a.max=max(a.max,alt);a.fin=t;a.az2=altaz(p.h).az}return a}
async function bajaAviones(){if(!av.on)return;try{const r=await fetch(`https://api.airplanes.live/v2/point/${lat.toFixed(1)}/${lon.toFixed(1)}/80`),j=await r.json(),T=Date.now();
  av.l=(j.ac||[]).filter(a=>a.lat&&typeof(a.alt_geom??a.alt_baro)=='number').map(a=>({n:(a.flight||a.r||'Avión').trim()||'Avión',avion:1,tipo:'Avión'+(a.t?' '+a.t:''),lat:a.lat,lon:a.lon,alt:(a.alt_geom??a.alt_baro)*.3048,v:(a.gs||0)*.5144,rum:a.track||0,t:T-(a.seen_pos||0)*1000,des:'Posición en vivo por su radiofaro ADS-B.'}));av.edo='ok'}catch{av.edo='no'}
  clearTimeout(bajaAviones.t);bajaAviones.t=setTimeout(bajaAviones,2e4)}

/* ---------- vigilar: luces que se mueven ---------- */
let pistas=[],fnd=null,quieto=0,ultC=0;const vc=document.createElement('canvas'),vx=vc.getContext('2d',{willReadFrequently:true}),AW=240;
function vigila(t){
  if(t-ultC<80)return;ultC=t;const v=$('v');if(!v.videoWidth)return;const AH=round(AW*H/W);if(vc.width!=AW||vc.height!=AH){vc.width=AW;vc.height=AH;fnd=null}
  const e=max(W/v.videoWidth,H/v.videoHeight),sw=W/e,sh=H/e;vx.drawImage(v,(v.videoWidth-sw)/2,(v.videoHeight-sh)/2,sw,sh,0,0,AW,AH);
  if(sensor&&giro>1.500){fnd=null;pistas=[];quieto=0;return estado('mueve')}
  const d=vx.getImageData(0,0,AW,AH).data,N=AW*AH,g=new Float32Array(N);for(let i=0;i<N;i++)g[i]=max(d[i*4],d[i*4+1],d[i*4+2]);
  if(!fnd){fnd=g;quieto=0;return}
  let su=0;const df=new Float32Array(N);for(let i=0;i<N;i++){const x=g[i]-fnd[i];df[i]=x;su+=abs(x);fnd[i]+=x*.12}const ru=su/N,th=max(22,ru*7);quieto++;
  if(ru>14){fnd=g;pistas=[];quieto=0;return estado('luz')}
  if(quieto<12)return estado('listo?');estado('ok');
  const vi=new Uint8Array(N),B=[];for(let i=0;i<N&&B.length<9;i++)if(df[i]>th&&!vi[i]){const q=[i];vi[i]=1;let sx=0,sy=0,s=0,n=0;while(q.length&&n<400){const j=q.pop(),x=j%AW,y=j/AW|0,p=df[j];sx+=x*p;sy+=y*p;s+=p;n++;for(const k of[x&&j-1,x<AW-1&&j+1,j-AW,j+AW])if(k>0&&k<N&&!vi[k]&&df[k]>th*.6){vi[k]=1;q.push(k)}}if(n<130)B.push([sx/s,sy/s])}
  if(B.length>8)return;const f=W/AW;
  for(const b of B){const p=[b[0]*f,b[1]*f,t];let m=null,md=34;for(const k of pistas){const u=k.p[k.p.length-1],q=hypot(u[0]-p[0],u[1]-p[1]);if(q<md&&u[2]!=t){md=q;m=k}}m?m.p.push(p):pistas.push({p:[p]})}
  pistas=pistas.filter(k=>t-k.p[k.p.length-1][2]<700);
  for(const k of pistas)if(!k.ya&&k.p.length>=8){const a=k.p[0],z=k.p[k.p.length-1],r=hypot(z[0]-a[0],z[1]-a[1]);let l=0;for(let i=1;i<k.p.length;i++)l+=hypot(k.p[i][0]-k.p[i-1][0],k.p[i][1]-k.p[i-1][1]);if(r>18&&r/l>.6){k.ya=true;captura(a,z)}}
}
function rayo(x,y){const foc=max(W,H)/2/Math.tan(fov*RAD/2);return norm(F.map((f,i)=>f+R[i]*(x-W/2)/foc-U[i]*(y-H/2)/foc))}
function cerca(h,g){const l=[];for(const s of sats)if(s.vis&&s.sol)l.push(s);for(const a of av.l)if(a.h&&a.h[2]>0)l.push(a);for(const o of O)if(o.h&&o.h[2]>0&&(o.cuerpo&&o.mag<5||o.estrella&&o.mag<2.500))l.push(o);return l.map(o=>({o,a:ang(o.h,h)})).filter(x=>x.a<g).sort((a,b)=>a.a-b.a)}
function captura(a,z){const h=rayo(z[0],z[1]),v=ang(rayo(a[0],a[1]),h)/((z[2]-a[2])/1000),cs=cerca(h,7).filter(x=>x.o.sat||x.o.avion),q=altaz(h);
  const m=document.createElement('canvas');m.width=m.height=144;const V=$('v'),e=max(W/V.videoWidth,H/V.videoHeight),s=130/e;try{m.getContext('2d').drawImage(V,V.videoWidth/2+(z[0]-W/2)/e-s/2,V.videoHeight/2+(z[1]-H/2)/e-s/2,s,s,0,0,144,144)}catch{}
  const t=cs.length?`Coincide con ${cs[0].o.n}`:'Sin identificar';
  const p=cs.length?`Estaba a ${round(cs[0].a)}° de donde se vio la luz.`:v>8?'Iba muy rápido: puede ser un meteoro, un insecto, un ave o un reflejo.':v>1.500?'Por su velocidad, lo más probable es un avión bajo, un dron o un ave.':'Lento y parejo: puede ser un avión lejano, un satélite que no está en la lista, un globo o un dron.';
  caps.unshift({t,p,img:m.toDataURL('image/jpeg',.8),d:`${hora(new Date())} · ${rumbo(q.az)}, ${round(q.alt)}° de altura · ${v.toFixed(1)}°/s`});caps.length=min(caps.length,40);$('blog').textContent=`Capturas (${caps.length})`;avisa(cs.length?t:'Algo se movió y no lo reconozco');navigator.vibrate&&navigator.vibrate([80,60,80])}
let edoC='';function estado(e){if(e==edoC)return;edoC=e;const m={mueve:['Deja quieto el cel','Recárgalo en algo firme apuntando al cielo. Si se mueve, todo parece moverse.'],'listo?':['Aprendiendo el fondo','Un par de segundos sin moverlo.'],luz:['Cambió la luz','Espera a que la cámara se acomode.'],ok:['Vigilando','Si una luz cruza el cuadro, la guardo y la comparo con los satélites conocidos.']}[e];$('czt').textContent=m[0];$('czp').textContent=m[1]}

/* ---------- interfaz ---------- */
let tA;function avisa(t,ms=3500){const a=$('av');a.textContent=t;a.hidden=false;clearTimeout(tA);tA=setTimeout(()=>a.hidden=true,ms)}
function hoja(t,h){$('ht').textContent=t;$('hc').innerHTML=h;$('hoja').hidden=false;$('hc').scrollTop=0}
const cierra=()=>{$('hoja').hidden=true;$('hc').innerHTML=''};$('hx').onclick=cierra;
const donde=o=>{if(!o.h)return'';const p=altaz(o.h);return p.alt>0?`${rumbo(p.az)}, a ${round(p.alt)}° de altura`:'debajo del horizonte'};
const fila=o=>{const i=ID.indexOf(o),a=o.h?altaz(o.h):null;return`<button class="f" data-o="${i}"><strong>${esc(o.n)}</strong><span>${esc(o.tipo||'')}</span><i class="${a&&a.alt>0?'si':''}">${a?a.alt>0?`${PC[round(a.az/45)%8]} ${round(a.alt)}°`:'no está arriba':''}</i></button>`};
let ID=[];
function lista(f){ID=[...O,...sats.filter(s=>s.vis),...av.l];const alto=(a,b)=>(b.h?b.h[2]:-2)-(a.h?a.h[2]:-2);f=f.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  if(!f)return`<h3>Galaxias</h3>${O.filter(o=>o.gal&&!o.raro&&o.des).sort(alto).map(fila).join('')}<h3>Planetas, Luna y Sol</h3>${O.filter(o=>o.cuerpo).sort(alto).map(fila).join('')}<h3>Estrellas más brillantes</h3>${O.filter(o=>o.estrella&&o.mag<1.500).sort(alto).map(fila).join('')}<h3>Nebulosas y cúmulos</h3>${O.filter(o=>!o.gal&&!o.raro&&!o.cuerpo&&!o.estrella&&o.des).sort(alto).map(fila).join('')}`;
  const r=ID.filter(o=>(o.n+' '+(o.tipo||'')+' '+(o.con||'')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(f)).sort(alto).slice(0,60);return r.map(fila).join('')||'<p>No encontré eso. Prueba con el nombre en español o el número Messier, como M31.</p>'}
function abreBuscar(){hoja('Buscar','<input type="search" id="q" placeholder="Andrómeda, Saturno, M42…" autocomplete="off"><p>El número es la altura sobre el horizonte en este momento.</p><div id="ls"></div>');$('ls').innerHTML=lista('');$('q').oninput=e=>$('ls').innerHTML=lista(e.target.value)}
function abreRaro(){ID=[...O];hoja('Rarezas',`<div id="iss" class="f" style="display:block"><strong>Próximo paso de la Estación Espacial</strong><br><span>Calculando…</span></div><p style="margin-top:12px">Cosas reales y extrañas del cielo. Toca una y te guío hasta ella. Casi ninguna se nota a simple vista, pero puedes ver la foto real del punto exacto.</p>${O.filter(o=>o.raro).sort((a,b)=>b.h[2]-a.h[2]).map(fila).join('')}`);
  setTimeout(()=>{const e=$('iss');if(!e)return;const p=paso(),s=e.querySelector('span');s.textContent=p?`${p.t.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long'})}, ${hora(p.t)}, aparece por el ${rumbo(p.az)}, sube a ${round(p.max)}° y se va por el ${rumbo(p.az2)}.`:satEdo=='ok'||satEdo=='iss'?'No hay pasos visibles en los próximos 10 días.':'No pude bajar las órbitas. Revisa tu internet y vuelve a entrar.'},60)}
function cuando(o){if(!o.v)return'';if(o.h[2]>0)return`Ahora está al ${donde(o)}.`;const t0=ahora().getTime();for(let i=1;i<144;i++){const t=new Date(t0+i*6e5),h=mul(matriz(t),o.v);if(h[2]>0){return`Ahora está debajo del horizonte. Sale por el ${rumbo(altaz(h).az)} a las ${hora(t)}`}}return'Desde donde estás nunca sale por encima del horizonte.'}
const facil=o=>o.cuerpo||o.sat||o.avion||o.mag==null?'':o.mag>50?'No se ve ni con telescopio casero.':o.mag<=5?'Se ve a simple vista si el cielo está oscuro.':o.mag<=8.500?'Con binoculares y cielo oscuro.':o.mag<=13?'Necesitas telescopio.':'Solo con telescopios grandes.';
const BAN={v:['Visible','CDS/P/DSS2/color'],i:['Infrarrojo','CDS/P/allWISE/color'],x:['Rayos X','CDS/P/RASS']};let fo=null;
function foto(b=fo.b,z=fo.z){fo.b=b;fo.z=z;const w=$('fw');if(!w)return;w.textContent='Cargando la foto real…';const i=new Image();i.alt=`Foto de ${fo.n} en ${BAN[b][0]}`;i.onload=()=>{if(i==fo.im)w.replaceChildren(i)};i.onerror=()=>{if(i==fo.im)w.textContent='No cargó la foto. Revisa tu internet.'};fo.im=i;
  i.src=`https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=${encodeURIComponent(BAN[b][1])}&ra=${fo.ra.toFixed(4)}&dec=${fo.de.toFixed(4)}&fov=${(z*(b=='x'?4:1)).toFixed(4)}&width=640&height=640&projection=TAN&format=jpg`;
  document.querySelectorAll('[data-b]').forEach(e=>e.classList.toggle('on',e.dataset.b==b))}
function ficha(o){if(!o)return;const f=o.v&&!o.cuerpo;
  hoja(o.n,`${f?`<div id="fw"></div><div class="fila">${Object.keys(BAN).map(k=>`<button class="s" data-b="${k}">${BAN[k][0]}</button>`).join('')}</div><div class="fila"><button class="s" data-z=".5">Acercar</button><button class="s" data-z="2">Alejar</button></div>`:''}
  <h3>${esc(o.tipo||'')}</h3><p>${esc([o.dd||o.des||'',o.con?`Está en la constelación de ${o.con}.`:'',o.dist?`Está a ${o.dist}${f?' años luz':''}.`:'',facil(o),cuando(o)].filter(Boolean).join(' '))}</p>
  <button class="g" id="guia">${o==meta?'Quitar la guía':'Llévame ahí'}</button>${f?'<p style="font-size:14px;margin-top:12px">Fotos: DSS2, AllWISE y ROSAT, servidas por el CDS de Estrasburgo. Son placas de archivo, no en vivo.</p>':''}`);
  if(f){const ra=(atan2(o.v[1],o.v[0])/RAD+360)%360,de=asin(o.v[2])/RAD;fo={n:o.n,ra,de,z:max(.03,min(8,(o.dim||20)/60*1.700)),b:'v'};foto()}
  $('guia').onclick=()=>{if(o==meta)meta=null;else{meta=o;meta.ya=false;if(o.h&&o.h[2]<0)avisa('Ahora está debajo del horizonte: la flecha te va a llevar hacia el suelo');if(!sensor)avisa('Sigue la flecha con el dedo')}cierra()}}
function aqui(){const v=[0,1,2].map(j=>F[0]*M[0][j]+F[1]*M[1][j]+F[2]*M[2][j]);return{n:'Este punto del cielo',tipo:'Zona sin nombre',des:'No hay nada con nombre propio en el centro de la mira, pero esta es la foto real de lo que hay ahí.',v,h:F.slice(),dim:35}}
const op=(id,t,s,on,x='')=>`<button class="op ${on===null?'no':on?'on':''} ${x}" id="${id}"><span>${t}<small>${s}</small></span></button>`;
function abreMas(){hoja('Ajustes',`${op('a1','Modo VR','Pantalla partida para visor tipo Cardboard',vr)}${op('a2','Calibrar','Si las estrellas salen corridas',null)}${op('a3','Modo rojo','No te deslumbra en la oscuridad',!$('rojo').hidden)}${op('a4','Líneas de constelaciones','',lineas)}${op('a5','Aviones en vivo','Manda tu ubicación aproximada (unos 10 km) a airplanes.live',av.on)}
  <h3>Hora del cielo</h3><p id="hh"></p><input type="range" id="ra" min="-12" max="12" step="0.5" value="${dt}" aria-label="Horas de diferencia"><div class="fila"><button class="s" id="h0">Ahora</button><button class="s" id="h9">Hoy a las 9 pm</button></div>
  <h3>Sobre el LiDAR</h3><p>El LiDAR del iPhone mide unos 5 metros, así que no alcanza nada del cielo, y Safari tampoco se lo presta a las páginas. Lo que sirve aquí es la brújula, el giroscopio, la ubicación y la cámara.</p>
  <h3>Qué tan exacto es</h3><p>La brújula de un cel suele fallar unos 5 a 15 grados. Con la calibración queda bastante mejor.</p><p>${ubicado?'Usando tu ubicación.':'Sin permiso de ubicación: uso Oaxaca de Juárez.'} Satélites: ${{ok:`${sats.length} cargados`,iss:'solo la Estación Espacial',viejo:'órbitas guardadas, menos exactas',no:'no se pudieron cargar',cargando:'cargando'}[satEdo]}.${av.on?` Aviones: ${av.edo=='ok'?av.l.length+' cerca':av.edo=='no'?'no se pudieron cargar':'cargando'}.`:''}</p>`);
  const hh=()=>{$('hh').textContent=dt?`Viendo el cielo de ${ahora().toLocaleString('es-MX',{weekday:'long',hour:'numeric',minute:'2-digit'})}`:'En vivo'},pon=x=>{dt=x;$('ra').value=x;reloj();mueve();chip();hh()};hh();
  $('ra').oninput=e=>pon(+e.target.value);$('h0').onclick=()=>pon(0);$('h9').onclick=()=>{const t=new Date();t.setHours(21,0,0,0);pon(round((t-Date.now())/18e5)/2)};
  $('a1').onclick=()=>{cierra();ponVR(true)};$('a2').onclick=calibra;$('a3').onclick=e=>{$('rojo').hidden=!$('rojo').hidden;$('a3').classList.toggle('on')};$('a4').onclick=()=>{lineas=!lineas;$('a4').classList.toggle('on')};
  $('a5').onclick=()=>{av.on=!av.on;av.edo='';$('a5').classList.toggle('on');if(av.on)bajaAviones();else{av.l=[];clearTimeout(bajaAviones.t)}}}
function calibra(){const ref=O.filter(o=>o.h&&o.h[2]>.17&&o.cuerpo!='Sun'&&o.mag<1.600).sort((a,b)=>a.mag-b.mag).slice(0,6);ID=[...O];
  hoja('Calibrar',`<h3>1. Despierta la brújula</h3><p>Aléjate de metales e imanes (quita la funda si trae imán) y mueve el cel dibujando un 8 en el aire. Luego ponlo plano unos segundos.${prec>0?` Tu cel reporta un error de ±${round(prec)}°.`:''}</p>
  <h3>2. Afina con algo que sí veas</h3><p>Elige algo que reconozcas en el cielo real, apúntale con la mira y confirma. Con la cámara prendida es más fácil. No uses el Sol.</p>${ref.map(o=>`<button class="f" data-cal="${ID.indexOf(o)}"><strong>${esc(o.n)}</strong><span>${esc(o.tipo)}</span><i class="si">${donde(o)}</i></button>`).join('')||'<p>Ahora no hay nada brillante que sirva. Inténtalo de noche.</p>'}
  <h3>O arrastra el cielo</h3><p>Prende la cámara y mueve el mapa con el dedo hasta que coincida con lo que ves.</p><div class="fila"><button class="s" id="k1">Arrastrar</button><button class="s" id="k2">Borrar ajustes</button></div>`);
  $('k1').onclick=()=>{if(!sensor)return avisa('Esto necesita los sensores de un cel');cierra();ajusteOn=true;avisa('Arrastra hasta que coincida y toca la tarjeta de abajo',5000)};$('k2').onclick=()=>{aj={yaw:0,pitch:0};guarda('ajuste',aj);avisa('Ajustes borrados')}}
let calO=null;
function fijaCal(){if(calO){const a=altaz(calO.h),b=altaz(ult?ult.f:F);aj.yaw+=((a.az-b.az)%360+540)%360-180;aj.pitch+=a.alt-b.alt;avisa(`Listo, calibrado con ${calO.n}`)}else avisa('Ajuste guardado');calO=null;ajusteOn=false;guarda('ajuste',aj)}
$('hc').onclick=e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.o!=null)ficha(ID[d.o]);else if(d.b)foto(d.b);else if(d.z)foto(fo.b,max(.02,min(30,fo.z*d.z)));else if(d.cal!=null){if(!sensor)return avisa('Esto necesita los sensores de un cel');calO=ID[d.cal];cierra()}};
document.querySelectorAll('nav [data-h]').forEach(b=>b.onclick=()=>({gal:abreBuscar,raro:abreRaro,mas:abreMas})[b.dataset.h]());
$('est').onclick=()=>dt?(dt=0,reloj(),chip()):calibra();
$('card').onclick=()=>calO||ajusteOn?fijaCal():ficha(centro||aqui());
async function ponCam(on){const v=$('v');if(!on){v.srcObject?.getTracks().forEach(t=>t.stop());v.srcObject=null;camOn=false}
  else{try{v.srcObject=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});await v.play().catch(()=>{});camOn=true;fov=64}catch{avisa('No hay permiso de cámara. Actívalo en los ajustes del navegador.');return false}}
  document.body.classList.toggle('cam',camOn);$('bcam').classList.toggle('on',camOn);if(!camOn&&cazando)caza(false);return true}
function caza(on){cazando=on;pistas=[];fnd=null;edoC='';$('cz').hidden=!on;$('card').hidden=on;$('bcaz').classList.toggle('on',on);if(on)estado('listo?')}
$('bcam').onclick=()=>ponCam(!camOn);$('bcaz').onclick=async()=>{if(cazando)return caza(false);if(dt){dt=0;reloj();chip()}if(camOn||await ponCam(true))caza(true)};
$('bid').onclick=()=>{const l=cerca(F,12);ID=[...O,...sats,...av.l];hoja('¿Qué es esa luz?',l.length?`<p>Esto brilla cerca del centro de la mira, del más cercano al más lejano:</p>${l.slice(0,8).map(x=>fila(x.o)).join('')}<p style="margin-top:12px">Si parpadea o trae luces de colores, es un avión o un dron.${av.on?'':' En Ajustes puedes activar los aviones en vivo.'}</p>`:`<p>Nada brillante conocido en esa dirección. Antes de pensar en algo raro: avión, dron, globo, foco lejano o reflejo del lente.${av.on?'':' Activa los aviones en vivo en Ajustes para descartarlos.'}</p>`)};
$('blog').onclick=()=>hoja('Capturas',caps.length?`<p>Se borran al cerrar la página. Mantén presionada una foto para guardarla.</p>${caps.map(k=>`<div class="cap"><img src="${k.img}" alt="Recorte de la cámara"><div><strong>${esc(k.t)}</strong><p>${esc(k.d)}</p><p>${esc(k.p)}</p></div></div>`).join('')}`:'<p>Todavía no se ha movido nada. Recarga el cel en algo firme apuntando a una zona oscura del cielo.</p>');
function ponVR(on){vr=on;document.body.classList.toggle('vr',on);$('sv').hidden=!on;if(on){if(camOn)ponCam(false);document.documentElement.requestFullscreen?.().then(()=>screen.orientation?.lock?.('landscape').catch(()=>{})).catch(()=>{});if(H>W)avisa('Gira el cel y ponlo en el visor')}else if(document.fullscreenElement)document.exitFullscreen()}
$('sv').onclick=()=>ponVR(false);
// dedos
const de=new Map();let pz=0;const C=$('c');
C.onpointerdown=e=>{C.setPointerCapture(e.pointerId);de.set(e.pointerId,[e.clientX,e.clientY]);pz=0};
C.onpointermove=e=>{const a=de.get(e.pointerId);if(!a)return;const dx=e.clientX-a[0],dy=e.clientY-a[1];de.set(e.pointerId,[e.clientX,e.clientY]);
  if(de.size==2){const[p,q]=[...de.values()],d=hypot(p[0]-q[0],p[1]-q[1]);if(pz)fov=max(8,min(100,fov*pz/d));pz=d;return}
  const k=fov/max(W,H);if(ajusteOn&&sensor){aj.yaw-=dx*k/max(.3,cos(asin(F[2])));aj.pitch+=dy*k}else if(!sensor){mAz=(mAz-dx*k/max(.25,cos(mAlt*RAD))+360)%360;mAlt=max(-89,min(89,mAlt+dy*k))}};
C.onpointerup=C.onpointercancel=e=>{de.delete(e.pointerId);pz=0};C.onwheel=e=>{fov=max(8,min(100,fov*(1+e.deltaY*.001)))};
onkeydown=e=>{if(e.target.tagName=='INPUT'||sensor)return;const k={ArrowLeft:[-4,0],ArrowRight:[4,0],ArrowUp:[0,4],ArrowDown:[0,-4]}[e.key];if(k){mAz=(mAz+k[0]+360)%360;mAlt=max(-89,min(89,mAlt+k[1]))}};
/* ---------- ciclo ---------- */
let uH=0,uS=0,uR=0,prev='';
function cuadro(t){requestAnimationFrame(cuadro);if(!E)return;if(document.hidden)return;
  if(t-uR>2000){uR=t;reloj()}if(t-uS>250){uS=t;mueve()}
  if($('ini').hidden)suaviza();else{mAz=(t/250+170)%360;mAlt=32;F=dirv(mAz,mAlt);R=dirv(mAz+90,0);U=cross(R,F)}
  c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
  if(vr){ojo(0,W/2);centro=ojo(W/2,W/2)}else centro=ojo(0,W);
  if(cazando)vigila(t);
  if(t-uH>150){uH=t;const p=altaz(F);$('dir').textContent=`${PC[round(p.az/45)%8]} ${round(p.az)}° · altura ${round(p.alt)}°`;
    const x=calO?[`Centra ${calO.n} en la mira`,'Usa el objeto real, no el del mapa','Ya está centrado']:ajusteOn?['Arrastra el cielo','Haz que coincida con lo que ves','Guardar ajuste']:centro?[centro.n,[centro.tipo,centro.dist&&(centro.cuerpo||centro.sat||centro.avion?`a ${centro.dist}`:`a ${centro.dist} años luz`)].filter(Boolean).join(' · '),centro.v&&!centro.cuerpo?'Ver foto real':'Ver más']:[F[2]<-.05?'Estás apuntando al suelo':'Aquí no hay nada con nombre',F[2]<-.05?'Lo tenue es el cielo del otro lado de la Tierra':'Igual puedes ver qué hay en ese punto','Ver foto real de este punto'],s=x.join('|');
    if(s!=prev){prev=s;const k=$('card').children;x.forEach((y,i)=>k[i].textContent=y)}}}
$('go').onclick=async()=>{let ok=true;const Q=window.DeviceOrientationEvent;
  if(Q?.requestPermission)try{ok=await Q.requestPermission()=='granted'}catch{ok=false}
  addEventListener('deviceorientationabsolute',orienta);addEventListener('deviceorientation',orienta);
  F=dirv(mAz=180,mAlt=35);$('ini').hidden=true;$('top').hidden=$('bot').hidden=false;chip();
  navigator.geolocation?.getCurrentPosition(p=>{lat=p.coords.latitude;lon=p.coords.longitude;ubicado=true;sitio()},()=>avisa('Sin tu ubicación uso Oaxaca de Juárez'),{timeout:15000,maximumAge:6e5});
  setTimeout(()=>{if(!sensor)avisa(ok?'No detecto los sensores. Abre la página en Safari o Chrome, o mueve el cielo con el dedo.':'Sin permiso de movimiento. Mueve el cielo con el dedo, o recarga y acepta.',7000)},2500);
  try{await navigator.wakeLock?.request('screen')}catch{}};
addEventListener('resize',tam);tam();
fetch('datos.json').then(r=>r.json()).then(d=>{D=d;const n=d.e.length/4;E=new Float32Array(n*5);d.co=[];for(let i=0;i<n;i++){E.set([...eq(d.e[i*4],d.e[i*4+1]),d.e[i*4+2],0],i*5);d.co.push(col(d.e[i*4+3]))}
  d.lv=d.l.map(l=>l.map(p=>eq(p[0],p[1])));d.cv=d.c.map(k=>({n:k[0],v:eq(k[1],k[2]),r:k[3]}));
  for(const p of PLA)O.push({n:p[1],cuerpo:p[0],tipo:p[0]=='Sun'?'Nuestra estrella':'Planeta',k:p[2],t:p[3],des:PDES[p[0]],mag:0});
  for(const r of d.r)O.push({n:r[0],tipo:r[1],v:eq(r[2],r[3]),mag:r[4],dim:r[5],dist:r[6],des:r[7],raro:1});
  for(const o of d.o)O.push({n:o[0],tipo:o[1],v:eq(o[2],o[3]),mag:o[4],dim:o[5],dist:o[6],des:o[7],gal:o[8]});
  const ya=new Set(d.r.map(r=>r[0]));for(const s of d.n)if(!ya.has(s[1])){const i=s[0]*5;O.push({n:s[1],tipo:'Estrella',con:s[2],v:[E[i],E[i+1],E[i+2]],mag:E[i+3],dist:s[3]?s[3].toLocaleString('es-MX'):'',estrella:1,dim:12})}
  sitio();$('go').disabled=false;$('go').textContent='Empezar';bajaSats()}).catch(e=>{console.error(e);$('go').textContent='No cargó. Recarga la página.'});
requestAnimationFrame(cuadro);
