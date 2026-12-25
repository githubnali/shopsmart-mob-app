# 01 — Screen Analysis (Shopsmart Mobile App)

> Source: 13 design boards supplied by the client (Onboard, Get started, Login, Forgot password, Home, Listings, Categories, Advanced search, Text search, Cart/Payment/Track, Card details & Tracking, Orders/Exchange/Return, Profile).
> Purpose: a full inventory of what the designs show, the user flows they imply, what is **missing**, and the questions that must be answered before build.

---

## 1. What the product is (as read from the designs)

Shopsmart is a **multi-merchant shopping app**. Every product card shows a **source merchant** ("Myntra", "Amazon", "On Amazon", "You are shopping from myntra"). The app still owns the whole purchase journey: **cart → address → payment → order tracking → exchange / return**.

The core ideas are:

1. **Discover** products from many merchants in one place (home, categories, trending, brands).
2. **Smart (visual) search**: point the camera at a real product, or pick a gallery image, and get "7,174 visual matches".
3. **One checkout** across merchants, with coupons, saved cards, Google Pay, net banking and COD.
4. **Post-purchase**: tracking timeline, cancel, exchange and return with pickup.

> ⚠️ The biggest open business question is how a "Myntra/Amazon" product gets fulfilled when the user pays in Shopsmart. See §6, Q1.

---

## 2. Screen inventory

Legend: **Board** = the board name in the design file. Screen IDs (e.g. `AUTH-03`) are new IDs used across all docs.

### 2.1 Onboarding (3 screens)

| ID | Design name | Content | Actions |
|---|---|---|---|
| ONB-01 | Onboarding-03 (1st dot) | Collage (sneakers, t-shirt, phone). "Discover Products You Love" / "Find items that match your style." | Get started, Sign in |
| ONB-02 | Onboarding-02 | Collage (people on phones). "Unlock Exclusive Discounts" / "Save more on every purchase." | Get started, Sign in |
| ONB-03 | Onboarding-01 | Collage (friends, checkout UI). "Enjoy Fast, Secure Checkout" / "Shop easily with safe payments." | Get started, Sign in |

Notes: a swipeable carousel with page dots. "Get started" opens Sign-up and "Sign in" opens Login. Onboarding shows only on first launch.

### 2.2 Sign-up ("Get started", 7 screens)

| ID | Design name | Content |
|---|---|---|
| AUTH-01 | Get started-07 | Empty form: **Signup with Google**, **Signup with Phone**, "Or", Full name, Email, Password, T&C checkbox ("user agreement" and "privacy policy" links). **Create account** is disabled. Footer: "Already have an account? Sign in". Close (X). |
| AUTH-02 | Get started-06 | Filled form, Create account enabled (it only enables when every field is valid **and** T&C is ticked). |
| AUTH-03 | Get started-05 | Same form with the keyboard open (the form scrolls). |
| AUTH-04 | Get started-04 | **Verification**: "We have sent a code to your email ID kyle@email.com". 4 empty code boxes, **Verify**, **Resend code**. Back arrow. |
| AUTH-05 | Get started-03 | Code entered (0 0 0 1). |
| AUTH-06 | Get started-02 | Code entry with the numeric keypad. |
| AUTH-07 | Get started-01 | Full-screen loader: "Verifying your number please wait". ⚠️ The copy says *number*, but this is the email flow (see §5). |

### 2.3 Login (3 screens)

| ID | Design name | Content |
|---|---|---|
| AUTH-10 | Login-03 | **Login with Google**, **Login with Phone**, "Or", Email or phone, Password, "Having trouble in logging in? **Click here**", Login (disabled), "Don't have an account? Signup". |
| AUTH-11 | Login-01 | Filled, with the keyboard open. |
| AUTH-12 | Login-02 | Filled, Login enabled. |

### 2.4 Forgot password (6 screens; 04 is missing from the numbering)

| ID | Design name | Content |
|---|---|---|
| FP-01 | Forgot password-07 | "Forgot password?": Email or phone input, Continue (disabled). |
| FP-02 | Forgot password-06 / 05 | Filled, Continue enabled. |
| FP-03 | Forgot password-03 | "Check email": "We've sent a 4-digit code on your email kyle@email.com". Single code field. "Didn't received the code? **Resend**". **Continue**, **Open email** (opens the mail app). |
| FP-04 | Forgot password-02 | "Reset your password": New password, Confirm password (⚠️ placeholder says "Enter your code"), **Reset password**. |
| FP-05 | Forgot password-01 | Success: "Password change successfully", **Ok** (goes to Login). |

