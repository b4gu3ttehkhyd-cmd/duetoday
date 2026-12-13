import { el, icon } from './dom.js?v=84';

/**
 * Liquid Glass Bottom Navigation controller for DueToday Web/PWA.
 * Preserves a single persistent dock + WebGL optical refraction shader instance
 * across full workspace re-renders so spring physics, drag-stretch, and lens
 * magnification glide uninterrupted between tab switches.
 */

const CFG = {
  ior: 1.72,
  thickness: 24,
  bevel: 0.92,
  dispersion: 0.72,
  frost: 0.08,
  caustic: 1.22,
  lensZoom: 1.32,
  tintDark: '#111620',
  tintLight: '#FAF8F4',
  tintDensity: 0.30,
  edgeBorder: 0.26,
  cardVeil: 0.24,
  specular: 0.38,
  fresnel: 0.44,
  lightAzimuth: 300,
  lightElevation: 38,
  liquidMotion: 0,
  stiffness: 340,
  damping: 26,
  dragStretch: 1
};

const VS =
  'attribute vec2 p;uniform vec4 r;varying vec2 v;void main(){v=p;vec2 s=r.xy+p*r.zw;gl_Position=vec4(s.x*2.-1.,1.-s.y*2.,0.,1.);}';

const FS = `precision highp float;
varying vec2 v;
uniform sampler2D bg;
uniform vec4 r;
uniform vec2 sz;
uniform float ior,thk,bev,dsp,frs,cst,zoom,td,spc,fres,lm,lightM,eb,mr,va,tp;
uniform vec3 tint,ld;

float smax(float a,float b,float k){
  float h=max(k-abs(a-b),0.)/max(k,.0005);
  return max(a,b)+h*h*k*.25;
}
float sd(vec2 p,vec2 b,float rd){
  vec2 q=abs(p)-b+rd;
  return min(max(q.x,q.y),0.)+length(max(q,0.))-rd;
}
float sdS(vec2 p,vec2 b,float rd,float k){
  vec2 q=abs(p)-b+rd;
  return min(smax(q.x,q.y,k),0.)+length(max(q,0.))-rd;
}
vec3 samp(vec2 uv,float b){
  vec2 u=clamp(uv,.002,.998);
  if(b<.0005)return texture2D(bg,u).rgb;
  float o=b*.78;
  return texture2D(bg,clamp(uv+vec2(o,o),.002,.998)).rgb*.25
       + texture2D(bg,clamp(uv+vec2(-o,o),.002,.998)).rgb*.25
       + texture2D(bg,clamp(uv+vec2(o,-o),.002,.998)).rgb*.25
       + texture2D(bg,clamp(uv+vec2(-o,-o),.002,.998)).rgb*.25;
}
vec3 sampD(vec2 uv,float b){
  vec2 u=clamp(uv,.002,.998);
  if(b<.0005)return texture2D(bg,u).rgb;
  float o=b*.85;
  return (texture2D(bg,clamp(uv+vec2(0.,o),.002,.998)).rgb
        + texture2D(bg,clamp(uv+vec2(o*.866,-o*.5),.002,.998)).rgb
        + texture2D(bg,clamp(uv+vec2(-o*.866,-o*.5),.002,.998)).rgb)*.3333333;
}
void main(){
  float a=sz.x/max(sz.y,1.);
  vec2 p=(v-.5)*vec2(a,1.),h=vec2(a*.5,.5);
  float rd=min(.47,a*.47);
  float isD=(tp>.5&&tp<1.5)?1.:0.;
  float ins=isD>.5?mix(.01,.028,clamp(lm*.45,0.,1.)):.01;
  vec2 hb=h-ins;
  float d=sd(p,hb,rd);
  float al=1.-smoothstep(-.01,.01,d);
  if(al<=.001)discard;

  float minD=min(sz.x,sz.y);
  float bw=mix(5.,min(26.,minD*.44),bev)/max(sz.y,1.);
  float ed=clamp(-d/max(bw,.02),0.,1.);
  vec2 bu=r.xy+v*r.zw;
  float br=frs*.013,thS=thk/16.;

  float centerAlpha=isD>.5?(lightM>.5?.54:.44):(lightM>.5?.58:.52);
  float edgeAlpha=isD>.5?.92:.88;

  if(ed>=.995&&isD<.5){
    vec3 col=samp(bu,br);
    float op=.18*td;
    if(op>.001)col=col*exp(-(1.-tint)*op*2.8)+tint*(op*.22);
    if(va>.001)col=mix(col,lightM>.5?mix(vec3(.98),tint,.14):mix(vec3(.06,.08,.12),tint,.14),va);
    float outA=centerAlpha*al;
    gl_FragColor=vec4(clamp(col,0.,1.)*outA,outA);
    return;
  }

  float sk=max(rd*.72,bw*.9),e=.004,d0=sdS(p,hb,rd,sk);
  vec2 g=vec2(sdS(p+vec2(e,0.),hb,rd,sk)-d0,sdS(p+vec2(0.,e),hb,rd,sk)-d0);
  float gl2=length(g);
  g=gl2>.0001?(g/gl2):vec2(0.);
  float sl=pow(1.-ed,1.2)*(1.-smoothstep(.65,1.,ed))*.94;
  vec3 N=normalize(vec3(g*sl,sqrt(max(.08,1.-sl*sl)))),V=vec3(0.,0.,1.);
  bu-=(v-.5)*r.zw*(clamp((zoom-1.)*.24,0.,.16)*(1.-ed*.35));

  vec3 col;
  float dp=dsp*.055,rs=.068*thS;
  if(dp<.001||(ed>.82&&isD<.5)){
    col=samp(bu+refract(-V,N,1./max(1.01,ior)).xy*rs,br);
  }else{
    col.r=sampD(bu+refract(-V,N,1./max(1.01,ior-dp)).xy*rs,br).r;
    col.g=sampD(bu+refract(-V,N,1./max(1.01,ior)).xy*rs,br).g;
    col.b=sampD(bu+refract(-V,N,1./max(1.01,ior+dp)).xy*rs,br).b;
  }

  float op=mix(.18,1.,pow(1.-ed,1.45))*td;
  if(op>.001)col=col*exp(-(1.-tint)*op*2.8)+tint*(op*.22);
  if(va>.001)col=mix(col,lightM>.5?mix(vec3(.98),tint,.14):mix(vec3(.06,.08,.12),tint,.14),va);
  if(lightM>.5)col-=(1.-smoothstep(0.,.24,ed))*.06;

  vec3 L=normalize(ld),H=normalize(L+V);
  float es=max(spc,mr*.55),ef=max(fres,mr),rm=smoothstep(.10,0.,abs(ed-.048));
  float specV=pow(max(dot(N,H),0.),64.)*1.05*es;
  float fresV=pow(1.-max(dot(N,V),0.),3.)*ef*.52;
  col+=specV+fresV;
  col+=(lightM>.5?vec3(.24,.30,.42):vec3(1.))*rm*max(eb,mr)*.52;
  col+=pow(max(dot(N,normalize(vec3(-L.xy,.45))),0.),6.)*(1.-ed)*.28*cst*(isD>.5?1.:.4);

  float outA=clamp(mix(edgeAlpha,centerAlpha,smoothstep(.06,.88,ed))+specV*.35+rm*.25,0.,.96)*al;
  gl_FragColor=vec4(clamp(col,0.,1.)*outA,outA);
}`;

