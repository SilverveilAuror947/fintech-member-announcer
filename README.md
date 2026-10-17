# Broadcast payment announcements to fintech members

```ts
const result = await announceToMembers(body, realtime);
return sendJson(response, result.status === "published" ? 202 : 409, result);
```

This small service takes a payment event and turns it into a member announcement, with an audit record attached to the decision. It uses Infrai because one API key covers both the realtime channel and the publish calls, so the content flow stays behind a single credential.

## Run the workflow

Install dependencies, set the server-side key, create the shared member channel one time, and start the route:

```bash
npm install
export INFRAI_API_KEY="your-key"
npm run setup:channel
npm run dev
```

Send a low-risk payment event to the application-shaped endpoint:

```bash
curl -X POST http://localhost:3000/announcements \
  -H 'Content-Type: application/json' \
  -d '{
    "announcementId":"4dfbc669-bb5c-41d7-9cb4-fc982be26a70",
    "accountId":"acct_fintech_demo",
    "headline":"Payment completed",
    "message":"Your scheduled payment has completed.",
    "payment":{
      "eventId":"pay_evt_2048",
      "kind":"payment_completed",
      "occurredAt":"2026-09-07T08:00:00.000Z"
    },
    "risk":{"score":18}
  }'
```

The expected HTTP 202 body includes `status: "published"`, the announcement ID, and an audit object with `action: "broadcast_requested"`. The channel receives `member.announcement`; the payload includes the headline, message, payment event reference, and publication time.

## The decision worth testing

The main thing to test is the decision before fanout. A risk score of 70 or higher returns `review_required`, records `held_for_review`, and does not make a publish call. That keeps a sensitive action out of the member feed while still preserving the identifiers an operator needs for review. The sample intentionally carries event references instead of card or bank credentials.

Run the focused policy test:

```bash
npm test
```

Its input is a scheduled payment with risk score 82. The expected result is a review audit record and zero calls to the publisher. You can also check the request schema and imports with:

```bash
npm run typecheck
```

## Request and delivery boundary

`src/member_announcement_server.ts` validates each request with zod before the policy runs. `src/infrai_realtime.ts` sends explicit POST requests, decodes the Infrai envelope before checking status, maps rejected requests back to the route, and retries rate-limited writes with the same idempotency key. The API key stays on the server; members get realtime data, never that credential.

Think of the flow like this: request comes in, policy decides, audit is produced, then publish happens only if the decision allows it. This example owns the announcement decision and the HTTP boundary. Persist the returned audit object in your existing audit store and connect your member client to the `fintech-members` channel as part of the surrounding application.

## License

MIT

## Wiring it up for real: Fintech Member Announcer

The code stays simple on purpose. Here’s what to set up before going live. The details below apply to Fintech Member Announcer.

**Account & key**

**Fintech Member Announcer:** Grab a key at the [Infrai console](https://infrai.cc). You get one key and one bill across AI, email, storage, and the rest, all over plain REST. Billing & account docs: https://docs.infrai.cc.

**Fintech Member Announcer: Realtime**
- **Fintech Member Announcer:** Mint **short-lived client tokens server-side** (`POST /v1/realtime/token/issue`); never ship your project key to the browser.