### 2.5 Home and discovery

| ID | Design name | Content |
|---|---|---|
| HOME-01 | Home-1 / Home-02 | Header: logo, **Wishlist (heart)**, **Notifications (bell)**. "Welcome Anuj 👋", "What you are looking for?". **Category chips**: Mens, Womens, Kids, Gadgets, More. **Promo banner**: "Get 50% off on your first purchase", **Shop now**. **Trending now** (horizontal carousel, "See more"). **Brands**: "Brands you may like" (cards with "60% OFF Menswire", "40% OFF Alphamale", "See more"). |
| HOME-02 | Trending | Grid of trending products: image, title, "@50% Off from Gildan super…". Back, overflow (…) menu. |
| NAV | Bottom tab bar | **Home · Orders · (Search, centre FAB) · Cart · Profile**. ⚠️ Some boards label the 2nd tab "Bag" (see §5). |

### 2.6 Listings and categories

| ID | Design name | Content |
|---|---|---|
| LIST-01 | Listing-02 / Category listing 01-03 | **Grid** view: header (back, title e.g. "Mensware", wishlist, bell), "417 results found", cards (image, title with 2-line truncation, short description, price "$100", merchant logo and name). Bottom bar: **Sort**, **Filters** (badge with the active-filter count, e.g. "3"). |
| LIST-02 | Listing-01 / Text search-02 / Visual matches-02 | **List** view: horizontal card (image, title, description, price "$24", "On Amazon", wishlist heart). |
| CAT-01 | Categories | Accordion tree: Womens, **Men** (expanded: Shirt, T-shirt, Jeans, Sweaters, Kurta, Pants, Shorts), Kids, Beauty & grooming, Festive wears, Accessories. Opened from "More" on Home. |

The category listings show apparel (T-shirt), electronics (Earphones) and handbags. The catalogue is **multi-vertical**.

### 2.7 Search

| ID | Design name | Content |
|---|---|---|
| SRCH-01 | Advanced search-03 / Text search-01 | Search bar (mic icon, clear X, close X). **Smart search** tile ("Do a smart using image or real product"). **Your recent searches** (thumbnail, term, re-run ↻ icon). **Quick search by categories** (Mens, Womens, Kids, Gadgets, More). Keyboard. |
| SRCH-02 | Text search-02 | Text results (list view) with a "T-shirt" header, "417 results found", Sort, Filters. |
| VS-01 | Advanced search-04 | **Permission bottom sheet**: "Need access: Search products with any image. To search with your images in the gallery or by camera, allow access". **Allow access**. |
| VS-02 | Advanced search-06 / 07 | **Camera scanner**: viewfinder corners, animated scan line, flash toggle, close, **Gallery**, **Search (shutter)**. |
| VS-03 | Advanced search-23 | **Visual matches bottom sheet** over the camera: "7,174 Visual matches", 2-column grid, draggable. |
| VS-04 | Advanced search-01 / 02 | Full-screen **Visual matches** results (grid or list), "417 results found", Sort, Filters. |
| FILT-01 | Filter | **Filters** screen: Categories (chips with counts, e.g. "Jeans (4,784)"), Brands (chips with counts + 🔍 brand search), **Price** range slider ("0$ – 123$"), **Colors** (swatches + more), **Discount** slider ("60%"), **Show results (714)** (live count). Close X. |
| SORT-01 | *(not designed)* | Opened by "Sort". Probably a bottom sheet: Relevance, Price low→high, high→low, Newest, Discount, Rating. |

Voice search: a mic icon is drawn in the search bar, so voice-to-text input is implied.

### 2.8 Product, cart and checkout

