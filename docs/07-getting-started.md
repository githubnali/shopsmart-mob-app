# 07 — Getting Started (for someone new to mobile development)

This guide takes you from zero knowledge to a running Shopsmart app on your phone, then grows it one screen at a time.

---

## 1. How a mobile app like Shopsmart works (in plain words)

```
┌──────────────────────┐        internet         ┌─────────────────────┐       ┌──────────────┐
│  Mobile app           │  ───── HTTPS/JSON ───▶  │  Backend (API)       │ ───▶  │  Database     │
│  (what users see:     │  ◀────────────────────  │  (business logic:    │       │  (PostgreSQL) │
│  screens, buttons)    │                         │  login, cart, orders)│       └──────────────┘
│  React Native         │                         │  NestJS (Node.js)    │
└──────────────────────┘                         └─────────────────────┘
```

- **Mobile app (frontend):** the screens in the designs. Written once in **TypeScript with React Native**, and it runs on both Android and iPhone.
- **Backend (API):** a server program the app talks to. It checks passwords, calculates the cart total, takes payments and stores orders.
- **Database:** where users, products and orders are stored permanently.

**The key beginner strategy:** build the **app screens first with fake ("mock") data**. You will see real progress on your phone within days, and you learn one thing at a time. The backend comes later and replaces the fake data.

---

## 2. Skills to learn, in order

| Step | Topic | Why | Free resource | Time (part-time) |
|---|---|---|---|---|
| 1 | **JavaScript basics** (variables, functions, arrays, objects, `async/await`) | Everything is built on it | javascript.info (Part 1) | 1–2 weeks |
| 2 | **TypeScript basics** (types, interfaces) | Catches mistakes before they reach users | typescriptlang.org → "TS for JS programmers" | 2–3 days |
| 3 | **React** (components, props, state, `useState`, `useEffect`) | React Native uses React | react.dev → "Learn" section | 1 week |
| 4 | **React Native + Expo** (View, Text, Image, FlatList, StyleSheet, navigation) | The actual mobile framework | docs.expo.dev → "Tutorial" | 1 week |
| 5 | **Git basics** (commit, branch, push) | Saving and sharing code safely | git-scm.com/book (ch. 1–3) | 2 days |
| 6 | Later: **APIs and backend** (REST, JSON, NestJS, SQL) | For Phase 3 below | docs.nestjs.com, postgresqltutorial.com | 2–3 weeks |

You don't need to finish every course before starting. Do steps 1–4 at a basic level (about 3–4 weeks), then learn the rest while building.

---

## 3. Set up your computer (Windows)

Already installed on this machine: **Node.js 22** ✅ and **Git** ✅.

| # | Install | Purpose |
|---|---|---|
| 1 | **VS Code** (already in use) + extensions: *ESLint*, *Prettier*, *Expo Tools*, *Markdown Preview Mermaid Support* | Code editor |
| 2 | **Expo Go** app on your own Android or iPhone (Play Store / App Store) | Run the app on your phone instantly, without building it |
| 3 | **Android Studio** (developer.android.com/studio) → includes the Android SDK, Java (JDK) and an **emulator** (a virtual phone on your PC) | Run and build the Android version |
| 4 | Later: **Docker Desktop** | Runs the database and other services locally for the backend phase |
| 5 | Later: **Python 3.12** (python.org; the current `python` is only a Windows Store placeholder) | Visual-search service |

**iPhone builds:** you need a **Mac** (with Xcode) to build and publish the iOS app yourself. Until then, test on an iPhone through Expo Go.

> ⚠️ **Enterprise code policy:** Expo's cloud build service (**EAS Build**) and public GitHub would send your source code outside the company. Instead:
> - Keep the repo on a **company-hosted Git server** (GitHub Enterprise / GitLab self-managed / Azure DevOps).
> - Build **Android locally** on this PC.
> - Build **iOS on a company Mac**.
>
> Expo Go itself is fine: it loads the app from your PC over your local Wi-Fi.

