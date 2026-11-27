# makefun-token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/baron347/makefun-token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/baron347/makefun-token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks 198 pre-token protocols in the sealed DefiLlama snapshot by implied value — what a launch would be worth if the protocol's record stayed as it is — using a comparables-calibrated model (median market-cap-to-TVL of live-token protocols in the same category, adjusted for 7-day growth and maturity), and gives every ranked protocol a concrete farm plan with costs and times. The other 144 pre-token protocols are set aside, not ranked: each is a wrapped, staked, bridged or versioned product of a token that already trades (the house watchlist's own exclusion rules), so ranking one as a "token launch" would be wrong on its face. The dashboard is sortable and filterable, has a detail view for every ranked protocol, a separate Live tokens view for the comparables that calibrate the model, and a Set aside section listing every excluded protocol with its reason.

## Run it

The sealed snapshot is not shipped in this repo — the grader mounts it at `/input/snapshot.json`, which is the default. To run it locally, point `--input` at the kit's sealed snapshot:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/kit/input/snapshot.json
```

Without `--input` the program reads `/input/snapshot.json` and exits with an error if it is absent.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
