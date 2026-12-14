# Hero Auction: rewarded gold (preview only)

The Google H5 Ads beta approval for heroauction.com.tr is not a production
integration. The existing store's reward remains **100 gold**, **5 per UTC
day**, and the production claim endpoint stays inactive. App-wide live behavior,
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

## Match result: double the already earned reward

The same preview now tests the match result separately: a normal 120-gold
victory (current server default) stays credited, and one qualifying watched ad
adds 120, for 240 total. No ad is offered on a zero-reward match. Decline,
early closure, missing ads and duplicate completion do not remove the base
reward or award extra gold.

For production, only use the authenticated authoritative settled match award.
An immutable account + match award key must prevent a second multiplier
alongside the separate provider event uniqueness check. Account switching,
rematch and replay must not bind a completed impression to the wrong match.
The preview uses in-memory demo state; real duplicate protection remains a
server-side prerequisite. No ads stack on the same replayed reward.
