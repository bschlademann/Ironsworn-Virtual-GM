export const dieFromRand = (sides: number, rand: number): number => Math.floor(rand * sides) + 1;   // 1..sides
export const d6FromRand = (rand: number): number => dieFromRand(6, rand);                           // 1..6
export const d10FromRand = (rand: number): number => dieFromRand(10, rand);                         // 1..10
export const d100FromRand = (rand: number): number => dieFromRand(100, rand);                       // 1..100

// Thin random wrappers – the only place Math.random() is called.
export const d6 = (): number => d6FromRand(Math.random());
export const d10 = (): number => d10FromRand(Math.random());
export const d100 = (): number => d100FromRand(Math.random());