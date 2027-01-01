'use strict';
const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Year, clock and the card in the link ---------- */

// In December the page counts down; from January on it celebrates the year we are in.
function yearNow() {
  const d = new Date();
  return d.getMonth() === 11 ? { y: d.getFullYear() + 1, waiting: true } : { y: d.getFullYear(), waiting: false };
}
let year = yearNow();
let lastCount = -1;
const deva = n => String(n).replace(/\d/g, d => '०१२३४५६७८९'[d]);

const CITIES = [['Auckland', 'Pacific/Auckland'], ['Sydney', 'Australia/Sydney'], ['Tokyo', 'Asia/Tokyo'], ['Bangkok', 'Asia/Bangkok'],
  ['Delhi', 'Asia/Kolkata'], ['Dubai', 'Asia/Dubai'], ['Nairobi', 'Africa/Nairobi'], ['Cairo', 'Africa/Cairo'], ['Paris', 'Europe/Paris'],
  ['London', 'Europe/London'], ['São Paulo', 'America/Sao_Paulo'], ['New York', 'America/New_York'], ['Chicago', 'America/Chicago'],
  ['Denver', 'America/Denver'], ['Los Angeles', 'America/Los_Angeles'], ['Anchorage', 'America/Anchorage'], ['Honolulu', 'Pacific/Honolulu'],
  ['Pago Pago', 'Pacific/Pago_Pago']].map(([name, timeZone]) => ({ name, fmt: new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric' }) }));

function span(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), p = n => String(n).padStart(2, '0');
  const t = `${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
  return d ? `${d} day${d > 1 ? 's' : ''} ${t}` : t;
}
function tick() {
  const was = year, now = new Date();
  year = yearNow();
  if (was.waiting && !year.waiting) { setCard(); show.midnight(); }
  const start = new Date(year.y, 0, 1);
  if (year.waiting) {
    const left = start - now, sec = Math.ceil(left / 1000);
    $('age').textContent = `${year.y} begins in ${span(left + 999)}`;
    if (sec <= 10 && sec !== lastCount) { lastCount = sec; show.count(sec); }
  } else $('age').textContent = `${year.y} is ${span(now - start)} old where you are`;

  const inNew = CITIES.filter(c => +c.fmt.format(now) >= year.y), inOld = CITIES.filter(c => +c.fmt.format(now) < year.y);
  const two = a => a.map(c => c.name).join(' and ');
  $('world').textContent =
    inOld.length && inNew.length ? (year.waiting ? `Already ${year.y} in ${two(inNew.slice(-2))}` : `Still ${year.y - 1} in ${two(inOld.slice(-2))}`)
    : year.waiting ? '' : `${Math.ceil((new Date(year.y + 1, 0, 1) - now) / 864e5)} days of it still to come`;
}

const card = { to: '', from: '', wish: '' };

// Short links. Plain English stays readable (#Priya~Rahul). Anything else is packed at
// one byte per Hindi letter, where the usual %E0%A4%85 form needs nine characters.
function pack(parts) {
  while (parts.length && !parts[parts.length - 1]) parts.pop();
  if (!parts.length) return '';
  if (parts.every(p => /^[A-Za-z0-9 ]*$/.test(p))) return parts.map(p => p.replace(/ /g, '-')).join('~');
  let b = '';
  for (const ch of parts.join('\x01').split('')) {
    const c = ch.charCodeAt(0);
    b += c < 128 ? ch : c >= 0x900 && c < 0x980 ? String.fromCharCode(c - 0x900 + 128) : '\x02' + String.fromCharCode(c >> 8, c & 255);
  }
  return '.' + btoa(b).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_') + '0';   // the 0 keeps - or _ off the end
}
function unpack(h) {
  if (h[0] !== '.') return h.split('~').map(p => p.replace(/-/g, ' '));
  const b = atob(h.slice(1, -1).replace(/-/g, '+').replace(/_/g, '/'));
  let s = '';
  for (let i = 0; i < b.length; i++) {
    const c = b.charCodeAt(i);
    if (c === 2) { s += String.fromCharCode(b.charCodeAt(i + 1) << 8 | b.charCodeAt(i + 2)); i += 2; }
    else s += c < 128 ? b[i] : String.fromCharCode(c - 128 + 0x900);
  }
  return s.split('\x01');
}
function readLink() {
  const h = location.hash.slice(1);
  let v = [];
  try {
    if (/^(to|from|wish)=/.test(h)) { const q = new URLSearchParams(h); v = [q.get('to'), q.get('from'), q.get('wish')]; }   // first version's links
    else v = unpack(decodeURIComponent(h));
  } catch { /* a cut-off link simply opens the general page */ }
  card.to = (v[0] || '').trim().slice(0, 22);
  card.from = (v[1] || '').trim().slice(0, 30);
  card.wish = (v[2] || '').trim().slice(0, 500);
}
function setCard() {
  $('title').textContent = (year.waiting ? 'Almost the New Year' : 'Happy New Year') + (card.to ? `, ${card.to}` : '');
  $('title').className = card.to.length > 9 ? 'long' : '';
  $('wish').textContent = card.wish || 'नया साल मुबारक हो। May every lamp on this river be a good day on its way to you.';
  $('wish').classList.toggle('verse', card.wish.length > 90 || card.wish.includes('\n'));
  $('from').hidden = !card.from;
  $('from').textContent = card.from ? `From ${card.from}` : '';
  $('stillYear').textContent = year.y;
}

/* ---------- WebGL ---------- */

const cv = $('sky');
const gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
let W = 1, H = 1, HZ = 1, SH = 1, dpr = 1, quality = 1;

const QUAD = `#version 300 es
in vec2 q; void main(){ gl_Position=vec4(q*2.-1.,0,1); }`;

// Each spark is a capsule between its last and current position, so fast sparks leave unbroken streaks.
const SPARK_V = `#version 300 es
in vec2 q; in vec4 seg; in vec4 look; uniform vec2 R;
out vec2 p; out float len; out vec4 c;
void main(){
  vec2 d=seg.zw-seg.xy; len=length(d); vec2 u=len>.001?d/len:vec2(1,0), n=vec2(-u.y,u.x);
  float r=look.w*2.; p=vec2(mix(-r,len+r,q.x),mix(-r,r,q.y)); c=look;
  vec2 w=seg.xy+u*p.x+n*p.y; gl_Position=vec4(w.x/R.x*2.-1.,1.-w.y/R.y*2.,0,1);
}`;
const SPARK_F = `#version 300 es
precision highp float; in vec2 p; in float len; in vec4 c; out vec4 o;
void main(){ float d=length(p-vec2(clamp(p.x,0.,len),0))/c.w; o=vec4(c.rgb*exp(-d*d*1.6),1); }`;

const SCENE_F = `#version 300 es
precision highp float;
uniform vec2 R; uniform float HZ,SH,T,D; uniform sampler2D trail,city; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return n(p)*.5+n(p*2.1+7.)*.27+n(p*4.3+3.)*.15; }
vec2 uv(vec2 p){ return vec2(p.x/R.x,1.-p.y/R.y); }
vec3 glow(vec2 p,float l,float r){ vec2 e=vec2(r,r*.6);
  return (textureLod(trail,uv(p+e),l).rgb+textureLod(trail,uv(p-e),l).rgb
        +textureLod(trail,uv(p+vec2(-e.y,e.x)),l).rgb+textureLod(trail,uv(p+vec2(e.y,-e.x)),l).rgb)*.25; }
vec3 base(float y){ float k=clamp(y/HZ,0.,1.);
  vec3 c=mix(vec3(.012,.026,.066),vec3(.028,.098,.165),smoothstep(0.,.72,k));
  c=mix(c,vec3(.31,.18,.145),smoothstep(.58,.97,k)*.8);
  return mix(c,vec3(.74,.36,.15),smoothstep(.84,1.02,k)*.6); }
vec4 town(vec2 p){ float v=(p.y-HZ+SH)/SH; if(v<0.||v>1.) return vec4(0);
  vec4 c=texture(city,vec2(p.x/R.x,v)); float hot=smoothstep(.3,.8,c.r);
  c.rgb*=1.+hot*(.55*n(vec2(p.x*.16,T*5.+p.y))-.15); return c; }
vec3 smoke(vec2 p,vec3 g){ return g*fbm(p*.006+vec2(T*.03,-T*.015))*1.5; }
void main(){
  vec2 p=vec2(gl_FragCoord.x,R.y*D-gl_FragCoord.y)/D; vec3 col;
  float L=log2(D);
  if(p.y<HZ){
    col=base(p.y);
    vec2 s=p/15., id=floor(s); float r=h(id);
    if(r>.9){ vec2 c=vec2(h(id+3.),h(id+9.))*.6+.2; float d=length(fract(s)-c)*15.;
      col+=vec3(.8,.9,1)*smoothstep(1.1,.1,d)*(.25+.75*h(id+5.))*(.7+.3*sin(T*(1.+r*20.)+r*900.))*smoothstep(HZ*.8,HZ*.15,p.y); }
    vec3 wide=glow(p,6.+L,46.);
    vec3 li=texture(trail,uv(p)).rgb*2.5+glow(p,1.8+L,3.)*.75+glow(p,3.4+L,9.)*.85+glow(p,4.8+L,22.)*.9+wide*.5+smoke(p,wide);
    col+=1.-exp(-li);
    vec4 c=town(p); col=col*(1.-c.a)+c.rgb+c.a*wide*vec3(.10,.09,.09);
  } else {
    float d=(p.y-HZ)/(R.y-HZ), z=1./(d+.07);
    vec2 w=vec2((p.x-R.x*.5)*.012*z*.35,z*2.6);
    float a=n(w+vec2(T*.35,T*.9))-.5, b=n(w*vec2(2.3,2.7)+vec2(-T*.5,T*1.3))-.5;
    float rip=a+b*.6, amp=mix(3.,30.,d);
    vec3 acc=vec3(0);
    for(int i=0;i<5;i++){ float f=float(i)-2.;
      vec2 m=vec2(p.x+rip*amp,HZ-1.-(p.y-HZ)*1.45+rip*amp*1.5+f*mix(1.,13.,d)); m.y=min(m.y,HZ-1.);
      vec3 s=base(m.y)*.75+(1.-exp(-(textureLod(trail,uv(m),1.5+L).rgb*2.6+textureLod(trail,uv(m),4.5+L).rgb*1.1)));
      vec4 c=town(m); acc+=s*(1.-c.a)+c.rgb; }
    acc*=.2;
    col=acc*mix(.82,.34,smoothstep(0.,.9,d))*vec3(.86,.95,1.05)+vec3(.006,.018,.032);
    col+=vec3(.5,.42,.34)*smoothstep(.42,.75,rip)*.10*(1.-d);
    col+=vec3(.6,.3,.12)*exp(-(p.y-HZ)*.35)*.35;
  }
  vec2 v=p/R-.5; col*=1.-dot(v,v)*.45;
  o=vec4(col+(h(gl_FragCoord.xy+T)-.5)/200.,1);
}`;

const LAMP_V = `#version 300 es
in vec4 a; uniform vec2 R; uniform float D; out float al; out float se;
void main(){ gl_Position=vec4(a.x/R.x*2.-1.,1.-a.y/R.y*2.,0,1); gl_PointSize=a.z*D; al=a.w; se=fract(a.x*.0007+a.z*.37); }`;
const LAMP_F = `#version 300 es
precision highp float; in float al; in float se; uniform float T; out vec4 o;
void main(){
  vec2 p=(gl_PointCoord-.5)*2.; p.y=-p.y;                       // y up, lamp sits at the centre
  float fl=sin(T*9.+se*60.)*.5+sin(T*13.7+se*90.)*.5;
  vec2 f=p-vec2(fl*.008*smoothstep(0.,.3,p.y),.03);
  float hgt=.25+.018*fl, k=clamp(f.y/hgt,0.,1.), wd=.062*sqrt(k+.03)*(1.-k)*1.9;
  float flame=smoothstep(wd+.012,wd-.022,abs(f.x))*step(0.,f.y)*step(f.y,hgt);
  float bowl=smoothstep(.02,-.01,length(vec2(p.x*.62,p.y-.03))-.115)*smoothstep(.035,.02,p.y);
  float rim=smoothstep(.016,.0,abs(p.y-.024))*smoothstep(.185,.165,abs(p.x));
  vec3 c=vec3(1,.5,.14)*(exp(-dot(p-vec2(0,.12),p-vec2(0,.12))*11.)*.5)*(.93+.07*fl);
  float wob=sin(p.y*46.+T*3.5+se*40.)*.03*(-p.y);
  c+=vec3(1,.5,.14)*step(p.y,-.07)*exp(-pow((p.x+wob)/.075,2.))*exp(p.y*3.2)*.55*(.7+.3*sin(p.y*60.+T*4.));
  float edge=smoothstep(1.,.55,length(p)); c*=edge;
  vec3 clay=mix(vec3(.17,.05,.025),vec3(.80,.31,.13),smoothstep(-.1,.03,p.y));
  c=mix(c,clay,bowl); c=mix(c,vec3(1,.66,.3),rim*.8);
  c=mix(c,mix(vec3(1,.62,.14),vec3(1,.95,.74),smoothstep(.75,.1,k)),flame);
  o=vec4(c*al,max(bowl,flame)*al);
}`;

function program(v, f) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
    const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o));
    gl.attachShader(p, o);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u, a: n => gl.getAttribLocation(p, n) };
}

const MAX = 9000;
let prog, vao, buf, tex, fbo, isFloat;
const inst = new Float32Array(MAX * 8), lampData = new Float32Array(80 * 4);

function initGL() {
  isFloat = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  prog = { spark: program(SPARK_V, SPARK_F), scene: program(QUAD, SCENE_F), lamp: program(LAMP_V, LAMP_F) };
  buf = { quad: gl.createBuffer(), inst: gl.createBuffer(), lamp: gl.createBuffer() };
  gl.bindBuffer(gl.ARRAY_BUFFER, buf.quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf.inst); gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf.lamp); gl.bufferData(gl.ARRAY_BUFFER, lampData.byteLength, gl.DYNAMIC_DRAW);
  const make = list => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    for (const [b, loc, size, stride, off, div] of list) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(loc, div);
    }
    return v;
  };
  vao = {
    spark: make([[buf.quad, prog.spark.a('q'), 2, 0, 0, 0], [buf.inst, prog.spark.a('seg'), 4, 32, 0, 1], [buf.inst, prog.spark.a('look'), 4, 32, 16, 1]]),
    scene: make([[buf.quad, prog.scene.a('q'), 2, 0, 0, 0]]),
    lamp: make([[buf.lamp, prog.lamp.a('a'), 4, 0, 0, 0]]),
  };
  tex = { trail: gl.createTexture(), city: gl.createTexture() };
  fbo = gl.createFramebuffer();
}

function resize() {
  W = innerWidth; H = innerHeight;
  HZ = Math.round(H * (W < 700 ? .55 : .6)); SH = Math.round(HZ * .5);
  dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (W * H))) * quality;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  gl.bindTexture(gl.TEXTURE_2D, tex.trail);
  if (isFloat) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, cv.width, cv.height, 0, gl.RGBA, gl.HALF_FLOAT, null);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  wrap(gl.LINEAR_MIPMAP_LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.trail, 0);
  gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindTexture(gl.TEXTURE_2D, tex.city);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawCity());
  wrap(gl.LINEAR);
}
function wrap(min) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

/* ---------- The ghats: temples, houses and lamp-lit steps ---------- */

function drawCity() {
  const c = document.createElement('canvas'), k = Math.min(dpr * 1.2, 2);
  c.width = Math.min(4096, W * k); c.height = SH * k;
  const g = c.getContext('2d'); g.scale(c.width / W, k);
  let s = 27; const r = (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + (s / 2147483647) * (b - a); };
  const u = Math.max(.62, Math.min(1.25, SH / 260)), stepH = 46 * u, ground = SH - stepH;
  const edge = x => .45 + .55 * Math.pow(Math.abs(x / W - .5) * 2, 1.3);   // low in the middle, tall at the sides

  const lamp = (x, y, R, a = 1) => {
    const q = g.createRadialGradient(x, y, 0, x, y, R * 5);
    q.addColorStop(0, `rgba(255,170,70,${.55 * a})`); q.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = q; g.fillRect(x - R * 5, y - R * 5, R * 10, R * 10);
    g.fillStyle = `rgba(255,226,160,${a})`; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
  };
  const spire = (x, y, w, h, fill, flag) => {
    const side = [-.62, .62];
    for (const o of side) body(x + o * w, y, w * .5, h * .58, fill);
    body(x, y, w, h, fill);
    const top = y - h;
    g.fillStyle = fill; g.beginPath(); g.ellipse(x, top + h * .035, w * .3, h * .028, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(x - w * .1, top); g.quadraticCurveTo(x - w * .16, top - h * .05, x, top - h * .12); g.quadraticCurveTo(x + w * .16, top - h * .05, x + w * .1, top); g.fill();
    if (flag) {
      g.strokeStyle = fill; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, top); g.lineTo(x, top - h * .27); g.stroke();
      g.fillStyle = '#9c3a1c'; g.beginPath(); g.moveTo(x, top - h * .27); g.quadraticCurveTo(x + w * .3, top - h * .29, x + w * .62, top - h * .22); g.lineTo(x, top - h * .17); g.fill();
    }
  };
  const body = (x, y, w, h, fill) => {
    g.fillStyle = fill; g.beginPath(); g.moveTo(x - w, y); g.lineTo(x - w, y - h * .16);
    g.bezierCurveTo(x - w * .94, y - h * .55, x - w * .5, y - h * .8, x - w * .2, y - h * .97); g.lineTo(x + w * .2, y - h * .97);
    g.bezierCurveTo(x + w * .5, y - h * .8, x + w * .94, y - h * .55, x + w, y - h * .16); g.lineTo(x + w, y); g.fill();
    g.strokeStyle = 'rgba(255,170,100,.09)'; g.lineWidth = 1;
    for (const q of [-.5, 0, .5]) { g.beginPath(); g.moveTo(x + w * q, y - h * .16); g.quadraticCurveTo(x + w * q * .85, y - h * .62, x + w * q * .28, y - h * .95); g.stroke(); }
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x - w * .9, y - h * .05 * i); g.lineTo(x + w * .9, y - h * .05 * i); g.stroke(); }
  };
  const house = (x, y, w, h, fill, lit) => {
    g.fillStyle = fill; g.fillRect(x, y - h, w, h + 2); g.fillRect(x - 2, y - h, w + 4, 3 * u);
    if (r() < .4) {                                                       // rooftop chhatri
      const cx = x + w * r(.25, .75), cw = 9 * u, ch = 11 * u;
      g.fillRect(cx - cw, y - h - ch, 2, ch); g.fillRect(cx + cw - 2, y - h - ch, 2, ch);
      g.beginPath(); g.ellipse(cx, y - h - ch, cw * 1.25, cw * .95, 0, Math.PI, 0); g.fill(); g.fillRect(cx - .7, y - h - ch - cw * 1.5, 1.4, cw);
    }
    const n = Math.floor(w / (11 * u)), m = Math.floor(h / (15 * u));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (r() < lit) {
      const wx = x + (i + .5) * w / n - 2 * u, wy = y - h + 8 * u + j * 15 * u;
      g.fillStyle = `rgba(${pick2(r())},${r(.35, .85)})`; g.beginPath(); g.roundRect(wx, wy, 4 * u, 6.5 * u, [2 * u, 2 * u, 0, 0]); g.fill();
    }
  };
  const pick2 = v => v < .7 ? '255,176,84' : v < .9 ? '255,212,140' : '236,112,52';

  for (let x = -20; x < W + 20;) { const w = r(30, 70) * u; house(x, ground, w, r(36, 82) * u * edge(x + w / 2) + 12 * u, '#1b2431', .07); x += w * .92; }
  for (let x = r(20, 80) * u; x < W;) { const h = r(95, 130) * u * edge(x); spire(x, ground, h * .17, h, '#1e2733', false); x += r(120, 230) * u; }
  for (let x = -14; x < W + 20;) { const w = r(26, 62) * u; house(x, ground + 2, w, r(16, 58) * u * edge(x + w / 2) + 7 * u, '#0a111c', .2); x += w + (r() < .25 ? r(4, 16) : 0); }
  const spots = W < 700 ? [[.1, 1], [.9, .88]] : [[.065, .98], [.19, .72], [.335, .44], [.69, .5], [.83, .78], [.945, 1.06]];
  for (const [f, z] of spots) { const h = Math.min(150 * u, SH * .58) * z; spire(W * f, ground + 2, h * .2, h, '#0a111c', true); lamp(W * f, ground - h * .07, 2.1 * u); }

  const q = g.createLinearGradient(0, ground, 0, SH); q.addColorStop(0, '#111722'); q.addColorStop(1, '#2a1d1a');
  g.fillStyle = q; g.fillRect(0, ground, W, stepH + 2);
  for (let i = 0; i < 6; i++) {
    const y = ground + stepH * (i + .4) / 6;
    g.fillStyle = 'rgba(255,180,110,.13)'; g.fillRect(0, y, W, 1);
    for (let x = r(0, 9); x < W; x += r(7, 15) * u) if (r() < .76) lamp(x, y, r(.65, 1.2) * u * (.75 + i * .09), r(.55, 1));
  }
  for (let x = r(30, 90); x < W; x += r(70, 210) * u) {                    // people and straw umbrellas on the steps
    const y = ground + stepH * r(.3, .7);
    if (r() < .35) { g.fillStyle = '#05080e'; g.fillRect(x - .8, y - 20 * u, 1.6, 20 * u); g.beginPath(); g.ellipse(x, y - 18 * u, 15 * u, 7 * u, 0, Math.PI, 0); g.fill(); }
    else for (let i = 0; i < 3; i++) { const px = x + i * 7 * u, ph = r(8, 11) * u; g.fillStyle = '#05080e'; g.beginPath(); g.roundRect(px - 1.7 * u, y - ph, 3.4 * u, ph, 1.6 * u); g.arc(px, y - ph - 1.4 * u, 1.6 * u, 0, 7); g.fill(); }
  }
  return c;
}

/* ---------- Sparks ---------- */

const GOLD = [1.5, .86, .3], COLORS = [GOLD, [1.5, .3, .16], [1.5, .55, .12], [.2, 1.1, .72], [.3, .72, 1.5], [1.45, .28, .62], [1.4, 1.22, .95]];
const sparks = [], rockets = [], lamps = [], later = [];
let time = 0;
const after = (s, fn) => later.push({ at: time + s, fn });
const unit = () => Math.max(.55, Math.min(1.15, Math.min(W, HZ * 1.5) / 900));

function spark(x, y, vx, vy, c, size, life, o) {
  if (sparks.length >= MAX) return;
  sparks.push(Object.assign({ x, y, px: x, py: y, vx, vy, c, size, life, age: 0, drag: 1.5, g: 62, tw: 0 }, o));
}
function burst(x, y, kind, col) {
  const u = unit(), c = col || pick(COLORS), c2 = pick(COLORS), v = rand(300, 410) * u;
  kind = kind || pick(['peony', 'peony', 'willow', 'ring', 'double', 'crackle', 'palm']);
  const ball = (n, sp, fn) => { for (let i = 0; i < n; i++) { const z = rand(-1, 1), a = rand(0, 6.283), q = Math.sqrt(1 - z * z); fn(Math.cos(a) * q * sp, Math.sin(a) * q * sp, i); } };
  if (kind === 'willow') ball(150, v * .95, (a, b) => spark(x, y, a * rand(.8, 1), b * rand(.8, 1), GOLD, 1.35, rand(2.4, 3.5), { drag: 1.25, g: 78, tw: .5 }));
  else if (kind === 'palm') for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283 + rand(-.1, .1); for (let j = 0; j < 9; j++) spark(x, y, Math.cos(a) * v * (.45 + j * .075), Math.sin(a) * v * (.45 + j * .075) - 30, c, 1.9, rand(1.6, 2.3), { g: 85 }); }
  else if (kind === 'ring') { const t = rand(.3, .95), rot = rand(0, 3); for (let i = 0; i < 80; i++) { const a = i / 80 * 6.283, p = Math.cos(a) * v, q = Math.sin(a) * v * t; spark(x, y, p * Math.cos(rot) - q * Math.sin(rot), p * Math.sin(rot) + q * Math.cos(rot), c, 1.7, rand(1.5, 1.9)); } ball(50, v * .45, (a, b) => spark(x, y, a, b, c2, 1.5, rand(1.1, 1.6))); }
  else {
    ball(kind === 'crackle' ? 110 : 165, v, (a, b) => spark(x, y, a * rand(.93, 1.03), b * rand(.93, 1.03), c, 1.7, rand(1.4, 2.2), { pop: kind === 'crackle' && Math.random() < .5 }));
    if (kind === 'double') ball(80, v * .5, (a, b) => spark(x, y, a, b, c2, 1.6, rand(1.3, 1.9), { tw: .7 }));
  }
  sound.boom((x / W - .5) * 1.4, kind === 'crackle');
}
function launch(x, y, fn) {
  const t = rand(.75, 1.05);
  rockets.push({ sx: Math.max(W * .03, Math.min(W * .97, x + rand(-50, 50))), sy: HZ - 30, x, y, t, age: 0, fn: fn || ((a, b) => burst(a, b)) });
}

// Turns any text, in any script the browser can draw, into target points for sparks.
async function textPoints(text) {
  const font = '"Rozha One","Anek Devanagari",serif';
  try { await Promise.race([document.fonts.load(`100px ${font}`, text), new Promise(r => setTimeout(r, 2500))]); } catch { /* fallback font is fine */ }
  const words = text.split(/\s+/), long = text.length > (W < 700 ? 7 : 12) && words.length > 1 && H > 520;
  const half = Math.ceil(words.length / 2), lines = long ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [text];
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  g.font = `100px ${font}`;
  const wide = Math.max(...lines.map(l => g.measureText(l).width));
  const fs = Math.min(W * (W < 700 ? .86 : .62) / wide * 100, HZ * (long ? .25 : .46));
  c.width = Math.ceil(wide * fs / 100 + fs * .3); c.height = Math.ceil(fs * (1.5 + 1.1 * (lines.length - 1)));
  g.font = `${fs}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  lines.forEach((l, i) => g.fillText(l, c.width / 2, fs * (.75 + 1.1 * i)));
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let area = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 128) area += 4;
  const st = Math.max(2.6, Math.sqrt(area / 2600)), pts = [];
  let row = 0, top = 1e9, bot = 0;
  for (let y = 0; y < c.height; y += st, row++) for (let x = (row % 2) * st / 2; x < c.width; x += st)
    if (d[((y | 0) * c.width + (x | 0)) * 4 + 3] > 128) { pts.push([x - c.width / 2, y]); top = Math.min(top, y); bot = Math.max(bot, y); }
  const cy = Math.max(70 + (bot - top) / 2, HZ * .37);
  return { pts: pts.map(([x, y]) => [W / 2 + x, y - (top + bot) / 2 + cy, (y - top) / (bot - top || 1)]), wide: wide * fs / 100, cy, st };
}
let writing = 0;
async function write(text, hold = 5.2, quick = false) {
  const id = ++writing, { pts, wide, cy, st } = await textPoints(text);
  if (id !== writing) return;
  for (const s of sparks) if (s.home) s.hold = 0;                          // let go of whatever was written before
  const n = quick ? 1 : Math.max(2, Math.min(5, Math.round(wide / 190))), groups = Array.from({ length: n }, () => []);
  for (const p of pts) groups[Math.max(0, Math.min(n - 1, Math.floor((p[0] - W / 2 + wide / 2) / wide * n)))].push(p);
  groups.forEach((gr, i) => {
    const x = W / 2 - wide / 2 + wide * (i + .5) / n;
    const open = (bx, by) => {
      if (id !== writing) return;                                          // a newer name is already on its way up
      for (const [tx, ty, v] of gr) {
        const a = rand(0, 6.283), q = rand(80, 420) * unit();
        const c = v < .5 ? [1.5, 1.2 - v * .5, .72 - v * .7] : [1.5, 1.2 - v * .55, .5 - v * .3];
        spark(bx, by, Math.cos(a) * q, Math.sin(a) * q, c, Math.max(1.25, Math.min(2.3, st * .35)), 99, { home: [tx, ty], hold: hold + rand(-.3, .5), k: rand(20, 40), tw: .25 });
      }
      sound.boom((bx / W - .5) * 1.4, false);
    };
    quick ? open(x, cy) : after(i * .13, () => { if (id === writing) launch(x, cy, open); });
  });
}