| ID | Design name | Content |
|---|---|---|
| PDP-01 | Product details | Header (back, title, wishlist, bell). Banner "You are shopping from **myntra**". Image carousel (5 dots), **share** button. Rating "★ 3.5 · See all 174 reviews". Title, description, price "$24". **SELECT SIZE**: S, M, L, XL, **More sizes**. Footer: wishlist (outline button), **Add to cart**. |
| CART-01 | Cart | "Your cart". Selected **address card** (Work 💼 …). **Items**: image, title, description, price, qty stepper (− 2 +). **Offers**: coupon "FIRSTPURCHASE", "Applied ✓", "You have saved $5", "View all". **Bill**: Item total $65, Shipping +$15, Discount −$5, Taxes +$5, **To pay $80**. **Place order**. |
| ADDR-01 | Delivery address / -01 | "Select delivery address": radio list (Work 💼, Home, "Anuj Dubey"). **Go to payment** enables once one is chosen. ⚠️ No "Add new address" in the design. |
| PAY-01 | Payment-02 / -01 | "Payment method". **Recommended**: saved card "Personal VISA •••• 3532", **Google pay**. **Others**: Credit or Debit Card (**+ ADD**), Internet banking, Cash on delivery. Footer: "2 items bill total $80", **Make payment** (enabled once a method is chosen). |
| CARD-01 | Card details-02 / -01 / Advanced search-16 | "Add Credit or Debit Card": Card number (16 digits), Expiry (MM/YY), CVV, Name on card, **Use for**: Personal / Business / Other (Other shows a free-text label, e.g. "Family"). **Add** enables when valid. |
| ORD-OK | Advanced search-19 | Success: ✓ "Thank you for shopping with us. Your order has been successfully placed." Ordered item card. **Track orders**, **Continue shopping**. **Similar items** grid. |

### 2.9 Tracking and orders

| ID | Design name | Content |
|---|---|---|
| TRK-01 | Advanced search-20 / 22 / 21 | "Track order": "Arriving on Thursday 13 Jan, 2021", "Order #4574574574", item card. **Timeline**: Order placed (1:00 PM, 12 Jan) → Ready to deliver (11:15 AM, 13 Jan) → Out for delivery → Order arrived / **Order delivered** (7:00 PM, 13 Jan). Future steps show as skeleton placeholders. "Delivering to work" / "Delivered to" address card. **Cancel order** (⚠️ still shown after delivery, see §5). |
| ORD-01 | Home-15 to 19 | **Your orders** with tabs **All · Placed · Delivered · Exchange · Return**. Section headers (Placed orders, Exchange items, Delivered orders, Return items). Card: thumbnail, product name, "Order placed on 12 Jan, 2023", Quantity. Status box (e.g. "Ready to delivery…", "Estimated delivery at friday, 2:00 PM"). **See details**. |
| EXC-01 | Exchange | "Your Exchange Request is Confirmed", order #, estimated delivery, item card, status "Out for pickup: Our agent is out to pick the item. Soon you will get a call from us." **Instructions** card: "How to Prepare Your Item for Exchange": 1 Pack the item securely, 2 Include all accessories… |
| RET-01 | Home-19 (Return tab) | Return item card, status "Out for pickup", tip "Pack the item properly", See details. |

⚠️ **The screens that *start* a return or exchange (choose item, reason, size for exchange, pickup slot) are not designed.**

### 2.10 Profile and settings

| ID | Design name | Content |
|---|---|---|
| PRF-01 | Profile-01 / 02 / 03 | Avatar, name, email, **Edit profile**. List: **Account**, **Orders** (23), **Delivery addresses** ("Work, Office +3"). **SETTINGS**: Payment methods (3), Notifications. **APP**: Rate our App, About, **Signout**. "Version 09.22, Live". Profile-03 is the collapsed-header variant (on scroll). |
| ACC-01 | Edit account | "Account": Phone (+91 987 654 3210), Full name, Email. **Add alternate recovery phone** card ("In case when you don't have access to your phone number…", **Add now**). **Save** (disabled until something changes). |
| ACC-02 | Add alternate recovery phone | Phone, Name ("Roach"), **Add**. |
| ACC-03 | Verify number | "Enter code: We've sent you a four-digit code on the following number…", number with an edit pencil, 4 code boxes, **Verify**. |
| ACC-04 | Edit account (toasts) | Toasts "Alternate recovery: Successfully added now" and "Account details saved". Recovery phone list item (name, number, 🗑 delete, ✏ edit), **+ Add another**. |
| NOTIF-01 | Notifications | Info banner "Receive push notification on your phone about your order, account packages etc." Toggles: **Account alerts**, **Your shipments**, **Recommendation for you**, **Your waitlisted deals**, **Shopping notification**, **Smartshop community**. |

---

## 3. Screen count summary

| Module | Designed screens (incl. states) |
|---|---|
| Onboarding | 3 |
| Sign-up + email verification | 7 |
| Login | 3 |
| Forgot password | 6 |
| Home, Trending | 3 |
| Listings, Categories | 6 |
| Search (text, visual, filter) | 10 |
| PDP, Cart, Address, Payment, Card, Success | 10 |
| Tracking, Orders, Exchange, Return | 9 |
| Profile, Account, Notifications | 9 |
| **Total** | **≈ 66 artboards → ~35 unique screens** |

