import { test, expect, vi } from "vitest";
import * as rng from "../src/domain/rng";

test("reference A1: dieFromRand, d6FromRand, d10FromRand map [0, 1) onto 1..sides", () => {
  expect(rng.dieFromRand(6, 0)).toBe(1);
  expect(rng.dieFromRand(6, 0.999999)).toBe(6);
  expect(rng.dieFromRand(20, 0)).toBe(1);
  expect(rng.dieFromRand(20, 0.5)).toBe(11);
  expect(rng.dieFromRand(20, 0.999)).toBe(20);
  expect(rng.dieFromRand(10, 0.05)).toBe(1);
  expect(rng.dieFromRand(10, 0.1)).toBe(2);

  for (const rand of [0, 0.01, 0.16, 0.17, 0.33, 0.5, 0.66, 0.83, 0.99, 0.9999]) {
    expect(rng.d6FromRand(rand)).toBe(Math.floor(rand * 6) + 1);
    expect(rng.d10FromRand(rand)).toBe(Math.floor(rand * 10) + 1);
    expect(rng.dieFromRand(8, rand)).toBe(Math.floor(rand * 8) + 1);
  }
});

test("reference A1: d100FromRands uses digits 0..9 and maps 0,0 to 100", () => {
  expect(rng.d100FromRands(0, 0)).toBe(100);
  expect(rng.d100FromRands(0, 0.999)).toBe(9);
  expect(rng.d100FromRands(0.1, 0)).toBe(10);
  expect(rng.d100FromRands(0.1, 0.099)).toBe(10);
  expect(rng.d100FromRands(0.09, 0.2)).toBe(2);
  expect(rng.d100FromRands(0.4, 0.2)).toBe(42);
  expect(rng.d100FromRands(0.9, 0.9)).toBe(99);
  expect(rng.d100FromRands(0.999, 0.999)).toBe(99);
  expect(rng.d100FromRands(0.5, 0.5)).toBe(55);

  // Exhaustive sweep over the 100 digit combinations (represented by exact tenths).
  for (let tens = 0; tens < 10; tens++) {
    for (let ones = 0; ones < 10; ones++) {
      const expected = tens === 0 && ones === 0 ? 100 : tens * 10 + ones;
      expect(rng.d100FromRands(tens / 10, ones / 10)).toBe(expected);
    }
  }
});

test("reference A1: pure FromRand functions never call Math.random()", () => {
  const spy = vi.spyOn(Math, "random").mockImplementation(() => {
    throw new Error("Math.random() must not be called inside pure conversion functions");
  });
  try {
    expect(rng.dieFromRand(6, 0.4)).toBe(3);
    expect(rng.d6FromRand(0.4)).toBe(3);
    expect(rng.d10FromRand(0.4)).toBe(5);
    expect(rng.d100FromRands(0.4, 0.2)).toBe(42);
    expect(spy).not.toHaveBeenCalled();
  } finally {
    spy.mockRestore();
  }
});

test("reference A1: d6() and d10() delegate to Math.random() and return valid dice", () => {
  const spy = vi.spyOn(Math, "random");
  try {
    spy.mockReturnValueOnce(0).mockReturnValueOnce(0.999999);
    expect(rng.d6()).toBe(1);
    expect(rng.d6()).toBe(6);

    spy.mockReturnValueOnce(0).mockReturnValueOnce(0.999999);
    expect(rng.d10()).toBe(1);
    expect(rng.d10()).toBe(10);

    expect(spy).toHaveBeenCalledTimes(4);
  } finally {
    spy.mockRestore();
  }

  for (let i = 0; i < 200; i++) {
    const a = rng.d6();
    const b = rng.d10();
    expect(Number.isInteger(a) && a >= 1 && a <= 6).toBe(true);
    expect(Number.isInteger(b) && b >= 1 && b <= 10).toBe(true);
  }
});

test("reference A1: d100() draws exactly two Math.random() values and combines tens + ones", () => {
  const spy = vi.spyOn(Math, "random");
  try {
    spy.mockReset().mockReturnValueOnce(0).mockReturnValueOnce(0);
    expect(rng.d100()).toBe(100);
    expect(spy).toHaveBeenCalledTimes(2);

    spy.mockReset().mockReturnValueOnce(0.4).mockReturnValueOnce(0.2);
    expect(rng.d100()).toBe(42);
    expect(spy).toHaveBeenCalledTimes(2);

    spy.mockReset().mockReturnValueOnce(0.1).mockReturnValueOnce(0.05);
    expect(rng.d100()).toBe(10);
    expect(spy).toHaveBeenCalledTimes(2);

    spy.mockReset().mockReturnValueOnce(0.99).mockReturnValueOnce(0.99);
    expect(rng.d100()).toBe(99);
    expect(spy).toHaveBeenCalledTimes(2);
  } finally {
    spy.mockRestore();
  }
});