/* ---------- The show ---------- */

const show = {
  next: 0, step: 0, shell: 4.5, preview: '',
  lines() {
    const y = String(year.y);
    if (this.preview) return [this.preview, y];
    return card.to ? [card.to, y, card.to, deva(y)] : [y, deva(y)];
  },
  restart() { this.step = 0; this.next = time; },
  midnight() { this.restart(); if (!calm) for (let i = 0; i < 26; i++) after(1 + i * .28, () => launch(rand(.08, .92) * W, rand(.12, .6) * HZ)); },
  count(n) { write(String(n), .45, true); this.next = time + 3; },
  run() {
    if (time >= this.next) { const l = this.lines(); write(l[this.step++ % l.length], calm ? 1e6 : 5.4); this.next = calm ? Infinity : time + 14.5; this.shell = time + 7.4; }
    if (!calm && time >= this.shell) {
      const sinceText = 14.5 - (this.next - time);
      if (sinceText > 7 && sinceText < 13.6) {
        launch(rand(.1, .9) * W, rand(.14, .56) * HZ);
        if (Math.random() < .3) { const y = rand(.2, .45) * HZ; launch(W * .2, y); launch(W * .8, y); }
      }
      this.shell = time + rand(.35, .95);
    }
  },
};

function addLamp(x, y, mine) {
  if (lamps.length >= 70) lamps.splice(lamps.findIndex(l => !l.mine) + 0 || 0, 1);
  lamps.push({ x, d: Math.max(.03, Math.min(1, (y - HZ) / (H - HZ))), ph: rand(0, 6), v: rand(.7, 1.3), age: mine ? 0 : 9, mine });
}
function seedLamps() {
  lamps.length = 0;
  const n = Math.round(Math.max(12, Math.min(30, W / 48)));
  for (let i = 0; i < n; i++) addLamp((i + rand(.1, .9)) / n * W, HZ + (H - HZ) * (.04 + .2 * Math.pow(Math.random(), 1.2)), false);
}