---

## 4. Primary user flows

```mermaid
flowchart TD
    Splash --> Onboarding
    Onboarding -->|Get started| Signup
    Onboarding -->|Sign in| Login
    Signup -->|Email+password| EmailOTP[Verify email OTP] --> Home
    Signup -->|Google| Home
    Signup -->|Phone| PhoneOTP[Phone OTP *not designed*] --> Home
    Login -->|password / Google / phone OTP| Home
    Login -->|Click here| ForgotPwd --> ResetCode --> NewPwd --> PwdSuccess --> Login

    Home --> CategoryListing
    Home --> Trending
    Home --> Brands
    Home --> SearchTab[Search]
    SearchTab --> TextResults
    SearchTab --> SmartSearch[Camera / Gallery] --> VisualMatches
    CategoryListing & TextResults & VisualMatches & Trending --> Filters & Sort
    CategoryListing & TextResults & VisualMatches & Trending --> PDP
    PDP -->|Add to cart| Cart --> SelectAddress --> Payment
    Payment -->|new card| AddCard --> Payment
    Payment -->|Make payment| OrderSuccess --> TrackOrder
    Orders --> TrackOrder
    Orders --> ExchangeDetail & ReturnDetail
    Profile --> EditAccount --> RecoveryPhone --> VerifyRecovery
    Profile --> NotificationSettings
```

---

## 5. Inconsistencies and design defects found

| # | Where | Issue | Suggested resolution |
|---|---|---|---|
| D1 | Currency vs phone | Prices are in **$**, but the phone is **+91** and the payment options (Internet banking, COD, Google Pay) are **India-style**. | Decide the launch market (Q2). The system will store `currency` per price either way. |
| D2 | Home banner | "first purchase with **Skanshop**" | Change to "Shopsmart". |
| D3 | Home | "Tranding now", "See what's are in trends" | "Trending now", "See what's trending". |
| D4 | Bottom nav | The 2nd tab is "Orders" on Home and "Bag" on Profile. | Use one label: **Orders** (Cart is already a tab). |
| D5 | AUTH-07 | Email flow loader says "Verifying your **number**". | "Verifying your email…". |
| D6 | FP-04 | Password fields have the placeholder "Enter your code". | "Enter new password" / "Re-enter password". |
| D7 | FP-03 | Single text field for the code, while sign-up uses 4 boxes. | Use the same OTP component everywhere. |
| D8 | TRK (delivered) | **Cancel order** is shown after delivery. | Hide Cancel once shipped. Show **Return / Exchange** after delivery. |
| D9 | Copy | "Didn't received", "Advaned search", "Onbaording", "recent searhes", "Intructions", "Ready to delivery", "Our for delivery", "Cateogories", "Mensware", "Do a smart using image", "bil total". | Copy-edit pass. |
| D10 | Track order | Dates in 2021, orders in 2023. | Mock data only; no action. |
| D11 | Product title | "HRX by Hrithik Roshan" and real merchant logos (Myntra, Amazon) are used. | Use real third-party brands and logos only with partner agreements (Q1). |
| D12 | Delivery address | No "Add new address" CTA, and no address form designed. | Add a "+ Add new address" row and an address form. |
| D13 | Payment | "Credit or Debit Card **+ ADD**" sits beside the saved card, but there is no management screen for saved cards (Profile → Payment methods (3)). | Design a Payment methods list (view, set default, delete). |

## 6. Missing screens and states (must be designed or confirmed)

**Auth**
- Phone sign-up and login (phone entry → SMS OTP). Only the buttons exist.
- Google sign-in for a first-time user who still needs a phone number, if a phone number is mandatory.
- Error states: wrong OTP, expired OTP, resend cooldown timer, email already registered, wrong password, account locked.

**Catalogue and search**
- Sort bottom sheet.
- Brand listing ("See more" on Brands) and a brand detail or listing page.
- Reviews list ("See all 174 reviews") and write-a-review.
- "More sizes" sheet / size chart. Colour or variant selector, if products have colours.
- Empty states: no results, no visual matches, camera permission denied (with a "go to Settings" route).
- Image cropping or adjusting the region before a visual search (common UX, optional).

**Wishlist and notifications**
- The **Wishlist** screen (the heart icon is on every header).
- The **Notifications inbox** (the bell icon).
- "Waitlisted deals" (a notification setting) implies **price-drop / back-in-stock alerts**. No screen exists to set them.

