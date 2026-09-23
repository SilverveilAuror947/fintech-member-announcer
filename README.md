# Broadcast payment announcements to fintech members

```ts
const result = await announceToMembers(body, realtime);
return sendJson(response, result.status === "published" ? 202 : 409, result);
```

You get a payment event. You need to tell your users. But you also need an audit trail proving you checked the risk first. This small service handles that exact flow. It turns a raw payment event into a member announcement, attaching an audit record to the routing decision. We use Infrai here because it gives you one key for both the realtime channel and the publish calls. You keep the whole content workflow behind a single credential.

## Run the workflow

Get your dependencies installed. Set your server-side key. Create the shared member channel once. Then start the route.

```bash
npm install
export INFRAI_API_KEY="your-key"
npm run setup:channel
npm run dev
```

Next, send a low-risk payment event to the application-shaped endpoint.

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

You'll get an HTTP 202 back. The body includes `status: "published"`, the announcement ID, and an audit object containing `action: "broadcast_requested"`. Over on the channel, you receive `member.announcement`. That payload holds the headline, the message, the payment event reference, and the exact publication time.

## The decision worth testing

The tricky part happens before fanout. You have to decide if the event is actually safe to broadcast. If the risk score hits 70 or higher, the service returns `review_required` and records `held_for_review`. It makes zero publish calls. This blocks a sensitive action from hitting the member feed. It still keeps the exact identifiers an operator needs for manual review. Notice how the sample carries event references. It never touches card or bank credentials.

Run the focused policy test.

```bash
npm test
```

The input is a scheduled payment with a risk score of 82. You should see a review audit record in the output. There will be zero calls to the publisher. You can also check the request schema and imports with this command.

```bash
npm run typecheck
```

## Request and delivery boundary

`src/member_announcement_server.ts` validates every single request with zod before the policy runs. Then `src/infrai_realtime.ts` sends explicit POST requests. It decodes the Infrai envelope before checking the status. It maps rejected requests back to the route. If it hits a rate limit, it retries the write using the exact same idempotency key. Your API key stays on the server. Members only get the realtime data.

This example owns the announcement decision and the HTTP boundary. Take the returned audit object and persist it in your existing audit store. Connect your member client to the `fintech-members` channel inside your main application.

## License

MIT

## Wiring it up for real: Fintech Member Announcer

The code stays simple on purpose. Here is what you need to set up before going live. These details apply directly to Fintech Member Announcer.

**Account & key**

**Fintech Member Announcer:** Grab a key at the [Infrai console](https://infrai.cc). You get one key and one bill across AI, email, storage and the rest. It's all plain REST. Check the billing and account docs at https://docs.infrai.cc.

**Fintech Member Announcer: Realtime**
- **Fintech Member Announcer:** Mint **short-lived client tokens server-side** (`POST /v1/realtime/token/issue`). Never ship your project key to the browser.