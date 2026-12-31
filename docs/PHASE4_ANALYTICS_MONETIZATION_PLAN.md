# ToolSpear Phase 4: Analytics, Consent Compliance, Pro Architecture & Monetization Plan

**Document Status:** Architecture & Integration Blueprint (Ads and Payments NOT Active)
**Last Reviewed:** 2026-12-06

---

## 1. Privacy-Friendly Analytics Evaluation & Selection

### Candidate Comparison: Umami vs. Plausible

| Criterion | Umami (Selected Primary) | Plausible (Supported Secondary) |
| --- | --- | --- |
| License & Hosting | MIT open-source; self-hostable on Node + Postgres/MySQL, plus free Hobby tier on Umami Cloud. | AGPLv3 Community Edition; self-hosting requires Docker + ClickHouse + Postgres, managed cloud is paid-only. |
| Tracker Size & Cookies | ~2 KB `script.js`; cookieless by default; respects DNT and avoids cross-site user profiling. | ~1 KB `script.js`; cookieless by default; GDPR-oriented default aggregation. |
| Custom Event API | `window.umami.track(eventName, props)` with structured key/value properties (ideal for tool IDs, categories, error enums, formats). | `window.plausible(eventName, { props })` supports flat key/value props seamlessly. |
| SPA + Consent Control | Supports `data-auto-track="false"` so route changes and events only dispatch when explicit user consent is granted. | Supports `script.manual.js` or dynamic script injection strictly after opt-in consent. |

### Decision
- **Primary Selected Solution:** **Umami** (`VITE_ANALYTICS_PROVIDER=umami` with `VITE_UMAMI_SCRIPT_URL` & `VITE_UMAMI_WEBSITE_ID`).
- **Supported Alternative:** **Plausible** (`VITE_ANALYTICS_PROVIDER=plausible` with `VITE_PLAUSIBLE_SCRIPT_URL` & `VITE_PLAUSIBLE_DOMAIN`).
- Legacy `VITE_GA_MEASUREMENT_ID` remains only as an optional fallback when explicitly set, and is not recommended for privacy-first telemetry.
- **No external analytics script is loaded in default builds** until configured and consented to by the user.

### Strict Data Minimization Contract (`src/analytics/privacyFilter.ts`)
- **Allowed Event Names:** `page_view`, `tool_opened`, `tool_processing_started`, `tool_processing_succeeded`, `tool_processing_failed`, `download_completed`.
- **Allowed Properties:** `path` (normalized canonical path without query string/hash), `toolId`, `category`, `outputFormat` (short normalized extension token like `pdf`, `png`, `zip`), `errorCode` (coarse enum such as `invalid_file`, `size_limit`, `encrypted_pdf`, `network_error`, `unsupported_script`, `validation_error`, `processing_error`).
- **Strictly Prohibited:** Uploaded files, original filenames, file contents, user text inputs, IP storage in client telemetry, browser fingerprinting, email addresses, passwords.

---

## 2. Consent, EEA/UK/Switzerland & IAB TCF v2.2 Requirements

1. **Current Consent Behavior (`src/consent/`):**
   - `essential`: Always active (`toolspear-theme`, `toolspear-consent-v1` with 180-day retention).
   - `analytics`: Defaults to `false`. Blocks optional script injection and local telemetry aggregation (`toolspear-analytics-agg-v1`) until explicitly enabled. Revoking consent removes injected scripts and clears stored session aggregates immediately.
   - `advertising`: Defaults to `false`. Controls future ad-tech script eligibility.