function update(dt) {
  time += dt;
  for (let i = later.length - 1; i >= 0; i--) if (later[i].at <= time) later.splice(i, 1)[0].fn();
  show.run();
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i], e0 = 1 - Math.pow(1 - r.age / r.t, 2); r.age = Math.min(r.t, r.age + dt);
    const e = 1 - Math.pow(1 - r.age / r.t, 2), x = r.sx + (r.x - r.sx) * e, y = r.sy + (r.y - r.sy) * e;
    spark(x, y, 0, 12, [1.4, .95, .5], 1.5, .1, { px: r.sx + (r.x - r.sx) * e0, py: r.sy + (r.y - r.sy) * e0 });
    if (Math.random() < .6) spark(x, y, rand(-22, 22), rand(10, 60), [1.1, .5, .15], .9, rand(.3, .7));
    if (r.age >= r.t) { rockets.splice(i, 1); r.fn(r.x, r.y); }
  }
  let n = 0;
  for (let i = 0; i < sparks.length; i++) {
    const s = sparks[i]; s.age += dt;
    if (s.age > dt * 1.5 || s.home) { s.px = s.x; s.py = s.y; }
    if (s.home) {
      const pull = Math.min(1, s.age / .7), dr = Math.exp(-dt * (2.5 + pull * 7));
      s.vx = s.vx * dr + (s.home[0] - s.x) * s.k * pull * dt; s.vy = s.vy * dr + (s.home[1] - s.y) * s.k * pull * dt;
      if (s.age > s.hold) { s.home = null; s.life = s.age + rand(.7, 2); s.vx = rand(-26, 26); s.vy = rand(-20, 26); s.g = 90; s.drag = .8; s.fell = s.age; }
    } else { const dr = Math.exp(-dt * s.drag); s.vx *= dr; s.vy = s.vy * dr + s.g * dt; }
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.age >= s.life || s.y > HZ + 20) {
      if (s.pop) for (let j = 0; j < 4; j++) spark(s.x, s.y, rand(-90, 90), rand(-90, 90), [1.5, 1.3, 1], 1, rand(.12, .4), { drag: 4 });
      continue;
    }
    sparks[n++] = s;
  }
  sparks.length = n;
  for (const l of lamps) { l.age += dt; l.x += dt * (3 + l.d * 11) * l.v; if (l.x > W + 60) { l.x = -60; l.mine = false; } }
}

