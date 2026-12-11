# Fieldnote Supply: a shop with an AI assistant that acts on live data

React + Firebase storefront with customer and admin roles. In later steps a natural-language assistant
(Gemini, free tier) searches the catalogue, manages the cart and, for admins, adds and removes products,
with every change written to Firestore and permissions enforced on the server.

**Status: complete (Step 4 of 4).** Storefront, live cart, demo checkout, admin area, and an assistant panel in the
app: customers search and fill their cart by talking, admins add, change and remove products by talking, and anything
destructive waits for a Confirm button. See `DEMO.md` for a 4-minute script.

## Architecture

```
 Browser (React)  ── Firebase Auth ──► ID token (carries the role as a custom claim)
      │  reads catalogue and listens for cart changes under Firestore security rules
      └── /api/*  (Vite proxy) ──► Node server ── verifies the token ── Firebase Admin SDK ──► Firestore
                                    (cart, checkout and the AI assistant)
```

- **Roles** are a custom claim (`admin: true`) set only by the Admin SDK. There is no "role" field a user can edit.
- **Security rules** (`firestore.rules`) protect anything the browser does directly: only admins can write products,
  a customer can only touch their own cart, and orders can only be created by the server.
- **The server** repeats the important checks in code, because the Admin SDK bypasses rules. Two layers, on purpose.
- **Customer carts** load and update through the authenticated API. Firestore notifications refresh the cart,
  with periodic refreshes when the listener is unavailable. Admin accounts manage the shop and cannot check out.
- **Checkout runs on the server, in one Firestore transaction.** It reads the cart and the products, checks stock,
  decrements stock, writes the order and empties the cart, or changes nothing at all. Prices always come from the
  products, never from the browser, and orders cannot be created from the browser (the rules forbid it).
- **One definition of "valid product" and one search function** live in `shared/` and are used by the admin form,
  the server, the shop's search box and (Step 3) the assistant.
- **The assistant is a plain tool loop** (no framework): Gemini through its OpenAI-compatible endpoint, a small set of
  tools per role (customer 9, admin 8), at most 6 model steps per message. It calls the same store, search and
  checkout code as the app, so it changes real data and is held to the same rules.
- **The model never holds dangerous powers.** Removing a product and placing an order are only *staged* by the model;
  a person must press Confirm (`POST /api/chat/confirm`), which re-checks the role and re-validates. A customer's
  session has no admin tools at all, and the tools check the role again when called.
- **Honest by construction.** `add_to_cart` refuses rather than silently adjusting a quantity; catalogue text is
  labelled untrusted in tool results, so a product description cannot give the model orders.
- **Payments are not real.** Orders are marked as demo orders and say so on screen.

## Setup (once)

Requires Node 20 or newer.

### 1. Firebase Console

1. **Authentication** > Get started > Sign-in method > enable **Email/Password**.
2. **Firestore Database** > Create database > start in **production mode** > pick a region near you.
3. **Project settings** > General > Your apps > add a **Web app** (`</>`) > copy the config values.
4. **Project settings** > **Service accounts** > Generate new private key. Save the file as `server/serviceAccountKey.json`.
5. **Firestore Database** > **Rules** tab > replace everything with the contents of `firestore.rules` > **Publish**.

### 2. Configure and install

```powershell
copy web\.env.example web\.env          # fill in the values from step 1.3 (no quotes)
copy server\.env.example server\.env    # add GEMINI_API_KEY (free: https://aistudio.google.com/apikey)
npm install                              # installs the root helper (concurrently)
 npm run setup                            # installs server and web
```

An existing `server/.env` can keep `FIREBASE_SERVICE_ACCOUNT_PATH` if it already points to the key.
Vite uses the `PORT` from that file and defaults to 8787.

### 3. Load data and run

```powershell
npm run seed                             # 120 products with image URLs into Firestore
npm run dev                              # starts the API and the storefront together
```

Open http://localhost:5173, choose **Create account**, then in a second terminal make yourself admin:

```powershell
npm run make-admin -- you@example.com
```

Click **Run again** in the System check (or sign out and in) to pick up the new role.

## Verify

