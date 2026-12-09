## Hub and automation (already live)

- **Norn v3 continuation snapshots.** Replaces ledger-replay `~key` requirements with algebraic effects and serializable multi-fiber continuation snapshots, allowing clean composition and seamless upgrades for running page programs.
- **Dedicated evaluation trace ledger and generalized app facts.** Moves `work` traces out of channel message rows into `data.block_evaluation_traces`, generalizes in-place app fact upserts across GitHub, Vercel, Sentry, Stripe, and App Store Connect, and adds parallel multipart SHA-256 chain verification on uploads.