function render(dt) {
  const n = Math.min(sparks.length, MAX);
  for (let i = 0; i < n; i++) {
    const s = sparks[i], o = i * 8, start = s.fell || 0;
    let a = s.home ? 1 : Math.pow(Math.max(0, 1 - (s.age - start) / (s.life - start)), .7);
    if (s.tw) a *= 1 - s.tw * Math.random();
    inst[o] = s.px; inst[o + 1] = s.py; inst[o + 2] = s.x; inst[o + 3] = s.y;
    inst[o + 4] = s.c[0] * a; inst[o + 5] = s.c[1] * a; inst[o + 6] = s.c[2] * a; inst[o + 7] = s.size * (.6 + .4 * a);
  }
  gl.enable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, cv.width, cv.height);
  // Fade the previous frame; blue goes first, so tails cool from white to ember.
  const f = dt * 60;
  gl.useProgram(prog.spark.p); gl.uniform2f(prog.spark.u.R, W, H); gl.bindVertexArray(vao.spark);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf.inst);
  const big = new Float32Array([0, H / 2, W, H / 2, 1, 1, 1, W * 50 + H * 50]);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, big);
  gl.blendEquation(gl.FUNC_ADD); gl.blendColor(Math.pow(.945, f), Math.pow(.925, f), Math.pow(.895, f), 1); gl.blendFunc(gl.ZERO, gl.CONSTANT_COLOR);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
  if (!isFloat) { big[4] = big[5] = big[6] = .006; gl.bufferSubData(gl.ARRAY_BUFFER, 0, big); gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1); }
  if (n) {
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.subarray(0, n * 8));
    gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
  gl.blendEquation(gl.FUNC_ADD);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.city);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.trail); gl.generateMipmap(gl.TEXTURE_2D);
  const S = prog.scene, T = time % 3600; gl.useProgram(S.p);
  gl.uniform2f(S.u.R, W, H); gl.uniform1f(S.u.HZ, HZ); gl.uniform1f(S.u.SH, SH); gl.uniform1f(S.u.T, T); gl.uniform1f(S.u.D, cv.height / H);
  gl.uniform1i(S.u.trail, 0); gl.uniform1i(S.u.city, 1);
  gl.bindVertexArray(vao.scene); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  const near = [...lamps].sort((a, b) => a.d - b.d);
  near.forEach((l, i) => {
    const o = i * 4, grow = Math.min(1, l.age / .6);
    lampData[o] = l.x; lampData[o + 1] = HZ + l.d * (H - HZ) + Math.sin(time * 1.3 + l.ph) * (1 + l.d * 3);
    lampData[o + 2] = (34 + 165 * Math.pow(l.d, .8)) * (.6 + .4 * grow) * (W < 700 ? .85 : 1);
    lampData[o + 3] = grow * Math.min(1, Math.max(0, Math.min(l.x + 50, W + 50 - l.x) / 90));
  });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const P = prog.lamp; gl.useProgram(P.p); gl.uniform2f(P.u.R, W, H); gl.uniform1f(P.u.D, cv.height / H); gl.uniform1f(P.u.T, T);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf.lamp); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lampData.subarray(0, near.length * 4));
  gl.bindVertexArray(vao.lamp); gl.drawArrays(gl.POINTS, 0, near.length);
}

