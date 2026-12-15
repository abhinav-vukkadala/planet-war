(() => {
  const world = document.querySelector(".menu-world");
  if (!world) return;
  const texture = new Image();
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  texture.onload = mount;
  texture.src = "/static/art/deep-fold-lava.webp";

  function mount() {
    const source = document.createElement("canvas");
    const width = (source.width = texture.naturalWidth);
    const height = (source.height = texture.naturalHeight);
    const textureContext = source.getContext("2d", {
      willReadFrequently: true,
    });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context || !textureContext) return;
    textureContext.drawImage(texture, 0, 0);
    const texels = textureContext.getImageData(0, 0, width, height).data;
    const disc = document.createElement("div");
    disc.className = "planet-disc";
    disc.append(canvas);
    world.append(disc);
    let projection, pixels, frame, size;
    let offset = 0,
      previous;
    const period = 35000;

    // Longitude is the only quantity that changes during rotation.
    function rebuild() {
      const nextSize = Math.max(
        96,
        Math.min(384, Math.round(disc.clientWidth * 0.9)),
      );
      if (nextSize === size) return;
      size = canvas.width = canvas.height = nextSize;
      pixels = context.createImageData(size, size);
      const data = pixels.data;
      const points = [];
      const tilt = 0.16;
      const cosine = Math.cos(tilt),
        sine = Math.sin(tilt);
      const radius = size * 0.488;
      for (let y = 0, index = 0; y < size; y++) {
        const ny = (size / 2 - y - 0.5) / radius;
        for (let x = 0; x < size; x++, index += 4) {
          const nx = (x + 0.5 - size / 2) / radius;
          const r2 = nx * nx + ny * ny;
          if (r2 >= 1) continue;
          const nz = Math.sqrt(1 - r2);
          const v = ny * cosine - nz * sine;
          const depth = nz * cosine + ny * sine;
          const u = (0.53 + Math.atan2(nx, depth) / (2 * Math.PI)) * width;
          const latitude = Math.max(
            0,
            Math.min(height - 1, (0.5 - Math.asin(v) / Math.PI) * (height - 1)),
          );
          const row = Math.floor(latitude);
          const brightness =
            0.12 +
            0.93 *
              Math.pow(Math.max(0, -0.54 * nx + 0.52 * ny + 0.66 * nz), 0.82);
          const rim =
            Math.pow(r2, 7) * Math.max(0, -0.54 * nx + 0.52 * ny + 0.24) * 18;
          const upper = row * width * 4;
          const lower = Math.min(row + 1, height - 1) * width * 4;
          data[index + 3] = Math.round(
            255 * Math.min(1, (1 - Math.sqrt(r2)) * radius),
          );
          points.push(index, u, upper, lower, latitude - row, brightness, rim);
        }
      }
      projection = new Float32Array(points);
    }

    function draw(now) {
      if (previous !== undefined && !motion.matches)
        offset = (offset + ((now - previous) * width) / period) % width;
      previous = now;
      const data = pixels.data;
      for (let i = 0; i < projection.length; i += 7) {
        const index = projection[i],
          u = (projection[i + 1] + offset + width) % width;
        const x = Math.floor(u),
          right = x + 1 === width ? 0 : x + 1,
          fx = u - x;
        const row = projection[i + 2],
          lower = projection[i + 3],
          fy = projection[i + 4];
        const light = projection[i + 5],
          rim = projection[i + 6];
        for (let channel = 0; channel < 3; channel++) {
          const left = x * 4 + channel,
            next = right * 4 + channel;
          const top = texels[row + left] * (1 - fx) + texels[row + next] * fx;
          const bottom =
            texels[lower + left] * (1 - fx) + texels[lower + next] * fx;
          data[index + channel] =
            (top * (1 - fy) + bottom * fy) * light + rim * (1 - channel * 0.24);
        }
      }
      context.putImageData(pixels, 0, 0);
      if (!motion.matches) frame = requestAnimationFrame(draw);
    }

    function restart() {
      cancelAnimationFrame(frame);
      previous = undefined;
      if (document.hidden) return;
      rebuild();
      draw(performance.now());
    }
    new ResizeObserver(restart).observe(disc);
    motion.addEventListener("change", restart);
    document.addEventListener("visibilitychange", restart);
    rebuild();
    draw(performance.now());
    world.classList.add("globe-ready");
  }
})();
