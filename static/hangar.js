(() => {
  const archive = document.querySelector("#archive");
  const root = document.querySelector("#fleetCards");
  if (!archive || !root) return;

  const groups = [
    {
      family: "original",
      name: "Original fleet",
      description:
        "Three familiar weapons: quick bolts, homing missiles, and a charged beam.",
      ships: [
        {
          ci: 2,
          attack: "burst",
          name: "Three-bolt burst",
          description:
            "Three quick bolts travel down one line as a single attack.",
        },
        {
          ci: 1,
          attack: "missiles",
          name: "Homing missiles",
          description: "Two missiles curve in from both sides, trailing smoke.",
        },
        {
          ci: 0,
          attack: "beam",
          name: "Charged beam",
          description:
            "The muzzle charges, then releases a thick, sustained beam.",
        },
      ],
    },
    {
      family: "delta",
      name: "Delta family: precision",
      description:
        "Focused fire combines repeated hits, split targeting, and piercing shots.",
      ships: [
        {
          ci: 2,
          attack: "darts",
          name: "Twin darts",
          description:
            "Two volleys from both wingtips cross on the target. Smaller shots, more of them.",
        },
        {
          ci: 1,
          attack: "swarm",
          name: "Seeker swarm",
          description:
            "Four micro-missiles kick out sideways, wobble, then split between two targets. Glowing trails, no smoke.",
        },
        {
          ci: 0,
          attack: "rails",
          name: "Twin rail lances",
          description:
            "Two charged rails converge on a target and pierce the ship behind it. The streaks break into segments as they fade.",
        },
      ],
    },
    {
      family: "halo",
      name: "Halo family: area and chain",
      description:
        "Energy attacks spread across groups, growing from a small shard to a complete halo.",
      ships: [
        {
          ci: 2,
          attack: "pulse",
          name: "Pulse ring",
          description:
            "The arcs light up and release a spinning ring that grows in flight, then bursts across nearby ships.",
        },
        {
          ci: 1,
          attack: "chain",
          name: "Chain arc",
          description:
            "The gap links flicker, then lightning jumps from the core through three enemies.",
        },
        {
          ci: 0,
          attack: "halo",
          name: "Halo cannon",
          description:
            "Lights race around the hull before it launches a spinning halo. The impact expands into a shockwave, then collapses inward.",
        },
      ],
    },
  ];
  const cards = [];
  const add = (parent, tag, text, className) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    parent.append(element);
    return element;
  };

  for (const group of groups) {
    const section = add(root, "section", null, "fleet-family");
    add(section, "h3", group.name);
    add(section, "p", group.description, "family-description");
    const grid = add(section, "div", null, "fleet-card-grid");
    for (const preview of group.ships) {
      const ship = getShip(preview.ci, group.family);
      const card = add(grid, "article", null, "fleet-attack-card");
      const canvas = add(card, "canvas");
      canvas.width = 320;
      canvas.height = 144;
      canvas.setAttribute("role", "img");
      canvas.setAttribute(
        "aria-label",
        ship.name + " demonstrating " + preview.name,
      );
      const copy = add(card, "div", null, "fleet-card-copy");
      const heading = add(copy, "h4", ship.name + " · ");
      add(heading, "span", preview.name);
      add(copy, "p", preview.description);
      add(
        copy,
        "p",
        ship.hp + " HP · " + ship.cost + " energy",
        "fleet-card-stats",
      );
      let rule =
        group.family === "original"
          ? ship.dmg + " damage to one enemy; excess damage carries to another."
          : ship.attackText;
      if (group.family === "halo")
        rule +=
          " Starts at 80% damage, rising by 20 percentage points per battle round to 200%.";
      const ruleText = add(copy, "p", null, "fleet-card-rule");
      add(ruleText, "strong", "Attack: ");
      ruleText.append(document.createTextNode(rule));
      cards.push({
        ...preview,
        family: group.family,
        canvas,
        context: canvas.getContext("2d"),
        visible: true,
      });
    }
  }

  const targetsFor = (attack) => {
    if (attack === "swarm")
      return [
        [253, 43],
        [264, 103],
      ];
    if (attack === "rails")
      return [
        [215, 72],
        [282, 72],
      ];
    if (attack === "pulse")
      return [
        [243, 72],
        [271, 38],
        [276, 108],
      ];
    if (attack === "chain")
      return [
        [222, 38],
        [282, 66],
        [244, 108],
      ];
    if (attack === "halo")
      return [
        [232, 37],
        [283, 60],
        [230, 104],
        [285, 112],
      ];
    return [[255, 72]];
  };
  const mix = (a, b, t) => a + (b - a) * t;
  const point = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
  const curve = (a, b, bend, t) => [
    mix(a[0], b[0], t),
    mix(a[1], b[1], t) + Math.sin(t * Math.PI) * bend,
  ];
  const cyan = "#48f5e6",
    white = "#e0ffff";

  function line(ctx, a, b, color, width = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(Math.round(a[0]), Math.round(a[1]));
    ctx.lineTo(Math.round(b[0]), Math.round(b[1]));
    ctx.stroke();
  }

  function ring(ctx, x, y, radius, color, rotation = 0) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const angle = rotation + (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, radius), angle, angle + 0.48);
      ctx.stroke();
    }
  }

  function impact(ctx, target, age, color = cyan, size = 18) {
    if (age < 0 || age > 0.32) return;
    ctx.save();
    ctx.globalAlpha = 1 - age / 0.32;
    ring(ctx, target[0], target[1], 3 + age * size * 3, color, age * 8);
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const distance = 5 + age * 75;
      ctx.fillStyle = i % 2 ? white : color;
      ctx.fillRect(
        Math.round(target[0] + Math.cos(angle) * distance),
        Math.round(target[1] + Math.sin(angle) * distance),
        2,
        2,
      );
    }
    ctx.restore();
  }

  function projectile(
    ctx,
    start,
    target,
    time,
    launch,
    duration,
    bend,
    color,
    smoke = false,
    wobble = false,
  ) {
    const progress = (time - launch) / duration;
    if (progress >= 0 && progress <= 1) {
      const position = (amount) => {
        const p = curve(start, target, bend, amount);
        if (wobble)
          p[1] += Math.sin(amount * 28) * 5 * Math.sin(amount * Math.PI);
        return p;
      };
      for (let i = 5; i > 0; i--) {
        const back = Math.max(0, progress - i * 0.035);
        ctx.save();
        ctx.globalAlpha = (6 - i) / 8;
        const p = position(back);
        if (smoke) {
          ctx.fillStyle = "#8f91a8";
          ctx.fillRect(Math.round(p[0]), Math.round(p[1]), 3, 3);
        } else
          line(ctx, p, position(Math.min(progress, back + 0.035)), color, 2);
        ctx.restore();
      }
      const p = position(progress);
      line(ctx, position(Math.max(0, progress - 0.045)), p, white, 2);
    }
    impact(ctx, target, time - launch - duration, color);
  }

  function charge(ctx, position, time, start, duration, radius = 12) {
    const progress = (time - start) / duration;
    if (progress < 0 || progress > 1) return;
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4 + time * 4;
      const distance = 2 + (1 - progress) * radius;
      ctx.fillStyle = i % 2 ? white : cyan;
      ctx.fillRect(
        Math.round(position[0] + Math.cos(angle) * distance),
        Math.round(position[1] + Math.sin(angle) * distance),
        2,
        2,
      );
    }
    ring(ctx, position[0], position[1], 2 + progress * 4, white, time * 5);
  }

  function lightning(ctx, start, end, time) {
    let last = start;
    for (let i = 1; i <= 12; i++) {
      const p = point(start, end, i / 12);
      if (i < 12) p[1] += Math.sin(i * 13 + Math.floor(time * 22)) * 5;
      line(ctx, last, p, "#347cbe", 4);
      line(ctx, last, p, white, 1);
      last = p;
    }
  }

  function draw(card, time) {
    const ctx = card.context;
    if (!ctx) return;
    const t = time % 3.8,
      origin = [71, 72],
      muzzle = [88, 72];
    const targets = targetsFor(card.attack);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#080710";
    ctx.fillRect(0, 0, 320, 144);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = i % 4 ? "#36324e" : "#777298";
      ctx.fillRect((i * 73 + 19) % 320, (i * i * 17 + 11) % 144, 1, 1);
    }
    const sprite = (position, ci, family, side, scale) => {
      const image = shipSprite(side, ci, family, Math.floor(time * (family === "original" ? 5 : 2)) % 2);
      ctx.save();
      ctx.translate(Math.round(position[0]), Math.round(position[1]));
      ctx.scale(side === "e" ? -scale : scale, scale);
      ctx.drawImage(image, -image.width / 2, -image.height / 2);
      ctx.restore();
    };
    const attack = fleetAttack(card.family,card.ci,"p");
    if (attack) {
      const scale = 1.6;
      const position = point => point.map(n=>n*scale);
      sprite(position(attack.shooter_anchor),card.ci,card.family,"p",scale);
      attack.targets.forEach(target=>sprite(position(target),0,"original","e",1));
      const frame = Math.floor((t-0.5)*1000/fleetArt.frame_ms_attacks);
      if (frame >= 0 && frame < attack.frames) {
        ctx.save();
        ctx.scale(scale,scale);
        drawFleetAttack(ctx,card.family,attack,frame);
        ctx.restore();
      }
      return;
    }
    sprite(origin, card.ci, card.family, "p", 1.65);
    targets.forEach((target) => sprite(target, 0, "original", "e", 1.45));

    if (card.attack === "burst") {
      for (let i = 0; i < 3; i++)
        projectile(ctx, muzzle, targets[0], t, 0.7 + i * 0.16, 0.45, 0, cyan);
    } else if (card.attack === "missiles") {
      for (const side of [-1, 1])
        projectile(
          ctx,
          [84, 72 + side * 5],
          targets[0],
          t,
          0.65,
          0.95,
          side * 35,
          "#ffb46d",
          true,
        );
    } else if (card.attack === "beam") {
      charge(ctx, muzzle, t, 0.4, 0.55);
      if (t >= 0.95 && t < 1.65) {
        const alpha = Math.min(1, (1.65 - t) * 4);
        ctx.save();
        ctx.globalAlpha = alpha;
        line(ctx, muzzle, targets[0], "#1e706d", 9);
        line(ctx, muzzle, targets[0], cyan, 5);
        line(ctx, muzzle, targets[0], white, 2);
        ctx.restore();
        impact(ctx, targets[0], (t - 0.95) % 0.25);
      }
    } else if (card.attack === "darts") {
      for (let volley = 0; volley < 2; volley++)
        for (const side of [-1, 1]) {
          projectile(
            ctx,
            [82, 72 + side * 7],
            targets[0],
            t,
            0.6 + volley * 0.3,
            0.55,
            -side * 14,
            cyan,
          );
        }
    } else if (card.attack === "swarm") {
      for (let i = 0; i < 4; i++) {
        const side = i % 2 ? 1 : -1;
        projectile(
          ctx,
          [81, 72 + side * 7],
          targets[i % 2],
          t,
          0.6 + i * 0.16,
          1,
          side * 23,
          "#76baff",
          false,
          true,
        );
      }
    } else if (card.attack === "rails") {
      for (const side of [-1, 1])
        charge(ctx, [86, 72 + side * 7], t, 0.4, 0.7, 10);
      if (t >= 1.1 && t < 1.75) {
        ctx.save();
        ctx.globalAlpha = 1 - (t - 1.1) / 0.65;
        for (const side of [-1, 1]) {
          const start = [86, 72 + side * 7],
            end = [310, 72];
          for (let i = 0; i < 16; i++)
            line(
              ctx,
              point(start, end, i / 16),
              point(start, end, (i + 0.7) / 16),
              cyan,
              3,
            );
          if (t < 1.3) line(ctx, start, end, white, 1);
        }
        ctx.restore();
        targets.forEach((target) => impact(ctx, target, t - 1.1));
      }
    } else if (card.attack === "pulse") {
      charge(ctx, origin, t, 0.4, 0.6);
      const p = (t - 1) / 0.9;
      if (p >= 0 && p <= 1) {
        const position = point(muzzle, targets[0], p);
        ring(ctx, position[0], position[1], 4 + p * 12, cyan, t * 6);
        ring(ctx, position[0], position[1], 2 + p * 7, white, -t * 4);
      }
      targets.forEach((target, i) =>
        impact(ctx, target, t - 1.9 - i * 0.07, cyan, 25),
      );
    } else if (card.attack === "chain") {
      charge(ctx, origin, t, 0.4, 0.7, 18);
      const chain = [origin, ...targets];
      for (let i = 0; i < targets.length; i++) {
        const age = t - 1.1 - i * 0.12;
        if (age >= 0 && age < 0.55) lightning(ctx, chain[i], chain[i + 1], t);
        impact(ctx, targets[i], age, "#80c9ff");
      }
    } else if (card.attack === "halo") {
      if (t > 0.35 && t < 1.15) {
        ring(ctx, origin[0], origin[1], 24, cyan, t * 8);
        charge(ctx, origin, t, 0.35, 0.8, 24);
      }
      const center = [259, 75],
        p = (t - 1.15) / 0.85;
      if (p >= 0 && p <= 1) {
        const position = point(muzzle, center, p);
        ring(ctx, position[0], position[1], 5 + p * 9, cyan, t * 8);
        ring(ctx, position[0], position[1], 3 + p * 5, white, -t * 5);
      }
      const age = t - 2;
      if (age >= 0 && age < 0.65) {
        const radius = age < 0.4 ? age * 140 : (1 - (age - 0.4) / 0.25) * 56;
        ctx.save();
        ctx.globalAlpha = 1 - age / 0.65;
        ring(ctx, center[0], center[1], radius, cyan, t * 3);
        ring(ctx, center[0], center[1], radius * 0.7, white, -t * 5);
        ctx.restore();
      }
      targets.forEach((target) => impact(ctx, target, t - 2.22, cyan, 22));
    }
  }

  const pauseButton = document.querySelector("#pauseFleet");
  const slowButton = document.querySelector("#slowFleet");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = motion.matches,
    slow = false,
    elapsed = 0.45,
    last = null,
    animation = null;
  const running = () => archive.open && !document.hidden && !paused;
  const paintCards = () =>
    cards.forEach((card, index) => draw(card, elapsed + index * 0.08));

  function animate(now) {
    animation = null;
    if (!running()) return;
    if (last !== null)
      elapsed += Math.min(0.1, (now - last) / 1000) * (slow ? 0.3 : 1);
    last = now;
    cards.forEach((card, index) => {
      if (card.visible) draw(card, elapsed + index * 0.08);
    });
    animation = requestAnimationFrame(animate);
  }

  function playback() {
    if (animation !== null) cancelAnimationFrame(animation);
    animation = null;
    last = null;
    pauseButton.textContent = paused ? "Resume animations" : "Pause animations";
    pauseButton.setAttribute("aria-pressed", String(paused));
    slowButton.setAttribute("aria-pressed", String(slow));
    paintCards();
    if (running()) animation = requestAnimationFrame(animate);
  }

  pauseButton.addEventListener("click", () => {
    paused = !paused;
    playback();
  });
  slowButton.addEventListener("click", () => {
    slow = !slow;
    playback();
  });
  document.addEventListener("visibilitychange", playback);
  motion.addEventListener("change", () => {
    paused = motion.matches;
    playback();
  });
  new MutationObserver(playback).observe(archive, {
    attributes: true,
    attributeFilter: ["open"],
  });
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const card = cards.find((item) => item.canvas === entry.target);
          card.visible = entry.isIntersecting;
          if (card.visible) draw(card, elapsed + cards.indexOf(card) * 0.08);
        }
      },
      { root: archive },
    );
    cards.forEach((card) => observer.observe(card.canvas));
  }
  playback();
})();
