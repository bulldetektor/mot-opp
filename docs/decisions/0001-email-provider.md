# 0001 — E-mail provider: Scaleway Transactional Email

- **Status:** accepted
- **Date:** 2026-12-05
- **Context:** spec §8 and §16.0; step 3 plan, Part A
  ([2026-11-29-step-3-email-and-sign-in.md](../superpowers/plans/2026-11-29-step-3-email-and-sign-in.md))

## Context

MøtOpp sends sign-in links (Supabase Auth) and, from step 4, forum e-mail from its own code: invitations,
reminders, confirmations. The spec chose Scaleway Transactional Email (TEM) on price, EU hosting and the
absence of a daily cap. It left one question open: whether delivery events (delivered, bounce, complaint)
come back to the app robustly. If they do not, Resend or Brevo get evaluated again.

A one-session spike on 2026-12-05 tested TEM against the real domain `post.motopp.no`. Its code was
throwaway and lives only on the unmerged branch `spike/email-provider`.

## Evidence

| #   | Question                                     | Result                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Inbox placement and SPF/DKIM/DMARC           | **Gmail:** inbox; SPF, DKIM (`d=post.motopp.no`) and DMARC all `pass`. **Microsoft 365 work tenant** (behind a Check Point inline filter): junk. Microsoft's first hop recorded SPF `pass` but scored the message as spam (`SCL 5`, `CAT:SPM`) before the filter touched it; the later SPF/DKIM `fail` results are relay artefacts, and ARC/compauth passed. The likely cause is reputation: a domain hours old, shared IPs, a bare test message. |
| 2   | Send API id equals the webhook `email_id`    | **Yes.** `POST …/emails` returns `emails[].id`, and every event carries the same value as `email_id`. The `X-Scw-Tem-Message-Id` header is a different id; do not use it.                                                                                                                                                                                                                                                                         |
| 3   | Events reach an HTTPS endpoint on a Worker   | **Yes**, via Topics and Events (SNS-compatible). Subscription confirmation works (GET on `SubscribeURL`). Within ~13 s: `email_queued` and `email_delivered` (250) for a real inbox; `email_mailbox_not_found`, `email_dropped` (550 5.1.1) and `blocklist_created` for a non-existent Gmail address.                                                                                                                                             |
| 4   | Signature verification on Cloudflare Workers | **Yes.** SNS `SignatureVersion 1` (SHA1withRSA). Verified on workerd with `@peculiar/x509` (needs the `reflect-metadata` polyfill) and WebCrypto: certificate host pinned to `messaging.s3.fr-par.scw.cloud/fr-par/sns/`, chain checked against Scaleway's `sns-trust-chain.pem`. Real events verify; a tampered `Message` fails. About 45 ms CPU; spike bundle 85 KiB gzipped.                                                                   |
| 5   | Supabase Auth through TEM SMTP               | **Yes.** Hosted Auth with custom SMTP (`smtp.tem.scaleway.com:587`) delivered to Gmail inbox, SPF and DKIM `pass`, sender `MøtOpp <no-reply@post.motopp.no>`. These e-mails also appear in the TEM webhook stream.                                                                                                                                                                                                                                |
| 6   | Limits for one send to ~150 members          | Essential plan: 300 e-mails/month included, then €0.00025 per e-mail, max 5 domains, 1 webhook per domain. No hourly cap in Scaleway's docs (removed 2023); new accounts may get stricter limits, so the first large send should be watched.                                                                                                                                                                                                      |

## Decision

Use **Scaleway Transactional Email** (Essential plan, `fr-par`) for both Supabase Auth (SMTP) and the app's
own e-mail (HTTP API), with delivery events through **Topics and Events → HTTPS → our Worker**, verified by
SNS signature. Resend and Brevo are not evaluated further now.

## Consequences for step 4

- **Webhook authentication:** verify the SNS signature as in the spike. Pin the certificate host and path,
  embed Scaleway's trust chain in the code (valid to 2032) instead of fetching it per message, and cache
  signing certificates by URL. Also keep a long random secret in the subscription path as a second layer.
  Handle `SubscriptionConfirmation` by fetching `SubscribeURL` only when its host is
  `sns.mnq.fr-par.scaleway.com`.
- **`email_log.provider_message_id`** = the id from the send API response; match events on `email_id`.
- **Event mapping:** `email_delivered` → delivered; `email_mailbox_not_found` / `email_dropped` /
  `email_blocklisted` → hard bounce (membership `unsubscribed` with `status_reason`); `email_spam` →
  complaint; `email_deferred` → no state change.
- **Personal data:** events carry the recipient address and all headers. Store only what `email_log` needs;
  never log raw events.
- **Blocklist:** TEM blocklists bounced addresses automatically. Deleting a person's data (spec §10) must
  also remove their address from the TEM blocklist through the API.
- **One webhook per domain** on Essential: one subscription receives all event types.
- **Deliverability at Microsoft:** expect junk placement at first. Before the first real send:
  `List-Unsubscribe` (planned), real content and footer, gradual volume, register the domain in Microsoft
  SNDS, and re-test against a personal outlook.com address. Move DMARC from `p=none` to `quarantine` after
  a clean period (spec §8).
- **Separate keys:** one IAM application for the app's API sending and webhook setup, a separate one with
  Transactional Email permission only as the Supabase SMTP password.

## Undoing it

`EmailSender` (step 4) isolates the provider: a switch means a new sender implementation, a new webhook
adapter, new DNS records for `post.motopp.no` and new SMTP settings in Supabase. No other code changes.
