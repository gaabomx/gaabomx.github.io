/* Ciudad en 3D de Binni Rutas: casas reales con su altura, luz y sombras de sol, fachadas, tinacos y árboles.
   La geometría y el mapa de luz los arma lib/ciudad-w.js en otro hilo; aquí se elige qué cuadros se ven y se dibujan dentro del mapa.
   Dos capas: "suelo" (sombras sobre el piso, va debajo de las rutas) y "capa" (la ciudad). */
window.nxCiudad=function(gl,o){ // o: {U0,X0,Y0,mat(args,O),foto(),dia(),fino(),viaje()}
  const CASAS='https://data.source.coop/vida/google-microsoft-osm-open-buildings/pmtiles/by_country/country_iso=MEX/MEX.pmtiles',FOTO='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  const U=256,LADO=584.6,MZ=1/(40075016.686*Math.cos(17.065*Math.PI/180)),Q=new Map();let G=null,P={},MA={},W=null,vivos=0,fallos=0,ult=0,ani=null;
  const C={on:false,mal:typeof OffscreenCanvas==='undefined'||typeof Worker==='undefined'||!('createImageBitmap'in window),listo:0,al:null};
  /* ---------- luz: la misma para todo ---------- */
  const LUZ=`
uniform sampler2D u_l;uniform vec3 u_sol,u_ojo;uniform float u_f,u_noche,u_g;
float hs(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 luz2(vec2 uv,float z){vec4 l=texture(u_l,uv);return vec2(mix(1.,smoothstep(-.5,.4,z-l.r*63.75),u_g),1.-.46*smoothstep(0.,5.2,l.g*31.875-z)*u_g);} // sol y qué tan encerrado está
vec3 cielo(vec3 r){return u_noche>.5?mix(vec3(.13,.11,.20),vec3(.05,.05,.10),clamp(r.z*1.4,0.,1.)):mix(vec3(.86,.90,.94),vec3(.36,.55,.80),pow(clamp(r.z,0.,1.),.55));}
vec3 hombro(vec3 c){return mix(c,.74+.26*(1.-exp(-(c-.74)/.26)),step(.74,c));}
vec3 ilum(vec3 c,vec3 N,float s,float a){float d=max(dot(N,u_sol),0.);if(u_noche>.5)return c*(vec3(.64,.64,.76)*(.70+.30*N.z)*a+vec3(.62,.64,.80)*d*s*.72);
 return hombro(c*(vec3(.58,.64,.75)*(.72+.28*N.z)*a+vec3(1.,.93,.81)*d*s*(u_f>.5?.86:.66)+vec3(.10,.085,.065)*(1.-N.z)*a));}
vec3 farol(float a,float z){return u_noche<.5?vec3(0.):vec3(.40,.25,.11)*exp(-z*.42)*smoothstep(.72,1.,a);}`;
  const VC=`#version 300 es
precision highp float;uniform mat4 u_m;uniform float u_mz,u_g;in vec2 a;in vec2 zs;in vec3 n;in float id;in float h0;in vec2 e;in vec4 col;out vec2 v_uv;out vec3 v_n,v_p,v_w;out vec4 v_c;flat out vec3 v_i;flat out float v_id;
void main(){float h=h0*.01,z=zs.x*.01;v_n=n;v_id=id;v_c=col;v_i=vec3(e.x,h,e.y*.25);v_p=vec3(zs.y*.01,z,h);v_uv=a/8192.;v_w=vec3(a*${(LADO/8192).toFixed(8)},z);gl_Position=u_m*vec4(a/32.,z*u_mz*u_g,1.);}`;
  /* casas: techo con su foto; paredes con puerta, cortina, ventanas con marco y vidrio que refleja el cielo */
  const FC=`#version 300 es
#define DET 1
precision highp float;uniform sampler2D u_t;uniform vec3 u_techo,u_pared;in vec2 v_uv;in vec3 v_n,v_p,v_w;in vec4 v_c;flat in vec3 v_i;flat in float v_id;out vec4 o;${LUZ}
float cj(vec2 p,vec2 b,vec2 f){vec2 q=smoothstep(f,-f,abs(p)-b);return q.x*q.y;}
vec3 pinta(float t){return t<.32?vec3(.90,.87,.81):t<.50?vec3(.78,.74,.68):t<.62?vec3(.88,.70,.43):t<.71?vec3(.76,.46,.33):t<.78?vec3(.56,.66,.71):t<.86?vec3(.84,.62,.53):t<.93?vec3(.62,.67,.53):vec3(.66,.37,.35);}
void main(){float id=floor(v_id*255.+.5),z=v_p.y,h=v_p.z,w=v_i.z;vec3 V=normalize(u_ojo-v_w),N=normalize(v_n+vec3(0.,0.,1e-4)),c;float r1=hs(vec2(id,1.)),r2=hs(vec2(id,3.));bool foto=v_c.a>.4&&v_c.a<.6||v_c.a>.997,liso=v_c.a>.9;
if(v_i.x<.5){ // techo: en satélite la foto ya trae su luz
 if(u_f>.5){o=vec4(texture(u_t,v_uv).rgb,1.);return;}vec2 l2=luz2(v_uv,z+.2);float s=l2.x,a=l2.y;
 c=u_techo*(.96+.07*r1);if(foto)c=u_noche>.5?mix(c,v_c.rgb*vec3(.30,.27,.42),.45):mix(c,mix(vec3(dot(v_c.rgb,vec3(.3,.59,.11))),v_c.rgb,.62)*.62+.38,.55);o=vec4(ilum(c,N,s,a),1.);return;}
bool den=dot(N,V)<0.;if(den)N=-N;vec2 uv=v_uv+N.xy*${(0.9/LADO).toFixed(7)};vec2 l2=luz2(uv,z);float s=dot(N,u_sol)>0.?l2.x:0.,a=l2.y;
vec3 b=pinta(r2);if(u_f<.5)b=u_noche>.5?mix(u_pared,b*vec3(.34,.29,.44),.4):mix(u_pared,b*1.05,.5);
if(liso||den){c=mix(b,vec3(dot(b,vec3(.33))),.55)*(u_f<.5&&u_noche>.5?1.:.93);o=vec4(ilum(c,N,s,a),1.);return;}
c=b;
#if DET
float px=max(fwidth(v_p.x),1e-4),pz=max(fwidth(z),1e-4),det=1.-smoothstep(.45,1.7,max(px,pz));
c*=1.-.10*smoothstep(.7,.0,z)-.05*hs(floor(vec2(v_p.x*2.+id,z*1.3)))*det; // zoclo y manchas de la intemperie
c*=1.+.10*smoothstep(h-.34-pz,h-.34+pz,z)*det; // pretil
float vid=0.;vec3 vdr=vec3(0.);float r3=hs(vec2(id,w));
if(w>1.7&&h>2.2&&det>0.&&(r3>.24||w>7.)){float nf=max(1.,floor((h+.4)/2.75)),fh=(h-.35)/nf,k=min(floor(z/fh),nf-1.),y=z-k*fh,n=max(1.,floor(w/2.9)),cw=w/n,i=min(floor(v_p.x/cw),n-1.),x=v_p.x-(i+.5)*cw,r=hs(vec2(i+id*.37,k*3.1+w));vec2 f=vec2(px,pz)*.75;
 float puerta=floor(r3*7.13*n)-floor(r3*7.13)*n;bool pb=k<.5&&i==mod(puerta,n);
 if(pb&&cw>3.1&&r2<.62){float g=cj(vec2(x,y-1.2),vec2(min(cw*.5-.22,1.65),1.2),f);vec3 m=(r1<.4?vec3(.88,.89,.90):r1<.7?vec3(.32,.33,.36):vec3(.46,.33,.24))*(.90+.10*smoothstep(.12,.3,abs(fract(y*3.6)-.5)));c=mix(c,m*(u_noche>.5?.55:1.),g*det);} // cortina o zaguán
 else if(pb){float g=cj(vec2(x,y-1.05),vec2(.62,1.1),f),q=cj(vec2(x,y-1.02),vec2(.48,1.02),f);c=mix(c,c*1.18+.04,g*det);c=mix(c,r1<.5?vec3(.34,.22,.15):vec3(.22,.27,.30),q*det);}
 else if(r>(k<.5?.34:.2)&&fh>2.1){float vw=min(cw*.5-.28,.52+.34*r2),vh=r1<.25?.92:.62,yc=k<.5?1.5:1.42;if(r1<.25)yc=1.28;float m=cj(vec2(x,y-yc),vec2(vw+.10,vh+.10),f),q=cj(vec2(x,y-yc),vec2(vw,vh),f),t=1.-smoothstep(-f.x,f.x,abs(x)-.03);
  c*=1.-.28*cj(vec2(x,y-(yc-vh-.24)),vec2(vw+.16,.09),f)*det;c=mix(c,mix(c*1.12+.05,vec3(.92,.92,.90),r2),m*det); // sombra del repisón y marco
  vec3 R=reflect(-V,N);float fr=.16+.74*pow(1.-clamp(dot(N,V),0.,1.),3.);vdr=mix(mix(vec3(.10,.12,.15),vec3(.52,.49,.44),step(.62,r)*.55),cielo(R),fr);vdr*=.72+.28*smoothstep(yc+vh-.05,yc+vh-.32,y);
  if(u_noche>.5&&hs(vec2(r,id))>.66)vdr=mix(vec3(1.35,.98,.52),vec3(1.15,1.05,.86),r1)*(.75+.25*hs(vec2(id,i)));
  vid=q*(1.-t*.9)*det;}}
vec3 L=ilum(c,N,s,a);L+=b*farol(a,z);if(u_noche>.5&&det<.6&&r3>.3)L+=vec3(.30,.20,.09)*step(.55,hs(vec2(floor(v_p.x*.35)+id,floor(z*.36))))*(1.-det)*.55;o=vec4(mix(L,vdr*(u_noche>.5?1.:.55+.45*a),vid),1.);
#else
vec3 L=ilum(c*.94,N,s,a)+b*farol(a,z);if(u_noche>.5&&w>1.7)L+=vec3(.30,.20,.09)*step(.55,hs(vec2(floor(v_p.x*.35)+id,floor(z*.36))))*.55;o=vec4(L,1.);
#endif
}`;
  /* árboles: copa irregular con hojas; el color sale de la foto */
  const VA=`#version 300 es
precision highp float;uniform mat4 u_m;uniform float u_mz,u_g;in vec4 a;in vec2 i;in vec4 t;in vec4 k;out vec3 v_n,v_w,v_q;out vec2 v_uv;out float v_h;flat out vec4 v_c;
void main(){float r=t.x*.05,H=t.y/15.,sd=t.z*.0246;v_c=vec4(k.rgb,a.w);vec3 p=a.xyz;float cz=min(r*.92,H*.41);vec3 q;if(a.w<.5){float an=atan(p.y,p.x);float d=1.+.15*sin(an*3.+sd*5.+p.z*2.6)+.11*sin(an*5.-sd*9.+p.z*5.)+.09*sin(p.z*7.+sd*3.);q=vec3(p.xy*r*d,H-cz+p.z*cz*(.94+.1*d));v_n=normalize(vec3(p.xy,p.z*1.05));}else{q=vec3(p.xy*(.09+r*.045),p.z*(H-cz));v_n=vec3(p.xy*7.,.2);}
 v_q=q+vec3(sd*31.,sd*17.,0.);v_h=(q.z-(H-2.*cz))/(2.*cz);v_uv=i/8192.;v_w=vec3(i*${(LADO/8192).toFixed(8)}+q.xy,q.z);gl_Position=u_m*vec4(i/32.+q.xy*${(256/LADO).toFixed(6)},q.z*u_mz*u_g,1.);}`;
  const FA=`#version 300 es
#define DET 1
precision highp float;in vec3 v_n,v_w,v_q;in vec2 v_uv;in float v_h;flat in vec4 v_c;out vec4 o;${LUZ}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){vec3 N=normalize(v_n);if(v_c.a>.5){o=vec4(ilum(vec3(.36,.29,.22)*(u_noche>.5?.5:1.),N,.5,.8),1.);return;}
#if DET
 vec3 V=normalize(u_ojo-v_w);float n=vn(v_q*2.6);if(dot(N,V)<.36*(1.-n)+.02)discard;N=normalize(N+(vec3(n,fract(n*7.3),fract(n*3.1))-.5)*.8);
#else
 float n=.62+.2*sin(v_q.x*2.3+v_q.z)*sin(v_q.y*2.1-v_q.z*1.7);
#endif
 float s=mix(.35,1.,luz2(v_uv,v_w.z+1.6).x),w=clamp(dot(N,u_sol)*.62+.38,0.,1.);w*=mix(w,1.,.5);vec3 b=v_c.rgb;b=mix(b,vec3(.17,.23,.12),.38);
 if(u_f<.5)b=u_noche>.5?mix(b,vec3(.12,.21,.17),.7)*.95:mix(b,vec3(.35,.48,.29),.66);else b=mix(vec3(dot(b,vec3(.3,.59,.11))),b,.82)*1.05;
 b*=.56+.88*n;b*=mix(.50,1.12,smoothstep(-.05,.85,v_h));vec3 L=u_noche>.5?b*(vec3(.62,.66,.84)*.75+vec3(.5,.52,.7)*w*s):hombro(b*(vec3(.62,.70,.78)*.74+vec3(1.16,1.06,.80)*w*s*(u_f>.5?.92:.84)));o=vec4(L,1.);}`;
  /* tinacos */
  const VT=`#version 300 es
precision highp float;uniform mat4 u_m;uniform float u_mz,u_g;in vec4 a;in vec3 b;in vec2 i;in float z0;in vec2 t;out vec3 v_n,v_w;out vec2 v_uv;flat out float v_t;
void main(){float r=t.x*.005;vec3 q=vec3(a.xy*r,z0*.01+a.z*r*2.15);v_n=b;v_t=t.y;v_uv=i/8192.;v_w=vec3(i*${(LADO/8192).toFixed(8)}+q.xy,q.z);gl_Position=u_m*vec4(i/32.+q.xy*${(256/LADO).toFixed(6)},q.z*u_mz*u_g,1.);}`;
  const FT=`#version 300 es
precision highp float;in vec3 v_n,v_w;in vec2 v_uv;flat in float v_t;out vec4 o;${LUZ}
void main(){vec3 N=normalize(v_n),V=normalize(u_ojo-v_w),c=v_t<.5?vec3(.13,.13,.14):v_t<1.5?vec3(.80,.72,.58):vec3(.62,.66,.70);if(u_f<.5&&u_noche>.5)c*=.45;float s=luz2(v_uv,v_w.z+.5).x,e=pow(max(dot(reflect(-u_sol,N),V),0.),18.);o=vec4(ilum(c,N,s,1.)+vec3(.5)*e*s*(u_noche>.5?.3:1.),1.);}`;
  /* piso: en satélite se pinta la foto con sus sombras; en el mapa solo se oscurece */
  const VS=`#version 300 es
precision highp float;uniform mat4 u_m;in vec2 a;out vec2 v_uv;void main(){v_uv=a;gl_Position=u_m*vec4(a*256.,0.,1.);}`;
  const FF=`#version 300 es
precision mediump float;uniform sampler2D u_t;uniform float u_al;in highp vec2 v_uv;out vec4 o;void main(){o=vec4(texture(u_t,v_uv).rgb,1.)*u_al;}`;
  const FS=`#version 300 es
precision highp float;uniform sampler2D u_l;uniform float u_al,u_noche,u_g;in vec2 v_uv;out vec4 o;
void main(){vec3 l=texture(u_l,v_uv).rgb;float s=1.-l.b,a=smoothstep(.3,6.5,l.g*31.875),k=u_noche>.5?s*.34+a*.34:s*.25+a*.17;k=clamp(k*u_g,0.,.62);o=vec4((u_noche>.5?vec3(.02,.015,.04):vec3(.16,.13,.30))*k,k)*u_al;}`;
  const ATR={c:['a','zs','n','id','h0','e','col'],a:['a','i','t','k'],t:['a','b','i','z0','t'],s:['a']};
  function prog(g,v,f,at){const sh=(t,c)=>{const x=g.createShader(t);g.shaderSource(x,c);g.compileShader(x);if(!g.getShaderParameter(x,g.COMPILE_STATUS)&&!g.isContextLost())throw new Error(g.getShaderInfoLog(x));return x},p=g.createProgram();g.attachShader(p,sh(g.VERTEX_SHADER,v));g.attachShader(p,sh(g.FRAGMENT_SHADER,f));at.forEach((n,i)=>g.bindAttribLocation(p,i,n));g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS)&&!g.isContextLost())throw new Error('programa '+g.getProgramInfoLog(p));const u={};for(const n of['u_m','u_mz','u_g','u_t','u_l','u_f','u_noche','u_techo','u_pared','u_sol','u_ojo','u_al'])u[n]=g.getUniformLocation(p,n);return{p,u}}
  const buf=(g,t,d)=>{const b=g.createBuffer();g.bindBuffer(t,b);g.bufferData(t,d,g.STATIC_DRAW);return b};
  /* mallas que se repiten: copa de árbol (cerca y lejos), tinaco y piso */
  function mallas(g){const copa=(n,m,tr)=>{const v=[],x=[];for(let j=0;j<=m;j++)for(let i=0;i<n;i++){const f=-1.35+(j/m)*(1.35+Math.PI/2),t=(i+(j&1)*.5)/n*6.28319,c=Math.cos(f);v.push(Math.cos(t)*c,Math.sin(t)*c,Math.sin(f),0)}for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n;x.push(a,b,b+n,a,b+n,a+n)}if(tr){const k=v.length/4;for(let i=0;i<5;i++){const t=i/5*6.28319;v.push(Math.cos(t)*1.3,Math.sin(t)*1.3,0,1,Math.cos(t),Math.sin(t),1.15,1)}for(let i=0;i<5;i++){const a=k+i*2,b=k+(i+1)%5*2;x.push(a,b,b+1,a,b+1,a+1)}}return{v:buf(g,g.ARRAY_BUFFER,new Float32Array(v)),x:new Uint16Array(x),n:x.length}};
    const v=[],x=[],an=[[0,1,0],[1,1,0],[1,1,.12],[1.02,1,.5],[1,1,.86],[.72,.8,.97],[.3,.3,1.02],[.3,.1,1.1],[0,0,1.1]],n=12;an.forEach(([r,,z],j)=>{for(let i=0;i<n;i++){const t=i/n*6.28319,q=an[Math.min(an.length-1,j+1)],p=an[Math.max(0,j-1)],dr=q[0]-p[0],dz=(q[2]-p[2])*2.15,l=Math.hypot(dr,dz)||1,a=j<2?1:dz/l,b=j<2?0:-dr/l;v.push(Math.cos(t)*r,Math.sin(t)*r,z,0,Math.cos(t)*a,Math.sin(t)*a,b)}});for(let j=1;j<an.length-1;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n;x.push(a,b,b+n,a,b+n,a+n)}
    return{cerca:copa(11,6,true),lejos:copa(6,3,false),tin:{v:buf(g,g.ARRAY_BUFFER,new Float32Array(v)),x:new Uint16Array(x),n:x.length},piso:{v:buf(g,g.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]))}}}
  function listo(g){if(G===g&&P.c)return true;G=g;try{const lej=s=>s.replace('#define DET 1','#define DET 0');P.c=prog(g,VC,FC,ATR.c);P.c2=prog(g,VC,lej(FC),ATR.c);P.a=prog(g,VA,FA,ATR.a);P.a2=prog(g,VA,lej(FA),ATR.a);P.f=prog(g,VS,FF,ATR.s);P.t=prog(g,VT,FT,ATR.t);P.s=prog(g,VS,FS,ATR.s);MA=mallas(g);const v=g.createVertexArray();g.bindVertexArray(v);g.bindBuffer(g.ARRAY_BUFFER,MA.piso.v);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,8,0);g.bindVertexArray(null);MA.piso.a=v;ani=g.getExtension('EXT_texture_filter_anisotropic');return true}catch(e){P={};console.warn('ciudad 3D',e.message);falla();return false}}
  const alta=(m,g)=>{for(const q of Q.values())suelta(q,g!==G);Q.clear();vivos=0;P={};G=null;listo(g)};
  /* punto donde está la cámara, en metros dentro del cuadro */
  function ojo(m){const a=[m[0],m[4],m[8]*MZ],b=[m[1],m[5],m[9]*MZ],c=[m[3],m[7],m[11]*MZ],d=[-m[12],-m[13],-m[15]],D=(p,q,r)=>p[0]*(q[1]*r[2]-q[2]*r[1])-p[1]*(q[0]*r[2]-q[2]*r[0])+p[2]*(q[0]*r[1]-q[1]*r[0]),t=D(a,b,c)||1e-30,s=(i)=>{const f=(v,k)=>{const x=v.slice();x[i]=d[k];return x};return D(f(a,0),f(b,1),f(c,2))/t};return[s(0)*LADO/U,s(1)*LADO/U,s(2)]}
  const crece=(q,t)=>{const k=Math.min(1,(t-q.t0)/1100);return[k,1-Math.pow(1-k,3)]};
  function comun(g,p,q,m,F,dia,k){const u=p.u;g.uniformMatrix4fv(u.u_m,false,m);g.uniform1f(u.u_mz,MZ);g.uniform1f(u.u_g,k);g.uniform1f(u.u_f,F?1:0);g.uniform1f(u.u_noche,F||dia?0:1);g.uniform3fv(u.u_sol,q.sol);if(u.u_ojo)g.uniform3fv(u.u_ojo,q.ojo);g.uniform1i(u.u_t,0);g.uniform1i(u.u_l,1);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,q.l);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,F?q.x:q.l)}
  const fin=g=>{g.bindVertexArray(null);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,null);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,null)};
  function sirve(q,F){return q.v&&q.ver&&q.l&&!(F&&!q.x&&(q.im||q.sb||!q.pf))}
  C.suelo={id:'nx-suelo',type:'custom',renderingMode:'2d',onAdd(m,g){},render(g,args){if(!C.on||C.mal||!P.s||G!==g)return;const F=o.foto(),dia=o.dia(),t=performance.now();g.disable(g.DEPTH_TEST);g.disable(g.CULL_FACE);g.disable(g.STENCIL_TEST);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.colorMask(true,true,true,true);g.activeTexture(g.TEXTURE0);g.bindVertexArray(MA.piso.a);let p=null;
      for(const q of Q.values()){if(!sirve(q,F))continue;const m=o.mat(args,q.O);if(fuera(m))continue;const[k,c]=crece(q,t),f=F&&q.x,al=Math.min(1,k*2.5),x=f?P.f:P.s;if(p!==x)g.useProgram((p=x).p);if(f&&al>=1)g.disable(g.BLEND);else g.enable(g.BLEND);g.bindTexture(g.TEXTURE_2D,f?q.x:q.l);g.uniformMatrix4fv(x.u.u_m,false,m);g.uniform1i(f?x.u.u_t:x.u.u_l,0);g.uniform1f(x.u.u_al,al);if(!f){g.uniform1f(x.u.u_noche,dia?0:1);g.uniform1f(x.u.u_g,c)}g.drawArrays(g.TRIANGLE_STRIP,0,4)}g.enable(g.BLEND);g.bindVertexArray(null);g.bindTexture(g.TEXTURE_2D,null)}};
  C.capa={id:'nx-ciudad',type:'custom',renderingMode:'3d',onAdd:alta,
    render(g,args){if(!C.on||C.mal||!P.c)return;sube(g);
      const F=o.foto(),dia=o.dia(),t=performance.now(),fi=o.fino();g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);g.depthMask(true);g.disable(g.BLEND);g.disable(g.CULL_FACE);g.disable(g.STENCIL_TEST);g.colorMask(true,true,true,true);let mov=false;const L=[];
      for(const q of Q.values()){if(!sirve(q,F))continue;const m=o.mat(args,q.O);if(fuera(m))continue;q.m=m;q.ojo=ojo(m);const[k,c]=crece(q,t);if(k<1)mov=true;q.k=c;const dx=Math.max(0,-q.ojo[0],q.ojo[0]-LADO),dy=Math.max(0,-q.ojo[1],q.ojo[1]-LADO);q.lej=Math.hypot(dx,dy,q.ojo[2]);L.push(q)}L.sort((a,b)=>a.lej-b.lej); // de cerca a lejos: lo tapado no se pinta dos veces
      const cs=[dia?[.93,.915,.92]:[.225,.205,.30],dia?[.95,.925,.92]:[.245,.22,.325]],cerca=fi?330:200;for(const[p,u]of[[P.c,1],[P.c2,0]]){let z=0;for(const q of L){if((q.lej<cerca)!==!!u)continue;if(!z++){g.useProgram(p.p);g.uniform3fv(p.u.u_techo,cs[0]);g.uniform3fv(p.u.u_pared,cs[1])}comun(g,p,q,q.m,F&&q.x,dia,q.k);g.bindVertexArray(q.v);g.drawElements(g.TRIANGLES,q.n,g.UNSIGNED_INT,0)}}
      g.enable(g.CULL_FACE);g.cullFace(g.BACK);g.frontFace(g.CW);const ca=fi?230:120;for(const[p,u]of[[P.a,1],[P.a2,0]]){let z=0;for(const q of L){if(!q.na||(q.lej<ca)!==!!u)continue;if(!z++)g.useProgram(p.p);comun(g,p,q,q.m,F&&q.x,dia,q.k);g.bindVertexArray(u?q.va:q.vl);g.drawElementsInstanced(g.TRIANGLES,(u?MA.cerca:MA.lejos).n,g.UNSIGNED_SHORT,0,q.na)}}g.disable(g.CULL_FACE);g.frontFace(g.CCW);
      if(L.length){g.useProgram(P.t.p);for(const q of L)if(q.nt&&q.lej<(fi?300:160)){comun(g,P.t,q,q.m,F&&q.x,dia,q.k);g.bindVertexArray(q.vt);g.drawElementsInstanced(g.TRIANGLES,MA.tin.n,g.UNSIGNED_SHORT,0,q.nt)}}
      fin(g);if(mov||pend())gl.triggerRepaint()}};
  const pend=()=>{for(const q of Q.values())if(q.d||q.im||q.sb)return true;return false};
  /* subir una foto o una ciudad entera de golpe traba el mapa: se sube a pedazos, uno por cuadro, y la foto fina espera a que dejes de moverlo */
  function sube(g){const mv=gl.isMoving&&gl.isMoving();for(const q of Q.values())if(q.sb){parte(g,q,mv?96:256);return}for(const q of Q.values())if(q.d){arma(g,q);return}for(const q of Q.values())if(q.im){if(q.im.w>1024&&mv&&!o.viaje())continue;empieza(g,q);return}}
  function empieza(g,q){const im=q.im,x=g.createTexture(),n=im.w;q.im=null;g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,x);g.texStorage2D(g.TEXTURE_2D,Math.log2(n)+1,g.RGBA8,n,n);for(const[k,v]of[[g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,k,v);if(ani)g.texParameterf(g.TEXTURE_2D,ani.TEXTURE_MAX_ANISOTROPY_EXT,o.fino()?4:2);q.sb={x,p:new Uint8Array(im.p.buffer),n,y:0}}
  function parte(g,q,r){const s=q.sb;g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,s.x);if(s.y<s.n){const h=Math.min(Math.max(32,Math.round(r*1024/s.n)),s.n-s.y);g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);g.pixelStorei(g.UNPACK_ALIGNMENT,4);g.texSubImage2D(g.TEXTURE_2D,0,0,s.y,s.n,h,g.RGBA,g.UNSIGNED_BYTE,s.p,s.y*s.n*4);s.y+=h;return}
    g.generateMipmap(g.TEXTURE_2D);if(q.x)g.deleteTexture(q.x);else q.t0=performance.now();q.x=s.x;q.fz=s.n;q.sb=null}
  function fuera(m){const z=14*MZ;let a=0,b=0,c=0,d=0,n=0;for(const x of[0,U])for(const y of[0,U])for(const h of[0,z]){const X=m[0]*x+m[4]*y+m[8]*h+m[12],Y=m[1]*x+m[5]*y+m[9]*h+m[13],w=m[3]*x+m[7]*y+m[11]*h+m[15];n++;if(X<-w)a++;if(X>w)b++;if(Y<-w)c++;if(Y>w)d++}return a===n||b===n||c===n||d===n}
  function arma(g,q){const d=q.d;q.d=null;q.b=[];q.vs=[];const vao=()=>{const v=g.createVertexArray();q.vs.push(v);g.bindVertexArray(v);return v},bf=(t,a)=>{const b=buf(g,t,a);q.b.push(b);return b},at=(i,n,t,no,s,of,dv)=>{g.enableVertexAttribArray(i);g.vertexAttribPointer(i,n,t,no,s,of);if(dv)g.vertexAttribDivisor(i,1)};
    q.v=vao();bf(g.ARRAY_BUFFER,d.v);bf(g.ELEMENT_ARRAY_BUFFER,d.ix);at(0,2,g.SHORT,false,20,0);at(1,2,g.UNSIGNED_SHORT,false,20,4);at(2,3,g.BYTE,true,20,8);at(3,1,g.UNSIGNED_BYTE,true,20,11);at(4,1,g.UNSIGNED_SHORT,false,20,12);at(5,2,g.UNSIGNED_BYTE,false,20,14);at(6,4,g.UNSIGNED_BYTE,true,20,16);q.n=d.n;
    q.na=d.na;if(d.na){const b=bf(g.ARRAY_BUFFER,d.ar);for(const[c,s]of[['va',MA.cerca],['vl',MA.lejos]]){q[c]=vao();g.bindBuffer(g.ARRAY_BUFFER,s.v);at(0,4,g.FLOAT,false,16,0);g.bindBuffer(g.ARRAY_BUFFER,b);at(1,2,g.SHORT,false,12,0,1);at(2,4,g.UNSIGNED_BYTE,false,12,4,1);at(3,4,g.UNSIGNED_BYTE,true,12,8,1);bf(g.ELEMENT_ARRAY_BUFFER,s.x)}}
    q.nt=d.nt;if(d.nt){const b=bf(g.ARRAY_BUFFER,d.tb);q.vt=vao();g.bindBuffer(g.ARRAY_BUFFER,MA.tin.v);at(0,4,g.FLOAT,false,28,0);at(1,3,g.FLOAT,false,28,16);g.bindBuffer(g.ARRAY_BUFFER,b);at(2,2,g.SHORT,false,12,0,1);at(3,1,g.UNSIGNED_SHORT,false,12,4,1);at(4,2,g.UNSIGNED_BYTE,false,12,6,1);bf(g.ELEMENT_ARRAY_BUFFER,MA.tin.x)}
    g.bindVertexArray(null);q.l=g.createTexture();pone(g,q.l,d.lz,d.lw,false);q.t0=performance.now();C.listo++;C.al&&C.al();if(d.im)q.im=d.im}
  function pone(g,x,p,w,mip){g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,x);g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);g.pixelStorei(g.UNPACK_ALIGNMENT,4);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,w,w,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(p.buffer));if(mip)g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,mip?g.LINEAR_MIPMAP_LINEAR:g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);if(mip&&ani)g.texParameterf(g.TEXTURE_2D,ani.TEXTURE_MAX_ANISOTROPY_EXT,o.fino()?8:4)}
  function suelta(q,sin){if(!sin&&G){(q.vs||[]).forEach(v=>G.deleteVertexArray(v));(q.b||[]).forEach(b=>G.deleteBuffer(b));q.x&&G.deleteTexture(q.x);q.l&&G.deleteTexture(q.l);q.sb&&G.deleteTexture(q.sb.x)}q.im=null;q.d=null;q.sb=null}
  function falla(){if(C.mal)return;C.mal=true;C.al&&C.al()}
  function hilo(){if(W||C.mal)return;try{W=new Worker(o.w);W.postMessage({t:'base',casas:CASAS,foto:FOTO});W.onerror=()=>falla();W.onmessage=e=>{const d=e.data,q=Q.get(d.id);vivos=Math.max(0,vivos-1);if(d.t==='mal'){C.err=d.e;if(++fallos>2&&!C.listo)falla();if(q)Q.delete(d.id);sigue();return}
      if(!q){sigue();return}if(d.t==='quad'){fallos=0;q.casas=d.casas;q.arboles=d.na;q.med=d.med;q.corr=d.corr;q.d=d;q.pf=q.pidio;q.re=performance.now()+25000}else if(d.im)q.im=d.im;gl.triggerRepaint();sigue()}}catch(e){falla()}}
  function sigue(){let mejor=null;if(vivos<2)for(const q of Q.values())if(!q.ped&&q.ver&&(!mejor||q.dist<mejor.dist))mejor=q;if(mejor){mejor.ped=true;mejor.pidio=o.foto();mejor.sol=SOL(mejor.pidio);vivos++;W.postMessage({t:'quad',id:mejor.id,x:mejor.x16,y:mejor.y16,sat:mejor.pidio,sol:mejor.sol,lm:o.fino()?768:512});sigue()}}
  /* en satélite el sol va como en la foto; en el mapa, de día, como está ahorita en Oaxaca */
  function SOL(f){const fijo=[.62,.251,.743];if(f||!o.dia())return fijo;const d=new Date(),n=(d-Date.UTC(d.getUTCFullYear(),0,0))/864e5,g2=6.28319*(n-81)/365,dc=.4093*Math.sin(g2),eq=9.87*Math.sin(2*g2)-7.53*Math.cos(g2)-1.5*Math.sin(g2),h=((d.getUTCHours()*60+d.getUTCMinutes()+eq)/60-96.72/15-12)*15*Math.PI/180,la=17.065*Math.PI/180,se=Math.sin(la)*Math.sin(dc)+Math.cos(la)*Math.cos(dc)*Math.cos(h);if(se<.2)return fijo;let e=-Math.cos(dc)*Math.sin(h),no=Math.cos(la)*Math.sin(dc)-Math.sin(la)*Math.cos(dc)*Math.cos(h);const z=Math.max(.5,Math.min(.88,se)),l=Math.hypot(e,no)||1,k=Math.sqrt(1-z*z)/l;return[e*k,-no*k,z]}
  C.Q=Q;C.SOL=SOL;Object.defineProperty(C,'carga',{get:()=>vivos>0||pend()});
  C.tick=(cx,cy,b,z)=>{const t=performance.now();if(!C.on||C.mal||t-ult<220)return;ult=t;hilo();if(!W)return; // qué cuadros se alcanzan a ver, con preferencia hacia adelante
    const F=o.foto(),ad=Math.min(230,120/z),X=cx+Math.sin(b)*ad+o.X0,Y=cy-Math.cos(b)*ad+o.Y0,R=Math.max(230,Math.min(600,330/z)),mx=o.fino()?11:7,l=[];const i0=Math.floor((X-R)/U),i1=Math.floor((X+R)/U),j0=Math.floor((Y-R)/U),j1=Math.floor((Y+R)/U);for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const dx=Math.max(i*U-X,0,X-(i+1)*U),dy=Math.max(j*U-Y,0,Y-(j+1)*U),d=Math.hypot(dx,dy);if(d<=R)l.push([d,i,j])}l.sort((a,b)=>a[0]-b[0]);l.length=Math.min(l.length,mx);const v=new Set();
    for(const[d,i,j]of l){const id=i+'/'+j;v.add(id);let q=Q.get(id);if(q&&F&&q.v&&!q.x&&!q.im&&!q.sb&&(!q.pf||t>q.re)){suelta(q);Q.delete(id);q=null}if(!q){q={id,x16:i,y16:j,O:[i*U-o.X0,j*U-o.Y0]};Q.set(id,q)}q.ver=true;q.dist=d;q.uso=t}
    for(const q of Q.values())if(!v.has(q.id)){q.ver=false;if(!q.ped)Q.delete(q.id)}if(Q.size>mx+4){const s=[...Q.values()].filter(q=>!q.ver&&q.v).sort((a,b)=>a.uso-b.uso);while(Q.size>mx+4&&s.length){const q=s.shift();suelta(q);Q.delete(q.id)}}
    if(F&&o.fino()&&z>2.6){let n=0;for(const[,i,j]of l){const q=Q.get(i+'/'+j);if(n++<2&&q&&q.x&&q.fz<2048&&!q.p19&&vivos<2){q.p19=true;vivos++;W.postMessage({t:'foto',id:q.id,x:i,y:j,z:19})}}}sigue()};
  C.fin=()=>{for(const q of Q.values())suelta(q);Q.clear();vivos=0};
  return C};
