"use client";

// Hinh nen vu tru SONG (kieu Lively Wallpaper) - 1 canvas WebGL thuan, khong thu vien:
//   - Trai Dat lon moc o goc duoi phai: anh NASA Blue Marble (ngay) + Black Marble (den thanh pho ban dem),
//     tu xoay, may troi (nhieu 3D), mat bien phan chieu mat troi, khi quyen phat sang o vien + duong phan ranh ngay/dem;
//   - Mat Trang (Huyet Nguyet: trang mau), 3 lop sao lap lanh (thi sai theo chuot), dai Ngan Ha + tinh van theo mau theme;
//   - Sao bang thoang qua moi ~11 giay.
// Hieu nang: 1 lan ve full-screen / khung, toi da 30 khung/giay, DPR <= 1.25 (cam ung: 1), dung khi tab an;
// khong co GPU that (WebGL phan mem) -> khong bat, giu nen CSS;
// prefers-reduced-motion hoac may yeu -> ve 1 khung tinh. Texture (~180 KB webp) tai sau khi trang ranh.
// CSP: canvas + WebGL + anh cung origin (/space/*) - khong style inline (kich thuoc canvas qua thuoc tinh DOM).
import { useEffect, useRef } from "react";
import { onStreamChange, streaming } from "../_lib/streamMode";

