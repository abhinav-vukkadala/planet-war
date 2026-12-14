const hangar = document.querySelector("[data-hangar]");
if (hangar) initHangar(hangar);

function initHangar(root) {
  let canvas = root.querySelector("canvas");
  const fallback = root.querySelector(".hangar-fallback");
  const options = [...root.querySelectorAll("[data-hull]")];
  const gl = canvas.getContext("webgl", {alpha: true, antialias: true});
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let yaw = -.72, pitch = .60, chosen, activeModel, previous, drag, tick;
  const cache = new Map();

  const gpu = gl && shipRenderer(gl);
  if (gl && !gpu) {
    // A canvas that acquired a WebGL context cannot switch to 2D.
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    canvas = replacement;
  }
  const renderer = gpu || canvasShipRenderer(canvas.getContext("2d"));
  function render() {
    tick = null;
    if (!renderer || !activeModel || document.hidden) return;
    const width = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 1.5));
    const height = Math.round(canvas.clientHeight * Math.min(devicePixelRatio, 1.5));
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    renderer.draw(activeModel, yaw, pitch, width, height);
    if (gpu && !motion.matches && drag === undefined) {
      yaw += .003;
      tick = requestAnimationFrame(render);
    }
  }

  function redraw() {
    if (tick === null || tick === undefined) tick = requestAnimationFrame(render);
  }

  async function select(button) {
    chosen = button;
    const hull = button.dataset.hull;
    for (const option of options) option.setAttribute("aria-pressed", String(option === button));
    root.querySelector(".hangar-name").textContent = button.querySelector("strong").textContent;
    root.querySelector(".hangar-stats").textContent = button.dataset.stats;
    fallback.src = "/static/ships/" + hull + ".webp";
    activeModel = null;
    fallback.hidden = false;
    canvas.hidden = true;
    root.classList.remove("has-model");
    if (!renderer) return;
    if (!cache.has(hull)) {
      cache.set(hull, fetch("/static/ships/" + hull + ".json")
        .then(response => {
          if (!response.ok) throw new Error("Model unavailable");
          return response.json();
        })
        .then(renderer.prepare));
    }
    try {
      const model = await cache.get(hull);
      if (chosen !== button) return;
      activeModel = model;
      fallback.hidden = true;
      canvas.hidden = false;
      root.classList.add("has-model");
      yaw = -.72;
      pitch = .60;
      redraw();
    } catch {
      if (chosen !== button) return;
      cache.delete(hull);
      activeModel = null;
      fallback.hidden = false;
      canvas.hidden = true;
      root.classList.remove("has-model");
    }
  }

  options.forEach(button => button.addEventListener("click", () => select(button)));
  if (renderer) {
    canvas.addEventListener("pointerdown", event => {
      drag = event.pointerId;
      previous = [event.clientX, event.clientY];
      canvas.setPointerCapture(drag);
    });
    canvas.addEventListener("pointermove", event => {
      if (event.pointerId !== drag) return;
      yaw += (event.clientX - previous[0]) * .013;
      pitch = Math.max(-1.3, Math.min(1.3, pitch + (event.clientY - previous[1]) * .01));
      previous = [event.clientX, event.clientY];
      redraw();
    });
    canvas.addEventListener("lostpointercapture", () => {
      drag = undefined;
      redraw();
    });
    for (const button of root.querySelectorAll("[data-turn]")) {
      button.addEventListener("click", () => {
        yaw += Number(button.dataset.turn) * Math.PI / 6;
        redraw();
      });
    }
    new ResizeObserver(redraw).observe(canvas);
    motion.addEventListener("change", redraw);
    document.addEventListener("visibilitychange", redraw);
  }
  select(options[0]);
}

