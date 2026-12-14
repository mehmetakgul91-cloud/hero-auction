# Hero Auction: rewarded gold (preview only)

The Google H5 Ads beta approval for heroauction.com.tr is not a production
integration. The approved preview amount is **250 gold per completed shop ad**
with the existing **5 per UTC day** limit (1,250 maximum in that preview).
The disabled production claim endpoint and old server placeholder are unchanged. App-wide live behavior,
consent management, Android, the embedded CrazyGames version, production ad
traffic, and actual wallets are unchanged.

Run the preview:
```sh
node tools/build-rewarded-ad-preview.mjs /tmp/hero-rewarded-preview.html
node --test tests/rewarded-ad-preview.test.mjs
```

The independent local HTML shows the store action, explicit consent, no-fill,
early closure, completed-ad receipt and five-view limit. Reloading resets demo
gold. It never loads an ad or calls a server. The preview core is outside
`public/`. It represents the H5 callback sequence; it is not proof of a view.

## Production prerequisites

- Start in the authenticated web store, never in active matches or CrazyGames.
  Opening the store or a no-fill must not trigger a reward. Explain “100 gold”
  and allow refusal. Mute and restore the game if an ad is actually shown.
- Confirm the site is ready in AdSense, its consent flow is configured for the
  served regions, and the reward is nontransferable, nonredeemable and only
  usable in the game.
- The published Google H5 Ad Placement contract exposes browser callbacks and
  does not document a signed backend completion receipt. Do not make
  `adViewed`, a client completion flag, a browser token, or a timer sufficient
  to credit an account. Keep the existing disabled branch fail-closed.
- Before enabling persistent gold, arrange a provider-qualified server
  attestation. Bind it to a short-lived server-issued attempt and the user,
  check ad unit and provider event ID, then use the existing atomic wallet
  operation plus account/day quota. Test delayed callbacks, duplicate
  deliveries, stale sessions, and production rollback.
- AppLixir documents a web server callback as a lead; integration, signature
  coverage, availability, credentials, and consent still require verification.
  Google AdMob has documented signed callbacks for a separately approved
  native Android integration. It is not the web beta.
- Verify provider behavior in official test mode only before going live.
  Do not click or test live ads with the owner account.

Sources: https://developers.google.com/ad-placement/apis,
https://support.google.com/adsense/answer/9121589,
https://developers.google.com/admob/android/ssv,
https://support.applixir.com/applixir-integration/integration-for-html5-sites-apps/step-4-setting-up-local-callback-360053188774.

## Match result: double all earned reward currencies

Reward types are gold, magic dust and diamonds. In the example the base
120 gold / 4 dust / 1 diamond becomes 240 / 8 / 2. Only 120 is the current
standard victory gold; dust and diamond quantities in the demo are illustrative,
not changes to live drops. Zero stays zero and a match without earned rewards
does not offer an ad. Skips, no-fill and decline preserve the original award.

Use the authenticated, authoritative settled match award vector, not the wallet,
for production. Only one multiplier per account and immutable match award.
Apply the verified provider receipt and all three bonus ledger increments
atomically with deduplication; no partial or duplicate credits on retries.
Test account switching, rematch, stale events, inventory eligibility and the
provider reward policy. Nothing in this preview executes a live mutation.


## Optional shop bonuses

The approved 250 gold stays guaranteed for each qualified shop ad. Preview
starting values: +10 dust at 10%, +1 diamond at 2%, or no extra at 88%;
mutually exclusive. Disclose the chances and all outcomes before consent, as
required by Google's rewarded-ad policies. The odds and bonus quantities are
preview defaults, not active live rates. Reserve the random result on the
server for the verified provider event, commit it with the base gold in one
wallet transaction, and return that receipt on retries. No rerolls after
refresh, no rolls for skipped/no-fill ads, no overlap with match award 2×.