const VERT = `attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform vec2 uMouse; uniform float uReady;
uniform vec3 uNebA; uniform vec3 uNebB; uniform vec3 uMoon; uniform vec3 uAtmo;
uniform vec3 uEarth; uniform vec3 uMoonPos;
uniform sampler2D uDay; uniform sampler2D uNight;

float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float noise2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  return mix(mix(hash12(i), hash12(i+vec2(1.,0.)), u.x), mix(hash12(i+vec2(0.,1.)), hash12(i+vec2(1.,1.)), u.x), u.y); }
float fbm2(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a*noise2(p); p = p*2.03 + vec2(17.1, 9.2); a *= .5; } return v; }
float noise3(vec3 p){ vec3 i = floor(p), f = fract(p); vec3 u = f*f*(3.-2.*f);
  float a = hash13(i), b = hash13(i+vec3(1.,0.,0.)), c = hash13(i+vec3(0.,1.,0.)), d = hash13(i+vec3(1.,1.,0.));
  float e = hash13(i+vec3(0.,0.,1.)), f1 = hash13(i+vec3(1.,0.,1.)), g = hash13(i+vec3(0.,1.,1.)), h = hash13(i+vec3(1.,1.,1.));
  return mix(mix(mix(a,b,u.x), mix(c,d,u.x), u.y), mix(mix(e,f1,u.x), mix(g,h,u.x), u.y), u.z); }
float fbm3(vec3 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a*noise3(p); p = p*2.02 + vec3(5.3, 1.7, 9.1); a *= .5; } return v; }

vec3 starLayer(vec2 p, float scale, float thresh, float t){
  vec2 g = p*scale; vec2 id = floor(g); vec2 f = fract(g) - .5;
  float h = hash12(id);
  if (h < thresh) return vec3(0.);
  vec2 off = (vec2(hash12(id + 7.1), hash12(id + 3.7)) - .5) * .7;
  float d = length(f - off);
  float px = scale / uRes.y;
  float k = (h - thresh) / (1. - thresh);
  float core = smoothstep(px * (1.2 + 1.4*k), 0., d);
  // quang mo dan ve 0 truoc mep o luoi -> khong lo o vuong (o luoi day: px lon)
  float halo = exp(-d / min(px * 5., .1)) * .12 * k * smoothstep(.5, .25, d);
  float tw = .62 + .38*sin(t*(.5 + h*2.6) + h*40.);
  vec3 c = mix(vec3(.72, .84, 1.), vec3(1., .86, .7), hash12(id + 11.3));
  return c * (core + halo) * tw * (.35 + 1.9*k*k);
}

void main(){
  vec2 p = (gl_FragCoord.xy - .5*uRes) / uRes.y;
  float t = uTime;
  vec3 L = normalize(vec3(.86, .32, .38)); // mat troi phia tren-phai, hoi sau: duong phan ranh ngay/dem cat qua phan Trai Dat nhin thay -> den thanh pho hien ra

  // nen + tinh van + Ngan Ha
  vec3 col = vec3(.010, .012, .026) + vec3(.012, .016, .03) * (1. - length(p - vec2(.3, -.4)));
  vec2 np = p*1.25 + uMouse*.015;
  float n1 = fbm2(np*1.2 + vec2(t*.004, -t*.003));
  float n2 = fbm2(np*2.4 - vec2(t*.003, t*.002) + n1*1.6);
  float neb = smoothstep(.38, 1., n1*.62 + n2*.6);
  vec3 nebc = mix(uNebB, uNebA, smoothstep(.3, .8, n2));
  float band = exp(-pow(dot(p, normalize(vec2(.42, -1.))) - .04, 2.) * 7.);
  col += nebc * neb * (.08 + .2*band);
  col += vec3(.5, .56, .72) * band * .05 * fbm2(p*7. + 3.);

  // sao (3 lop, thi sai)
  col += starLayer(p + uMouse*.004, 90., .90, t);
  col += starLayer(p + uMouse*.008 + 3.1, 48., .93, t*1.1);
  col += starLayer(p + uMouse*.014 + 7.7, 22., .955, t*.9) * 1.2;
  col += starLayer(p + 1.7, 170., .86, t*1.3) * band * .9;

  // sao bang
  float period = 11.;
  float k = floor(t / period);
  float u = fract(t / period) * period;
  if (u < 1.3) {
    vec2 s0 = vec2((hash12(vec2(k, 1.)) - .2) * uRes.x / uRes.y * .8, .2 + hash12(vec2(k, 2.)) * .26);
    vec2 dir = normalize(vec2(-1., -.38));
    vec2 head = s0 + dir * u * .75;
    vec2 rel = p - head;
    float along = dot(rel, -dir);
    float perp = length(rel + dir * along);
    float tail = .22;
    float m = step(0., along) * step(along, tail) * pow(1. - along / tail, 2.);
    col += vec3(.85, .92, 1.) * m * smoothstep(2.2 / uRes.y, 0., perp) * smoothstep(1.3, .9, u) * smoothstep(0., .15, u) * 1.6;
  }

  // Mat Trang
  vec2 mq = (p - uMoonPos.xy) / uMoonPos.z;
  float md = length(mq);
  col += uMoon * .10 * exp(-max(md - 1., 0.) * uMoonPos.z * 22.);
  if (md < 1.02) {
    vec3 mn = vec3(mq, sqrt(max(1. - md*md, 0.)));
    float mdl = max(dot(mn, L), 0.);
    float cr = fbm3(mn*3.5 + 11.);
    float maria = smoothstep(.45, .62, fbm3(mn*1.6 + 4.));
    vec3 mc = uMoon * (.62 + .5*cr - .22*maria) * (.02 + 1.15*mdl);
    float maa = smoothstep(1., 1. - 2.5 / (uRes.y * uMoonPos.z), md);
    col = mix(col, mc, maa);
  }

  // Trai Dat
  vec2 q = (p - uEarth.xy) / uEarth.z;
  float d = length(q);
  vec2 dirq = q / max(d, 1e-4);
  float facing = .3 + .7*max(dot(dirq, normalize(L.xy)), 0.);
  float hgt = max(d - 1., 0.) * uEarth.z;
  // khong cat bang step(): trong dai khu rang cua mep, quang khi quyen phai lien mach (tranh vien toi 1px)
  col += uAtmo * (exp(-hgt * 30.) * .85 + exp(-hgt * 6.) * .12) * facing;
  if (d < 1.01) {
    float z = sqrt(max(1. - d*d, 0.));
    vec3 n = vec3(q, z);
    float ct = cos(.42), st = sin(.42);
    vec3 nr = vec3(n.x, ct*n.y - st*n.z, st*n.y + ct*n.z);
    float cz = cos(.24), sz = sin(.24);
    nr = vec3(cz*nr.x - sz*nr.y, sz*nr.x + cz*nr.y, nr.z);
    float spin = t * .032;
    float lon = atan(nr.x, nr.z) + spin;
    float lat = asin(clamp(nr.y, -1., 1.));
    vec2 uv = vec2(fract(lon / 6.2831853 + .5), clamp(.5 - lat / 3.14159265, .001, .999));
    vec3 day = texture2D(uDay, uv).rgb;
    float night = texture2D(uNight, uv).r;
    vec3 proc = mix(vec3(.02, .06, .16), vec3(.13, .19, .1), smoothstep(.5, .62, fbm3(nr*2.2)));
    day = mix(proc, day, uReady);
    night *= uReady;
    float ndl = dot(n, L);
    float dayf = smoothstep(-.14, .22, ndl);
    float ocean = smoothstep(.03, -.05, max(day.r, day.g) - day.b * .92);
    float ca = spin * 1.18;
    vec3 cp = vec3(cos(ca)*nr.x + sin(ca)*nr.z, nr.y, -sin(ca)*nr.x + cos(ca)*nr.z);
    float cl = smoothstep(.54, .8, fbm3(cp * vec3(2.4, 4.4, 2.4) + vec3(0., 0., t*.003))) * .9;
    vec3 H = normalize(L + vec3(0., 0., 1.));
    float spec = pow(max(dot(n, H), 0.), 70.) * ocean * (1. - cl);
    vec3 lit = day * (.035 + 1.12*max(ndl, 0.));
    lit = mix(lit, vec3(.95) * (.05 + 1.02*max(ndl, 0.)), cl);
    vec3 lights = vec3(1., .7, .36) * pow(night, 1.3) * 1.5 * (1. - dayf) * (1. - cl*.85);
    vec3 ec = lit + lights + vec3(1., .94, .82) * spec * .9 * dayf;
    ec += vec3(1., .45, .2) * .07 * exp(-ndl*ndl*70.) * (1. - cl*.5);
    float fres = pow(1. - z, 2.4);
    ec += uAtmo * fres * (.2 + 1.25*smoothstep(-.3, .6, ndl));
    float aa = smoothstep(1., 1. - 2.5 / (uRes.y * uEarth.z), d);
    col = mix(col, ec * .9, aa);
  }

  // vignette + lam toi nhe goc tren trai (dong ho / chu de doc)
  col *= 1. - .28*dot(p*vec2(.55, .85), p*vec2(.55, .85));
  col *= 1. - .25*smoothstep(.9, 0., length(p - vec2(-.75*uRes.x/uRes.y, .35)));
  col = 1. - exp(-col * 1.3);
  col += (hash12(gl_FragCoord.xy + t) - .5) / 255.;
  gl_FragColor = vec4(col, 1.);
}`;

