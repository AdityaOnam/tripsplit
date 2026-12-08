<div align="center">

<img src="public/icon.svg" alt="TripSplit logo" width="88" height="88" />

# TripSplit

**Plan the route together. Split every rupee fairly. Settle up in the fewest payments.**

[![Live](https://img.shields.io/badge/live-tripsplit--six--gilt.vercel.app-f11f4c?style=flat-square&logo=vercel&logoColor=white)](https://tripsplit-six-gilt.vercel.app)
![Next.js](https://img.shields.io/badge/Next.js-16-000?style=flat-square&logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Firebase](https://img.shields.io/badge/Firestore-realtime-ffca28?style=flat-square&logo=firebase&logoColor=black)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![CI](https://github.com/AdityaOnam/tripsplit/actions/workflows/ci.yml/badge.svg)](https://github.com/AdityaOnam/tripsplit/actions/workflows/ci.yml)
![Tests](https://img.shields.io/badge/tests-28_unit_·_30_rules-2ea44f?style=flat-square&logo=vitest&logoColor=white)

[**Live demo**](https://tripsplit-six-gilt.vercel.app) · [Vertical & approach](#chosen-vertical) · [Features](#features) · [How the money works](#how-the-money-works) · [Architecture](#tech-stack-and-architecture) · [Quality](#quality) · [Run locally](#run-locally)

</div>

---

TripSplit is a real-time group trip planner and expense splitter. It handles friends who join late or leave early, so each person pays only for the days they were on the trip.

```text
$ open https://tripsplit-six-gilt.vercel.app   →   "Try the live demo"
```

You get your own copy of a 6-day Rajasthan trip (Delhi → Jaipur → Ajmer → Pushkar → Udaipur), with you as the admin. It comes with four members (Neha joins on Day 4), ten expenses including a per-leg cab split, and one settlement already recorded. No sign-up needed. Share the invite code from **Members** to open the trip on a second device and watch changes sync live.

Built solo for the **GDG IIT Patna × Hack2Skill** hackathon.

---

## Chosen vertical

**TripSplit: group trip planning and expense splitting.** The persona is a group of college friends on a budget road trip, where people join late, leave early and pay for different things along the way.

## Approach and logic

1. **Context first.** Every member has dated presence intervals, and every expense has a date. When you add an expense, TripSplit decides who is included from who is on the trip that day, so a friend who joins on Day 4 is not charged for the Day 1 hotel. Per-leg route splits charge only the people on that leg.
2. **Exact money.** All amounts are integer paise. Shares use largest-remainder apportionment, so they always add up to the total ([details](#how-the-money-works)).
3. **Fewest payments.** Settle-up finds the minimum number of transfers with an exact bitmask DP for up to 16 people with non-zero balances, and falls back to greedy above that.
4. **Smart assistant.** Each stop gets Gemini suggestions (must-see, local food, getting around, next-leg tip) built from the trip's own context: the stop, where you arrive from, travel mode, nights and month. Place search corrects misspellings ("muzzafarfur" → Muzaffarpur), and each stop shows live weather and travel time estimates.
5. **Shared, live state.** Firestore listeners sync every phone within a second; versioned transactions catch edit conflicts, and security rules enforce roles and membership on the server.

**How it works for a user:** open the demo or create a trip → share the invite code → plan the route together → log expenses as you go → see live balances → settle up with UPI links.

## Assumptions

- Money is tracked in **INR**. Foreign-currency expenses are converted at the rate on the day they're added, and that rate is frozen.
- Presence is decided by **calendar date in the trip's timezone** (default `Asia/Kolkata`), not by the hour.
- Everyone enters as a **guest** (Firebase anonymous auth); a trip is shared by its invite code. Clearing browser data on a device loses that guest identity.
- **AI suggestions are advisory only.** They never touch money, and when Gemini is unavailable the app shows an offline fallback.
- Travel times come from OSRM road routing, or a speed heuristic when it's unreachable, so they're estimates.
- Payments happen outside the app through UPI; TripSplit records the settlement but never moves money.

## Screenshots

| Overview | Route | Expenses |
|---|---|---|
| ![Trip overview](docs/screenshots/overview.jpg) | ![Route editor](docs/screenshots/route.jpg) | ![Expenses](docs/screenshots/expenses.jpg) |

| Settle up | Landing |
|---|---|
| ![Settle up](docs/screenshots/settle.jpg) | ![Landing page](docs/screenshots/landing.jpg) |

---

## Features

### Problem-statement checklist

- [x] **Collaborative trip planner.** Everyone in a trip shares live Firestore listeners (`src/lib/useTrip.tsx`). An edit on one phone shows up on the others within about a second.
- [x] **Multi-stop routes.** Origin, any number of stops, and a destination. Tap **+** on a leg to insert a stop between two others, drag to reorder (dnd-kit), and remove with undo (`/t/[id]/route`).
- [x] **Travel mode per leg.** Car, cab, bus, train, flight, bike, walk or ferry. The mode is stored on the stop the leg arrives at. Each leg shows its distance and duration, and the map draws flights as dotted arcs.
- [x] **Join and leave mid-trip.** People join with a 6-character code or invite link (`/join`, `/join/[code]`), and the join date is recorded. **Leave trip** closes the member's presence interval, and a member who left can rejoin later. Admins can also add members who haven't opened the app yet.
- [x] **Admin and Member roles.** Admins manage members, roles and join/leave dates, rotate or pause the invite code, and close or reopen the trip. The UI won't let you demote the last admin, and the security rules enforce the role checks.
- [x] **Equal and exact splits.** Plus **shares** and **route** splits (see Extras). For exact splits, the shares must add up to the total to the paisa before you can save.
- [x] **Fair to late joiners and early leavers.** By default, an expense includes only the people present on its date. People outside their dates are greyed out with the reason ("Joined …", "Left after …"), and only an admin can include them as an override.
- [x] **Exact rounding.** All amounts are integer paise, split by largest-remainder apportionment, so the shares always add up exactly to the total.
- [x] **Live balances.** Balances are recomputed from the expenses and settlements on every snapshot. They are never stored, so they can't drift (`/t/[id]/balances`).
- [x] **End-of-trip analytics with charts.** On `/t/[id]/insights`: spend by category, a day-by-day stacked chart, paid vs consumed per person, the per-day average and the biggest expenses (Recharts).
- [x] **Minimal-transaction settlement.** An exact optimum for up to 16 people with non-zero balances (see below). Payments are recorded as settlements, which can be undone.
- [x] **Responsive UI.** Mobile-first, with bottom sheets on phones and a side-by-side map and panel layout on desktop.
- [x] **Live public URL, GitHub repo with README and `.env.example`, and a pre-filled demo trip.** The demo trip is seeded by `src/lib/demo.ts`.

### Extras

- **Satellite route map with photo pins.** Esri World Imagery tiles with a place-label overlay. Each stop's pin shows a photo of the place (Leaflet + react-leaflet).
- **Scroll-linked camera and trip replay.** Scrolling the itinerary flies the map to the stop in view. **Replay trip** flies through the stops one by one.
- **Weather per stop.** Current conditions and a 7-day forecast from Open-Meteo.
- **Destination photos.** From the Wikipedia REST summary API, cached in `localStorage`. Places without a photo get a gradient.
- **Road distances.** From OSRM, with a great-circle fallback based on mode speeds when OSRM is unavailable, and for flights and ferries.
- **Place search with typo tolerance.** Typing a stop or trip end suggests the closest real places as you go, with state and country to tell same-name towns apart. A badly misspelt name gets a "Did you mean" list ("muzzafarfur" → Muzaffarpur, Bihar). Picking one saves its exact coordinates; a name typed without picking is geocoded with Nominatim (OpenStreetMap), and the results are cached.
- **Multi-currency.** An expense can be entered in a foreign currency. It's converted at that day's Frankfurter (ECB) rate, and both the original amount and the rate are stored with the expense.
- **Shares and route splits.** A shares split divides an expense by integer weights. A route split is for shared cabs: each leg's cost (weighted by distance) is split among the people on board for that leg. In the demo, Karan gets off at Ajmer, so he doesn't pay for Ajmer → Pushkar.
- **UPI payments.** Each suggested payment has a `upi://pay` deep link and a QR code, using the payee's UPI ID. You can also share a plain-text settlement summary.
- **CSV export and print.** Insights can be downloaded as CSV, or printed or saved as PDF with a print stylesheet.
- **Offline persistence.** Firestore's persistent multi-tab cache queues writes while offline and sends them on reconnect. A status indicator shows Offline, Saving… or Synced.
- **Conflict handling.** Edits use optimistic locking. If someone else saved first, you choose **Keep theirs** or **Overwrite**.
- **No sign-up.** Everyone is a guest (Firebase anonymous auth), so evaluators and friends get straight in. Each guest still has their own uid, which the roles and security rules are built on. Optional Google sign-in (`NEXT_PUBLIC_GOOGLE_SIGNIN=1`) links the guest account with `linkWithPopup`, keeping the same uid and therefore the same trips.
- **AI travel tips (Gemini).** Each stop can show tips: must-see places, local food, getting around and the next leg. These come from the server route `/api/suggest`, which is rate-limited, times out after 12 s and fails gracefully. It needs `GEMINI_API_KEY`; without one, the panel says AI is unavailable and shows fallback links instead. AI is used for tips only. All money maths is deterministic code.
- **Live activity and presence.** The activity log is append-only. Changes made by other people appear as toasts. A 45 s heartbeat powers the "N live" indicator.
- **Dark mode.** A light/dark toggle in Settings, saved per device.

---

## How the money works

All the money logic is pure TypeScript in `src/lib/money/`, with no Firebase or UI code, and it is covered by `money.test.ts`.

### 1. Integer paise

Every amount is an integer in the currency's minor unit (paise for INR). User input such as `1,240.5` or `1200+450` is parsed straight into integers without going through floats (`parseAmount`). Input with too many decimal places is rejected.

### 2. Largest-remainder apportionment

`apportion(total, weights)` uses the Hamilton method:

1. Give each person `floor(total × w / W)`. This uses BigInt, so there is no overflow.
2. Hand out the leftover paise one at a time, to the largest remainders first. Ties go to members in a fixed order.

So ₹100 split three ways is `3334 + 3333 + 3333 = 10000` paise, and the shares always add up exactly to the total. The test suite checks this with 2,000 random cases. Equal, shares and route splits all use `apportion`. Exact splits must add up to the total, or they are rejected.

### 3. Presence intervals: who is charged

Each member has a list of inclusive presence windows: `intervals: [{ from, to | null }]`. A member who leaves and rejoins gets a second interval.

```
isActiveOn(member, date) = some interval has  from <= date  and  (to == null or date <= to)
```

When you add an expense, its default participants are everyone active on the expense date.

**Example (the demo trip):** Aman, Riya and Karan start on Day 1. Neha joins on Day 4.

| Expense | Day | Split among | Neha pays |
|---|---|---|---|
| Jaipur hotel ₹9,000 | 1 | Aman, Riya, Karan (₹3,000 each) | ₹0 |
| Scooter rental ₹1,200 | 4 | all four (₹300 each) | ₹300 |

To include someone outside their dates, an admin has to override, and the expense records the override in `overridden`. The security rules block backdating your own join or leave date, which means nobody can dodge an expense that has already been added.

### 4. The ledger

```
net(member) = paid − consumed + sent − received
```

- `paid`: the total of the expenses this member paid for.
- `consumed`: this member's share of the expenses.
- `sent` / `received`: settlement payments.

A payer's own share cancels out. If you pay ₹300 and your share is ₹100, you get ₹200 back. The nets always add up to exactly 0, which the tests check over 300 random trips. Deleted expenses and settlements are skipped.

### 5. Fewest transfers

With `n` people holding non-zero balances, any settlement needs at least `n − k` transfers, where `k` is the largest number of groups the people can be split into such that each group's balances add up to zero. A plan with exactly `n − k` transfers always exists. Finding `k` is NP-hard (Verhoeff 2004), but trip groups are small:

```
dp[mask] = max over i in mask of dp[mask \ {i}]  +  (sum[mask] == 0 ? 1 : 0)
```

- **n ≤ 16:** an exact bitmask DP over all subsets, `O(2^n · n)`. The groups are rebuilt from the DP table, and each group is settled with `|group| − 1` transfers.
- **n > 16:** a greedy fallback (the largest debtor pays the largest creditor), which uses at most `n − 1` transfers.
- The output is deterministic, because ties break on member id. Debt cycles such as A→B→C→A cancel out, since only net balances are used.

**Why the exact method matters** (a case from the test suite): with balances `{+5, +4, −4, −3, −2}`,

- **Greedy needs 4 transfers:** 5←4, 4←3, 1←2, 1←1.
- **The optimum is 3:** `{+4, −4}` is one transfer, and `{+5, −3, −2}` is two.

The tests also check that, over random inputs, the DP never uses more than `n − 1` transfers or more than greedy, and that it always settles everyone to zero.

---

## Real-time collaboration and concurrency

- **One document per stop, expense, settlement and member.** Two people editing different things never overwrite each other. There are no shared arrays that could be lost in a write race.
- **Fractional order keys.** A stop's position is a string key (`fractional-indexing`). Inserting or moving a stop rewrites only that one document. A random suffix keeps two people who insert into the same gap at the same moment from getting the same key.
- **Optimistic locking.** Stops and expenses carry a `version`. An edit runs in a Firestore transaction that checks the version you started from. If it has changed, a `ConflictError` opens a dialog where you choose **Keep theirs** or **Overwrite**. The security rules require each expense update to raise `version` by exactly 1.
- **Soft deletes with undo.** Deleting an expense or stop, or undoing a settlement, sets `deleted: true`, and each delete shows an **Undo** toast. Hard deletes are blocked by the rules.
- **Atomic activity log.** Each change writes its activity entry in the same batch or transaction.

### Security rules (`firestore.rules`)

- **Membership-gated:** only members can read a trip and its subcollections. Trips can't be listed. Join codes can be read one at a time but never listed.
- **No self-promotion:** an update to your own member document is checked against your role *before* the write. Members can change only their name, UPI ID, colour and presence.
- **No backdating:** you can only join from today (or from the trip start, if it hasn't started yet), and you can only leave from today or yesterday (36 h of slack covers all timezones). Leaving can close only your open interval, and rejoining can only append a new one.
- **Closed trips lock the books:** once an admin closes a trip, expenses and stops can't be changed. Settlements are still allowed, because that's when most people pay.
- **No impersonation:** `createdBy` and `actorId` must match the signed-in user, amounts must be positive integers, and the activity log is append-only.
- **No payment redirection:** only you can set your own UPI ID. Admins can edit other members' names and dates, but not where their payments go.

These rules are covered by **30 tests** in `tests/rules/firestore.rules.test.ts`, which run against the Firestore emulator. One of them checks that the full demo-seeding batch is accepted.

---

## Quality

| Area | What's in place |
|---|---|
| **Security** | Membership-gated Firestore rules (above). The Gemini key stays server-side and is sent in a header, never in the URL. `/api/suggest` strips user text to letters, digits and light punctuation before it reaches the prompt, limits each IP to 8 requests a minute, and times out after 12 s. Baseline security headers (`X-Frame-Options`, `nosniff`, referrer and permissions policies), and no secrets in the repo or its history. |
| **Testing** | 28 unit tests (money engine with randomised property checks, dates, geo, the AI route) and 30 security-rule tests on the Firestore emulator. [CI](.github/workflows/ci.yml) runs lint, typecheck, unit and rules tests on every push. |
| **Accessibility** | Semantic landmarks with a skip-to-content link, labelled controls and icon buttons, visible focus on every input, polite live region for toasts, `prefers-reduced-motion` respected, keyboard-operable guided tour (Esc, arrows, Enter), `lang="en-IN"`. |
| **Efficiency** | Pure, framework-free money engine (integer paise, single-pass ledger, exact fewest-transfer settlement). Maps lazy-load; photos lazy-load except the hero (`fetchpriority="high"`); Firestore offline cache with live listeners instead of polling; geocoding, place search, photos and weather are cached. |

---

## Tech stack and architecture

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4, Motion, vaul bottom sheets, Phosphor icons, Sonner toasts |
| Data | Cloud Firestore (real-time listeners, offline cache, transactions) |
| Auth | Firebase Auth (anonymous guests; optional Google upgrade) |
| Maps and charts | Leaflet + react-leaflet, Recharts |
| AI | Gemini (`gemini-3.5-flash-lite` by default) through a server-only route |
| Tests | Vitest, `@firebase/rules-unit-testing` + Firestore emulator |

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js pages<br/>/t/:id/*] --> Hook[useTrip: live listeners]
    UI --> Money[lib/money<br/>pure, deterministic]
    Hook --> Money
    UI --> Free[Free APIs: Nominatim, OSRM,<br/>Open-Meteo, Wikipedia, Frankfurter]
  end
  Hook <-->|onSnapshot / transactions<br/>offline cache| FS[(Cloud Firestore<br/>+ security rules)]
  UI --> Auth[Firebase Auth<br/>Anonymous → Google]
  UI -->|POST /api/suggest| API[Next.js route handler] --> Gemini[Gemini API]
```

Balances, transfers and analytics are always derived on the client from the raw documents. The server never stores a balance.

---

## Run locally

**Prerequisites:** Node.js 20+ and npm. You need a Firebase project with Firestore and **Anonymous** sign-in enabled under Authentication → Sign-in method (also enable **Google** if you turn on `NEXT_PUBLIC_GOOGLE_SIGNIN`). To run the rules tests you also need Java 11+ and the Firebase CLI (`npm i -g firebase-tools`).

```bash
git clone https://github.com/AdityaOnam/tripsplit.git
cd tripsplit
cp .env.example .env.local     # then fill in the values
npm install
npm run dev                    # http://localhost:3000
```

**Environment variables** (see `.env.example`):

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_FIREBASE_*` (6 values) | Firebase web app config. These are public by design. Security comes from `firestore.rules`. |
| `NEXT_PUBLIC_GOOGLE_SIGNIN` | Optional. Set to `1` to show the "Sign in with Google" buttons. Off by default: the app is guest-only. |
| `GEMINI_API_KEY` | Optional, server-only. Without it, the AI tips panel says AI is unavailable and shows fallback links instead. |
| `GEMINI_MODEL` | Optional. Defaults to `gemini-3.5-flash-lite`. |

**Tests:**

```bash
npm test             # money engine, dates, geo and the AI route (Vitest)
npm run test:rules   # 30 security-rule tests on the Firestore emulator (needs Java 11+)
```

**Deploy the rules and indexes** (the collection-group index on `members.uid` powers "Your trips"):

```bash
firebase login
firebase use <your-project-id>
firebase deploy --only firestore:rules,firestore:indexes
```

To deploy the app itself, use Vercel (or any Next.js host) with the same environment variables. Add the deployed domain under Firebase Auth → Settings → **Authorized domains**, otherwise sign-in won't work.

---

## Project structure

```text
tripsplit/
├── src/
│   ├── app/
│   │   ├── page.tsx              landing page: composes the sections, starts the demo
│   │   ├── new/ join/            create and join flows (join/[code] for invite links)
│   │   ├── t/[tripId]/           overview · route · expenses · balances · insights
│   │   │                         members · activity · settings
│   │   └── api/suggest/          Gemini travel tips (server-only key)
│   ├── components/               UI kit, expense sheet, settle-up, route map, live toasts
│   │   └── landing/              hero + scrollable demo phone, live widgets, feature tabs
│   └── lib/
│       ├── money/                split · eligibility · balances · settle · analytics (+ tests)
│       ├── db.ts                 every Firestore write (batches, transactions, activity log)
│       ├── useTrip.tsx           real-time listeners and trip context
│       ├── demo.ts               demo trip seeder
│       └── geo.ts places.ts      Nominatim, OSRM, Wikipedia photos, Open-Meteo weather
├── public/                       logo, manifest, bundled landing photos
├── tests/rules/                  emulator tests for firestore.rules
├── docs/screenshots/             images used in this README
├── firestore.rules               security rules
└── .env.example                  environment template
```

---

## Open-source libraries and data

**Libraries** (licences from each package's `package.json`):

| Package | Licence |
|---|---|
| next, react, react-dom | MIT |
| firebase | Apache-2.0 |
| leaflet | BSD-2-Clause |
| react-leaflet | Hippocratic-2.1 |
| recharts | MIT |
| motion | MIT |
| @dnd-kit/core, sortable, modifiers, utilities | MIT |
| fractional-indexing | CC0-1.0 |
| nanoid | MIT |
| qrcode.react | ISC |
| sonner | MIT |
| vaul | MIT |
| @phosphor-icons/react | MIT |
| tailwindcss | MIT |
| date-fns | MIT |
| zod | MIT |
| vitest | MIT |

The project was bootstrapped with `create-next-app` (MIT). Everything else in `src/` was written for this hackathon.

**Free APIs and data attribution:**

- **Map imagery:** Esri World Imagery and Reference tiles. Imagery © Esri and its data providers.
- **Geocoding:** [Nominatim](https://nominatim.org/), data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL).
- **Place suggestions:** [Photon](https://photon.komoot.io/) by Komoot, data © OpenStreetMap contributors (ODbL).
- **Road routing:** [OSRM](https://project-osrm.org/) public demo server, using OpenStreetMap data.
- **Place photos:** [Wikipedia](https://www.wikipedia.org/) REST API. Images from Wikimedia Commons under their individual licences. The landing page's six photos are bundled in `public/places/` so they load without a lookup; each links back to its Wikipedia page.
- **Weather:** [Open-Meteo](https://open-meteo.com/), CC BY 4.0.
- **Exchange rates:** [Frankfurter](https://frankfurter.dev/), using European Central Bank reference rates.
- **AI tips:** Google Gemini API.

**References:** T. Verhoeff, *Settling Multiple Debts Efficiently*, Informatics in Education 3(1), 2004 (minimum transfers = n − k). Littlechild & Owen (1973), the airport-game cost split used for route splits.

---

## Author

<div align="center">

**Aditya Onam** · [@AdityaOnam](https://github.com/AdityaOnam)

<sub>Built with Next.js, Firebase and a bitmask DP · <a href="https://tripsplit-six-gilt.vercel.app">tripsplit-six-gilt.vercel.app</a> · <a href="LICENSE">MIT licence</a></sub>

</div>
