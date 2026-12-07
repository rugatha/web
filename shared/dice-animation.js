const add = (a, b) => a.map((value, i) => value + b[i]);
const subtract = (a, b) => a.map((value, i) => value - b[i]);
const scale = (vector, factor) => vector.map(value => value * factor);
const unit = vector => scale(vector, 1 / Math.hypot(...vector));
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];

const forward = [0, 0, 1];
const light = unit([-0.55, 0.85, 1]);
const camera = [0, 0, 5];
const viewingAxis = unit([0.85, 0.5, 0.12]);
const epsilon = 1e-7;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const goldenRatio = (1 + Math.sqrt(5)) / 2;
const signs = [-1, 1];
const cube = signs.flatMap(x => signs.flatMap(y => signs.map(z => [x, y, z])));
const octahedron = signs.flatMap(s => [[s, 0, 0], [0, s, 0], [0, 0, s]]);
const cyclic = (a, b) => signs.flatMap(s => signs.flatMap(t => [
  [0, s * a, t * b], [t * b, 0, s * a], [s * a, t * b, 0]
]));

// Alternating ring heights let four vertices of each d10 face lie in one plane.
const pole = 1.25;
const ringHeight = pole * (1 - Math.cos(Math.PI / 5)) / (1 + Math.cos(Math.PI / 5));
const trapezohedron = [[0, 0, pole], [0, 0, -pole], ...Array.from({ length: 10 }, (_, i) => {
  const angle = i * Math.PI / 5;
  return [Math.cos(angle), Math.sin(angle), i % 2 ? -ringHeight : ringHeight];
})];

const shapes = {
  4: cube.filter(([x, y, z]) => x * y * z === 1),
  6: cube,
  8: octahedron,
  10: trapezohedron,
  12: [...cube, ...cyclic(1 / goldenRatio, goldenRatio)],
  20: cyclic(1, goldenRatio)
};

function axisRotation(axis, angle) {
  return [Math.cos(angle / 2), ...scale(axis, Math.sin(angle / 2))];
}

function multiply([a, ...u], [b, ...v]) {
  return [a * b - dot(u, v), ...add(add(scale(u, b), scale(v, a)), cross(u, v))];
}

function rotate([real, ...axis], vector) {
  const tangent = scale(cross(axis, vector), 2);
  return add(vector, add(scale(tangent, real), cross(axis, tangent)));
}

function interpolate(from, to, progress) {
  // Quaternions with opposite signs describe the same orientation.
  const nearest = dot(from, to) < 0 ? scale(to, -1) : to;
  return unit(add(scale(from, 1 - progress), scale(nearest, progress)));
}

function convexFaces(vertices) {
  const planes = new Map();
  for (let a = 0; a < vertices.length - 2; a++) {
    for (let b = a + 1; b < vertices.length - 1; b++) {
      for (let c = b + 1; c < vertices.length; c++) {
        const perpendicular = cross(subtract(vertices[b], vertices[a]), subtract(vertices[c], vertices[a]));
        if (Math.hypot(...perpendicular) < epsilon) continue;
        let normal = unit(perpendicular);
        if (dot(normal, vertices[a]) < 0) normal = scale(normal, -1);
        const distance = dot(normal, vertices[a]);
        const offsets = vertices.map(vertex => dot(normal, vertex) - distance);
        if (offsets.some(offset => offset > epsilon)) continue;
        const indices = offsets.flatMap((offset, i) => Math.abs(offset) < epsilon ? [i] : []);
        planes.set(indices.join(), { indices, normal });
      }
    }
  }
  return [...planes.values()];
}

function createFace(vertices, { indices, normal }) {
  const center = scale(indices.map(i => vertices[i]).reduce(add), 1 / indices.length);
  const corner = subtract(vertices[indices[0]], center);
  // Square faces come to rest with a horizontal top edge.
  const up = vertices.length === 8
    ? unit(add(corner, cross(corner, normal)))
    : unit(corner);
  const right = cross(up, normal);
  const corners = indices.map(index => {
    const delta = subtract(vertices[index], center);
    return { index, position: [dot(delta, right), dot(delta, up)] };
  });
  corners.sort((a, b) => Math.atan2(a.position[1], a.position[0]) - Math.atan2(b.position[1], b.position[0]));

  // The marking is contained by an inscribed circle, even on kite and triangle faces.
  const inset = Math.min(...corners.map(({ position: [x, y] }, i) => {
    const [u, v] = corners[(i + 1) % corners.length].position;
    return Math.abs(x * v - y * u) / Math.hypot(u - x, v - y);
  }));

  const axis = cross(normal, forward);
  const align = Math.hypot(...axis) < epsilon
    ? axisRotation([1, 0, 0], dot(normal, forward) > 0 ? 0 : Math.PI)
    : axisRotation(unit(axis), Math.acos(dot(normal, forward)));
  const [x, y] = rotate(align, up);
  const upright = axisRotation(forward, Math.atan2(x, y));
  return { indices: corners.map(corner => corner.index), normal, center, up, right, inset,
    orientation: multiply(upright, align) };
}

