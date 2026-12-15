type Vector = [number, number, number];
type Axis = 0 | 1 | 2;
type Face = { vertices: Vector[]; normal: Vector; pips: Vector[][]; bevel?: boolean };

const edge = 0.84;
const axes: Axis[] = [0, 1, 2];
const signs = [-1, 1];
const turn = 2 * Math.PI;
const camera = 7;
let shadowSprite: HTMLCanvasElement | undefined;

function dieShadow() {
  if (shadowSprite) return shadowSprite;
  const sprite = document.createElement("canvas");
  sprite.width = 64;
  sprite.height = 64;
  const context = sprite.getContext("2d");
  if (context) {
    const shade = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    shade.addColorStop(0, "#08080e");
    shade.addColorStop(1, "#08080e00");
    context.fillStyle = shade;
    context.fillRect(0, 0, 64, 64);
  }
  shadowSprite = sprite;
  return sprite;
}
const pipPositions = [
  [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8],
];

function vector(axis: Axis, u: Axis, v: Axis, depth: number, a: number, b: number): Vector {
  const result: Vector = [0, 0, 0];
  result[axis] = depth;
  result[u] = a;
  result[v] = b;
  return result;
}

const dieFaces: Face[] = [
  { axis: 2, sign: 1, value: 1 },
  { axis: 0, sign: 1, value: 2 },
  { axis: 1, sign: -1, value: 3 },
  { axis: 1, sign: 1, value: 4 },
  { axis: 0, sign: -1, value: 5 },
  { axis: 2, sign: -1, value: 6 },
].map(({ axis, sign, value }) => {
  const [u, v] = axes.filter((item) => item !== axis);
  return {
    vertices: [[-edge, -edge], [edge, -edge], [edge, edge], [-edge, edge]]
      .map(([a, b]) => vector(axis as Axis, u, v, sign, a, b)),
    normal: vector(axis as Axis, u, v, sign, 0, 0),
    pips: pipPositions[value - 1].map((index) => {
      const x = (index % 3 - 1) * 0.48;
      const y = (Math.floor(index / 3) - 1) * 0.48;
      return Array.from({ length: 10 }, (_, point) => {
        const angle = point * turn / 10;
        return vector(axis as Axis, u, v, sign, x + .119 * Math.cos(angle), y + .119 * Math.sin(angle));
      });
    }),
  };
});

for (const axis of axes) {
  const u = (axis + 1) % 3 as Axis;
  const v = (axis + 2) % 3 as Axis;
  for (const a of signs) for (const b of signs) {
    dieFaces.push({
      vertices: [
        vector(axis, u, v, -edge, a, b * edge),
        vector(axis, u, v, edge, a, b * edge),
        vector(axis, u, v, edge, a * edge, b),
        vector(axis, u, v, -edge, a * edge, b),
      ],
      normal: vector(axis, u, v, 0, a * Math.SQRT1_2, b * Math.SQRT1_2),
      pips: [],
      bevel: true,
    });
  }
}
for (const x of signs) for (const y of signs) for (const z of signs) {
  dieFaces.push({
    vertices: [[x, y * edge, z * edge], [x * edge, y, z * edge], [x * edge, y * edge, z]],
    normal: [x / Math.sqrt(3), y / Math.sqrt(3), z / Math.sqrt(3)],
    pips: [],
    bevel: true,
  });
}

const resultAngles = [
  [0, 0], [0, -Math.PI / 2], [-Math.PI / 2, 0],
  [Math.PI / 2, 0], [0, Math.PI / 2], [0, Math.PI],
];

function rotation(pitch: number, yaw: number, bank: number) {
  const sx = Math.sin(pitch), cx = Math.cos(pitch);
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const sz = Math.sin(bank), cz = Math.cos(bank);
  return ([x, y, z]: Vector): Vector => {
    const forward = y * sx + z * cx;
    const up = y * cx - z * sx;
    const across = x * cy + forward * sy;
    return [across * cz - up * sz, across * sz + up * cz, forward * cy - x * sy];
  };
}

function bounce(progress: number, start: number, stop: number, height: number) {
  if (progress < start || progress > stop) return 0;
  const segment = (progress - start) / (stop - start);
  return 4 * segment * (1 - segment) * height;
}

function drawDie(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, value: number, priorValue: number, side: number, progress: number) {
  const [pitch, yaw] = resultAngles[value - 1] ?? resultAngles[0];
  const [oldPitch, oldYaw] = resultAngles[priorValue - 1] ?? resultAngles[0];
  const spin = 1 - (1 - progress) ** 2.1;
  const lift = bounce(progress, 0, .57, .83) + bounce(progress, .57, .79, .26) + bounce(progress, .79, .93, .075);
  const drift = Math.sin(Math.PI * Math.min(progress / .88, 1)) * .48 * side;
  const cx = x + drift * size;
  const cy = y - lift * size;
  const rotate = rotation(
    oldPitch + (pitch - oldPitch + side * turn) * spin + .17,
    oldYaw + (yaw - oldYaw - side * turn) * spin - .19 * side,
    .09 * side + Math.sin(Math.PI * progress) * .26 * side,
  );

  const shadowWidth = size * (1.07 + lift * .46);
  const shadowHeight = shadowWidth * .26;
  ctx.globalAlpha = .46 - lift * .29;
  ctx.drawImage(dieShadow(), cx + size * .08 - shadowWidth, y + size * .82 - shadowHeight,
    shadowWidth * 2, shadowHeight * 2);
  ctx.globalAlpha = 1;

  const project = (points: Vector[]) => {
    for (let index = 0; index < points.length; index++) {
      const [a, b, z] = rotate(points[index]);
      const perspective = camera / (camera - z);
      const px = cx + a * size * perspective;
      const py = cy + b * size * perspective;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  const visible: { face: Face; normal: Vector }[] = [];
  for (const face of dieFaces) {
    const normal = rotate(face.normal);
    if (normal[2] > (face.bevel ? .17 : .12)) visible.push({ face, normal });
  }
  visible.sort((a, b) => a.normal[2] - b.normal[2]);

  for (const { face, normal } of visible) {
    const light = Math.max(0, -.36 * normal[0] - .55 * normal[1] + .75 * normal[2]);
    const white = Math.min(254, Math.round((face.bevel ? 172 : 190) + 76 * light));
    const surface = `rgb(${white}, ${white}, ${Math.min(255, white + 4)})`;
    ctx.beginPath();
    project(face.vertices);
    ctx.fillStyle = surface;
    ctx.strokeStyle = surface;
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#19191f";
    if (face.pips.length) {
      ctx.beginPath();
      for (const pip of face.pips) project(pip);
      ctx.fill();
    }
  }
}

export function drawDice(ctx: CanvasRenderingContext2D, width: number, height: number, results: readonly number[], previous: readonly number[], progress: number) {
  ctx.clearRect(0, 0, width, height);
  const size = height * .196;
  const spacing = size * 1.39;
  const centerY = height * .65;
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    drawDie(ctx, width / 2 + side * spacing, centerY, size, results[i], previous[i], side, progress);
  }
}
