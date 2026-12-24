-- Pilot schema; NOT auto-applied. Test on a disposable PostgreSQL database and
-- explicitly approve installation before enabling COMMANDER_CAMPAIGN_ENABLED=1.
-- Existing balances, bot receipt constraints and competitive rooms are unchanged.
BEGIN;
CREATE TABLE IF NOT EXISTS hero_auction_campaign_star_grants (
 account_id TEXT NOT NULL REFERENCES hero_auction_wallets(account_id),
 version TEXT NOT NULL CHECK(version='commander-campaign-v1'),
 stage INTEGER NOT NULL CHECK(stage BETWEEN 1 AND 10),
 star INTEGER NOT NULL CHECK(star BETWEEN 1 AND 3),
 match_id VARCHAR(200) NOT NULL REFERENCES hero_auction_bot_entries(match_id),
 gold_amount INTEGER NOT NULL CHECK(gold_amount BETWEEN 0 AND 900),
 magic_dust_amount INTEGER NOT NULL CHECK(magic_dust_amount BETWEEN 0 AND 25),
 diamond_amount INTEGER NOT NULL CHECK(diamond_amount BETWEEN 0 AND 8),
 gold_before INTEGER NOT NULL CHECK(gold_before>=0),
 gold_after INTEGER NOT NULL CHECK(gold_after::bigint=gold_before::bigint+gold_amount::bigint),
 magic_dust_before INTEGER NOT NULL CHECK(magic_dust_before>=0),
 magic_dust_after INTEGER NOT NULL CHECK(magic_dust_after::bigint=magic_dust_before::bigint+magic_dust_amount::bigint),
 diamonds_before INTEGER NOT NULL CHECK(diamonds_before>=0),
 diamonds_after INTEGER NOT NULL CHECK(diamonds_after::bigint=diamonds_before::bigint+diamond_amount::bigint),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 CONSTRAINT hero_campaign_star_grants_pkey PRIMARY KEY(account_id,version,stage,star),
 UNIQUE(match_id,star)
);
COMMIT;
