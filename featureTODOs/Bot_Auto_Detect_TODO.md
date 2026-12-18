# Bot Auto-Detect — Proposal

Status: **proposed**.

Check every profile the client sees against a list of rules. A rule match (e.g. headline contains
"add my of") marks the account as a suspected bot, **reports** it to the server, and **hides** it
locally, with no click from the user.

This builds on what exists: manual "Report" (`core/src/report-button-hook.ts` → `server/api/report.ts`
→ `pending_reports`), the human-reviewed `validated_reports` list the client fetches as blocked
bots (`server/api/blocked-bots.ts`), and `botBlockRule` in `core/src/profile-filter/matcher.ts`.
The new part is the rule engine and the rules living outside the code.

---

## Blocker: where is the text?

`FilterableProfile` (`core/src/sniffies-api.ts`) has no headline or about-me field. Today the
headline is read from the DOM (`PROFILE_HEADLINE_SELECTOR`) only when a profile panel is open.
Auto-detection needs the text on every profile as it arrives (map init, search, chat init, WS
`userJoined`), so first confirm which payloads carry it and under what path. If some payloads
don't, those profiles can't be checked until opened; decide whether that's acceptable.

---

## Rules

A rule is data, not code:

```json
{
  "id": "of-add-my",
  "label": "OnlyFans: 'add my of'",
  "mode": "shadow",
  "field": "headline",
  "match": { "op": "contains", "value": "add my of" }
}
```

- `field`: whitelisted profile text fields (headline first; about-me etc. once confirmed above).
- `match.op`: `contains`, `containsWord`, `regex`, plus `all` / `any` / `not` to combine. No
  scripting, no eval.