function shipRenderer(gl) {
  const vertex = `
    attribute vec3 position, normal, color;
    uniform vec4 angle;
    uniform vec2 scale;
    varying vec3 paint;
    vec3 orient(vec3 p) {
      p.xz = mat2(angle.x, -angle.y, angle.y, angle.x) * p.xz;
      p.yz = mat2(angle.z, angle.w, -angle.w, angle.z) * p.yz;
      return p;
    }
    void main() {
      vec3 p = orient(position);
      vec3 n = orient(normal);
      float light = 0.48 + 0.67 * max(0.0, dot(n, normalize(vec3(-0.38, 0.66, 0.65))));
      paint = min(vec3(1.0), color * light);
      gl_Position = vec4(p.xy * scale, -p.z * 0.7, 1.0);
    }
  `;
  const fragment = "precision mediump float; varying vec3 paint; void main() { gl_FragColor = vec4(paint, 1.0); }";
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const angle = gl.getUniformLocation(program, "angle");
  const scale = gl.getUniformLocation(program, "scale");
  const attrs = ["position", "normal", "color"].map(name => gl.getAttribLocation(program, name));
  for (const attr of attrs) gl.enableVertexAttribArray(attr);

  function prepare(groups) {
    const vertices = shipVertices(groups);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    return {buffer, count: vertices.length / 9};
  }

  function draw(model, yaw, pitch, width, height) {
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindBuffer(gl.ARRAY_BUFFER, model.buffer);
    attrs.forEach((attr, i) => gl.vertexAttribPointer(attr, 3, gl.FLOAT, false, 36, i * 12));
    gl.uniform4f(angle, Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch));
    const size = Math.min(width, height) * 1.55;
    gl.uniform2f(scale, size / width, size / height);
    gl.drawArrays(gl.TRIANGLES, 0, model.count);
  }
  return {prepare, draw};
}

function shipVertices(groups) {
  const vertices = [];
  for (const group of groups) {
    const bytes = Uint8Array.from(atob(group.positions), value => value.charCodeAt(0));
    const data = new DataView(bytes.buffer);
    const rgb = [1, 3, 5].map(start => parseInt(group.color.slice(start, start + 2), 16) / 255 * (group.glow ? 1.7 : 1));
    for (let offset = 0; offset < data.byteLength; offset += 18) {
      const p = Array.from({length: 9}, (_, index) => data.getInt16(offset + index * 2, true) / 16000);
      const u = p.slice(3, 6).map((value, index) => value - p[index]);
      const v = p.slice(6, 9).map((value, index) => value - p[index]);
      const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const length = Math.hypot(...normal) || 1;
      const unit = normal.map(value => value / length);
      for (let i = 0; i < 9; i += 3) vertices.push(...p.slice(i, i + 3), ...unit, ...rgb);
    }
  }
  return new Float32Array(vertices);
}

// Canvas 2D keeps the same mesh and controls on systems with WebGL disabled.
function canvasShipRenderer(ctx) {
  if (!ctx) return null;
  function draw(vertices, yaw, pitch, width, height) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const scale = Math.min(width, height) * .775;
    const triangles = [];
    const points = new Float32Array(vertices.length / 3);
    for (let i = 0, j = 0; i < vertices.length; i += 9, j += 3) {
      const depth = -sy * vertices[i] + cy * vertices[i + 2];
      points[j] = width / 2 + (cy * vertices[i] + sy * vertices[i + 2]) * scale;
      points[j + 1] = height / 2 - (cp * vertices[i + 1] - sp * depth) * scale;
      points[j + 2] = sp * vertices[i + 1] + cp * depth;
    }
    for (let i = 0; i < points.length; i += 9) {
      const winding = (points[i + 3] - points[i]) * (points[i + 7] - points[i + 1]) -
        (points[i + 4] - points[i + 1]) * (points[i + 6] - points[i]);
      if (winding < 0) triangles.push(i);
    }
    triangles.sort((a, b) => points[a + 2] + points[a + 5] + points[a + 8] -
      points[b + 2] - points[b + 5] - points[b + 8]);
    ctx.clearRect(0, 0, width, height);
    for (const i of triangles) {
      const vertex = i * 3;
      const depth = -sy * vertices[vertex + 3] + cy * vertices[vertex + 5];
      const nx = cy * vertices[vertex + 3] + sy * vertices[vertex + 5];
      const ny = cp * vertices[vertex + 4] - sp * depth;
      const nz = sp * vertices[vertex + 4] + cp * depth;
      const light = .48 + .67 * Math.max(0, -.38 * nx + .66 * ny + .65 * nz);
      const rgb = [6, 7, 8].map(offset => Math.min(255, Math.round(vertices[vertex + offset] * light * 255)));
      ctx.fillStyle = "rgb(" + rgb.join(",") + ")";
      ctx.beginPath();
      ctx.moveTo(points[i], points[i + 1]);
      ctx.lineTo(points[i + 3], points[i + 4]);
      ctx.lineTo(points[i + 6], points[i + 7]);
      ctx.closePath();
      ctx.fill();
    }
  }
  return {prepare: shipVertices, draw};
}