Developer accounts needed before publishing (not needed to start):
- **Google Play Console**: $25 one-time.
- **Apple Developer Program**: $99 per year (an organization account needs a D-U-N-S number, which takes 1–2 weeks to get).

---

## 4. The build roadmap

### Phase 1: Project skeleton (day 1–2)
1. Create the Expo project with TypeScript and **Expo Router** (file-based navigation).
2. Run it on your phone with `npx expo start`, then scan the QR code with Expo Go.
3. Add the **design tokens** (colours, fonts, spacing from [01 §8](01-screen-analysis.md#8-design-tokens-extracted-from-the-screens-to-confirm-with-the-designer)) and the Inter font.
4. Create the folder structure from [03 §5](03-system-design.md#5-mobile-app-architecture).

### Phase 2: Screens with mock data (weeks 1–6)
Build the screens in this order. Each one reuses components from the ones before.

| Order | Screens | New skills you'll learn |
|---|---|---|
| 1 | Reusable UI: Button, TextInput, OTP input, Checkbox | Components, props, styling |
| 2 | Onboarding carousel | Images, horizontal swipe, page dots |
| 3 | Sign-up, Login, OTP, Forgot password (no real server yet) | Forms, validation, navigation between screens |
| 4 | Bottom tab bar (Home, Orders, Search, Cart, Profile) | Tab navigation, icons |
| 5 | Home (categories, banner, trending, brands) | Scroll views, horizontal lists |
| 6 | Categories accordion, Product listing (grid/list), Filters, Sort | `FlatList`, bottom sheets, sliders |
| 7 | Product details | Image carousel, selection state |
| 8 | Cart, Address, Payment, Add card, Order success | Shared app state (cart store) |
| 9 | Orders tabs, Track order, Exchange / Return | Tabs, timeline UI |
| 10 | Profile, Edit account, Notifications settings | Toggles, toasts |
| 11 | Search and camera (visual search UI only) | Camera permission, camera view |

At the end of Phase 2 you have a **clickable app that looks finished** and can be shown to the client for feedback, before any money is spent on the backend.

### Phase 3: Backend and real data (weeks 7–14)
1. Run PostgreSQL and Redis locally with Docker.
2. Create the NestJS API and build the endpoints from [04-api-design](04-api-design.md) module by module, in this order: auth → catalogue → cart → orders.
3. Replace the mock data in the app with real API calls, one screen at a time.
4. Build a simple admin panel to add products and categories.

### Phase 4: Payments, notifications, visual search (weeks 15–20)
- Payment gateway in **test mode** first (Razorpay or Stripe).
- Push notifications.
- The visual-search service.

### Phase 5: Testing and release (weeks 21+)
- Test on several real phones and fix bugs.
- Publish to the Play Store (internal testing track first), then the App Store.

---

## 5. Honest advice

- **Scope:** the full Shopsmart is a large product. The [PRD](02-PRD.md) estimate is ~23 weeks for an *experienced team of ~7*. As a beginner working alone, plan on several months longer. To make it manageable:
  - **Ship a smaller first version**: browse, search, cart and orders, with a simple payment method.
  - Add **visual search, exchange/returns and recovery phones** in version 2.
  - Consider bringing in **one experienced backend or mobile developer** for payments and security, the parts where mistakes cost money.
- **Close the open questions early:** Q1 (business model) and Q2 (country / currency) in [01 §7](01-screen-analysis.md#7-open-questions-for-the-client-blocking) change the payment and order design. They do *not* block Phase 1–2, the screens.
- **Commit small and often:** one screen = one commit. You can always go back.

---

## 6. Day-1 checklist

- [ ] Install **Expo Go** on your phone.
- [ ] Install **Android Studio** and create one emulator (Pixel, Android 14).
- [ ] Set up a **company-hosted Git repository** for `shopsmart`.
- [ ] Start the javascript.info and react.dev tutorials (≈1 hour a day).
- [ ] Create the Expo project skeleton (Phase 1) and see "Hello Shopsmart" on your phone.
- [ ] Build the first screen: **Onboarding**.
