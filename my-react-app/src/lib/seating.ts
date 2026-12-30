/** Where everybody sits. Positions and sizes are percentages of the stage, so they hold at any width. */
export interface Seat {
  x: number;
  y: number;
  /** Width of the person, as a percentage of the stage width. */
  width: number;
  /** Room for the name, as a percentage of the stage width. */
  label: number;
  /** Sits on the far side: drawn behind the table, with the name above the head. */
  behind: boolean;
  /** People nearer to the viewer are drawn over those further away. */
  layer: number;
}

/** round: an oval table. long: a long table. rows, deep: a table with one or two rows on both sides, for phones. */
type TableShape = "round" | "long" | "rows" | "deep";

type Spot = Pick<Seat, "x" | "y" | "behind" | "layer">;

export function tableShape(count: number, narrow: boolean): TableShape {
  if (narrow) return count <= 6 ? "round" : count <= 10 ? "rows" : "deep";
  return count <= 8 ? "round" : "long";
}

/** Seats clockwise around the table. The first one is at the front, where the viewer sits. */
export function seatPlaces(count: number, narrow: boolean): Seat[] {
  const shape = tableShape(count, narrow);
  if (shape === "round") return roundTable(count, narrow);
  return shape === "long" ? longTable(count) : rowsTable(count, shape === "deep");
}

function roundTable(count: number, narrow: boolean): Seat[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = (Math.PI * 2 * index) / count + Math.PI / 2;
    const depth = Math.sin(angle);
    const size = narrow ? 24 : count <= 4 ? 15 : 13;
    return {
      x: 50 + Math.cos(angle) * 39,
      y: 50 + depth * 28,
      width: size * (0.93 + depth * 0.07),
      label: narrow ? 28 : 16,
      behind: depth < -0.3,
      layer: depth < -0.3 ? 0 : 4,
    };
  });
}

/** Spreads a row over the given width, left to right. */
const row = (count: number, from: number, to: number, spot: Omit<Spot, "x">): Spot[] =>
  Array.from({ length: count }, (_, index) => ({ ...spot, x: from + ((to - from) * (index + 0.5)) / count }));

/** Puts the middle of the front row first and keeps the order around the table. */
function fromTheFront(front: Spot[], left: Spot[], back: Spot[], right: Spot[]) {
  const middle = Math.floor(front.length / 2);
  const leftwards = [...front].reverse();
  const start = front.length - 1 - middle;
  return [...leftwards.slice(start), ...left, ...back, ...right, ...leftwards.slice(0, start)];
}

function longTable(count: number): Seat[] {
  const perEnd = count > 10 ? 2 : 1;
  const alongside = count - perEnd * 2;
  const frontCount = Math.ceil(alongside / 2);
  const pitch = 76 / frontCount;
  const end = (x: number): Spot[] =>
    perEnd === 1
      ? [{ x, y: 50, behind: false, layer: 4 }]
      : [
          { x, y: 35, behind: true, layer: 4 },
          { x, y: 66, behind: false, layer: 4 },
        ];

  return fromTheFront(
    row(frontCount, 12, 88, { y: 80, behind: false, layer: 5 }),
    end(5.5).reverse(),
    row(alongside - frontCount, 12, 88, { y: 20, behind: true, layer: 0 }),
    end(94.5)
  ).map((spot) => ({ ...spot, width: Math.min(10.5, pitch * 0.94), label: Math.min(15, pitch) }));
}

function rowsTable(count: number, deep: boolean): Seat[] {
  const back = Math.floor(count / 2);
  const front = count - back;
  // The outer row is never shorter, so nobody hides behind a gap.
  const outerFront = deep ? Math.ceil(front / 2) : front;
  const outerBack = deep ? Math.ceil(back / 2) : back;
  const near = (y: number, behind: boolean, layer: number) => ({ y, behind, layer });

  return fromTheFront(
    row(outerFront, 0, 100, near(deep ? 87 : 78, false, 6)),
    row(front - outerFront, 0, 100, near(68, false, 5)),
    [
      ...row(outerBack, 0, 100, near(deep ? 13 : 19, true, 0)),
      ...row(back - outerBack, 0, 100, near(32, true, 1)),
    ],
    []
  ).map((spot) => ({ ...spot, width: 17.5, label: 19.5 }));
}
