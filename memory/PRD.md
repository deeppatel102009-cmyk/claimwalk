# StrideQuest — PRD

## Original problem statement
Build a mobile-first walking and exploration game (StrideQuest): walk (verified or demo steps) → explore a map of collectibles and territories → challenge other players → earn XP, coins, badges and rankings → spend coins on upgrades, cosmetics and partner rewards. The app needs: a dark navy and green premium look; tabs for Home, Explore, Challenges, Leaderboard and Profile; demo mode clearly labeled; anti-cheat; family accounts; ads only after a finished match; a subscription that removes ads; and privacy (no exact location, no messaging between adults and children).
Follow-ups: audit and make the full demo playable end to end. Added ChatGPT (match recap), PayPal (asked about, never answered, not built) and RevenueCat (subscriptions).

## User choices
- Sign-in: Emergent-managed Google AND email/password (both built)
- Tabs: Home, Explore, Challenges, Ranks(Leaderboard), Profile. The shop opens from the Home coin pill and from Profile.
- AI: Match recap, using the Emergent LLM key (OpenAI gpt-5.6-terra)
- Subscription: Emergent-managed RevenueCat (entitlement `pro`; $9.99 monthly, $79.99 annual)

## Architecture
- Backend: FastAPI in `server.py` with the static sample data in `game_data.py`, plus MongoDB collections: users, user_sessions, players, activity, matches, shop_stock, reports, login_attempts.
- Auth: opaque server-side session tokens (7 days) for both Google and password users. Passwords use bcrypt. Login lockout is keyed by email + rightmost IP from X-Forwarded-For. Demo account is seeded from .env.
- Game rules run on the server:
  - Walking range = steps × 0.75 m.
  - Match state machine with sample opponents, plus anti-farming rules.
  - Claims, quests and match rewards are atomic and can only be collected once; shop redemptions use a request_id so repeats are ignored.
  - Demo-step cooldown and daily cap; activity anomaly signals are logged only, never auto-punished.
- Frontend: Expo Router with protected stacks and react-query. Theme lives in `src/theme.ts` and shared UI in `src/components/ui.tsx`. RevenueCat code is in `src/revenuecat.tsx`.

## Implemented (2026-10)
- Home dashboard, simulated Explore map (claim, discovery animation, area ownership), Activity (demo steps), five challenge modes (invite, send, accept, live, fast-forward, results, collect), Leaderboard (global, friends, weekly), Shop (6 categories, mock vouchers), HQ (modules, territory upgrades, coin vault), Profile (avatar, frames, badges), Settings (notifications, privacy, report form, reset demo, delete account), Family (mock), Partner concept page.
- AI match recap (cached, 20 per day, atomic lock that expires after 90s)
- RevenueCat Premium paywall (Test Store in preview) with restore; Premium hides the post-match ad placeholder.
- Tested in iterations 1-3: everything passed.
- In-app Privacy Policy and Terms of Use screens (`/legal`), linked from the paywall and Settings, for store review. Deployment health check: ready to publish (warnings only).

## Backlog
- P0: Real step data (Android Health Connect / HealthKit) in a native build; real GPS with permission and coarse-location privacy
- P1: Real multiplayer (friend invites between real accounts), server-verified scores, real ad SDK, store products for RevenueCat
- P1: Real partner rewards dashboard; compliant parental consent process
- P2: PayPal (awaiting the user's answer; not for digital goods inside the store app), territory raids, push notifications (only if requested)
