(() => {
  const canvas = document.querySelector(".menu-starfield");
  const context = canvas?.getContext("2d");
  if (!context) return;

  function draw() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);

    // Keep the sky stable across redraws and reloads.
    let seed = 59027;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const counts = Math.min(1100, Math.round(width * height / 3700));
    const clouds = [[.21, .22], [.47, .83], [.80, .34]];
    const colors = ["#d8e3ff", "#a4ace3", "#ffe6c4"];

    for (let i = 0; i < counts; i++) {
      let x = random();
      let y = random();
      if (random() < .22) {
        const [centerX, centerY] = clouds[Math.floor(random() * clouds.length)];
        const spread = .20 * Math.sqrt(random());
        const angle = 2 * Math.PI * random();
        x = centerX + Math.cos(angle) * spread;
        y = centerY + Math.sin(angle) * spread * .70;
      }
      const luminosity = random() ** 2.6;
      context.globalAlpha = .19 + .66 * luminosity;
      context.fillStyle = colors[Math.floor(random() * colors.length)];
      context.beginPath();
      context.arc(x * width, y * height, .53 + 1.06 * luminosity, 0, 2 * Math.PI);
      context.fill();
    }
  }

  new ResizeObserver(draw).observe(canvas);
})();