function parseHexRgb(hex) {
  const n = parseInt(String(hex || '').replace('#', ''), 16) || 0xffffff;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function resolveIsLightMode(theme) {
  if (theme === 'light') return true;
  if (theme === 'dark') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return !window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return true;
}

let singleton = null;

function createLiquidGlassNavController(tabs) {
  const isBudget =
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
    (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const wrapper = el('div', { className: 'mobile-bottom-nav-wrap' });
  const glCanvas = el('canvas', { className: 'lg-nav-gl', 'aria-hidden': 'true' });
  const bgCanvas = document.createElement('canvas');
  const bgCtx = bgCanvas.getContext('2d', { alpha: false });

  const baseTrack = el('div', { className: 'lg-dock-base' });
  const lensTrack = el('div', { className: 'lg-dock-lens-track' });
  const lensViewport = el('div', { className: 'lg-dock-lens' }, lensTrack);
  const bubble = el(
    'div',
    {
      className: 'lg-dock-bubble',
      dataset: { lgSurface: '1', lgZoom: String(CFG.lensZoom) }
    },
    lensViewport
  );

  const tabButtons = [];
  const lensItems = [];
  const baseDots = new Map();
  const lensDots = new Map();

  tabs.forEach((tab, idx) => {
    const baseIconWrap = el('span', { className: 'lg-dock-icon-wrap' }, icon(tab.icon, 19));
    const lensIconWrap = el('span', { className: 'lg-dock-icon-wrap' }, icon(tab.icon, 19));

    if (tab.id === 'focus') {
      const bDot = el('span', { className: 'nav-tab-dot lg-focus-dot', 'aria-label': 'Timer running', hidden: true });
      const lDot = el('span', { className: 'nav-tab-dot lg-focus-dot', 'aria-hidden': 'true', hidden: true });
      baseIconWrap.appendChild(bDot);
      lensIconWrap.appendChild(lDot);
      baseDots.set(tab.id, bDot);
      lensDots.set(tab.id, lDot);
    }

    const btn = el(
      'button',
      {
        type: 'button',
        className: 'lg-dock-tab',
        role: 'tab',
        'aria-selected': 'false',
        dataset: { tabId: tab.id, tabIdx: String(idx) }
      },
      baseIconWrap,
      el('span', { className: 'lg-dock-label' }, tab.label)
    );

    const lensItem = el(
      'div',
      { className: 'lg-dock-lens-item', 'aria-hidden': 'true' },
      lensIconWrap,
      el('span', { className: 'lg-dock-label' }, tab.label)
    );

    tabButtons.push(btn);
    lensItems.push(lensItem);
    baseTrack.appendChild(btn);
    lensTrack.appendChild(lensItem);
  });

  const dock = el(
    'nav',
    {
      className: 'lg-dock',
      role: 'tablist',
      'aria-label': 'Main tabs',
      dataset: { lgSurface: '0' }
    },
    baseTrack,
    bubble
  );

  wrapper.appendChild(glCanvas);
  wrapper.appendChild(dock);

  const surfaces = [dock, bubble];

  // Setup WebGL shader pipeline (falls back to CSS liquid glass automatically if unavailable)
  const glOpts = {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: 'low-power'
  };
  let gl =
    !reduceMotion &&
    (glCanvas.getContext('webgl2', glOpts) || glCanvas.getContext('webgl', glOpts));
  let prog = null;
  let tex = null;
  const U = {};

  if (gl) {
    glCanvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      gl = null;
      wrapper.classList.add('no-webgl');
    });
    const compileShader = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };
    prog = gl.createProgram();
    gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl = null;
      wrapper.classList.add('no-webgl');
    } else {
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]),
        gl.STATIC_DRAW
      );
      const pLoc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(pLoc);
      gl.vertexAttribPointer(pLoc, 2, gl.FLOAT, false, 0, 0);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      [
        'bg', 'r', 'sz', 'ior', 'thk', 'bev', 'dsp', 'frs', 'cst',
        'zoom', 'td', 'spc', 'fres', 'lm', 'lightM', 'eb', 'mr', 'va', 'tint', 'ld', 'tp'
      ].forEach((k) => {
        U[k] = gl.getUniformLocation(prog, k);
      });
    }
  } else {
    wrapper.classList.add('no-webgl');
  }

  // Spring & interaction state
  let x = 5;
  let tx = 5;
  let w = 64;
  let tw = 64;
  let vx = 0;
  let vw = 0;
  let activeIdx = 0;
  let initializedGeom = false;

  let dragging = false;
  let pointerMoved = false;
  let startClientX = 0;
  let startBubbleX = 0;
  let lastClientX = 0;
  let activePointerId = null;

  let isLightMode = true;
  let scrollPhase = 0;
  let bgDirty = true;
  let texW = 0;
  let texH = 0;
  let raf = 0;
  let lastTs = performance.now();
  let onSelectCb = null;
  let boundScrollEl = null;

  const az = (CFG.lightAzimuth * Math.PI) / 180;
  const elRad = (CFG.lightElevation * Math.PI) / 180;
  const lightDir = [
    Math.cos(az) * Math.cos(elRad),
    Math.sin(az) * Math.cos(elRad),
    Math.max(0.15, Math.sin(elRad))
  ];

  function drawRefractionBackdrop(cw, ch) {
    if (!bgCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, isBudget ? 1.0 : 1.25);
    const bw = Math.max(16, Math.floor(cw * dpr));
    const bh = Math.max(16, Math.floor(ch * dpr));
    if (bgCanvas.width !== bw || bgCanvas.height !== bh) {
      bgCanvas.width = bw;
      bgCanvas.height = bh;
    }
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Base theme-matched atmospheric glass refraction field
    const baseGrad = bgCtx.createLinearGradient(0, 0, cw, ch);
    if (isLightMode) {
      baseGrad.addColorStop(0, '#F5F0E6');
      baseGrad.addColorStop(0.5, '#FFFFFF');
      baseGrad.addColorStop(1, '#E7EEF7');
    } else {
      baseGrad.addColorStop(0, '#0D121B');
      baseGrad.addColorStop(0.5, '#172030');
      baseGrad.addColorStop(1, '#101520');
    }
    bgCtx.fillStyle = baseGrad;
    bgCtx.fillRect(0, 0, cw, ch);

    // Soft scroll-reactive refractive light caustics matching DueToday's indigo/terracotta/sage palette
    const shiftX = Math.sin(scrollPhase * 0.012) * cw * 0.14;
    const g1 = bgCtx.createRadialGradient(
      cw * 0.28 + shiftX,
      ch * 0.25,
      4,
      cw * 0.28 + shiftX,
      ch * 0.25,
      cw * 0.44
    );
    g1.addColorStop(0, isLightMode ? 'rgba(31, 58, 95, 0.22)' : 'rgba(158, 194, 247, 0.30)');
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    bgCtx.fillStyle = g1;
    bgCtx.fillRect(0, 0, cw, ch);

    const g2 = bgCtx.createRadialGradient(
      cw * 0.76 - shiftX * 0.7,
      ch * 0.72,
      4,
      cw * 0.76 - shiftX * 0.7,
      ch * 0.72,
      cw * 0.38
    );
    g2.addColorStop(0, isLightMode ? 'rgba(200, 90, 50, 0.16)' : 'rgba(240, 138, 98, 0.22)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    bgCtx.fillStyle = g2;
    bgCtx.fillRect(0, 0, cw, ch);

    // Subtle refraction micro-bars so Snell edge bending reads clearly along the capsule rim
    bgCtx.strokeStyle = isLightMode ? 'rgba(31, 58, 95, 0.09)' : 'rgba(255, 255, 255, 0.09)';
    bgCtx.lineWidth = 1;
    bgCtx.beginPath();
    const step = 36;
    const offset = ((scrollPhase * 0.25) % step + step) % step;
    for (let lx = offset; lx < cw; lx += step) {
      bgCtx.moveTo(lx, 0);
      bgCtx.lineTo(lx, ch);
    }
    bgCtx.stroke();
  }

  function measureTabGeometry(snapIfUninit = false) {
    const dockW = dock.clientWidth;
    if (dockW < 20) return false;

    const btn = tabButtons[activeIdx];
    if (!btn || btn.offsetWidth < 4) return false;

    tx = btn.offsetLeft + 5;
    tw = btn.offsetWidth;

    tabButtons.forEach((t, idx) => {
      if (lensItems[idx]) {
        lensItems[idx].style.width = `${t.offsetWidth}px`;
      }
    });
    lensTrack.style.width = `${baseTrack.scrollWidth}px`;

    if (snapIfUninit && !initializedGeom) {
      x = tx;
      w = tw;
      vx = 0;
      vw = 0;
      initializedGeom = true;
    }
    return true;
  }

  function applyBubbleDom(dt) {
    const dockH = dock.clientHeight || 64;
    const dockW = dock.clientWidth;
    if (dockW < 20) return false;

    if (reduceMotion) {
      x = tx;
      w = tw;
      vx = 0;
      vw = 0;
    } else {
      const ax = (tx - x) * CFG.stiffness - vx * CFG.damping;
      vx += ax * dt;
      x += vx * dt;
      const aw = (tw - w) * CFG.stiffness - vw * CFG.damping;
      vw += aw * dt;
      w += vw * dt;
    }

    const sg = reduceMotion
      ? 0
      : Math.min(Math.abs(vx) * 0.00038 * CFG.dragStretch, 0.28);
    const sxF = 1 + sg;
    const syF = 1 / Math.sqrt(sxF);
    const cw = Math.min(dockW - 10, w * sxF);
    const bx = Math.max(5, Math.min(dockW - cw - 5, x + (w - cw) * 0.5));
    const ch = (dockH - 10) * syF;
    const dy = (dockH - 10 - ch) * 0.5;

    bubble.style.width = `${cw.toFixed(1)}px`;
    bubble.style.height = `${ch.toFixed(1)}px`;
    bubble.style.transform = `translate3d(${bx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;

    const br = bx - 5;
    baseTrack.style.setProperty('--bx0', `${Math.max(0, br - 4).toFixed(1)}px`);
    baseTrack.style.setProperty('--bx1', `${Math.max(0, br + 2).toFixed(1)}px`);
    baseTrack.style.setProperty('--bx2', `${Math.max(0, br + cw - 2).toFixed(1)}px`);
    baseTrack.style.setProperty('--bx3', `${Math.max(0, br + cw + 4).toFixed(1)}px`);

    const z = Math.min(1.18, 1 + (CFG.lensZoom - 1) * 0.44);
    lensTrack.style.transformOrigin = `${(br + cw * 0.5).toFixed(1)}px center`;
    lensTrack.style.transform = `translate3d(${(5 - bx).toFixed(1)}px, 0, 0) scale(${z.toFixed(3)})`;

    return (
      dragging ||
      Math.abs(tx - x) > 0.12 ||
      Math.abs(vx) > 0.25 ||
      Math.abs(tw - w) > 0.12
    );
  }

  function renderWebGL() {
    if (!gl || !prog) return;
    const wrapRect = wrapper.getBoundingClientRect();
    if (wrapRect.width < 10 || wrapRect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, isBudget ? 1.25 : 1.75);
    const targetW = Math.max(1, Math.floor(wrapRect.width * dpr));
    const targetH = Math.max(1, Math.floor(wrapRect.height * dpr));
    if (glCanvas.width !== targetW || glCanvas.height !== targetH) {
      glCanvas.width = targetW;
      glCanvas.height = targetH;
      bgDirty = true;
    }
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);

    if (bgDirty) {
      drawRefractionBackdrop(wrapRect.width, wrapRect.height);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (texW !== bgCanvas.width || texH !== bgCanvas.height) {
        texW = bgCanvas.width;
        texH = bgCanvas.height;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, texW, texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, bgCanvas);
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bgCanvas);
      }
      bgDirty = false;
    }

    const tintRgb = parseHexRgb(isLightMode ? CFG.tintLight : CFG.tintDark);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(U.bg, 0);
    gl.uniform1f(U.ior, CFG.ior);
    gl.uniform1f(U.thk, CFG.thickness);
    gl.uniform1f(U.bev, CFG.bevel);
    gl.uniform1f(U.dsp, CFG.dispersion);
    gl.uniform1f(U.frs, CFG.frost);
    gl.uniform1f(U.cst, CFG.caustic);
    gl.uniform1f(U.td, CFG.tintDensity);
    gl.uniform1f(U.spc, CFG.specular);
    gl.uniform1f(U.fres, CFG.fresnel);
    gl.uniform1f(U.lm, CFG.liquidMotion);
    gl.uniform1f(U.lightM, isLightMode ? 1 : 0);
    gl.uniform1f(U.eb, CFG.edgeBorder);
    gl.uniform3f(U.tint, tintRgb[0], tintRgb[1], tintRgb[2]);
    gl.uniform3f(U.ld, lightDir[0], lightDir[1], lightDir[2]);

    surfaces.forEach((surf) => {
      const r = surf.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      const rx = (r.left - wrapRect.left) / wrapRect.width;
      const ry = (r.top - wrapRect.top) / wrapRect.height;
      const rw = r.width / wrapRect.width;
      const rh = r.height / wrapRect.height;
      gl.uniform4f(U.r, rx, ry, rw, rh);
      gl.uniform2f(U.sz, r.width, r.height);
      gl.uniform1f(U.tp, Number(surf.dataset.lgSurface || 0));
      gl.uniform1f(U.zoom, Number(surf.dataset.lgZoom || 1));
      gl.uniform1f(U.mr, Number(surf.dataset.lgRim || 0));
      gl.uniform1f(U.va, Number(surf.dataset.lgVeil || 0) * CFG.cardVeil);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    });
  }

  function wake() {
    if (raf || !wrapper.isConnected) return;
    lastTs = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    raf = 0;
    if (!wrapper.isConnected) return;
    const dt = Math.min((now - lastTs) * 0.001, 0.05);
    lastTs = now;
    if (!initializedGeom) {
      measureTabGeometry(true);
    }
    const busy = applyBubbleDom(dt);
    renderWebGL();
    if (busy) {
      raf = requestAnimationFrame(tick);
    }
  }

  function selectByIndex(idx, emit = true) {
    const safeIdx = Math.max(0, Math.min(tabs.length - 1, idx));
    const changed = safeIdx !== activeIdx;
    activeIdx = safeIdx;
    tabButtons.forEach((btn, i) => {
      btn.setAttribute('aria-selected', i === activeIdx ? 'true' : 'false');
      btn.classList.toggle('is-active', i === activeIdx);
    });
    measureTabGeometry(false);
    wake();
    if (emit && changed && typeof onSelectCb === 'function') {
      onSelectCb(tabs[activeIdx].id);
    }
  }

  // Pointer tap + drag-to-scrub physics
  dock.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragging = true;
    pointerMoved = false;
    activePointerId = e.pointerId;
    try {
      dock.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    startClientX = lastClientX = e.clientX;
    startBubbleX = x;
    wake();
  });

  dock.addEventListener('pointermove', (e) => {
    if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
    const deltaTotal = e.clientX - startClientX;
    if (Math.abs(deltaTotal) > 6) {
      pointerMoved = true;
    }
    if (!pointerMoved) return;
    tx = Math.max(5, Math.min(dock.clientWidth - w - 5, startBubbleX + deltaTotal));
    vx = (e.clientX - lastClientX) * 45;
    lastClientX = e.clientX;
    wake();
  });

  const finishPointer = (e) => {
    if (!dragging) return;
    if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) {
      return;
    }
    dragging = false;
    activePointerId = null;

    const dockRect = dock.getBoundingClientRect();
    const relX = (pointerMoved ? lastClientX : e.clientX) - dockRect.left;
    let best = activeIdx;
    let bestDist = Infinity;
    tabButtons.forEach((btn, i) => {
      const center = btn.offsetLeft + btn.offsetWidth * 0.5 + 5;
      const dist = Math.abs(relX - center);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    selectByIndex(best, true);
  };

  dock.addEventListener('pointerup', finishPointer);
  dock.addEventListener('pointercancel', () => {
    if (!dragging) return;
    dragging = false;
    activePointerId = null;
    measureTabGeometry(false);
    wake();
  });

  // Keyboard accessibility for tab buttons
  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectByIndex(idx, true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = (idx + 1) % tabs.length;
        tabButtons[next].focus();
        selectByIndex(next, true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = (idx - 1 + tabs.length) % tabs.length;
        tabButtons[prev].focus();
        selectByIndex(prev, true);
      }
    });
  });

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      bgDirty = true;
      if (measureTabGeometry(false) && !dragging) {
        x = tx;
        w = tw;
      }
      wake();
    }).observe(dock);
  }

  window.addEventListener('resize', () => {
    bgDirty = true;
    measureTabGeometry(false);
    wake();
  });

  const handleScroll = () => {
    if (!boundScrollEl) return;
    scrollPhase = boundScrollEl.scrollTop || 0;
    bgDirty = true;
    wake();
  };

  function bindScrollContainer(scrollEl) {
    if (boundScrollEl === scrollEl) return;
    if (boundScrollEl) {
      boundScrollEl.removeEventListener('scroll', handleScroll);
    }
    boundScrollEl = scrollEl || null;
    if (boundScrollEl) {
      boundScrollEl.addEventListener('scroll', handleScroll, { passive: true });
      scrollPhase = boundScrollEl.scrollTop || 0;
      bgDirty = true;
    }
  }

  function sync({ activeTab, focusRunning, theme, onSelectTab, scrollContainer }) {
    onSelectCb = onSelectTab;

    const nextLight = resolveIsLightMode(theme);
    if (nextLight !== isLightMode) {
      isLightMode = nextLight;
      bgDirty = true;
    }
    wrapper.classList.toggle('is-light', isLightMode);
    wrapper.classList.toggle('is-dark', !isLightMode);

    const bDot = baseDots.get('focus');
    const lDot = lensDots.get('focus');
    if (bDot) bDot.hidden = !focusRunning;
    if (lDot) lDot.hidden = !focusRunning;

    const nextIdx = tabs.findIndex((t) => t.id === activeTab);
    if (nextIdx !== -1) {
      activeIdx = nextIdx;
      tabButtons.forEach((btn, i) => {
        btn.setAttribute('aria-selected', i === activeIdx ? 'true' : 'false');
        btn.classList.toggle('is-active', i === activeIdx);
      });
    }

    bindScrollContainer(scrollContainer);

    requestAnimationFrame(() => {
      if (!wrapper.isConnected) return;
      measureTabGeometry(!initializedGeom);
      wake();
    });

    return wrapper;
  }

  return { sync };
}

export function getLiquidGlassBottomNav({
  tabs,
  activeTab,
  focusRunning,
  theme,
  onSelectTab,
  scrollContainer
}) {
  if (!singleton) {
    singleton = createLiquidGlassNavController(tabs);
  }
  return singleton.sync({
    activeTab,
    focusRunning,
    theme,
    onSelectTab,
    scrollContainer
  });
}
