# Monopoly World Tour

A private-room Monopoly browser game with a global company board. The React client talks to a FastAPI server over HTTP and WebSockets. The server owns dice rolls, turn validation, purchases, rent, auctions, and room state. Local development saves rooms to `server/data/rooms.json`; the deployed server uses Firestore (`ROOM_STORAGE=firestore`).

## Run locally

Requirements: Node.js 20.19+ and Python 3.10+.

1. Install the browser app dependencies with `npm install`.
2. Create a Python environment and install the server requirements:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r server\requirements.txt
   ```

3. Start the API in one terminal:

   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn server.main:app --reload --port 8000
   ```

4. Start Vite in another terminal:

   ```powershell
   npm run dev
   ```

Open the Vite URL, create a private table, and share its invite link. The API currently accepts browser requests from `localhost:5173` and `127.0.0.1:5173`.

## Firebase deployment setup

The Firebase project ID from the supplied web config is recorded in `.firebaserc`. Hosting publishes the Vite `dist/` folder. `/api/**` is configured to rewrite to a Cloud Run service named `monopoly-api` in `asia-south1`; the browser's WebSocket connection goes directly to that Cloud Run service because it needs a WebSocket upgrade. Set `VITE_WS_URL` in `.env.production` to the service URL before building for Hosting. Firebase Authentication uses the public web configuration in `src/auth.ts`; password verification and session persistence are managed by Firebase.

The deployment uses Firebase Hosting, `monopoly-api` on Cloud Run in `asia-south1`, and Firestore for room persistence. The runtime service account has the Datastore User role. Browser clients access game state through the server; private seat credentials are excluded from public room snapshots. The server is limited to one instance because live connections are coordinated in memory. See [Firebase Hosting rewrites to Cloud Run](https://firebase.google.com/docs/hosting/cloud-run) and [Cloud Run WebSockets](https://cloud.google.com/run/docs/triggering/websockets) for the hosting and connection limits.

Once the API service and project access are ready, set `VITE_WS_URL` in `.env.production` to the deployed API's `wss://` URL and run `npm run deploy:web`.

## Current gameplay

- Light/dark appearance follows the system preference initially and remembers the player's choice.
- Email/password accounts save lifetime matches, wins, property purchases, rent collected and rolls played. `/api/me` lists the account's saved tables. The server verifies Firebase ID tokens; account IDs, guest seat keys and request deduplication data are excluded from room snapshots. Guests can keep playing without an account.
- Signing in on another device and reopening the invitation restores the account's existing seat. Same-browser guest seats also survive refreshes and disconnections. Signing in from an existing guest seat links that seat to the account. Match nicknames remain independent of account names and can be edited in the lobby.
- Players choose unique pawn colors in the lobby. Their pawn, player card and property ownership badge share that color.
- Hosts can set starting cash ($500–$10,000) and a turn timer (unlimited, 30, 60, 90, 120, 180 or 300 seconds). At expiry the server rolls, auctions an unbought property, passes an auction bid or ends a resolved turn. Debt resolution is untimed. An empty table pauses until a player reconnects.
- The Rules button opens an in-game reference and links the official Classic rulebook. Clicking a player opens their portfolio.
- Trading has separate give/receive columns, multiple property selection, cash inputs, an exact offer review, recipient acceptance, withdrawals and counteroffers. Offers can be made between rolls or after a move resolves. Each offer can be shared with the table or kept private to its participants; the same privacy choice applies to accepted deal history. The server revalidates ownership, development and cash at acceptance.
- The game log and deal viewer sit beside the board, with an activity shortcut in the board toolbar. Dice, slower 320 ms pawn steps and property purchases animate. The server hides landing outcomes, rent/tax balance changes and action controls until the movement finishes.

- The host can choose Companies, F1 Circuits, or World Places in the lobby. Each theme has 40 spaces and the same prices, space types and color groups. The theme stays attached to the saved room and cannot change after a match starts.
- Property names face the screen on every edge. Color groups use broad colored bands and tinted backgrounds; owned properties show a separate player color, player number and nickname. Tapping a space opens its owner and property details.
- The player roster sits above the square board, with the turn controls and game log alongside it on desktop. Phones see the full board at default zoom and can scroll it after zooming in. Each player has an individual colored pawn; dice rolls, pawn movement and purchases animate for everyone at the table. Reduced motion preferences disable decorative motion.

- Private rooms support 2–5 players. The six-character room code is unlisted; players need the invite link or code.
- The host starts the match after at least two seats are filled. Nickname, token, room, and game state are saved locally or on the server as appropriate.
- Players can reconnect from the same browser identity after a refresh or server restart, or use the same signed-in account on another device.
- The game has a 40-space board, $1,500 starting cash, GO salary, dice movement, company purchases, auctions, rent, railroad and utility rent, taxes, Chance and Community Chest effects, doubles, jail, and bankruptcy.
- Players can build evenly up to hotels, sell buildings, mortgage or unmortgage companies, propose cash/property trades, and raise cash to settle debt before declaring bankruptcy.
- The property prices and rent schedule follow the classic board progression, with company names in place of street names.

## Next gameplay work

This is not yet a complete Classic match: the Chance and Community Chest decks are a smaller paraphrased subset, debt bankruptcy settlement and creditor asset handling need more rule detail, and auctions currently allow one bid per player. Scaling beyond one server instance requires coordination across instances. An invite link works for friends who can reach the same deployed server.

The rules reference selected for this implementation is Hasbro's Classic Monopoly instructions. See [Hasbro Classic Monopoly instructions](https://instructions.hasbro.com/en-in/instruction/monopoly-game). This project is an independent fan-made prototype and is not affiliated with or endorsed by Hasbro or the named companies.

## Session checks

Run `.\.venv\Scripts\python.exe -m unittest server.test_sessions -v` for account seat recovery, lobby settings/colors/names, landing suspense, trade privacy/validation, connection status, timer expiry and win-stat deduplication. These checks replace Firebase token verification with a test identity and do not alter production rooms. `npm run build` checks the TypeScript frontend and produces the Hosting bundle.