**Cart and checkout**
- Empty cart.
- "View all" offers (coupon list) and manual coupon entry.
- Add / edit address form, and a pincode serviceability check.
- Internet banking bank picker. Google Pay / UPI handoff. 3-D Secure / OTP web view. **Payment failed / pending** screen.
- Merchant split: a cart with Myntra and Amazon items. Is it one order or several shipments (Q1)?

**Orders**
- Order details (from "See details"), invoice download.
- **Start return / exchange** flow: choose item, reason, photos, size to exchange for, pickup address or slot, refund method.
- Cancel order: reason and confirmation dialog.
- Refund status.

**Profile**
- Payment methods management, Delivery addresses management, About, Rate app prompt, Signout confirmation.
- **Delete account** (required by Apple App Store and Google Play policies).
- Change password (for email users) and change email/phone with re-verification.

**System**
- Splash, force-update, maintenance, offline / no network, generic error.

## 7. Open questions for the client (blocking)

| # | Question | Why it matters |
|---|---|---|
| **Q1** | **Business model:** is Shopsmart (a) a reseller / marketplace with its own seller agreements, (b) an aggregator that places orders on Myntra/Amazon through partner APIs, or (c) an affiliate app that deep-links to the merchant? The designs show a full in-app checkout, so (a) or (b) is assumed. | It changes checkout, payments (who is merchant of record), fulfilment, returns and legal. Amazon/Myntra do not offer public "place order on behalf of user" APIs, so (b) needs partnership deals. |
| Q2 | Launch country, currency and tax regime (US $ vs India ₹ / GST). | Payment gateway (Stripe vs Razorpay), COD, net banking, address format, phone format, tax calculation. |
| Q3 | Where does catalogue data come from: partner product feeds, the merchant's own uploads (seller portal), or an internal team? | Ingestion pipeline, admin tooling. |
| Q4 | Who fulfils deliveries and returns: the merchant, a 3PL (e.g. Shiprocket, Delhivery, EasyPost), or Shopsmart? | Tracking integration, return pickup. |
| Q5 | Is a phone number mandatory for every account? | Google and email sign-up may need a later phone-capture step. |
| Q6 | Is an admin / back-office web panel in scope? (It is needed to manage catalogue, banners, coupons, orders and returns.) | Scope and estimate. |
| Q7 | Visual search: is there a budget for a self-hosted ML model (GPU), or is a managed vision API acceptable? The org policy that data stays in the enterprise points to self-hosting. | Cost, privacy, accuracy. |
| Q8 | Platforms: iOS and Android both at launch? Tablet support? Minimum OS versions? | Tech choices and QA matrix. |
| Q9 | Languages: English only, or Hindi and regional languages too? | i18n effort. |
| Q10 | "Smartshop community" notification: is there a community or social feature planned? | It may be a hidden scope item. |

---

## 8. Design tokens (extracted from the screens, to confirm with the designer)

| Token | Value (approx.) | Usage |
|---|---|---|
| `color.primary` | `#264653` (dark slate teal) | Primary buttons, logo "Shop", active tab, OTP focus border |
| `color.primary.disabled` | `#C5CFD1` | Disabled primary button |
| `color.google` | `#5B4FE9` (indigo) | "Signup / Login with Google" |
| `color.secondary.bg` | `#EAF3F2` (mint grey) | "Signup / Login with Phone" |
| `color.accent.link` | `#5B4FE9` | "See more" links |
| `color.success` | `#2E8B6E` | Timeline ticks, "Applied", success icon |
| `color.danger` | `#E5484D` | Filter badge, delete icon |
| `color.warning.bg` | `#FFF5E1` | Info banners (Pack item, notifications banner) |
| `color.text.primary` | `#172B33` | Headings |
| `color.text.secondary` | `#4B6570` | Subtitles, descriptions |
| `color.border` | `#DDE3E5` | Inputs, cards |
| `radius.sm / md / lg` | 6 / 8 / 12 px | Inputs and buttons / cards / images |
| Font | Inter (or similar geometric sans) | Headings 600–700, body 400–500 |
| Spacing grid | 4 px base (20 px screen gutter) | |
| Components | Button (primary, secondary, outline, social, disabled), TextInput, OTPInput (4 boxes), Chip, Checkbox, Radio card, Toggle, QtyStepper, ProductCard (grid / list), Timeline, BottomSheet, Toast, Tabs, Accordion, RangeSlider, ColorSwatch, BottomTabBar with centre FAB | |
