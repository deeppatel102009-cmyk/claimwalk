# RevenueCat — integrated (2026-10-31)
This file is supposed to serve as a memory to you if you have to interact with user's RevenueCat account via integration proxy at any later point in time.

## Identifiers (from /setup response — copy verbatim)
- rc_project_id: proj744f9807
- apple_app_id: app5b119880f4
- play_app_id: appa0303b0611
- bundle_id / package_name: com.emergent.stridequest.fm9bae
- entitlement_lookup_key: pro
- offering_lookup_key: default
- Packages (package -> product_id, current price):
  - $rc_monthly -> prod706d1c4e82   ($9.99 / P1M, trial: none)
  - $rc_annual  -> prod3a7c4c17e6   ($79.99 / P1Y, trial: none)
- Dashboard: https://app.revenuecat.com/projects/proj744f9807

## App wiring
- SDK init at module scope in app/_layout.tsx; provider + logIn(user_id)/logOut in src/revenuecat.tsx
- Paywall: app/premium.tsx (coded, Test Store confirm sheet, Restore button)
- Gating is client-side only: Premium hides the post-match ad placeholder. Backend has no premium flag.

## Check for project_state in revenuecat status api response. if the project_state is less then project_created, re-fetch RevenueCat playbook via the integration expert tool.
Status check:
`curl -sS -H "$AUTH" "$INTEGRATION_PROXY_URL/internal/revenuecat/projects/e9cecbdb-8fed-4674-9913-db3140f40c3a/status"`

## Later updates to user's products (integration proxy apis ONLY — NEVER call the RevenueCat REST API)
- Change price/duration/trial OR add a package (upsert):
  POST $INTEGRATION_PROXY_URL/internal/revenuecat/projects/e9cecbdb-8fed-4674-9913-db3140f40c3a/products
  body: {"products":[{"package":"$rc_monthly","price":14.99,"currency":"USD","period":"P1M","trial":"P1W","prices":[{"amount_micros":14990000,"currency":"USD"}]}]}
- Remove a package:
  DELETE $INTEGRATION_PROXY_URL/internal/revenuecat/projects/e9cecbdb-8fed-4674-9913-db3140f40c3a/products/%24rc_monthly
- Recover identifiers / repopulate .env: re-run the idempotent /setup call.

## Taking in-app purchases LIVE — store-side steps (USER does these)
- Upload App Store Connect API key (.p8) / In-app purchase key and Google Play service-account JSON in RevenueCat dashboard.
- Set up payment profiles in App Store Connect and Play Console.
- Create matching subscription products in both stores using the SAME product IDs shown in the RevenueCat dashboard.
- Release build -> TestFlight / Play internal testing -> submit for review.
All steps are in the FAQ section of the payments panel.
