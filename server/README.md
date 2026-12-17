# Sniffies Server

Vercel serverless API. Handles phone registration, favorites sync, and SMS notifications via Textbelt.

## Setup

```
yarn install
vercel dev        # local — binds to http://localhost:3000
vercel deploy     # production
```

## Environment variables

| Variable                 | Required | Description                                                                                              |
| ------------------------ | -------- | -------------------------------------------------------------------------------------------------------- |
| `POSTGRES_URL`           | Yes      | Neon connection string                                                                                   |
| `TEXTBELT_KEY`           | Yes      | Textbelt API key                                                                                         |
| `CLIENT_SECRET`          | Yes      | Bearer token baked into the client extension dist                                                        |
| `WATCHER_SECRET`         | Yes      | Bearer token baked into the watcher extension dist                                                       |
| `DASHBOARD_ENABLED`      | No       | Must be exactly `"true"` to serve `/dashboard`. Set only on the Vercel-Authentication-protected project. |
| `ALLOWED_ORIGINS`        | No       | Comma-separated allowed CORS origins. Defaults to all.                                                   |
| `DAILY_SMS_LIMIT`        | No       | Max SMS per phone per 24 h (default: `10`)                                                               |
| `SAVE_NUMBER_ENABLED`    | No       | Must be exactly `"true"` to turn on `save-number`. See [Feature gates](#feature-gates).                  |
| `SEND_GUID_ENABLED`      | No       | Must be exactly `"true"` to turn on `send-guid`. See [Feature gates](#feature-gates).                    |
| `FAVORITES_ENABLED`      | No       | Must be exactly `"true"` to turn on `favorites`. See [Feature gates](#feature-gates).                    |
| `NOTIFY_TEST_ENABLED`    | No       | Must be exactly `"true"` to turn on `notify-test`. See [Feature gates](#feature-gates).                  |
| `PROBLEM_REPORT_ENABLED` | No       | Must be exactly `"true"` to turn on `problem-report`. See [Feature gates](#feature-gates).               |

### Two-secret model

There are two bearer tokens with different trust levels:

**`CLIENT_SECRET`** is used by the public-facing client extension (`save-number`, `favorites`, `send-guid`, `notify-test`). Because it gets compiled into the distributed extension bundle it is not truly private — anyone who unpacks the `.crx` can read it. It exists to prevent casual scraping of the API, not to enforce strong security. GUID-based ownership is the real access control for favorites data.

**`WATCHER_SECRET`** is used by the watcher extension (`watched-users`, `notify`). The watcher is sideloaded and never distributed publicly. Keep this secret private — it authorises sending SMS to all subscribers.

Set `SERVER_BASE` in the client and watcher builds to point at the deployed URL (e.g. `https://your-app.vercel.app`). Set `CLIENT_SECRET` in the client build and `WATCHER_SECRET` in the watcher build.

### Feature gates

The phone/favorites flow (`save-number`, `send-guid`, `favorites`, `notify-test`) isn't live yet — the client's settings UI keeps it hidden behind its own `FAVORITES_NOTIFICATIONS_ENABLED` build flag, but the server endpoints themselves were still reachable by anyone with `CLIENT_SECRET`, which is extractable from the shipped extension. Since that secret alone isn't a strong access control, each of these four endpoints is additionally hard-gated server-side by its own env var:

| Endpoint         | Flag                     |
| ---------------- | ------------------------ |
| `save-number`    | `SAVE_NUMBER_ENABLED`    |
| `send-guid`      | `SEND_GUID_ENABLED`      |
| `favorites`      | `FAVORITES_ENABLED`      |
| `notify-test`    | `NOTIFY_TEST_ENABLED`    |
| `problem-report` | `PROBLEM_REPORT_ENABLED` |

Until an endpoint's flag is set to exactly `"true"` in the Vercel project's environment variables (and redeployed), it responds `404 { "error": "not_found" }` — before the auth check runs, so a disabled endpoint doesn't even confirm that it exists or that it expects a bearer token. Flip the relevant flag to `"true"` and redeploy when that endpoint is ready to launch; no code changes needed. Each flag can be turned on independently. `problem-report` is gated the same way (the panel's "Report a problem" button shows the "Failed to send" message while it is off). The gate lives in `requireFeatureFlag` in [`_shared.ts`](./api/_shared.ts).

## Database

Run [`schema.sql`](./schema.sql) against your Neon database to create all tables.

| Table                 | Purpose                                                           |
| --------------------- | ----------------------------------------------------------------- |
| `phone_registrations` | One row per phone; holds the GUID used as auth token              |
| `favorites`           | `(guid, user_id)` pairs; one row per favorited user               |
| `notify_log`          | Record of every SMS sent, used for rate-limiting                  |
| `priority_numbers`    | Phones exempt from the daily SMS limit                            |
| `client_init_log`     | Record of every client init telemetry ping                        |
| `account_labels`      | Manual notes labelling Sniffies accounts, keyed by `user_id`      |
| `blocked_reporters`   | Sniffies ids whose reports are silently dropped                   |
| `pending_reports`     | Consolidated bot reports awaiting manual review                   |
| `validated_reports`   | Manually confirmed bot reports; served as the "blocked bots" list |
| `problem_reports`     | Free-text problem reports from the client panel                   |

---

## Endpoints

### `POST /api/save-number`

Registers a phone number and returns its GUID. If the phone is already registered the existing GUID is returned unchanged. The GUID is the client's auth token for all subsequent calls — it should be stored locally.

**Auth:** `Authorization: Bearer <CLIENT_SECRET>`

**Feature gate:** `SAVE_NUMBER_ENABLED=true` (see [Feature gates](#feature-gates))

**Request**

```json
{ "phone": "+15551234567" }
```

**Response**

```json
{ "ok": true, "guid": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" }
```

**Errors**

| Status | `error`         | Meaning                  |
| ------ | --------------- | ------------------------ |
| 400    | `invalid_phone` | Not a valid E.164 number |
| 404    | `not_found`     | Feature gate is off      |
| 500    | `db_error`      | Database failure         |

---

### `GET /api/favorites?guid=<guid>`

Returns the favorites list for the given GUID.

**Auth:** `Authorization: Bearer <CLIENT_SECRET>` (GUID in query param is the ownership credential)

**Feature gate:** `FAVORITES_ENABLED=true` (see [Feature gates](#feature-gates))

**Response**

```json
{
  "ok": true,
  "favorites": [
    {
      "user_id": "abc123",
      "profile_pic_url": "https://...",
      "favorited_at": "2026-01-01T00:00:00Z"
    }
  ]
}
```

**Errors**

| Status | `error`         | Meaning                    |
| ------ | --------------- | -------------------------- |
| 400    | `guid_required` | `guid` query param missing |
| 404    | `not_found`     | Feature gate is off        |
| 500    | `db_error`      | Database failure           |

---

### `POST /api/favorites`

Adds or removes a favorite. Called when the user taps the star on a cruiser's profile.

**Auth:** `Authorization: Bearer <CLIENT_SECRET>` (GUID in body is the ownership credential)

**Feature gate:** `FAVORITES_ENABLED=true` (see [Feature gates](#feature-gates))

**Request**

```json
{
  "guid": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "userId": "abc123",
  "profilePicUrl": "https://...",
  "favorite": true
}
```

Set `"favorite": false` to remove. `profilePicUrl` is optional and only used when adding.

**Response**

```json
{ "ok": true }
```

**Errors**

| Status | `error`                    | Meaning                 |
| ------ | -------------------------- | ----------------------- |
| 400    | `guid_and_userId_required` | Missing required fields |
| 404    | `not_found`                | Feature gate is off     |
| 500    | `db_error`                 | Database failure        |

---

### `POST /api/send-guid`

Texts the GUID to the registered phone number. Used for the recovery flow when the user switches devices.

**Auth:** `Authorization: Bearer <CLIENT_SECRET>` (phone ownership is verified by SMS delivery)

**Feature gate:** `SEND_GUID_ENABLED=true` (see [Feature gates](#feature-gates))

**Request**

```json
{ "phone": "+15551234567" }
```

**Response**

```json
{ "ok": true }
```

**Errors**

| Status | `error`                | Meaning                          |
| ------ | ---------------------- | -------------------------------- |
| 400    | `invalid_phone`        | Not a valid E.164 number         |
| 404    | `not_found`            | Feature gate is off              |
| 404    | `phone_not_registered` | Phone has no registration record |
| 502    | `textbelt_failed`      | Textbelt rejected the send       |

---

### `POST /api/logInit`

Records a client init telemetry ping. Called by the chrome client and the userscript on startup once the user id is known.

**Auth:** `Authorization: Bearer <CLIENT_SECRET>`

**Request**

```json
{ "userId": "abc123", "clientType": "chrome-client", "version": "0.1.0" }
```

`clientType` must be `"chrome-client"` or `"userscript"`.

**Response**

```json
{ "ok": true }
```

**Errors**

| Status | `error`                       | Meaning                             |
| ------ | ----------------------------- | ----------------------------------- |
| 400    | `userId_and_version_required` | Missing `userId` or `version`       |
| 400    | `invalid_client_type`         | `clientType` not a recognized value |
| 500    | `db_error`                    | Database failure                    |

---

### `GET /dashboard`

Server-rendered usage page (also at `/api/dashboard`), computed from `client_init_log`: total/new users (24h/7d/30d), DAU/WAU/MAU, stickiness, week-over-week retention, a 30-day active/new table, breakdowns by client type and version, plus feature totals (phones, favorites, SMS, reports). "Active" means at least one init ping in the window.

**Auth:** none in code. Vercel Authentication is project-wide, so deploy this repo as a second Vercel project (same `server` root and `POSTGRES_URL`) with Vercel Authentication enabled and `DASHBOARD_ENABLED=true`. On the public API project leave `DASHBOARD_ENABLED` unset and the route 404s.

---

### `GET /api/watched-users`

Returns the distinct set of all user IDs that at least one registered phone has favorited. The watcher extension polls this on startup (and periodically) to know which users to watch.

**Auth:** `Authorization: Bearer <WATCHER_SECRET>`

**Response**

```json
{ "ok": true, "userIds": ["abc123", "def456"] }
```

**Errors**

| Status | `error`        | Meaning                       |
| ------ | -------------- | ----------------------------- |
| 401    | `unauthorized` | Missing or wrong bearer token |
| 500    | `db_error`     | Database failure              |

---

### `POST /api/notify`

Fans out an SMS to every phone subscribed to a given user ID. Called by the watcher when a watched user comes online. Respects the per-phone daily SMS limit; phones in `priority_numbers` bypass the limit.

**Auth:** `Authorization: Bearer <WATCHER_SECRET>`

**Request**

```json
{ "userId": "abc123" }
```

**Response**

```json
{ "ok": true, "sent": 2, "total": 2 }
```

`sent` is the number of SMS actually dispatched. `total` is the number of subscribers found. An optional `errors` array is included if any sends failed or were rate-limited.

A 200 with `"sent": 0, "detail": "no_subscribers"` means no one has favorited that user ID.

**Errors**

| Status | `error`                | Meaning                       |
| ------ | ---------------------- | ----------------------------- |
| 400    | `userId_required`      | Missing `userId` field        |
| 401    | `unauthorized`         | Missing or wrong bearer token |
| 500    | `server_misconfigured` | `TEXTBELT_KEY` not set        |
| 500    | `db_error`             | Database failure              |

---

### `POST /api/report`

Reports a profile as a suspected bot. Called from the report button injected into a Sniffies profile panel.

**Auth:** `Authorization: Bearer <CLIENT_SECRET>`

**Request**

```json
{
  "reportType": "bot_suspected",
  "reportedUserId": "abc123",
  "reporterUserId": "def456",
  "message": "optional note, max 500 chars",
  "headlineText": "optional reported profile headline, max 500 chars"
}
```

**Response**

```json
{ "ok": true }
```

Always `{ "ok": true }` on success — including when `reporterUserId` is on the `blocked_reporters`
list, in which case the request is silently dropped (no row written) so a blocked abuser sees a
normal-looking success and gets no signal that anything was suppressed. Multiple reports against
the same `(reportedUserId, reportType)` consolidate into one `pending_reports` row; the same
reporter reporting the same profile twice is a no-op.

**Errors**

| Status | `error`                                      | Meaning                             |
| ------ | -------------------------------------------- | ----------------------------------- |
| 400    | `invalid_report_type`                        | `reportType` not a recognized value |
| 400    | `reportedUserId_and_reporterUserId_required` | Missing required fields             |
| 404    | `not_found`                                  | Feature gate is off                 |
| 500    | `db_error`                                   | Database failure                    |

---

### `POST /api/problem-report`

Stores a free-text problem report from the panel's "Report a problem" button. The contact email is optional and only meant for following up with the sender.

**Feature gate:** `PROBLEM_REPORT_ENABLED=true` (see [Feature gates](#feature-gates))

**Auth:** `Authorization: Bearer <CLIENT_SECRET>`

**Request**

```json
{
  "description": "The filter menu won't open",
  "email": "me@example.com",
  "userId": "694abfeb1cf11f4a71d32027",
  "clientType": "userscript",
  "version": "0.1.0"
}
```

`email` and `userId` are optional. `clientType` must be `"chrome-client"`, `"userscript"` or `"bookmarklet"`. `description` is capped at 2000 characters.

**Response**

```json
{ "ok": true }
```

**Errors**

| Status | `error`                | Meaning                                        |
| ------ | ---------------------- | ---------------------------------------------- |
| 404    | `not_found`            | Feature gate is off                            |
| 400    | `description_required` | Missing or empty `description`                 |
| 400    | `invalid_client`       | `clientType` not recognized, or no `version`   |
| 400    | `invalid_email`        | `email` is not an address, or longer than 254  |
| 400    | `invalid_user_id`      | `userId` is not a 24-character hex Sniffies id |
| 500    | `db_error`             | Database failure                               |

Read them with the `problem reports` query in [`queries.sql`](./queries.sql).

---

### `GET /api/blocked-bots`

Returns every Sniffies user id that has been manually promoted to `validated_reports`. Fetched by
the client on init (and cached for 24h) to build the "blocked bots" filter list.

**Auth:** `Authorization: Bearer <CLIENT_SECRET>`

**Response**

```json
{ "ok": true, "userIds": ["abc123", "def456"] }
```

**Errors**

| Status | `error`        | Meaning                       |
| ------ | -------------- | ----------------------------- |
| 401    | `unauthorized` | Missing or wrong bearer token |
| 500    | `db_error`     | Database failure              |

---

## Manual review workflow

There is no admin UI for reviewing reports (see the TODO's "Future TODO" section). Everything below
is done with direct database access — paste the statements from [`queries.sql`](./queries.sql) into
the Neon console's SQL Editor.

**Reviewing what's still pending:** the `pending reports` query, ordered so the accounts reported by
the most distinct people surface first (the strongest signal).

**Promoting a confirmed bot report:** the `review report` transactions insert a corresponding row
into `validated_reports` (`source_report_id` keeps a pointer back to the `pending_reports` row it
came from) and mark the pending row handled. It's kept, not deleted: `validated_reports` doesn't
carry `reporting_user_ids` or `messages`, so `pending_reports` is the only place that audit trail
(who reported it, and what they said) lives, and `source_report_id` is a foreign key that would
reject deleting a row it still points to anyway. Swap in the `pending_reports.id` you're promoting.

**Blocking an abusive reporter:** `block an abusive reporter` inserts a row into `blocked_reporters`
— `sniffies_user_id` is the only required column, `reason` is a free-text note for whoever's looking
at the table later. Once blocked, that reporter's `/api/report` calls are silently dropped (see
above).
