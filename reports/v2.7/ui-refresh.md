# V2.7 UI refresh (feature/v2.7-llm)

## Design and implementation

- Warm ivory / sage palette, high-contrast cards, responsive grid (default) and legacy rediscovery space (optional).
- Real four-type counts, current/previous/expired state filters, library search and sort; no fake record counts or trends.
- Workspace, library, session-only conversation log, record activity and irreversible deletion records, with responsive mobile navigation.
- Multiline composer (Enter sends, Shift+Enter inserts newline); examples populate editable input rather than submit automatically. Voice draft preserved.
- AI setup in a modal; the access token remains in the page session. Connection status distinguishes configured-but-unverified, provider response and failure.
- Pending structured proposals, related current-state comparison (not a policy prediction), confirmation/cancellation/revision and explicit supplement. Confirmations still use the original guarded orchestrator. Evidence links to nondeleted memory details; no fabricated model metrics or answer sources.
- Detail drawer shows linked versions (explicit supersedes IDs only), source text and correction via a new composer turn. No direct store patch. Delete still uses Write Policy; because deleting an active state with historical versions could revive an earlier location, the UI blocks that action until historical scope is handled. Deletion is irreversible; no misleading trash recovery.
- No changes to the rule engine, LLM provider, schemas, retrieval, localStorage key, or frozen evaluation baselines.

## Verification

- Existing suite: 278 tests passed.
- UI tests: 15 tests passed (pure filtering/version/rendering plus mocked UI and AI outcomes); total 293.
- Capacitor static export and local HTTP smoke: HTML/CSS/JS 200, /.env 404, unconfigured AI endpoint 503.
- Mocked AI display tests are not live LLM tests. Browser/device visual acceptance and real DeepSeek integration require a configured preview.
- Default management mode hides the legacy spatial animation until the user selects Space. Native shake/voice and mobile keyboard behavior still need device QA.

## Local review

```bash
git switch feature/v2.7-llm
npm test
npm run dev
# http://127.0.0.1:3000/
```

AI mode is opt-in. Configure the server according to .env.example; enter only the separately configured access token in Settings. Keep the provider API key server-side. Do not merge main until preview acceptance.