function createMesh(shape) {
  const radius = Math.max(...shape.map(vertex => Math.hypot(...vertex)));
  const vertices = shape.map(vertex => scale(vertex, 1 / radius));
  const faces = convexFaces(vertices).map(face => createFace(vertices, face));
  if (shape === shapes[4]) return { vertices, faces };

  // Central symmetry gives opposing faces complementary values (also on percentile dice).
  const remaining = new Set(faces);
  const low = [];
  const high = [];
  for (const face of remaining) {
    const opposite = faces.find(other => dot(face.normal, other.normal) < -1 + epsilon);
    low.push(face);
    high.push(opposite);
    remaining.delete(face);
    remaining.delete(opposite);
  }
  return { vertices, faces: [...low, ...high.reverse()] };
}

const meshes = new Map();
const roundedMeshes = new Map();

function roundMesh(mesh) {
  const radius = 0.11;
  const flatScale = 1 - radius;
  const vertices = [];
  const bevels = [];
  const edges = new Map();
  const corners = mesh.vertices.map(() => []);

  function offsetVertex(index, normal) {
    const point = add(scale(mesh.vertices[index], flatScale), scale(normal, radius));
    return vertices.push(point) - 1;
  }

  function addBevel(indices) {
    const [a, b, c] = indices.map(index => vertices[index]);
    bevels.push({ indices, normal: unit(cross(subtract(b, a), subtract(c, a))) });
  }

  // Offset each flat face. Adjacent faces then meet through rounded edge strips.
  const faces = mesh.faces.map(face => {
    const indices = face.indices.map(index => {
      const point = offsetVertex(index, face.normal);
      corners[index].push(point);
      return point;
    });

    face.indices.forEach((start, i) => {
      const next = (i + 1) % indices.length;
      const end = face.indices[next];
      const key = start < end ? `${start},${end}` : `${end},${start}`;
      const adjacent = edges.get(key);
      if (!adjacent) {
        edges.set(key, { start: indices[i], end: indices[next], normal: face.normal });
        return;
      }

      const middle = unit(add(face.normal, adjacent.normal));
      const from = offsetVertex(start, middle);
      const to = offsetVertex(end, middle);
      corners[start].push(from);
      corners[end].push(to);
      addBevel([adjacent.end, adjacent.start, to, from]);
      addBevel([from, to, indices[next], indices[i]]);
    });

    return { ...face, indices, inset: face.inset * flatScale,
      center: add(scale(face.center, flatScale), scale(face.normal, radius)) };
  });

  // Close each corner with a fan over its rounded boundary.
  for (const [index, boundary] of corners.entries()) {
    const normal = unit(mesh.vertices[index]);
    const right = unit(cross(Math.abs(normal[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], normal));
    const up = cross(normal, right);
    const cap = offsetVertex(index, normal);
    const ordered = boundary.map(vertex => {
      const offset = subtract(vertices[vertex], vertices[cap]);
      return { vertex, angle: Math.atan2(dot(offset, up), dot(offset, right)) };
    }).sort((a, b) => a.angle - b.angle);

    ordered.forEach(({ vertex }, i) => {
      addBevel([cap, vertex, ordered[(i + 1) % ordered.length].vertex]);
    });
  }

  return { vertices, faces, bevels };
}

const logo = new Image();
logo.src = new URL('../assets/logo/rugatha-favicon.png', import.meta.url).href;
const liveDice = new Map();
logo.addEventListener('load', () => liveDice.forEach(die => die.draw()));

const resizeObserver = new ResizeObserver(entries => {
  for (const { target, contentRect } of entries) liveDice.get(target)?.resize(contentRect);
});

function trace(context, ...polygons) {
  context.beginPath();
  for (const points of polygons) {
    context.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) context.lineTo(...points[i]);
    context.closePath();
  }
}