/* ---------- Sound, made on the spot ---------- */

const sound = {
  ctx: null, on: false,
  toggle() {
    this.on = !this.on;
    if (this.on && !this.ctx) {
      const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.out = C.createDynamicsCompressor(); this.out.connect(C.destination);
      this.noise = C.createBuffer(1, C.sampleRate * 2, C.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    this.on ? this.ctx.resume() : this.ctx.suspend();
    if (this.on) this.bell(0);
  },
  hit(t, freq, q, vol, len, pan, type) {
    const C = this.ctx, s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), p = C.createStereoPanner();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); if (type === 'lowpass') f.frequency.exponentialRampToValueAtTime(60, t + len); f.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0005, t + len); p.pan.value = Math.max(-1, Math.min(1, pan));
    s.connect(f).connect(g).connect(p).connect(this.out); s.start(t, Math.random()); s.stop(t + len);
  },
  boom(pan, crackle) {
    if (!this.on) return;
    const t = this.ctx.currentTime + .12;
    this.hit(t, rand(420, 700), .5, rand(.35, .6), rand(1, 1.6), pan, 'lowpass');
    if (crackle) for (let i = 0; i < 22; i++) this.hit(t + rand(1.2, 2.2), rand(2500, 6000), 2, rand(.03, .1), .05, pan + rand(-.2, .2), 'bandpass');
  },
  bell(pan) {
    if (!this.on) return;
    const C = this.ctx, t = C.currentTime, base = pick([523.25, 587.33, 659.25, 783.99, 880]), p = C.createStereoPanner(); p.pan.value = pan; p.connect(this.out);
    [[1, .16, 3.2], [2.01, .07, 2.2], [2.76, .05, 1.5], [5.4, .02, .7]].forEach(([m, v, l]) => {
      const o = C.createOscillator(), g = C.createGain(); o.frequency.value = base * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0004, t + l);
      o.connect(g).connect(p); o.start(t); o.stop(t + l);
    });
  },
};