// Mau tinh van / mat trang / khi quyen theo theme (Trai Dat van xanh tu nhien)
const PALETTES = {
  // Pha Le (den trang): tinh van / mat trang xam bac, chi Trai Dat + khi quyen giu mau tu nhien
  "pha-le": { nebA: [0.78, 0.78, 0.8], nebB: [0.22, 0.22, 0.24], moon: [0.96, 0.96, 0.96], atmo: [0.36, 0.62, 1.0] },
  "tro-tan": { nebA: [0.95, 0.58, 0.26], nebB: [0.5, 0.1, 0.16], moon: [0.98, 0.94, 0.86], atmo: [0.36, 0.62, 1.0] },
  "huyet-nguyet": { nebA: [0.95, 0.12, 0.16], nebB: [0.32, 0.02, 0.07], moon: [1.0, 0.36, 0.3], atmo: [0.5, 0.5, 1.0] },
  "bang-gia": { nebA: [0.32, 0.72, 1.0], nebB: [0.18, 0.22, 0.65], moon: [0.9, 0.96, 1.0], atmo: [0.34, 0.7, 1.0] },
};

function layout(w, h) {
  const a = w / h;
  // Mat Trang nam giua luoi icon (tren phai) va mep Trai Dat - khong de len icon / dong ho
  if (a >= 1) return { earth: [0.3 * a, -1.04, 0.84], moon: [0.36 * a, 0.06, 0.04] };
  return { earth: [0.12, -0.86, 0.6], moon: [0.3 * a, 0.08, 0.035] };
}

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
  return s;
}

function texture(gl, unit) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Renderer phan mem (khong GPU): SwiftShader, llvmpipe, Microsoft Basic Render... -> bo hinh nen WebGL. */
function softwareRenderer(gl) {
  try {
    // Firefox: RENDERER da la ten that (va canh bao khi goi extension debug) -> chi dung extension khi Chromium tra ten chung
    let name = String(gl.getParameter(gl.RENDERER) || "");
    if (/^webkit webgl$/i.test(name)) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      if (ext) name = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "");
    }
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}