function markFace(context, face, points, center, right, down, label, isLogo) {
  const [cx, cy] = center;
  const step = 0.04;
  context.save();
  trace(context, points.map(([x, y]) => [cx + (x - cx) * 0.87, cy + (y - cy) * 0.87]));
  context.clip();
  context.transform((right[0] - cx) / step, (right[1] - cy) / step,
    (down[0] - cx) / step, (down[1] - cy) / step, cx, cy);

  if (isLogo && logo.complete && logo.naturalWidth) {
    const radius = face.inset * 0.74;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.clip();
    context.drawImage(logo, -radius, -radius, radius * 2, radius * 2);
  } else {
    context.font = '600 100px Georgia, serif';
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.fillStyle = '#ffe1a7';
    const metrics = context.measureText(label);
    const ascent = metrics.actualBoundingBoxAscent;
    const descent = metrics.actualBoundingBoxDescent;
    const halfWidth = Math.max(metrics.actualBoundingBoxLeft, metrics.actualBoundingBoxRight);
    const underline = label === '6' || label === '9';
    const markHeight = (ascent + descent) / 2 + (underline ? 11 : 0);
    const fit = face.inset * 0.8 / Math.hypot(halfWidth, markHeight);
    context.scale(fit, fit);
    const baseline = (ascent - descent) / 2;
    context.fillText(label, 0, baseline);
    if (underline) context.fillRect(-13, baseline + descent + 5, 26, 4);
  }
  context.restore();
}

function drawDie(context, width, height, mesh, markings, logoIndex, orientation, lift, insetOutline) {
  const size = Math.min(width, height);
  const radius = size * 0.403;
  const centerX = width / 2;
  const centerY = height / 2 - size * (0.025 + lift);

  function project([x, y, z]) {
    const perspective = camera[2] / (camera[2] - z);
    return [centerX + x * radius * perspective, centerY - y * radius * perspective];
  }

  context.clearRect(0, 0, width, height);
  context.save();
  context.translate(centerX, height / 2 + size * 0.39);
  context.scale(size * (0.31 + lift * 0.2), size * 0.065);
  const shadow = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, `rgba(3, 11, 8, ${0.76 - lift * 2})`);
  shadow.addColorStop(1, 'rgba(3, 11, 8, 0)');
  context.fillStyle = shadow;
  context.fillRect(-1, -1, 2, 2);
  context.restore();

  const projected = mesh.vertices.map(vertex => project(rotate(orientation, vertex)));
  const [real, ...axis] = orientation;
  const localLight = rotate([real, ...scale(axis, -1)], light);
  for (const bevel of mesh.bevels ?? []) {
    const points = bevel.indices.map(index => projected[index]);
    const [[x, y], [u, v], [w, z]] = points;
    if ((u - x) * (z - y) - (v - y) * (w - x) >= 0) continue;

    const tone = 18 + 36 * Math.max(0, dot(bevel.normal, localLight));
    context.fillStyle = `hsl(155 25% ${tone}%)`;
    trace(context, points);
    context.fill();
    context.strokeStyle = context.fillStyle;
    context.lineWidth = 0.4;
    context.lineJoin = 'round';
    context.stroke();
  }

  mesh.faces.forEach((face, i) => {
    const center = rotate(orientation, face.center);
    const normal = rotate(orientation, face.normal);
    if (dot(normal, subtract(camera, center)) <= 0) return;

    const points = face.indices.map(index => projected[index]);
    const [cx, cy] = project(center);
    const illumination = Math.max(0, dot(face.normal, localLight));
    const tone = 17 + 29 * illumination;
    const heights = points.map(([, y]) => y);
    const gradient = context.createLinearGradient(cx, Math.min(...heights), cx, Math.max(...heights));
    gradient.addColorStop(0, `hsl(157 28% ${tone + 6}%)`);
    gradient.addColorStop(1, `hsl(169 36% ${tone - 8}%)`);

    trace(context, points);
    context.fillStyle = gradient;
    context.fill();
    const edgeOpacity = mesh.bevels ? 0.26 + 0.36 * illumination : 0.54 + 0.42 * illumination;
    const edgeColor = `rgba(245, 206, 138, ${edgeOpacity})`;
    if (insetOutline) {
      // Keep the icon's gold trim inside each face so it narrows as the face turns away.
      const inset = factor => points.map(([x, y]) => [cx + (x - cx) * factor, cy + (y - cy) * factor]);
      trace(context, inset(0.99), inset(0.965));
      context.fillStyle = edgeColor;
      context.fill('evenodd');
    } else {
      context.strokeStyle = edgeColor;
      context.lineWidth = Math.max(0.75, size * 0.003);
      context.lineJoin = 'round';
      context.stroke();
    }

    const right = project(add(center, scale(rotate(orientation, face.right), 0.04)));
    const down = project(subtract(center, scale(rotate(orientation, face.up), 0.04)));
    markFace(context, face, points, [cx, cy], right, down, markings[i], i === logoIndex);
  });
}