/* ---------- Loop and controls ---------- */

let paused = false, last = 0, slow = 0, frames = 0;
function frame(now) {
  const raw = (now - last) / 1000, dt = Math.min(.034, raw); last = now;
  if (!paused && dt > 0) {
    update(dt); render(dt);
    // On slower phones, trade resolution for smoothness.
    if (++frames > 60 && raw < .25) { slow = slow * .97 + raw * .03; if (slow > .027 && quality > .5) { quality *= .8; frames = 0; slow = 0; resize(); } }
  }
  requestAnimationFrame(frame);
}

readLink(); setCard();
let ok = !!gl;
if (ok) try { initGL(); resize(); } catch (e) { console.error(e); ok = false; }
if (ok) {
  seedLamps(); requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
  let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => {
    const oldW = W, oldH = H; if (oldW === innerWidth && oldH === innerHeight) return;
    resize(); for (const l of lamps) l.x *= W / oldW;
    if (oldW !== W) { sparks.length = 0; show.restart(); }
  }, 150); });
  cv.addEventListener('pointerdown', e => {
    if (e.clientY < HZ - 24) launch(e.clientX, e.clientY);
    else { addLamp(e.clientX, Math.max(HZ + 8, e.clientY), true); sound.bell(e.clientX / W * 1.4 - .7); }
  });
  cv.addEventListener('webglcontextlost', e => e.preventDefault());
  cv.addEventListener('webglcontextrestored', () => location.reload());
} else { document.body.classList.add('no-gl'); show.midnight = show.count = show.restart = () => {}; }
tick(); setInterval(tick, 250);