2. **Critical Compliance Notice for Google Advertising:**
   - ToolSpear's custom consent banner handles pre-launch preferences cleanly, **but does NOT satisfy Google's certified CMP requirements**.
   - Before activating Google AdSense or serving personalized/non-personalized Google ads to users in the **EEA, UK, or Switzerland**:
     1. Integrate a **Google-certified Consent Management Platform supporting IAB TCF v2.2** (such as Google AdSense's built-in Privacy & Messaging CMP, Cookiebot, Usercentrics, or Didomi).
     2. Implement **Google Consent Mode v2** default signals (`ad_storage`, `ad_user_data`, `ad_personalization`, `analytics_storage` defaulting to `'denied'` in EEA/UK/CH until CMP callback signals consent).
     3. Replace or bridge the custom modal with the certified CMP API (`__tcfapi`) and reflect its vendor/purpose list in the Privacy Policy and Cookie Policy.

---

## 3. Google AdSense Readiness & Safe Integration Steps

AdSense is **intentionally NOT installed** yet, and **no visible advertisement placeholder or empty container is rendered in the UI** until advertising is actually activated. Future structural placement rules are defined cleanly in code:
- **Safe Placement Zones (`src/monetization/adPlacementSpec.ts`):**
  - `directory-bottom-leaderboard` (`728x90` desktop / `320x50` mobile reserved min-height) placed below directory link grids.
  - `tool-below-content-banner` placed inside `<ToolSeoContent />` below FAQs and related tools, **well below** upload zones, settings panels, Convert/Process buttons, and Download buttons.
- **Disallowed Screens (Policy Safe):** Ad slots are blocked on `/about`, `/contact`, `/privacy-policy`, `/terms`, `/cookie-policy`, `/pro`, `/404`, and `/__internal/*`.
- **CLS Prevention:** Fixed `min-height` CSS variables prevent cumulative layout shifts once real ad creatives hydrate.
- **Integration Checklist When Ready to Activate:**
  1. Ensure public domain (`SITE_URL`), verified contact email (`VITE_CONTACT_EMAIL`), Privacy Policy, Terms, and Cookie Policy are deployed on HTTPS.
  2. Integrate Google-certified IAB TCF v2.2 CMP for EEA/UK/Switzerland traffic.
  3. Add `ads.txt` to `public/ads.txt` with publisher ID.
  4. Register AdSense script via `src/consent/scriptController.ts` under `category: 'advertising'`, add approved AdSense / CMP origins to `Content-Security-Policy` in `public/_headers`, `vercel.json`, and `vite.config.ts`, and mount ad slot components using the placement rules in `src/monetization/adPlacementSpec.ts` when `adsEnabled` is switched on.
  5. Note: Google AdSense approval depends on Google's independent publisher review; approval and revenue levels cannot be guaranteed.

---

## 4. ToolSpear Pro Subscription & Business Partnership Roadmap

### A. Subscriptions (`src/monetization/proArchitecture.ts`)
- **Free Tier Preserved:** All 41 client-side tools remain fully accessible without accounts or paywalls.
- **Planned Pro Tier Capabilities:** Expanded multi-file batch queues (images/PDFs), larger upload limits backed by optional cloud/streaming workers, saved conversion/branding presets, completely ad-free layout (`shouldRenderAdContainersForPlan`), and dedicated server worker priority queues where backend processing applies.
- **Implementation Requirements Before Activation:**
  1. Payment gateway integration (Stripe Checkout / Customer Portal or Lemon Squeezy Merchant-of-Record) with webhook signature verification.
  2. Lightweight auth + signed entitlement token / JWT issued only after verified active subscription status.
  3. Server-side processing workers for large PDF/image jobs exceeding comfortable single-tab browser RAM.

### B. Optional Business Partnerships & Licensing
- **White-label / Team Seats:** Self-hosted internal tool deployments for schools, agencies, and legal/finance teams wanting zero external network traffic.
- **Affiliate / Relevant SaaS Links (Non-Deceptive):** Optional clearly labeled "Sponsored" links on relevant documentation pages (never disguised as Download or Convert buttons, `rel="sponsored noopener"`).
- **Precondition:** Configure `VITE_BUSINESS_EMAIL` before launch so partnership inquiries route to a monitored company mailbox on `/contact`.
