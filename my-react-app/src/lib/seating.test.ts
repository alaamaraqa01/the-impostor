import assert from "node:assert/strict";
import test from "node:test";
import { seatPlaces } from "./seating.ts";
import { MAX_PLAYERS } from "./validation.ts";

/** Stage sizes from index.css, at the widths the page really gives the table. */
const stages = [
  { name: "phone, small", narrow: true, width: 300, height: (n: number) => (n > 10 ? 640 : 460) },
  { name: "phone", narrow: true, width: 360, height: (n: number) => (n > 10 ? 640 : 460) },
  { name: "tablet", narrow: false, width: 700, height: () => 500 },
  { name: "lobby", narrow: false, width: 780, height: () => 500 },
  { name: "computer", narrow: false, width: 980, height: () => 620 },
];

for (const stage of stages) {
  test(`${stage.name}: everybody fits and nobody hides a face`, () => {
    for (let count = 7; count <= MAX_PLAYERS; count++) {
      const height = stage.height(count);
      const seats = seatPlaces(count, stage.narrow).map((seat) => {
        const w = (seat.width / 100) * stage.width;
        return { x: (seat.x / 100) * stage.width, y: (seat.y / 100) * height, w, h: w * 1.5 };
      });
      assert.equal(seats.length, count);
      for (const [i, a] of seats.entries()) {
        const at = `${count} seats, seat ${i}`;
        assert.ok(a.x - a.w / 2 >= -1 && a.x + a.w / 2 <= stage.width + 1, `${at} leaves the side`);
        assert.ok(a.y - a.h / 2 >= 20 && a.y + a.h / 2 <= height, `${at} leaves the stage`);
        for (const b of seats.slice(i + 1)) {
          // The head is the upper 40% of a person and about half as wide.
          const head = (p: typeof a, q: typeof a) =>
            Math.abs(p.x - q.x) < p.w * 0.25 + q.w * 0.3 &&
            q.y + q.h / 2 > p.y - p.h / 2 + p.h * 0.06 &&
            q.y - q.h / 2 < p.y - p.h * 0.12;
          if (count > 8 || stage.narrow) assert.ok(!head(a, b) && !head(b, a), `${at} has a covered face`);
        }
      }
    }
  });
}

test("the viewer sits at the front and every seat is different", () => {
  for (const narrow of [true, false]) {
    for (let count = 3; count <= MAX_PLAYERS; count++) {
      const seats = seatPlaces(count, narrow);
      assert.equal(new Set(seats.map((seat) => `${seat.x},${seat.y}`)).size, count);
      assert.equal(seats[0].y, Math.max(...seats.map((seat) => seat.y)));
      // A row of four has no middle seat, so the viewer sits half a seat beside it.
      assert.ok(Math.abs(seats[0].x - 50) <= 12.5, `${count}: ${seats[0].x}`);
    }
  }
});
