// Langit, permukaan, dan cahaya di dalam air, dihitung di kartu grafis. Mengembalikan null kalau WebGL tidak ada.
const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const FRAG = `
precision highp float;
uniform vec2 res; uniform float t, top, px;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.1+7.)*.3+noise(p*4.3+19.)*.15;}
vec3 sea(float d){
  vec3 c=mix(vec3(.157,.545,.596),vec3(.075,.365,.467),smoothstep(0.,.24,d));
  c=mix(c,vec3(.040,.235,.361),smoothstep(.18,.52,d));
  c=mix(c,vec3(.026,.143,.272),smoothstep(.45,.82,d));
  return mix(c,vec3(.020,.086,.180),smoothstep(.75,1.,d));}
void main(){
  vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/px;
  vec2 size=res/px;
  float line=top+sin(p.x*.018+t*.9)*3.5+sin(p.x*.043-t*.6)*2.;
  // langit: mint di atas, hangat di cakrawala
  vec3 sky=mix(vec3(.847,.922,.902),vec3(.965,.910,.800),smoothstep(.15,1.,p.y/top));
  float d=clamp((p.y-line)/(size.y-top),0.,1.);
  vec3 c=sea(d);
  // berkas cahaya menyebar dari satu matahari
  vec2 s=vec2(size.x*.28,-420.);
  float a=(p.x-s.x)/(p.y-s.y);
  float ray=smoothstep(.32,.95,noise(vec2(a*11.+t*.04,t*.07)))*(.55+.45*noise(vec2(a*37.-t*.06,4.)));
  c+=vec3(.42,.60,.52)*ray*.42*exp(-d*3.4);
  // jaring cahaya tepat di bawah permukaan
  vec2 q=vec2(p.x*.021,(p.y-line)*.05);
  float w=noise(q+vec2(t*.16,-t*.10))-noise(q*1.3+vec2(-t*.13,t*.12)+5.);
  c+=vec3(.55,.75,.66)*pow(1.-min(1.,abs(w)*2.6),5.)*.34*exp(-d*11.);
  // air tidak rata: gumpalan gelap terang yang bergeser pelan
  c*=.90+.22*fbm(vec2(p.x*.0035+t*.012,p.y*.006-t*.008));
  c+=vec3(.75,.90,.84)*.55*exp(-abs(p.y-line-1.)*.9);
  c=mix(sky,c,smoothstep(-.8,.8,p.y-line));
  c+=(hash(gl_FragCoord.xy+fract(t))-.5)/255.;
  gl_FragColor=vec4(c,1.);
}`;

export function createWater(canvas) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) return null;
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  let u = null;
  function build() {
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    u = Object.fromEntries(["res", "t", "top", "px"].map((k) => [k, gl.getUniformLocation(prog, k)]));
    return true;
  }
  if (!build()) return null;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    u = null;
  });
  canvas.addEventListener("webglcontextrestored", build);
  return {
    size(W, H) {
      canvas.width = Math.round(W);
      canvas.height = Math.round(H);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(t, top, W) {
      if (!u) return;
      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform1f(u.t, t % 3600);
      gl.uniform1f(u.top, top);
      gl.uniform1f(u.px, canvas.width / W);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