export function createDie(canvas, kind, { rounded = false, startFaceForward = false, insetOutline = false } = {}) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const percentile = kind === 'ones' || kind === 'tens';
  const sides = percentile ? 10 : kind;
  const logoIndex = percentile ? 0 : sides - 1;
  if (!meshes.has(sides)) meshes.set(sides, createMesh(shapes[sides]));
  if (rounded && !roundedMeshes.has(sides)) roundedMeshes.set(sides, roundMesh(meshes.get(sides)));
  const mesh = rounded ? roundedMeshes.get(sides) : meshes.get(sides);
  const markings = Array.from({ length: sides }, (_, i) =>
    kind === 'tens' ? String(i * 10).padStart(2, '0') : String(kind === 'ones' ? i : i + 1));
  // A slight tilt leaves the adjacent faces visible on the tetrahedron and cube.
  const restingTilt = axisRotation(viewingAxis, ({ 4: 0.53, 6: 0.37 })[sides] ?? 0);
  const restingOrientation = face => multiply(restingTilt, face.orientation);
  const startingFace = mesh.faces.at(-1);
  let orientation = startFaceForward
    ? startingFace.orientation
    : multiply(axisRotation(viewingAxis, 0.18), restingOrientation(startingFace));
  let target = orientation;
  let from = orientation;
  let spinAxis = forward;
  let duration = 1200;
  let lift = 0;
  let width = 0;
  let height = 0;
  let visible = true;

  const die = {
    draw() {
      if (width && height && visible) drawDie(context, width, height, mesh, markings, logoIndex, orientation, lift, insetOutline);
    },
    resize(bounds) {
      width = bounds.width;
      height = bounds.height;
      const density = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      context.setTransform(density, 0, 0, density, 0, 0);
      die.draw();
    },
    setVisible(next) {
      visible = next;
      if (visible) die.draw();
    },
    aim(value, index = 0) {
      const marking = kind === 'tens' ? String(value).padStart(2, '0') : String(value);
      target = restingOrientation(mesh.faces[markings.indexOf(marking)]);
      from = orientation;
      const angle = index * 2.4;
      spinAxis = unit([Math.cos(angle), 0.55 + Math.sin(angle), 0.3]);
      duration = 1080 + index % 7 * 35;
    },
    frame(elapsed) {
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - (1 - progress) ** 3;
      orientation = progress === 1 ? target : multiply(
        axisRotation(spinAxis, 4 * Math.PI * eased),
        interpolate(from, target, eased)
      );
      lift = 0.16 * Math.sin(Math.PI * progress) ** 2 * (1 - progress);
      die.draw();
      return progress === 1;
    },
    dispose() {
      resizeObserver.unobserve(canvas);
      liveDice.delete(canvas);
    }
  };
  liveDice.set(canvas, die);
  resizeObserver.observe(canvas);
  return die;
}

export function animateDice(dice, settled) {
  if (!dice.length || reducedMotion.matches) {
    dice.forEach(die => die.frame(Infinity));
    settled();
    return () => {};
  }

  let start;
  let frameId = requestAnimationFrame(tick);
  function tick(timestamp) {
    start ??= timestamp;
    const elapsed = reducedMotion.matches ? Infinity : timestamp - start;
    let rolling = false;
    for (const die of dice) {
      if (!die.frame(elapsed)) rolling = true;
    }
    if (rolling) frameId = requestAnimationFrame(tick);
    else settled();
  }

  return () => cancelAnimationFrame(frameId);
}
