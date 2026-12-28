# Feedback deployment

Before publishing the feedback link, apply both migrations in supabase/migrations to the RSVP project and verify the scheduled cleanup is active. Set the recipient addresses and rate secret in Vault and the two Resend settings in Edge Function secrets in the Supabase dashboard, never in the Pages repository.

- FEEDBACK_ELMA, FEEDBACK_NICK, FEEDBACK_RAJIV each hold one private team email address.
- FEEDBACK_FROM holds a verified sender address. RESEND_API_KEY needs sending permission.
- FEEDBACK_RATE_SECRET holds a random secret of at least 32 bytes.

Deploy using `supabase functions deploy feedback --project-ref dlgryeefywbqojjhutde`. Keep JWT verification enabled. The form uses the project’s public anonymous key. Verify the gateway sets and overwrites CF-Connecting-IP before enabling. Missing client IP or credentials block delivery.

Run `node --test tests/feedback.test.mjs` for offline checks. Before launch, use test inboxes to verify single and team delivery, the first line, and HTTP 429 on the fourth valid submission from one IP within 60 minutes. Restore production secrets before publishing.

The application stores only keyed IP tokens and attempt timestamps, removed within about 65 minutes by the scheduled job. Failed provider calls also consume a slot. Review provider and gateway retention settings separately. Messages pass through Resend and remain in recipient mailboxes. For individual submissions, share only a manually anonymised summary with the other team members.