| Check | How | Expected |
|---|---|---|
| Automated tests | `npm test` | all pass |
| Production build | `npm run build` | completes without errors |
| Live security rules | `npm run check:rules` | 12/12 PASS |
| Live checkout transaction | `npm run check:checkout` | 7/7 PASS (needs `npm run seed`) |
| Assistant in the app | sign in, click **Assistant** | replies, grey "what it did" lines, red Confirm box for orders and removals; cart and shop update live |
| Assistant, safe mode | `npm run chat` (or `-- --role admin`) | answers from an in-memory shop; `/confirm` completes staged actions |
| Assistant evaluation | `npm run eval:agent` | 22 cases against real Gemini on an in-memory shop; 90%+ passes |
| Status page | sign in, open **Status** | 5 PASS rows |
| Customer flow | search, add to cart, change quantities, **Place demo order** | order appears under Orders; stock drops in the shop |
| Admin flow | `make-admin`, then **Admin** | add, edit, delete (with confirm); Orders tab lists every order |

`check:rules` signs up a throwaway customer through the public APIs and tries things a customer must not be able
to do (edit prices, delete products, write to someone else's cart, create an order, give themselves a role).
`check:checkout` runs a real order and a real refused order through your Firestore with a test user id, verifies
stock, cart and order records, then restores everything it touched. A pass is evidence, not an assumption.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | server and web together |
| `npm run seed` / `npm run seed -- --reset` | load the demo catalogue (reset also removes other products) |
| `npm run make-admin -- email [--remove]` | grant or remove the admin role |
| `npm run check:rules` | live test of the Firestore security rules |
| `npm run check:checkout` | live test of the checkout transaction (restores what it changes) |
| `npm run chat` | talk to the assistant in the terminal. In-memory shop by default; `-- --role admin`; `-- --live --email you@x.com` acts on your REAL Firestore as that user |
| `npm run eval:agent` | rule-based evaluation of the assistant (checks the resulting data, no AI judge). Options `--only <id>`, `--delay <ms>` |
| `npm test` | all tests |

## Troubleshooting

| Symptom | Fix |
|---|---|
| Page says "Firebase is not configured yet" | Fill in `web/.env`, then restart `npm run dev`. |
| Server: "Service account key not found" | Save the downloaded key as `server/serviceAccountKey.json`. |
| System check: "Cannot reach the server" | `npm run dev` must be running (it starts both). |
| System check: "Permission denied" on the catalogue | Publish `firestore.rules` in the Console (step 1.5). |
| System check: "No products found" | `npm run seed`. |
| Role still `customer` after `make-admin` | Click **Run again**, or sign out and in. |
| `check:rules`: "Could not create the temporary test user" | Enable Email/Password sign-in (step 1.1). |
| `check:rules`: an "allowed" check fails | `npm run seed`, and publish the rules. |
| "Cannot reach the server" when placing an order | `npm run dev` runs both; check the server terminal for errors. |
| Cart line says "Out of stock" / "Only N left" | Someone else bought it or an admin changed stock. Reduce or remove the line. |
| Admin: "Permission denied by the security rules" | Your account is not admin yet (`make-admin`, then Run again on Status), or the rules were not published. |
| Chat: "GEMINI_API_KEY is not set" | Add it to `server/.env` and restart. |
| Assistant says it is busy / rate limited | Free-tier limit. Wait a minute, or raise `--delay` for `eval:agent`. |
| `eval:agent` reports INCONCLUSIVE | Model/network errors, not failures. Check the key and connection, rerun. |
| An order fails with "index" in the message | Not expected: the queries use single-field filters only. Send me the full message. |

## Known limits

- Deleting a product does not remove it from carts that already hold it; those lines show "No longer available"
  and block checkout until the customer removes them.
- Order status is always "placed"; there is no fulfilment or cancellation flow.
- Assistant conversations live in server memory (single process, 2 h idle expiry); restarting the server clears them.
  Changes the assistant made are already in Firestore and stay.
- The evaluation set is small and partly written by the same author as the assistant; treat the score as a
  smoke test, not a guarantee. Free-tier Gemini has rate limits and can be slow or busy.
- No product images (a typographic plate stands in), no reviews, no payments.
- The production bundle is about 750 KB because of the Firebase library; fine for a local demo.

## Roadmap

1. Foundation (done)
2. Storefront and admin (done)
3. AI backend: Gemini tool loop, role-based tools, confirmation for destructive actions (done)
4. Chat panel with live updates, demo script, final verification (done)
