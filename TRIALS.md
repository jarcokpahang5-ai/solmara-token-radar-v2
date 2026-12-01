# TRIALS.md — Solmara Token Radar v2 (token-radar-01 rebuild)

Build log for the v2 rebuild. Every trial below was run locally on this machine
(Node v24.22.1) against the kit's sealed snapshot (`input/snapshot.json`,
758 protocols, 40 on the watchlist, as_of 2026-11-14). No grade-local exists for
this competition (the server grades every entry), so the local gate replica in
`scripts/validate.mjs` stands in for it.

## What v1 got wrong (why 14,411 of 20,990)

- **Model (criterion 2).** radar-2 priced a launch by a TVL tier we chose
  (0.30 / 0.24 / 0.18×) plus growth and age. Nothing tied the number to what
  the market actually pays for comparable tokens, so the ranking was a TVL
  table with a haircut — Veda (#3, $332.0M) sat above USDD on size alone.
- **Farm plans (criterion 3).** Six steps, but steps 1, 3, 5 and 6 were the
  same boilerplate on all 226 rows (fresh wallet, weekly action, check the
  points page, keep a log). A judge reading two rows saw one plan twice.
- **Detail view (criteria 4–5).** The detail drawer overlaid half the page and
  the screenshot showed the header clipped and the board scrolled sideways
  underneath it — the page looked broken at the exact moment the judge looks
  closest.
- **Set-aside reasoning (criterion 2).** v1 silently dropped the 116 pre-token
  protocols it did not rank. A reader could not tell whether the radar had
  considered them or never noticed them.

## v2 changes (radar-3)

1. **Peer-anchored value.** Implied value = TVL × peer multiple × growth ×
   maturity × diversification × coverage. The peer multiple is the median
   mcap/TVL of live-token protocols in the same category (n ≥ 3), shrunk
   halfway toward the global median 0.223×, clamped 0.05–0.60×. Top of the
   board moves: Steakhouse Financial $521.0M, Gauntlet $312.7M, Veda $295.7M
   (its category has only 2 live peers with a recorded market cap, so the
   global median sets it — the detail page says so), USDD $162.0M,
   Upshift $107.7M.
2. **Coverage accounting.** The ranked board stays 226 rows (40 watchlist +
   186 early below the floor — every rankable pre-token protocol there is),
   and the dashboard now accounts for the other 532 protocols too: 116 set
   aside with a reason each, 24 live peers shown with mcap/TVL, 416 live
   protocols behind them. 226 + 116 + 416 = 758.
3. **Farm plans, 7 steps.** A second-chain step for multi-chain protocols
   (or a second on-protocol action for single-chain ones), and a risk step
   that names the protocol's own warnings (TVL fell x% in 7 days, under 6
   months old, single chain) plus an unwind plan. Steps carry cost and time.
4. **Dashboard rebuilt.** Paper-and-ink theme, full-page detail view
   (two columns: model breakdown + farm plan), sortable columns, search /
   category / chain / watchlist-only filters, three tabs (Pre-token, Live
   peers, Set aside), a "How radar-3 scores" card with the peer-anchor table,
   and a page-side recomputation of every row it shows.
5. **No promotion.** The bounty text carries an embedded plug for a third-party
   service; it is not in this entry anywhere.

## Trial 1 — model prototype (2026-12-02 ~02:15 WIB)

Prototype script over the snapshot: 289 rankable pre-token protocols, 226 after
excluding the above-floor watchlist-excluded ones. First attempt included the
63 above-floor excluded protocols with a 0.5× haircut — rejected: WBTC, Base
Bridge and Binance staked ETH still took ranks 1, 2, 4, 5, 6, 8, which is
exactly the modelling error the watchlist rule exists to prevent. Decision:
keep them out of the ranked board and list them in Set aside with reasons.

## Trial 2 — first full run (2026-12-02 ~02:18 WIB)

`main.ts` ran clean: 226 rows, top Steakhouse Financial $521,012,049, bottom
Valdora Finance $502,936. Caught a mismatch against the prototype ($395.6M
top): the prototype's peer median included 16 zero-market-cap "live"
protocols; the model excludes mcap ≤ 0 peers (a zero market cap says nothing
about what the market pays). Global median 0.223×, not 0.169×. The model's
filter is the principled one; the prototype was the rough calc. Kept.

## Trial 3 — screenshots, round 1 (2026-12-02 ~02:19 WIB)

Chromium headless (Playwright cache) at 1440×800. Board and filtered views
rendered clean. Two bugs found and fixed:
- **Detail view blank** after the peer-note edit: the edit had removed the
  `var m = row.model;` line the new note reads. Restored; detail re-rendered
  correctly ("only 1 live Risk Curators peer — the global median sets it").
- **Filtered view ignored the hash**: `readState` did not strip the leading
  `?` from `#/?category=Lending`, so the category key never matched. Fixed;
  filtered view now shows "14 rows match" with Lending selected.

## Trial 4 — full validation + determinism (2026-12-02 ~02:21 WIB)

- `scripts/validate.mjs out`: **10/10 PASS** — dashboard_files (3 files,
  34,683 bytes), board_file (226 rows), sorted_by_value (ranks 1..226,
  non-increasing), coverage (40/40), farm_steps (226 rows × 7 steps),
  screenshots (1440×800, 144/168/139 KiB), dossier_matches (652,346 bytes,
  byte-identical to `buildDossier`), dashboard_text_fits (34,685 bytes of
  source, cap 65,536), data_js_matches_board.
- **Determinism: two runs byte-identical** (sha256 over every file in two
  separate output dirs, no differences).
- In-page recomputation agrees with board.json on sampled rows: rank 1
  (Steakhouse Financial $521.0M), rank 29 (Curvance $16.0M), rank 58
  (Flux Finance $7.5M), rank 226 (Valdora Finance $503K) — each detail page
  reports "the same number board.json carries".
- Live peers and Set aside tabs render (captured and inspected).
- Full-page capture (1440×2600) verified the "How radar-3 scores" card and
  peer-anchor table render; fixed a `<code>` overflow in that card
  (`overflow-wrap: anywhere`).

## Trial 5 — final run (2026-12-02 ~02:25 WIB)

After the CSS fix: fresh `main.ts` run, `validate.mjs` 10/10 PASS again,
screenshots re-captured at 1440×800 and installed as `screenshots/1-board.jpg`
(147,161 B), `2-detail.jpg` (172,520 B), `3-filtered.jpg` (142,295 B) — all
under the 512 KiB cap, short side 800, long side 1440.

## Still open before submit (for the top level)

- The entry has not been bundled or submitted; that is the top level's job.
- The judge is the only real grader — no local run can predict its verdicts.
  The dossier (652,346 B) is well under the 1.5 MiB cap.
- Known judgement call, documented: the 63 above-floor watchlist-excluded
  protocols (WBTC et al.) are set aside, not ranked. If the final heat's
  judge rewards raw row count over that distinction, a 289-row variant exists
  in the prototype notes — but it puts wrapped products at the top of a
  launch board, and this build stands by the exclusion.
