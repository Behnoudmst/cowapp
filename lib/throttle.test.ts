import assert from "node:assert/strict";
import { test } from "node:test";
import { throttle } from "./throttle.ts";

test("a burst runs once now and once at the end of the pause", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  let runs = 0;
  const { call } = throttle(() => runs++, 2000);

  for (let i = 0; i < 10; i++) {
    call();
    t.mock.timers.tick(10);
  }
  assert.equal(runs, 1);
  t.mock.timers.tick(2000);
  assert.equal(runs, 2);
  t.mock.timers.tick(10_000);
  assert.equal(runs, 2);
});

test("a call after the pause runs right away", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  let runs = 0;
  const { call } = throttle(() => runs++, 2000);

  call();
  t.mock.timers.tick(1);
  t.mock.timers.tick(2000);
  call();
  t.mock.timers.tick(1);
  assert.equal(runs, 2);
});

test("cancel drops a waiting run", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  let runs = 0;
  const { call, cancel } = throttle(() => runs++, 2000);

  call();
  cancel();
  t.mock.timers.tick(5000);
  assert.equal(runs, 0);
});

test("a clock set back never delays a run beyond the pause", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10_000_000 });
  let runs = 0;
  const { call } = throttle(() => runs++, 2000);

  call();
  t.mock.timers.tick(1);
  t.mock.timers.setTime(1_000_000);
  call();
  t.mock.timers.tick(2000);
  assert.equal(runs, 2);
});
