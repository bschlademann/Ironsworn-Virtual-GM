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

test("reference A1: d100FromRand maps [0, 1) onto 1..100 via dieFromRand(100, rand)", () => {
  expect(rng.d100FromRand(0)).toBe(1);
  expect(rng.d100FromRand(0.999)).toBe(100);
  expect(rng.d100FromRand(0.5)).toBe(51);
  expect(rng.d100FromRand(0.25)).toBe(26);
  expect(rng.d100FromRand(0.75)).toBe(76);

  for (const rand of [0, 0.01, 0.05, 0.1, 0.25, 0.4, 0.5, 0.75, 0.99, 0.999999]) {
    const value = rng.d100FromRand(rand);
    expect(value).toBe(Math.floor(rand * 100) + 1);
    expect(Number.isInteger(value) && value >= 1 && value <= 100).toBe(true);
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
    expect(rng.d100FromRand(0.4)).toBe(41);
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

test("reference A1: d100() draws exactly one Math.random() value and delegates to d100FromRand", () => {
  const spy = vi.spyOn(Math, "random");
  try {
    spy.mockReset().mockReturnValueOnce(0);
    expect(rng.d100()).toBe(1);
    expect(spy).toHaveBeenCalledTimes(1);

    spy.mockReset().mockReturnValueOnce(0.41);
    expect(rng.d100()).toBe(42);
    expect(spy).toHaveBeenCalledTimes(1);

    spy.mockReset().mockReturnValueOnce(0.999999);
    expect(rng.d100()).toBe(100);
    expect(spy).toHaveBeenCalledTimes(1);
  } finally {
    spy.mockRestore();
  }

  for (let i = 0; i < 200; i++) {
    const value = rng.d100();
    expect(Number.isInteger(value) && value >= 1 && value <= 100).toBe(true);
  }
});
