// BotArena deterministic bidding strategy
// ---------------------------------------
// How it chooses a bid:
//   The lowest valid bid wins an order, a win pays (bid - 3*size) but also
//   spends `size` units of a capacity pool that starts at only 24 for a
//   30-order match, so capacity -- not orders -- is the scarce resource.
//   This bot therefore treats every bid as a price for its capacity:
//
//   * Scarcity: the less capacity it holds relative to the orders still
//     to come, the higher it prices that capacity (a bid near the ceiling
//     will usually lose, which is fine: losing preserves capacity for a
//     better order, and winning at that price is very profitable).
//   * Value density: an order whose ceiling leaves a large margin per
//     unit of capacity is worth fighting for, so the bot bids a smaller
//     fraction of the available margin range to win it more often.
//   * Size: bigger orders consume more of the pool, so they must clear a
//     higher price unless their margin per unit is exceptional.
//   * Seat: seat 1 wins ties, so seat 2 shades its bid one unit lower
//     (when the floor allows) to actually beat an equal seat-1 bid.
//   * Endgame: on the last order unused capacity is worthless, so the
//     bot bids the floor to maximise its chance of one final win. The
//     same applies whenever the pool holds more capacity than every
//     later order combined could possibly spend: that excess can never
//     be used later, so this order should be contested at the floor.
//
//   Every bid is clamped into [3*size + 1, ceiling]. The bot passes only
//   when no valid bid exists (size > capacity, or the floor is already
//   above the ceiling). The decision is a pure function of the input
//   line: no randomness and no clock are involved, so identical inputs
//   always produce identical outputs.
//
//   I/O directories come from the MAKEFUN_INPUT_DIR and
//   MAKEFUN_OUTPUT_DIR environment variables when they are set (a
//   container sets them to /input and /output), falling back to /input
//   and /output when they are unset or empty. INPUT_PATH / OUTPUT_PATH
//   remain available as local-testing file overrides.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

interface OrderLine {
  order: number; // 1..30, position in the match
  size: number; // 1..5, capacity units a win would consume
  ceiling: number; // 8..28, highest acceptable bid
  capacity: number; // 0..24, capacity remaining before this order
  seat: number; // 1 wins ties, 2 loses ties
}

const COST_PER_UNIT = 3;
const ORDERS_PER_MATCH = 30;
// Average order size the bot expects from the orders still to come. Used
// only to judge how scarce the remaining capacity really is.
const EXPECTED_SIZE = 2.5;

function clamp(value: number, low: number, high: number): number {
  if (value < low) return low;
  if (value > high) return high;
  return value;
}

/**
 * Choose the bid for one order, or null to pass.
 *
 * The bid is floor + fraction * (ceiling - floor), where `fraction`
 * rises with capacity scarcity and order size, and falls with the
 * order's margin per unit of capacity.
 */
function chooseBid(line: OrderLine): number | null {
  const floor = COST_PER_UNIT * line.size + 1;

  // No valid bid exists: the order does not fit, or even the cheapest
  // profitable bid is above the ceiling.
  if (line.size > line.capacity) return null;
  if (floor > line.ceiling) return null;

  const range = line.ceiling - floor;
  if (range === 0) return floor;

  const ordersRemaining = ORDERS_PER_MATCH + 1 - line.order; // includes this one

  // Last order: leftover capacity has no value after this, so compete
  // as hard as possible instead of pricing capacity nobody can use.
  if (ordersRemaining <= 1) return floor;

  // Excess capacity: even if every later order were the maximum size,
  // the pool could not be spent down. Capacity beyond that point is
  // free to use now, so contest this order at the floor as well.
  const maxLaterSpend = (ordersRemaining - 1) * 5;
  if (line.capacity - maxLaterSpend >= line.size) return floor;

  // Scarcity in [0, 1]: 0 when capacity could cover every remaining
  // order at the expected size, approaching 1 when almost none is left.
  const expectedDemand = ordersRemaining * EXPECTED_SIZE;
  const scarcity = clamp(1 - line.capacity / expectedDemand, 0, 1);

  // Margin per capacity unit if won at the ceiling, normalised so a
  // truly rich order (about 12+ profit per unit) scores close to 1.
  const marginPerUnit = (line.ceiling - COST_PER_UNIT * line.size) / line.size;
  const density = clamp(marginPerUnit / 12, 0, 1);

  // Larger orders tie up more of the pool, so they need a better price.
  const sizeLoad = (line.size - 1) / 4; // 0 for size 1, 1 for size 5

  let fraction =
    0.12 + // baseline: never give capacity away at the bare floor early
    0.58 * scarcity - // scarce capacity is priced high
    0.38 * density + // rich orders are worth undercutting for
    0.14 * sizeLoad; // big orders must pay for the space they take

  // If capacity is plentiful relative to what is left, drift toward the
  // floor: winning cheaply beats finishing with unused capacity.
  if (scarcity < 0.25) {
    fraction -= (0.25 - scarcity) * 0.4;
  }

  fraction = clamp(fraction, 0, 0.95);
  let bid = floor + Math.round(fraction * range);

  // Seat 2 loses ties, so shade one unit lower to beat an equal bid
  // from seat 1 -- but never below the profitable floor.
  if (line.seat === 2 && bid > floor) {
    bid -= 1;
  }

  return clamp(bid, floor, line.ceiling);
}

function parseInput(text: string): OrderLine[] {
  const rows = text.split("\n").filter((row) => row.trim().length > 0);
  if (rows.length === 0) return [];

  const count = Number.parseInt(rows[0].trim(), 10);
  const lines: OrderLine[] = [];

  for (let i = 1; i < rows.length && lines.length < count; i += 1) {
    const parts = rows[i].trim().split(/\s+/).map((part) => Number.parseInt(part, 10));
    if (parts.length < 5 || parts.some((part) => Number.isNaN(part))) continue;
    lines.push({
      order: parts[0],
      size: parts[1],
      ceiling: parts[2],
      capacity: parts[3],
      seat: parts[4],
    });
  }

  return lines;
}

function solve(inputText: string): string {
  const answers = parseInput(inputText).map((line) => {
    const bid = chooseBid(line);
    return bid === null ? "pass" : String(bid);
  });
  return answers.length === 0 ? "" : answers.join("\n") + "\n";
}

function main(): void {
  // Local-testing overrides; the judged run uses the directories named
  // by MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR (a container sets them to
  // /input and /output), falling back to /input and /output when those
  // variables are unset or empty.
  const inputOverride = process.env.INPUT_PATH;
  const outputOverride = process.env.OUTPUT_PATH;

  if (inputOverride !== undefined && inputOverride !== "") {
    const output = solve(readFileSync(inputOverride, "utf8"));
    if (outputOverride !== undefined && outputOverride !== "") {
      writeFileSync(outputOverride, output);
    } else {
      process.stdout.write(output);
    }
    return;
  }

  const inputDirEnv = process.env.MAKEFUN_INPUT_DIR;
  const outputDirEnv = process.env.MAKEFUN_OUTPUT_DIR;
  const inputDir =
    inputDirEnv !== undefined && inputDirEnv !== "" ? inputDirEnv : "/input";
  const outputDir =
    outputDirEnv !== undefined && outputDirEnv !== "" ? outputDirEnv : "/output";
  const inputFile = readdirSync(inputDir).find((name) => name.endsWith(".in"));
  if (inputFile === undefined) return;

  const id = inputFile.slice(0, -".in".length);
  const output = solve(readFileSync(join(inputDir, inputFile), "utf8"));
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, id + ".out"), output);
}

main();
