import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { GROUP_COLORS } from "./types";
import type { Player, Room, Trade } from "./types";
export function Modal({
  title,
  onClose,
  children,
  wide = false,
  className = "",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key === "Tab") {
        const nodes = box.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input,select,a[href],[tabindex="0"]',
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handle);
    box.current?.focus();
    return () => {
      document.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, []);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        ref={box}
        tabIndex={-1}
        className={`app-modal ${wide ? "wide-modal" : ""} ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="modal-close"
          onClick={onClose}
          aria-label="Close dialog"
        >
          ×
        </button>
        <h2>{title}</h2>
        {children}
      </section>
    </div>
  );
}
export function Rules({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Monopoly rules" onClose={onClose}>
      <p className="muted">
        A quick reference for the table. Starting money and the turn timer
        follow this room’s lobby settings.
      </p>
      {[
        [
          "Your turn",
          "Roll two dice, move clockwise and resolve the space. Passing GO earns $200. Doubles give another roll; three doubles send you to Jail.",
        ],
        [
          "Buying & auctions",
          "Buy an unowned property at its printed price or send it to auction. Any active player can bid in any order, including the player who landed there. The opening bid is $10 and each raise is at least $1. The highest bidder pays the Bank.",
        ],
        [
          "Rent & color sets",
          "Pay the owner rent unless the property is mortgaged. Complete a color group to build. Unimproved complete groups charge double base rent under Classic rules.",
        ],
        [
          "Houses & hotels",
          "Build evenly across a complete color group. Four houses on every property are needed before hotels. The bank has 32 houses and 12 hotels. Sell evenly at half the building cost.",
        ],
        [
          "Mortgages",
          "Sell all buildings in a color group before mortgaging it. A mortgage raises half the printed price. Unmortgaging costs the mortgage plus 10% interest.",
        ],
        [
          "Jail",
          "Pay $50 before rolling, use a Get Out of Jail Free card, or try for doubles. After the third unsuccessful roll you must pay and move. Jail doubles do not grant another roll.",
        ],
        [
          "Trading",
          "Offer cash and undeveloped properties. The recipient must accept. There are no loans or future payment promises. Private offers are visible only to the two participants.",
        ],
        [
          "Debt & bankruptcy",
          "Raise cash by selling buildings, mortgaging or trading. If you cannot pay, declare bankruptcy. The last solvent player wins.",
        ],
        [
          "Leaving a game",
          "At this table, quitting returns your assets to the Bank, clears mortgages, and auctions your deeds if at least two players remain.",
        ],
        [
          "Free Parking & taxes",
          "Free Parking awards no cash. Income Tax is $200 and Luxury Tax is $100. Tax and card payments go to the bank.",
        ],
        [
          "Timer & reconnects",
          "The server runs the turn timer. At expiry it rolls, auctions an unbought property or ends a resolved turn. Auctions have a separate 25-second inactivity timer that restarts after each bid. Debt resolution is not timed. A disconnected player keeps their seat. Sign in to recover it on another device.",
        ],
      ].map(([title, body]) => (
        <section className="rule-entry" key={title}>
          <h3>{title}</h3>
          <p>{body}</p>
        </section>
      ))}
      <p className="rules-limit">
        This build uses shortened card decks and simplified bankruptcy rules. The official Classic rulebook is the reference for the
        full game.
      </p>
      <a
        href="https://instructions.hasbro.com/en-in/instruction/monopoly-game"
        target="_blank"
        rel="noreferrer"
      >
        Open the official Hasbro rulebook ↗
      </a>
    </Modal>
  );
}
export function Portfolio({
  player,
  room,
  onClose,
  onTrade,
  canTrade,
}: {
  canTrade: boolean;
  player: Player;
  room: Room;
  onClose: () => void;
  onTrade: () => void;
}) {
  const indices = Object.keys(room.owned || {})
    .map(Number)
    .filter((i) => room.owned?.[String(i)] === player.id);
  const worth =
    player.cash +
    indices.reduce((sum, i) => sum + (room.board?.[i].price || 0), 0);
  return (
    <Modal
      title={`${player.token} ${player.name}’s portfolio`}
      onClose={onClose}
    >
      <div className="portfolio-summary">
        <div>
          <small>Cash</small>
          <b>${player.cash.toLocaleString()}</b>
        </div>
        <div>
          <small>Properties</small>
          <b>{indices.length}</b>
        </div>
        <div>
          <small>Cash + deed value</small>
          <b>${worth.toLocaleString()}</b>
        </div>
      </div>
      <p className="muted">
        {player.quit ? "Left the game" : player.connected ? "Connected" : "Offline · Seat reserved"}
        {player.jailed ? " · In Jail" : ""}
        {player.bankrupt && !player.quit ? " · Bankrupt" : ""}
      </p>
      {!indices.length && <p className="empty-note">No properties yet.</p>}
      <div className="portfolio-properties">
        {indices.map((i) => {
          const s = room.board![i],
            level = room.buildings?.[String(i)] || 0;
          return (
            <div
              key={i}
              style={{
                borderLeftColor: GROUP_COLORS[s.group || ""] || "#8c9eab",
              }}
            >
              <b>{s.name}</b>
              <span>${s.price}</span>
              <small>
                {(room.mortgaged || []).includes(i)
                  ? "Mortgaged"
                  : level === 5
                    ? "Hotel"
                    : level
                      ? `${level} houses`
                      : "Undeveloped"}
              </small>
            </div>
          );
        })}
      </div>
      <button className="primary-button" disabled={!canTrade} onClick={onTrade}>
        Make a trade with {player.name} →
      </button>
    </Modal>
  );
}
export function TradeSummary({ trade, room }: { trade: Trade; room: Room }) {
  const from = room.players.find((p) => p.id === trade.fromId),
    to = room.players.find((p) => p.id === trade.toId);
  if (trade.private)
    return (
      <div className="deal-summary">
        <b>
          {from?.name} ↔ {to?.name}
        </b>
        <p>Private offer · Details visible to the two players.</p>
      </div>
    );
  return (
    <div className="deal-summary">
      <div>
        <b>{from?.name} gives</b>
        <span>${trade.offerCash}</span>
        {trade.offerProperties.map((i) => (
          <small key={i}>{room.board?.[i].name}</small>
        ))}
        {!trade.offerProperties.length && <small>No properties</small>}
      </div>
      <span className="deal-arrow">⇄</span>
      <div>
        <b>{to?.name} gives</b>
        <span>${trade.requestCash}</span>
        {trade.requestProperties.map((i) => (
          <small key={i}>{room.board?.[i].name}</small>
        ))}
        {!trade.requestProperties.length && <small>No properties</small>}
      </div>
    </div>
  );
}
function TradeCash({ label, balance, value, onChange }: {
  label: string;
  balance: number;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="trade-cash">
      <label className="trade-cash-value">
        <span>Cash</span>
        <span className="trade-cash-input">
          <span aria-hidden="true">$</span>
          <input type="number" min={0} max={balance} step={1} value={value}
            aria-label={label} onChange={(event) => onChange(event.target.value)} />
        </span>
      </label>
      <input type="range" min={0} max={balance} step={1}
        disabled={balance === 0}
        value={Math.max(0, Math.min(balance, Number(value) || 0))}
        aria-label={`Adjust ${label.toLowerCase()}`}
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="cash-range"><span>$0</span><span>{cashLabel(balance)} available</span></span>
    </div>
  );
}

export function TradeBuilder({
  room,
  selfId,
  targetId,
  onClose,
  onSend,
  serverError,
}: {
  serverError?: string;
  room: Room;
  selfId: string;
  targetId?: string;
  onClose: () => void;
  onSend: (values: Record<string, unknown>) => void;
}) {
  const [target, setTarget] = useState(
    targetId ||
      room.players.find((p) => p.id !== selfId && !p.bankrupt)?.id ||
      "",
  );
  const [give, setGive] = useState<number[]>([]),
    [take, setTake] = useState<number[]>([]);
  const [giveCash, setGiveCash] = useState("0"),
    [takeCash, setTakeCash] = useState("0"),
    [shared, setShared] = useState(true);
  const [review, setReview] = useState(false);
  const me = room.players.find((p) => p.id === selfId)!,
    other = room.players.find((p) => p.id === target);
  const usable = (i: number) =>
    !(room.mortgaged || []).includes(i) &&
    !room.board?.some(
      (s, j) =>
        s.group === room.board?.[i].group &&
        !!s.group &&
        !!room.buildings?.[String(j)],
    );
  const list = (
    owner: string,
    selected: number[],
    set: (value: number[]) => void,
  ) =>
    Object.keys(room.owned || {})
      .map(Number)
      .filter((i) => room.owned?.[String(i)] === owner)
      .map((i) => {
        const space = room.board![i];
        return (
          <label
            key={i}
            className={`trade-property ${selected.includes(i) ? "checked" : ""} ${!usable(i) ? "unavailable" : ""}`}
            style={{
              borderLeftColor: GROUP_COLORS[space.group || ""] || "#7e93a4",
            }}
          >
            <input
              type="checkbox"
              checked={selected.includes(i)}
              disabled={!usable(i)}
              onChange={() => {
                set(
                  selected.includes(i)
                    ? selected.filter((x) => x !== i)
                    : [...selected, i],
                );
              }}
            />
            <span>
              <b>{space.name}</b>
              <small>
                {usable(i)
                  ? `Deed value $${space.price}`
                  : "Sell buildings / unmortgage first"}
              </small>
            </span>
          </label>
        );
      });
  const offer: Trade = {
    fromId: selfId,
    toId: target,
    offerCash: Number(giveCash || 0),
    requestCash: Number(takeCash || 0),
    offerProperties: give,
    requestProperties: take,
    shared,
  };
  const valid =
    ["roll", "end", "debt"].includes(room.phase) &&
    !room.pendingTrade &&
    other && !other.bankrupt &&
    give.every((i) => room.owned?.[String(i)] === selfId && usable(i)) &&
    take.every((i) => room.owned?.[String(i)] === target && usable(i)) &&
    Number.isSafeInteger(offer.offerCash) &&
    Number.isSafeInteger(offer.requestCash) &&
    offer.offerCash >= 0 &&
    offer.requestCash >= 0 &&
    offer.offerCash <= me.cash &&
    offer.requestCash <= other.cash &&
    give.length + take.length + offer.offerCash + offer.requestCash > 0;
  return (
    <Modal title={review ? "Review offer" : "Make a trade"} onClose={onClose} wide className="trade-dialog">
      {serverError && <p className="error-banner" role="alert">{serverError}</p>}
      {review ? (
        <div className="trade-review">
          <TradeSummary trade={offer} room={room} />
          <p>{shared ? "Visible to everyone at the table." : `Private offer for ${other?.name}.`}</p>
        </div>
      ) : (
        <>
          <label className="field-label trade-partner">
            Trade with
            <select value={target} onChange={(e) => {
              setTarget(e.target.value);
              setTake([]);
              setTakeCash("0");
            }}>
              {room.players.filter((p) => p.id !== selfId && !p.bankrupt).map((p) => (
                <option key={p.id} value={p.id}>{p.token} {p.name}</option>
              ))}
            </select>
          </label>
          <div className="trade-columns">
            <section>
              <h3>You give</h3>
              <TradeCash label="Cash you give" balance={me.cash} value={giveCash} onChange={setGiveCash} />
              <div className="trade-property-list">
                {list(selfId, give, setGive)}
                {!me.properties.length && <p className="muted">No properties to offer.</p>}
              </div>
            </section>
            <section>
              <h3>You receive</h3>
              <TradeCash label="Cash you request" balance={other?.cash || 0} value={takeCash} onChange={setTakeCash} />
              <div className="trade-property-list">
                {list(target, take, setTake)}
                {!other?.properties.length && <p className="muted">No properties to request.</p>}
              </div>
            </section>
          </div>
          <label className="share-deal">
            <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
            Show the offer and result to everyone at the table
          </label>
        </>
      )}
      <div className="modal-actions">
        <button className="secondary-action" onClick={review ? () => setReview(false) : onClose}>
          {review ? "Edit offer" : "Cancel"}
        </button>
        <button className="primary-button" disabled={!valid} onClick={() => {
          if (review) onSend({ ...offer, targetId: target });
          else setReview(true);
        }}>
          {review ? "Send offer" : "Review offer"} →
        </button>
      </div>
    </Modal>
  );
}

const cashLabel = (amount: number) => `$${amount.toLocaleString()}`;

export function DeedCard({
  room, index, selfId, connected, serverError, onClose, onAction, onTrade,
}: {
  room: Room;
  index: number;
  selfId: string;
  connected: boolean;
  serverError: string;
  onClose: () => void;
  onAction: (action: string) => void;
  onTrade: () => void;
}) {
  const space = room.board![index];
  const owner = room.players.find((p) => p.id === room.owned?.[String(index)]);
  const level = room.buildings?.[String(index)] || 0;
  const mortgaged = room.mortgaged?.includes(index);
  const color = GROUP_COLORS[space.group || ""] || space.color || "#818ba8";
  const label = space.group?.replace("-", " ") || (space.type === "railroad" ? "Transit" : "Utility");
  const price = space.price ?? 0;
  const state = mortgaged ? "Mortgaged" : level === 5 ? "Hotel" : level ? `${level} ${level === 1 ? "house" : "houses"}` : "Unimproved";
  const description: Record<string, string> = {
    go: "Collect $200 from the Bank when you pass or land here.",
    chest: "Draw a Community Chest card and follow its instructions.",
    chance: "Draw a Chance card and follow its instructions.",
    tax: `Pay ${cashLabel(space.amount ?? (index === 4 ? 200 : 100))} to the Bank.`,
    jail: "If you land here normally, you are just visiting.",
    "go-to-jail": "Go directly to Jail. Your turn ends and you collect no GO payment.",
    parking: "Take a breather. There is no payment for landing here.",
  };
  const rentRows: [string, string][] = space.type === "railroad"
    ? [25, 50, 100, 200].map((value, i) => [`${i + 1} owned`, cashLabel(value)])
    : space.type === "utility"
      ? [["One owned", "4× dice roll"], ["Both owned", "10× dice roll"]]
      : (space.rents || []).map((value, i) =>
        [["Base rent", "1 house", "2 houses", "3 houses", "4 houses", "Hotel"][i], cashLabel(value)]
      );
  if (space.rents?.length) rentRows.splice(1, 0, ["Complete color set", cashLabel(space.rents[0] * 2)]);
  const costs: [string, number][] = [
    ["Mortgage", Math.floor(price / 2)],
    ["Redeem", Math.floor(price / 2) + Math.floor(price / 20)],
  ];
  if (space.buildCost) costs.push(["Build cost", space.buildCost]);
  const canManage = connected && owner?.id === selfId && room.currentPlayerId === selfId &&
    (["roll", "end"].includes(room.phase) || (room.phase === "debt" && room.debt?.payerId === selfId));

  return (
    <Modal title={space.name} onClose={onClose} className="title-deed-dialog">
      {!price ? <p className="space-description">{description[space.type]}</p> : (
        <div className="deed-stock" style={{ "--deed-group": color } as CSSProperties}>
          <div className="deed-band">
            <div><span>Title deed</span><strong>{label}</strong></div>
            <div><span>List price</span><strong>{cashLabel(price)}</strong></div>
          </div>
          <div className="deed-body">
            <div className="deed-owner">
              <div><span>Owner</span><strong>{owner ? `${owner.token} ${owner.name}` : "Bank · Unowned"}</strong></div>
              {owner && <span className="deed-state">{state}</span>}
            </div>
            <h3>Rent schedule</h3>
            <dl className="rent-schedule">
              {rentRows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
            </dl>
            <dl className="deed-costs">
              {costs.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{cashLabel(value)}</dd></div>)}
            </dl>
            {serverError && <p className="error-banner" role="alert">{serverError}</p>}
            {canManage && (
              <div className="deed-actions">
                {space.type === "company" && (
                  <>
                    <button className="secondary-action" disabled={room.phase === "debt" || mortgaged || level === 5} onClick={() => onAction("build")}>
                      {level === 4 ? "Build hotel" : "Build house"}
                    </button>
                    <button className="secondary-action" disabled={!level} onClick={() => onAction("sell_building")}>Sell building</button>
                  </>
                )}
                <button className="secondary-action" disabled={level > 0} onClick={() => onAction(mortgaged ? "unmortgage" : "mortgage")}>
                  {mortgaged ? "Redeem deed" : "Mortgage"}
                </button>
                <button className="secondary-action" disabled={!!room.pendingTrade} onClick={onTrade}>Make a trade</button>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

export function AuctionPanel({ auction, space, players, player, connected, now, onBid, onPass }: {
  auction: NonNullable<Room["auction"]>;
  space: NonNullable<Room["board"]>[number];
  players: Player[];
  player: Player | undefined;
  connected: boolean;
  now: number;
  onBid: (amount: number) => void;
  onPass: () => void;
}) {
  const [input, setInput] = useState<{ highBid: number; value: string }>();
  const draft = input?.highBid === auction.highBid ? input?.value : undefined;
  const setDraft = (value: string) => setInput({ highBid: auction.highBid, value });
  const leader = players.find((p) => p.id === auction.highBidder);
  const min = auction.highBid ? auction.highBid + 1 : auction.openingBid;
  const max = player?.cash ?? 0;
  const amount = draft === undefined ? min : Number(draft);
  const remaining = Math.min(auction.duration, Math.max(0, auction.deadline - now / 1000));
  const inAuction = !!player && auction.bidders.includes(player.id);
  const leading = !!player && player.id === auction.highBidder;
  const canBid = connected && inAuction && !leading && remaining > 0 && max >= min;
  const step = (delta: number) => setDraft(String(Math.min(max, Math.max(min, amount + delta))));

  return (
    <section className={`auction-panel ${player?.quit ? "auction-spectating" : ""}`} aria-label={`Auction for ${space.name}`}>
      <div className="auction-heading">
        <div><span>Property auction</span><h2>{space.name}</h2></div>
        <b className="auction-seconds">{Math.ceil(remaining)}s</b>
      </div>
      <progress aria-label="Auction time remaining" max={auction.duration} value={remaining} />
      <div className="auction-current" aria-live="polite">
        <span>{leader ? "Highest bid" : "Opening bid"}</span>
        <strong>{cashLabel(leader ? auction.highBid : auction.openingBid)}</strong>
        <small>{leader ? `${leader.token} ${leader.name} is leading` : "Waiting for the first bid"}</small>
      </div>
      {!player?.quit && <form className="auction-bidding" onSubmit={(event) => {
        event.preventDefault();
        if (canBid && Number.isInteger(amount) && amount >= min && amount <= max) onBid(amount);
      }}>
        <div className="auction-stepper">
          <button type="button" onClick={() => step(-1)} disabled={!canBid || amount <= min} aria-label="Decrease bid">−</button>
          <label>
            <span>$</span>
            <input type="number" min={min} max={max} step={1} value={draft ?? min}
              disabled={!canBid} aria-label="Your bid" onChange={(event) => setDraft(event.target.value)} />
          </label>
          <button type="button" onClick={() => step(1)} disabled={!canBid || amount >= max} aria-label="Increase bid">+</button>
        </div>
        <div className="auction-actions">
          <button className="primary-button" disabled={!canBid || !Number.isInteger(amount) || amount < min || amount > max}>
            Place bid
          </button>
          <button type="button" className="secondary-action" disabled={!connected || !inAuction || leading || remaining <= 0} onClick={onPass}>
            Pass
          </button>
        </div>
      </form>}
      <p className="auction-note">
        {remaining <= 0 ? "Closing auction…" : leading ? "You’re the highest bidder." : !inAuction ? "Watching the auction." : max < min ? "Your cash is below the minimum bid." : `Available cash ${cashLabel(max)}`}
      </p>
    </section>
  );
}