- `mode`: `off` | `shadow` (report only, don't hide) | `active` (report and hide).
- **Normalize before matching**: lowercase, strip accents, collapse repeated spaces/punctuation,
  map common look-alikes (`0`→`o`, `@`→`a`, zero-width and fullwidth chars). Without this, "add my 0f"
  walks past every rule. Rules are written against the normalized form.
- `regex` is allowed but length-capped, flags fixed, compiled inside try/catch, and bounded in
  runtime (no user-controlled rule should be able to freeze the page).

## Keeping the rules out of the code

- Rules live server-side (new `bot_rules` table, edited by hand like `blocked_reporters`, or a JSON
  file in the repo; see open questions) and are served by a new `GET /api/bot-rules` next to
  `blocked-bots`.
- Client fetches on init and on an interval, caches the last good copy in storage, and ships a
  small bundled default list so it works offline or when the server is down.
- Adding or tuning a rule = one row/entry, no client release.
- A rule that fails validation is **dropped alone** and logged; it never takes the others down.

## Validation (so a bad rule can't hide real people)

A false positive here silently removes a real person, so rules are tested before they hide anything.

1. **Schema check** on the server before serving and again on the client when parsing (unknown
   field, bad op, uncompilable or oversized regex → rejected).
2. **Fixture corpus** in the repo: real bot headlines that must match, real normal headlines that
   must not. A vitest runs every rule against it. A new rule can't merge without at least one of
   each. Fixtures hold the text only, no ids.
3. **Shadow mode first.** New rules start in `shadow`: they report but don't hide. Check the hits
   in `pending_reports`; promote to `active` only when they look right.
4. **Hit-rate guard.** If a rule matches more than N% of the profiles a client has seen, treat it
   as too broad and stop hiding on it (and log it). Catches a typo'd `contains: "a"`.

## Not spammy: cooldowns

Profiles come back constantly (every soft reload, search, WS update), so "matched" must not mean
"POST again". Layers, cheapest first:

1. **Per-session set** of ids already evaluated. Don't re-run rules or re-report within a page load.
2. **Persisted reported map** `id → reportedAt`, kept ~30 days (same storage style as
   `blocked-bot-log.ts`). Skip anything reported within the cooldown. Size-capped so it can't grow
   forever.
3. **Skip ids already in `blockedIds`**. They're validated, nothing more to say.
4. **Batch**: queue matches and flush on a timer, one POST per batch, with a per-hour cap per
   client. A busy map can't turn into hundreds of requests.
5. **Server side**: `pending_reports` is already one row per `(reported_user_id, report_type)` and
   ignores a repeat from the same reporter. Keep that and add a per-reporter rate limit on the
   auto report type.

Auto reports use a **new `report_type`** (e.g. `bot_auto_detected`) so they don't inflate the
count on human reports, and store the matched `ruleId` with each so review can see why.

## Hiding

- New `autoBotRule` in the matcher: hides ids the rule engine flagged this session (and recent
  persisted matches), same shape as `botBlockRule`. Only `active` rules hide.
- Gated by the same switch as the existing bot-block / reporting toggle. No reporting without
  consent (the report sends the id and headline text to the server, same as manual reports).
- Never hides the user's own account (the matcher already guards `selfId`).

## Storage / server changes

- `schema.sql`: `bot_rules` table (if DB-backed) and add `bot_auto_detected` to the `CHECK` lists on
  `pending_reports` and `validated_reports`. `schema.sql` re-runs every deploy with `CREATE TABLE IF
  NOT EXISTS`, which won't change an existing CHECK. Needs an explicit `ALTER` step.
- `report.ts`: accept the new type plus `ruleId`.
- New `api/bot-rules.ts`, same auth/CORS shape as `blocked-bots.ts`.
- Client setting for the cooldown map; follow existing storage conventions (`chrome.storage.local`
  for the client, `localStorage` for userscript/bookmarklet).

## Tasks

- [ ] Find which payloads carry headline / other text and the exact paths
      (`core/src/sniffies-api.ts`); add them to `FilterableProfile`, extend
      `EXPECTED_PROFILE_PATHS` so an API change warns
- [ ] Rule schema + parser in core (`core/src/bot-rules/`), with unit tests: each op, combinators,
      bad rules dropped individually
- [ ] Text normalizer, with tests for spacing, look-alike chars, zero-width chars
- [ ] Fixture corpus + vitest that runs every rule against must-match / must-not-match lists
- [ ] Cooldown store (session set + persisted `id → reportedAt` with TTL and size cap), with tests
- [ ] Batched reporter with per-hour cap
- [ ] `autoBotRule` in the matcher; hook it into profile ingestion so rules run on each profile
      once; tests for shadow vs active, self id, already-blocked ids
- [ ] Server: `bot-rules.ts` endpoint, `bot_auto_detected` report type + `ruleId`, schema/ALTER,
      per-reporter rate limit; tests in `server/tests/`
- [ ] Bundled default rules + cached last-good rules on the client
- [ ] Hit-rate guard
- [ ] Update `queries.sql` with a review query (pending auto reports grouped by rule) and
      `client/README.md`, `userscript/README.md`, `server/README.md`
- [ ] E2E: a profile matching an `active` rule is hidden; a `shadow` match is reported but visible

## Open questions

- **Where do rules live?** DB table (edit with SQL, no deploy) or a JSON file in the repo
  (reviewed in PRs, needs a deploy)? Table is faster to tune, file is easier to audit.
- **Can anything auto-promote** `pending → validated`, say a high-confidence rule reported by N
  distinct reporters? Or does every promotion stay manual?
- **Recovering from a false positive:** with no hidden-count UI (see the Expressions filter doc),
  a wrongly hidden person is invisible to the user. Is a console log enough, or do we want a
  "recently auto-hidden" list in the panel?
- **Which clients?** Userscript and bookmarklet only, or the extension too? Bookmarklet has no
  Last Online filter by design; check it makes sense there.
- **Other signals** beyond text (profile photo hash, link in bio, message-spam behavior): out of
  scope for v1, but should the rule format leave room for more `field`s?
