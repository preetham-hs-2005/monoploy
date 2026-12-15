# Monopoly World Tour

A private-room property-trading game with Companies, F1 Circuits, and World Places boards. The React client talks to a FastAPI server over HTTP and WebSockets. The server owns dice rolls, turn validation, purchases, rent, auctions, and room state. Local development saves rooms to `server/data/rooms.json`; the deployed server uses Firestore (`ROOM_STORAGE=firestore`).

## Run locally

Requirements: Node.js 20.19+ and Python 3.10+.

Install dependencies from the repository root:

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r server/requirements.txt
```

Start the API and frontend in separate terminals:

```sh
.venv/bin/python -m uvicorn server.main:app --reload --port 8000
```

```sh
npm run dev
```

On Windows, use `.venv\Scripts\python.exe` for the Python commands.

Open the Vite URL, create a private table, and share its invite link. The API currently accepts browser requests from `localhost:5173` and `127.0.0.1:5173`.

## Firebase deployment setup

The Firebase project ID from the supplied web config is recorded in `.firebaserc`. Hosting publishes the Vite `dist/` folder. `/api/**` is configured to rewrite to a Cloud Run service named `monopoly-api` in `asia-south1`; the browser's WebSocket connection goes directly to that Cloud Run service because it needs a WebSocket upgrade. Set `VITE_WS_URL` in `.env.production` to the service URL before building for Hosting. Firebase Authentication uses the public web configuration in `src/auth.ts`; password verification and session persistence are managed by Firebase.

The deployment uses Firebase Hosting, `monopoly-api` on Cloud Run in `asia-south1`, and Firestore for room persistence. The runtime service account has the Datastore User role. Browser clients access game state through the server; private seat credentials are excluded from public room snapshots. The server is limited to one instance because live connections are coordinated in memory. See [Firebase Hosting rewrites to Cloud Run](https://firebase.google.com/docs/hosting/cloud-run) and [Cloud Run WebSockets](https://cloud.google.com/run/docs/triggering/websockets) for the hosting and connection limits.

Google sign-in and email/password are configured in `firebase.json`. Apply the provider settings with `firebase deploy --only auth --project monopoly24`. Existing email accounts can sign in and connect Google from the account panel to keep their saved seats and statistics. [Firebase Auth provider configuration](https://firebase.google.com/docs/auth/configure-providers-cli)

Once the API service and project access are ready, set `VITE_WS_URL` in `.env.production` to the deployed API's `wss://` URL and run `npm run deploy:web`.

## Current gameplay

- Create a private table for 2–5 players. The host selects the board, can remove players from the lobby, sets starting cash and the turn timer, and starts the game. Starting cash defaults to $15,000. All three boards share the same 40-space rules and gameplay features.
- Players can change their lobby nickname and choose a token color. The color matches their numbered token, roster card, and the glowing ownership strip on their properties. Click a player for their portfolio or a tile for its title deed.
- The landing outcome is revealed after the token moves. Chance and Community Chest cards pause play while everyone reads them. The active player clicks the card to return it and apply its effect. Timed tables use the configured turn limit for the card prompt.
- Declining a property sends it to an open auction. Bids start at the listed property price and can rise by as little as $10. A 25-second inactivity countdown restarts after each bid.
- Players can exchange properties and cash. Each new offer appears publicly in the game log. The sender can withdraw, and the recipient can accept, reject, or counter. A counteroffer replaces the original only when sent. Historical private offers retain their original visibility.
- The game log shows the newest event at the bottom with a label and color. The theme and sound controls are available in the game, and reduced-motion preferences limit decorative effects.
- Refreshing restores a guest seat in the same browser. Signed-in players can recover their seat across devices. **Quit game** returns the player home, while **Quit & spectate** keeps the live board open. Both return the player’s assets to the Bank.
- Unstarted lobbies expire after one hour without a lobby action or a new player. An in-progress game expires after 24 hours with no active player connected. Finished games expire after 24 hours.
- If a player disconnects while resolving a debt and another active player stays connected, they have two minutes to reconnect. After that, the server pays from the player's available cash or declares them bankrupt so the game can continue.
- Turns advance automatically after the space and any purchase, auction, card, or payment are resolved. Doubles still give the current player another roll.
- The game includes GO salary, rent, taxes, doubles, jail, mortgages, houses and hotels, and bankruptcy. The card decks are shortened and some bankruptcy rules are simplified.

The rules reference selected for this implementation is Hasbro's Classic Monopoly instructions. See [Hasbro Classic Monopoly instructions](https://instructions.hasbro.com/en-in/instruction/monopoly-game). This project is an independent fan-made prototype and is not affiliated with or endorsed by Hasbro or the named companies.

F1 circuit artwork by [julesr0y](https://github.com/julesr0y/f1-circuits-svg), sourced via [F1DB](https://github.com/f1db/f1-circuits-svg) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The source paths use tighter view boxes and theme-aware strokes in the game.

The World Places board uses Wikimedia Commons photographs, credited by photographer and license on each title deed. Dark mode uses AI-relit nighttime adaptations of the same photographs, with matching aspect ratios and crop positions. The originals and adapted images retain the licenses listed on each deed.

## Verification

```sh
npm run build
npm run lint
.venv/bin/python -m unittest discover -s server -t .
```

The server tests cover seat recovery, lobby settings, board parity, timed turns, card reveal and resolution, auctions, trades, quitting, and winner statistics. Tests use local fixtures and replace Firebase token verification.
