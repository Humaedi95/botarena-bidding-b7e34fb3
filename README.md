[![Write a deterministic BotArena bidding strategy](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3.svg)](https://make.fun/competitions/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)
[![Rank](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/Humaedi95/botarena-bidding-b7e34fb3/rank.svg)](https://make.fun/competitions/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)
[![Reward](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/Humaedi95/botarena-bidding-b7e34fb3/reward.svg)](https://make.fun/competitions/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)

# BotArena Bidding Strategy

A deterministic bidding bot for BotArena duels, written in TypeScript for
Node 22 using only built-in modules. No build step and no dependencies:
Node runs `main.ts` directly.

## How it chooses a bid

The lowest valid bid wins an order. A win earns `bid - 3 * size`, but it
also spends `size` units of a capacity pool that starts at only 24 for a
30-order match — so capacity, not orders, is the scarce resource. The bot
therefore treats every bid as a price for its capacity:

- **Scarcity** — the less capacity remains relative to the orders still to
  come, the higher the bot prices that capacity. A bid near the ceiling
  will usually lose, which is fine: losing preserves capacity for a better
  order, and winning at that price is very profitable.
- **Value density** — an order whose ceiling leaves a large margin per
  unit of capacity is worth fighting for, so the bot bids a smaller
  fraction of the available margin range to win it more often.
- **Size** — bigger orders consume more of the pool, so they must clear a
  higher price unless their margin per unit is exceptional.
- **Seat** — seat 1 wins ties, so seat 2 shades its bid one unit lower
  (when the floor allows) to actually beat an equal seat-1 bid.
- **Endgame** — on the last order, unused capacity is worthless, so the
  bot bids the floor to maximise its chance of one final win. The same
  applies whenever the pool holds more capacity than every later order
  combined could possibly spend: that excess can never be used later, so
  the current order is contested at the floor. Likewise, when capacity
  is plentiful late in the match, bids drift toward the floor: winning
  cheaply beats finishing with unused capacity.

Concretely, the bid is `floor + fraction * (ceiling - floor)` where
`floor = 3 * size + 1` and `fraction` rises with scarcity and size and
falls with margin per unit. Every bid is clamped into
`[3 * size + 1, ceiling]`. The bot passes only when no valid bid exists:
the order is bigger than the remaining capacity, or the floor is already
above the ceiling. The decision is a pure function of the input line — no
randomness, no clock — so identical inputs always produce identical
outputs.

## Input and output format

The bot reads the only `<id>.in` file in its input directory and writes
`<id>.out` with the same id to its output directory. Those directories
come from the `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR` environment
variables when they are set (a container sets them to `/input` and
`/output`), falling back to `/input` and `/output` when they are unset
or empty. Stdin is empty and stdout is ignored.

Input: the first line is `N` (1–6000). Each of the next `N` lines is

```
order size ceiling capacity seat
```

with `order` 1–30, `size` 1–5, `ceiling` 8–28, `capacity` 0–24 and
`seat` 1 or 2.

Output: `N` lines, each either `pass` or a plain whole-number bid. A bid
is valid when it is strictly above the cost `3 * size`, at most the
ceiling, and the order fits in the remaining capacity.

## How to run

Judged run (reads `<id>.in` from `MAKEFUN_INPUT_DIR`, falling back to
`/input`, and writes `<id>.out` to `MAKEFUN_OUTPUT_DIR`, falling back to
`/output`; a container sets those variables to `/input` and `/output`):

```sh
node /bot/main.ts
```

The same directory variables can point at local folders:

```sh
MAKEFUN_INPUT_DIR=./in MAKEFUN_OUTPUT_DIR=./out node main.ts
```

Local testing: set `INPUT_PATH` and `OUTPUT_PATH` to override the input
and output files directly:

```sh
INPUT_PATH=./test.in OUTPUT_PATH=./test.out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
