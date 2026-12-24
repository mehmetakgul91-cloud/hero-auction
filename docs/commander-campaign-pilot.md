# Commander Campaign pilot / Komutan Seferi

A ten-stage, free-entry PvE pilot in Demir Krallık. The eventual roadmap is 50
stages; do not advertise unimplemented regions. Existing bot match handling,
auction and arena remain the match engine. Per-stage server-owned commander and
level progressively increase to the level-40 defense boss. Competitive rating is
not modified. Standard bot match rewards remain identical to the existing rules.

## Star and bonus rules

- A completed, server-authoritative win: one star.
- Three or four living allied heroes at the end of a win: two stars.
- All five alive: three stars. Loss, draw, canceled/forfeit/restart failure: no
  progress. Each newly earned star pays a separate bonus only once per account
  and pilot version, even if all three are earned in the first match.
- All 30 stars: 5,225 gold, 129 magic dust and 15 diamonds **in additional** pilot
  rewards, not including normal bot match wins. Boss stage first clear: 900 gold,
  25 dust, 8 diamonds; all three boss stars total 1,100 gold, 30 dust, 10 diamonds.
- Only verified Google accounts can receive campaign rewards. The server
  determines stage and difficulty from the catalog, verifies the previous
  stage's first star under the existing admission lock, and checks durable
  entry identity again during settlement. Same-match replay returns the saved
  receipt; a player can never claim a bonus through a client-supplied result.
- Acquisition campaign measurement remains a separate subsystem.

## Release

The feature defaults OFF. Migration 013 is additive and not auto-applied;
never apply it to production as part of a test or boot. Before enabling
`COMMANDER_CAMPAIGN_ENABLED=1`, require passing the repository suite, actual
isolated PostgreSQL reward/concurrency/replay checks, browser/lobby QA and
explicit production database approval. Verify existing diamond/dust wallet
policies enabled and all old bot receipts preserved. The server refuses new
campaign admission if storage/policies are unavailable. Disabling the feature
stops new entries but existing admitted rooms can still settle using their
persisted stage. Do not remove the star ledger after granting rewards.

Run unit tests via `node --test tests/commander-campaign.test.mjs tests/bot-server-integration.test.mjs`.
The existing isolated PostgreSQL bot harness also exercises stage locking,
duplicate admission, concurrent settlement, repeated runs, and loss. It may
only use its exact disposable loopback connection. No player balance changes
are authorized by this document.