export default function SpaceBackground({ theme = "pha-le", onFail }) {
  const ref = useRef(null);
  const themeRef = useRef(theme);
  const redrawRef = useRef(null);

  // Doi theme: bang mau moi ap dung ngay (ve lai 1 khung - ke ca khi dang o che do tinh)
  useEffect(() => {
    themeRef.current = theme;
    redrawRef.current?.();
  }, [theme]);

  useEffect(() => {
    const canvas = ref.current;
    // failIfMajorPerformanceCaveat: may khong co GPU that (WebGL chay phan mem SwiftShader / llvmpipe - may yeu, GPU bi
    // blocklist, trinh duyet headless) -> KHONG tao context: shader nhieu fbm ve full man hinh tren CPU chiem luong chinh
    // hang giay (TBT ~6s tren Lighthouse mobile) va Chrome con canh bao "software WebGL fallback deprecated". Giu nen CSS.
    const gl = canvas?.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power", preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: true });
    if (!canvas || !gl || softwareRenderer(gl)) { onFail?.(); return undefined; }

    let prog;
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "link");
    } catch (err) {
      console.warn("[space] WebGL:", err?.message || err);
      onFail?.();
      return undefined;
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const U = Object.fromEntries(["uRes", "uTime", "uMouse", "uReady", "uNebA", "uNebB", "uMoon", "uAtmo", "uEarth", "uMoonPos", "uDay", "uNight"]
      .map((n) => [n, gl.getUniformLocation(prog, n)]));
    const dayTex = texture(gl, 0);
    const nightTex = texture(gl, 1);
    gl.uniform1i(U.uDay, 0);
    gl.uniform1i(U.uNight, 1);

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const coarse = Boolean(window.matchMedia?.("(pointer: coarse)").matches);
    const weak = (navigator.hardwareConcurrency || 8) < 4 || (navigator.deviceMemory || 8) < 3 || navigator.connection?.saveData;
    // Dang xem may ao (stream) -> dung o 1 khung tinh, nhuong GPU cho trinh xem VNC
    const still = () => Boolean(reduce?.matches || weak || streaming());
    let raf = 0, last = 0, alive = true, readyAt = 0;
    const t0 = performance.now() - 40_000; // bat dau giua chu ky (Trai Dat da xoay mot doan)
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };

    const resize = () => {
      // Man hinh cam ung (dien thoai / tablet: GPU yeu, DPR 2-3) -> ve o 1x; nen mo, sao nho nen gan nhu khong khac biet
      const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1 : 1.25);
      const w = Math.max(1, Math.round(window.innerWidth * dpr));
      const h = Math.max(1, Math.round(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      const lay = layout(w, h);
      gl.uniform2f(U.uRes, w, h);
      gl.uniform3f(U.uEarth, ...lay.earth);
      gl.uniform3f(U.uMoonPos, ...lay.moon);
    };

    const draw = (now) => {
      const pal = PALETTES[themeRef.current] || PALETTES["pha-le"];
      gl.uniform3f(U.uNebA, ...pal.nebA);
      gl.uniform3f(U.uNebB, ...pal.nebB);
      gl.uniform3f(U.uMoon, ...pal.moon);
      gl.uniform3f(U.uAtmo, ...pal.atmo);
      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;
      gl.uniform2f(U.uMouse, mouse.x, mouse.y);
      gl.uniform1f(U.uTime, still() ? 40 : (now - t0) / 1000);
      gl.uniform1f(U.uReady, readyAt ? Math.min(1, (now - readyAt) / 1200) : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const loop = (now) => {
      raf = 0;
      if (!alive || document.hidden) return;
      const fading = readyAt && now - readyAt < 1300;
      if (now - last >= 33) { last = now; draw(now); } // ~30 khung/giay: du muot cho chuyen dong cham, nhe GPU / pin
      if (!still() || fading) raf = requestAnimationFrame(loop);
    };
    const kick = () => { if (!raf && alive) raf = requestAnimationFrame(loop); };

    resize();
    draw(performance.now());
    canvas.dataset.on = "";
    redrawRef.current = () => { draw(performance.now()); kick(); };
    kick();

    Promise.all([loadImage("/space/earth-day.webp"), loadImage("/space/earth-night.webp")])
      .then(([day, night]) => {
        if (!alive) return;
        for (const [tex, img, unit] of [[dayTex, day, 0], [nightTex, night, 1]]) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        }
        readyAt = performance.now();
        kick();
      })
      .catch(() => { /* khong co texture: Trai Dat ve bang nhieu thu tuc (van dep) */ });

    const onResize = () => { resize(); draw(performance.now()); kick(); };
    const onVisible = () => { if (!document.hidden) kick(); };
    const onPointer = (e) => {
      if (e.pointerType !== "mouse") return;
      mouse.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.ty = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    const onLost = (e) => { e.preventDefault(); alive = false; cancelAnimationFrame(raf); onFail?.(); };
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", onVisible);
    reduce?.addEventListener?.("change", onResize);
    canvas.addEventListener("webglcontextlost", onLost);
    const offStream = onStreamChange(onResize);

    return () => {
      offStream();
      alive = false;
      redrawRef.current = null;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisible);
      reduce?.removeEventListener?.("change", onResize);
      canvas.removeEventListener("webglcontextlost", onLost);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [onFail]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-testid="space-wallpaper"
      className="pointer-events-none fixed inset-0 -z-10 size-full opacity-0 transition-opacity duration-1000 data-[on]:opacity-100"
    />
  );
}