$('sound').onclick = () => { sound.toggle(); $('sound').setAttribute('aria-pressed', sound.on); };
$('pause').onclick = () => { paused = !paused; $('pause').setAttribute('aria-pressed', paused); };
document.addEventListener('visibilitychange', () => { if (sound.ctx) document.hidden || !sound.on ? sound.ctx.suspend() : sound.ctx.resume(); });
addEventListener('hashchange', () => { readLink(); setCard(); show.restart(); });

const dlg = $('card');
function link() {
  const h = pack(['fTo', 'fFrom', 'fWish'].map(id => $(id).value.trim()));
  return location.origin + location.pathname + (h ? '#' + h : '');
}
function refresh() {
  const to = $('fTo').value.trim();
  $('wa').href = 'https://wa.me/?text=' + encodeURIComponent(`${to ? to + ', ' : ''}look up. Happy New Year!\n${link()}`);
}
let deb;
$('open').onclick = () => { refresh(); dlg.showModal(); };
$('close').onclick = () => dlg.close();
dlg.addEventListener('click', e => { if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) dlg.close(); } });
dlg.addEventListener('close', () => { if (show.preview) { show.preview = ''; show.restart(); } });
$('form').addEventListener('submit', e => e.preventDefault());
$('form').addEventListener('input', e => {
  refresh();
  if (e.target === $('fTo')) { clearTimeout(deb); deb = setTimeout(() => { if (dlg.open) { show.preview = $('fTo').value.trim(); show.restart(); } }, 550); }
});
$('copy').onclick = async () => {
  const url = link();
  try { await navigator.clipboard.writeText(url); $('note').textContent = 'Link copied. Paste it anywhere.'; }
  catch { $('note').textContent = url; }
};
