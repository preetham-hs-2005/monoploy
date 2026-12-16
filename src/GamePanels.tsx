import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { createPortal } from "react-dom";
import { AUCTION_BID_INCREMENT, GO_SALARY, JAIL_BAIL, money as cashLabel } from "./economy";
import { GROUP_COLORS } from "./types";
import type { Debt, Player, Room, ThemeId, Trade, TradeAction } from "./types";
import { displayPlayerColor } from "./motion";
import { CircuitOutline } from "./CircuitOutline";
import { CompanyLogo } from "./CompanyLogo";
import { COMPANY_LOGOS } from "./companyLogos";
import { rentLabel } from "./propertyRent";
import { SpecialSpaceMark } from "./SpecialSpaceMark";
import { AtlasLettering } from "./AtlasLettering";
import { STREET_PHOTOS } from "./streetPhotos";
import { AtlasArt } from "./AtlasArt";
import { propertySymbolFor, specialSpaceKind } from "./boardSymbols";
import { LANDMARKS, landmarkPhotoUrl } from "./landmarks";
import { useDeadlineClock } from "./useDeadlineClock";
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
          `Roll two dice, move clockwise and resolve the space. Passing GO earns ${cashLabel(GO_SALARY)}. The turn advances automatically after the space is resolved. Doubles give another roll, and three doubles send you to Jail.`,
        ],
        [
          "Buying & auctions",
          `Buy an unowned property at its printed price or send it to auction. Any active player can bid in any order, including the player who landed there. Bidding starts at the listed property price. Each raise is at least ${cashLabel(AUCTION_BID_INCREMENT)}. The highest bidder pays the Bank.`,
        ],
        [
          "Rent & color sets",
          "Rent is charged automatically. Mortgaged properties collect no rent. Under this game’s house rule, owners in Jail also collect no rent.",
        ],
        [
          "Houses & hotels",
          "Build one house or hotel per complete color set per turn. Build evenly across each set. Four houses on every property are needed before hotels. The bank has 32 houses and 12 hotels. Sell evenly at half the building cost.",
        ],
        [
          "Mortgages",
          "Sell all buildings in a color group before mortgaging it. A mortgage raises half the printed price. Unmortgaging costs the mortgage plus 10% interest.",
        ],
        [
          "Jail",
          `Pay ${cashLabel(JAIL_BAIL)} before rolling, use a Get Out of Jail Free card, or try for doubles. After the third unsuccessful roll you must pay and move. Jail doubles do not grant another roll.`,
        ],
        [
          "Trading",
          "Offer cash and undeveloped properties. The recipient must accept. There are no loans or future payment promises. New offers and their outcomes are visible to everyone in the game log.",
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
          "Free Parking awards no cash. Income Tax is $2,000 and Luxury Tax is $1,000. Tax and card payments go to the bank.",
        ],
        [
          "Timer & reconnects",
          "The server runs the turn timer. At expiry it rolls, auctions an unbought property or ends a resolved turn. Auctions have a separate 25-second inactivity timer that restarts after each bid. If a player who owes money disconnects while others are still at the table, they have two minutes to reconnect. After that, the server pays from their available cash or declares them bankrupt. Sign in to recover your seat on another device.",
        ],
      ].map(([title, body]) => (
        <section className="rule-entry" key={title}>
          <h3>{title}</h3>
          <p>{body}</p>
        </section>
      ))}
      <p className="rules-limit">
        This game limits each color set to one build per turn and uses shortened card decks and simplified bankruptcy rules.
        See the official Classic rulebook for the full rules.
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
  onSelectProperty,
}: {
  canTrade: boolean;
  player: Player;
  room: Room;
  onClose: () => void;
  onTrade: () => void;
  onSelectProperty?: (index: number) => void;
}) {
  const indices = Object.keys(room.owned || {})
    .map(Number)
    .filter((i) => room.owned?.[String(i)] === player.id);
  const worth =
    player.cash +
    indices.reduce((sum, i) => sum + (room.board?.[i].price || 0), 0);
  return (
    <Modal
      title={`${player.name}’s portfolio`}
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
      {indices.length > 0 && onSelectProperty && room.debt?.payerId === player.id && room.phase === "debt" && (
        <p className="muted">Choose a deed to mortgage it or sell its buildings.</p>
      )}
      <div className="portfolio-properties">
        {indices.map((i) => {
          const s = room.board![i],
            level = room.buildings?.[String(i)] || 0;
          const style = { borderLeftColor: GROUP_COLORS[s.group || ""] || "#8c9eab" };
          const details = (
            <>
              <b>{s.name}</b>
              <span>{cashLabel(s.price ?? 0)}</span>
              <small>
                {(room.mortgaged || []).includes(i)
                  ? "Mortgaged"
                  : level === 5
                    ? "Hotel"
                    : level
                      ? `${level} houses`
                      : "Undeveloped"}
              </small>
            </>
          );
          return onSelectProperty
            ? <button type="button" key={i} style={style} onClick={() => onSelectProperty(i)}>{details}</button>
            : <div key={i} style={style}>{details}</div>;
        })}
      </div>
      <button className="primary-button" disabled={!canTrade} onClick={onTrade}>
        {onSelectProperty ? "Make a trade" : `Make a trade with ${player.name}`} →
      </button>
    </Modal>
  );
}
export function TradeSummary({ trade, room }: { trade: Trade; room: Room }) {
  const from = room.players.findIndex((p) => p.id === trade.fromId);
  const to = room.players.findIndex((p) => p.id === trade.toId);
  if (trade.private) {
    return <p className="private-trade">Private offer between {room.players[from]?.name} and {room.players[to]?.name}.</p>;
  }
  const sides = [
    { seat: from, cash: trade.offerCash, deeds: trade.offerProperties },
    { seat: to, cash: trade.requestCash, deeds: trade.requestProperties },
  ];
  return (
    <div className="deal-summary">
      {sides.map(({ seat, cash, deeds }, index) => {
        const player = room.players[seat];
        return (
          <div className="deal-side" key={index} style={{ "--deal-player": displayPlayerColor(player?.color, Math.max(0, seat)) } as CSSProperties}>
            <b>{player?.name || "Player"} gives</b>
            {cash > 0 && <strong>{cashLabel(cash)}</strong>}
            {deeds.map((i) => <small key={i}>{room.board?.[i]?.name || `Space ${i}`}</small>)}
            {!cash && !deeds.length && <small>Nothing</small>}
          </div>
        );
      })}
    </div>
  );
}

export function LiveTradeOffer({ trade, room, selfId, locked, onAction }: {
  trade: Trade;
  room: Room;
  selfId: string;
  locked: boolean;
  onAction: (action: TradeAction, trade: Trade) => void;
}) {
  const sender = selfId === trade.fromId;
  const recipient = selfId === trade.toId;
  const auction = room.phase === "auction";
  return (
    <div className="live-trade-offer" data-live-trade tabIndex={-1}>
      <TradeSummary trade={trade} room={room} />
      {sender && <button type="button" className="secondary-action trade-withdraw" disabled={locked} onClick={() => onAction("cancel_trade", trade)}>Withdraw offer</button>}
      {recipient && (
        <>
          <div className="trade-offer-actions">
            <button type="button" className="primary-button" disabled={locked || auction} onClick={() => onAction("accept_trade", trade)}>Accept</button>
            <button type="button" className="secondary-action" disabled={locked} onClick={() => onAction("reject_trade", trade)}>Reject</button>
            <button type="button" className="secondary-action trade-counter" disabled={locked} onClick={() => onAction("counter", trade)}>Counteroffer</button>
          </div>
          {auction && <small className="trade-wait">You can accept when the auction ends.</small>}
        </>
      )}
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
  counter,
  onClose,
  onSend,
  serverError,
}: {
  serverError?: string;
  room: Room;
  selfId: string;
  targetId?: string;
  counter?: Trade | null;
  onClose: () => void;
  onSend: (values: Record<string, unknown>) => void;
}) {
  const [target, setTarget] = useState(
    targetId ||
      room.players.find((p) => p.id !== selfId && !p.bankrupt)?.id ||
      "",
  );
  const me = room.players.find((p) => p.id === selfId)!;
  const other = room.players.find((p) => p.id === target);
  const [give, setGive] = useState(() => (counter?.requestProperties || []).filter((i) => room.owned?.[String(i)] === selfId));
  const [take, setTake] = useState(() => (counter?.offerProperties || []).filter((i) => room.owned?.[String(i)] === target));
  const [giveCash, setGiveCash] = useState(() => String(Math.min(counter?.requestCash || 0, me.cash)));
  const [takeCash, setTakeCash] = useState(() => String(Math.min(counter?.offerCash || 0, other?.cash || 0)));
  const [review, setReview] = useState(false);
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
                  ? `Deed value ${cashLabel(space.price ?? 0)}`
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
    offerProperties: give.filter((i) => room.owned?.[String(i)] === selfId && usable(i)),
    requestProperties: take.filter((i) => room.owned?.[String(i)] === target && usable(i)),
  };
  const valid =
    ["roll", "end", "debt"].includes(room.phase) &&
    (counter ? room.pendingTrade?.toId === selfId && room.pendingTrade.id === counter.id : !room.pendingTrade) &&
    other && !other.bankrupt &&
    Number.isSafeInteger(offer.offerCash) &&
    Number.isSafeInteger(offer.requestCash) &&
    offer.offerCash >= 0 &&
    offer.requestCash >= 0 &&
    offer.offerCash <= me.cash &&
    offer.requestCash <= other.cash &&
    offer.offerProperties.length + offer.requestProperties.length + offer.offerCash + offer.requestCash > 0;
  return (
    <Modal title={review ? "Review offer" : counter ? "Make a counteroffer" : "Make a trade"} onClose={onClose} wide className="trade-dialog">
      {serverError && <p className="error-banner" role="alert">{serverError}</p>}
      {review ? (
        <div className="trade-review">
          <TradeSummary trade={offer} room={room} />
          <p>The offer will appear in everyone’s game log.</p>
        </div>
      ) : (
        <>
          <label className="field-label trade-partner">
            Trade with
            <select value={target} disabled={!!counter} onChange={(e) => {
              setTarget(e.target.value);
              setTake([]);
              setTakeCash("0");
            }}>
              {room.players.filter((p) => p.id !== selfId && !p.bankrupt).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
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
        </>
      )}
      <div className="modal-actions">
        <button className="secondary-action" onClick={review ? () => setReview(false) : onClose}>
          {review ? "Edit offer" : "Cancel"}
        </button>
        <button className="primary-button" disabled={!valid} onClick={() => {
          if (review) onSend({ ...offer, targetId: target, ...(counter && { counterTradeId: counter.id ?? null }) });
          else setReview(true);
        }}>
          {review ? "Send offer" : "Review offer"} →
        </button>
      </div>
    </Modal>
  );
}


export function DeedCard({
  room, index, dark, selfId, connected, serverError, onClose, onAction, onTrade,
}: {
  room: Room;
  index: number;
  dark: boolean;
  selfId: string;
  connected: boolean;
  serverError: string;
  onClose: () => void;
  onAction: (action: string) => void;
  onTrade: () => void;
}) {
  const space = room.board![index];
  const boardTheme = room.theme ?? "companies";
  const special = specialSpaceKind(space);
  const atlasSymbol = boardTheme === "places" && propertySymbolFor(space, boardTheme);
  const landmark = room.theme === "places" && space.type === "company" ? LANDMARKS[space.name] : undefined;
  const street = landmark && STREET_PHOTOS[landmark.asset];
  const credit = dark && landmark?.night ? landmark.night : landmark;
  const owner = room.players.find((p) => p.id === room.owned?.[String(index)]);
  const level = room.buildings?.[String(index)] || 0;
  const setBuiltThisTurn = room.builtGroupsThisTurn?.includes(space.group ?? "");
  const mortgaged = room.mortgaged?.includes(index);
  const groupHasBuildings = !!space.group && !!room.board?.some(
    (deed, i) => deed.group === space.group && (room.buildings?.[String(i)] ?? 0) > 0,
  );
  const mortgageBlockedByBuildings = !mortgaged && (level > 0 || groupHasBuildings);
  const color = GROUP_COLORS[space.group || ""] || space.color || "#818ba8";
  const label = space.group?.replace("-", " ") || (space.type === "railroad" ? "Transit" : "Utility");
  const price = space.price ?? 0;
  const sale = room.deedSales?.[String(index)];
  const state = mortgaged ? "Mortgaged" : level === 5 ? "Hotel" : level ? `${level} ${level === 1 ? "house" : "houses"}` : "Unimproved";
  const description: Record<string, string> = {
    go: `Collect ${cashLabel(GO_SALARY)} from the Bank when you pass or land here.`,
    chest: "Draw a Community Chest card and follow its instructions.",
    chance: "Draw a Chance card and follow its instructions.",
    tax: `Pay ${cashLabel(space.amount ?? (index === 4 ? 2000 : 1000))} to the Bank.`,
    jail: "If you land here normally, you are just visiting.",
    "go-to-jail": "Go directly to Jail. Your turn ends and you collect no GO payment.",
    parking: "Take a breather. There is no payment for landing here.",
  };
  const rentRows: [string, string][] = space.type === "railroad"
    ? [250, 500, 1000, 2000].map((value, i) => [`${i + 1} owned`, cashLabel(value)])
    : space.type === "utility"
      ? [["One owned", "$40 × dice total"], ["Both owned", "$100 × dice total"]]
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
      {!price ? (
        special ? (
          <div className="space-preview" data-board={boardTheme} data-space-kind={special}>
            <SpecialSpaceMark theme={boardTheme} kind={special} />
            <p>{description[space.type]}</p>
          </div>
        ) : <p className="space-description">{description[space.type]}</p>
      ) : (
        <div className="deed-stock" style={{ "--deed-group": color } as CSSProperties}>
          <div className="deed-band">
            <div><span>Title deed</span><strong>{label}</strong></div>
            <div>
              <span>{owner ? "Current rent" : "List price"}</span>
              <strong>{owner ? rentLabel(space, room.rentQuotes?.[String(index)]) : cashLabel(price)}</strong>
            </div>
          </div>
          <div className="deed-body">
            {atlasSymbol && <AtlasArt kind={atlasSymbol} name={space.name} />}
            {boardTheme === "companies" && COMPANY_LOGOS[space.name] && (
              <div className="deed-brand property-brand-mark"><CompanyLogo name={space.name} /></div>
            )}
            {room.theme === "f1" && space.type === "company" && <CircuitOutline name={space.name} detail />}
            {landmark && credit && (
              <figure className="deed-landmark">
                <div className="deed-landmark-photo">
                  <img src={landmarkPhotoUrl(landmark, dark)} data-night={dark ? landmark.nightFilter ?? true : undefined}
                    alt={landmark.landmark} style={{ objectPosition: landmark.focus }} />
                  {street && (
                    <div className="street-fragment" aria-hidden="true">
                      <img src={`${import.meta.env.BASE_URL}landmarks/streets/${street.file}`} alt=""
                        data-rickshaw={space.name === "Bangalore" || undefined} />
                    </div>
                  )}
                  <AtlasLettering name={space.name} />
                </div>
                <figcaption>
                  <strong>{landmark.landmark}</strong>
                  <div>
                    Photo by <a href={credit.source} target="_blank" rel="noreferrer">{credit.author}</a>
                    {" · "}
                    {credit.licenseUrl
                      ? <a href={credit.licenseUrl} target="_blank" rel="noreferrer">{credit.license}</a>
                      : credit.license}
                    {dark && (landmark.night ? " · Night photo, colour adjusted" : " · Night lighting generated from the source photo")}
                  </div>
                  {street?.credit && (
                    <div>Inset by <a href={street.credit.source} target="_blank" rel="noreferrer">{street.credit.author}</a>
                      {" · "}<a href={street.credit.licenseUrl} target="_blank" rel="noreferrer">{street.credit.license}</a> · Cropped
                    </div>
                  )}
                </figcaption>
              </figure>
            )}
            <div className="deed-owner">
              <div><span>Owner</span><strong>{owner ? `${owner.name}` : "Bank · Unowned"}</strong></div>
              {owner && <span className="deed-state">{owner.jailed && !mortgaged ? `${state} · Owner in Jail` : state}</span>}
            </div>
            {owner && (
              <dl className="deed-costs deed-prices">
                <div><dt>List price</dt><dd>{cashLabel(price)}</dd></div>
                <div>
                  <dt>{sale && sale.buyerId !== owner.id ? "Last bank sale" : "Bought for"}</dt>
                  <dd>{sale ? cashLabel(sale.amount) : "Unknown"}</dd>
                </div>
              </dl>
            )}
            <h3>Rent schedule</h3>
            <dl className="rent-schedule">
              {rentRows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
            </dl>
            <dl className="deed-costs">
              {costs.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{cashLabel(value)}</dd></div>)}
            </dl>
            {serverError && <p className="error-banner" role="alert">{serverError}</p>}
            {canManage && mortgageBlockedByBuildings && (
              <p className="muted">Sell all buildings in this color set before mortgaging.</p>
            )}
            {canManage && (
              <div className="deed-actions">
                {space.type === "company" && (
                  <>
                    <button className="secondary-action" disabled={room.phase === "debt" || mortgaged || level === 5 || setBuiltThisTurn} onClick={() => onAction("build")}>
                      {setBuiltThisTurn ? "Set already upgraded" : level === 4 ? "Build hotel" : "Build house"}
                    </button>
                    <button className="secondary-action" disabled={!level} onClick={() => onAction("sell_building")}>Sell building</button>
                  </>
                )}
                <button className="secondary-action" disabled={mortgageBlockedByBuildings} onClick={() => onAction(mortgaged ? "unmortgage" : "mortgage")}>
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

export function DebtPanel({
  debt, payer, creditor, isPayer, connected, canManageProperties, tradeOpen, error,
  onManageProperties, onTrade, onSettle, onBankruptcy,
}: {
  debt: Debt;
  payer: Player;
  creditor?: Player;
  isPayer: boolean;
  connected: boolean;
  canManageProperties: boolean;
  tradeOpen: boolean;
  error: string;
  onManageProperties: () => void;
  onTrade: () => void;
  onSettle: () => void;
  onBankruptcy: () => void;
}) {
  const [confirmBankruptcy, setConfirmBankruptcy] = useState(false);
  const shortfall = Math.max(0, debt.amount - payer.cash);
  const canSettle = shortfall === 0;
  const payee = creditor?.name ?? "the Bank";
  const reason = debt.reason.startsWith("in rent to ") ? "Rent" : debt.reason.replace(/^for /, "");
  const now = useDeadlineClock(debt.reconnectDeadline);
  const reconnectSeconds = debt.reconnectDeadline == null
    ? null
    : Math.max(0, Math.ceil(debt.reconnectDeadline - now / 1000));

  return (
    <section className="debt-panel" aria-labelledby="debt-heading" data-ready={canSettle}>
      <header className="debt-header">
        <h2 id="debt-heading">{isPayer ? "Resolve debt" : `${payer.name} is resolving debt`}</h2>
        <p>{isPayer ? `You owe ${payee}` : `Payment to ${payee}`} · {reason}</p>
      </header>
      <dl className="debt-amounts" aria-live={isPayer ? "polite" : "off"}>
        <div><dt>Amount owed</dt><dd>{cashLabel(debt.amount)}</dd></div>
        <div><dt>Cash available</dt><dd>{cashLabel(payer.cash)}</dd></div>
        <div className="debt-shortfall"><dt>Cash needed</dt><dd>{cashLabel(shortfall)}</dd></div>
      </dl>
      {isPayer ? (
        <>
          <p className="debt-status">
            {!connected ? "Reconnect to resolve this payment."
              : canSettle ? "You have enough cash to pay."
              : `Raise ${cashLabel(shortfall)} by mortgaging a deed, selling buildings, or trading.`}
          </p>
          {error && connected && <p className="error-banner" role="alert">{error}</p>}
          <div className="debt-actions">
            <button type="button" className="debt-settle" disabled={!connected || !canSettle} onClick={onSettle}>
              Settle debt · {cashLabel(debt.amount)}
            </button>
            <div className="debt-funding">
              <button type="button" className="debt-assets" disabled={!connected || !canManageProperties} onClick={onManageProperties}>
                Manage properties
              </button>
              <button type="button" disabled={!connected} onClick={onTrade}>
                {tradeOpen ? "View trade" : "Trade for cash"}
              </button>
            </div>
            <button type="button" className="debt-bankruptcy" disabled={!connected} onClick={() => setConfirmBankruptcy(true)}>
              Declare bankruptcy
            </button>
          </div>
          {confirmBankruptcy && createPortal(
            <Modal title="Declare bankruptcy?" onClose={() => setConfirmBankruptcy(false)} className="quit-dialog">
              <p>Your remaining assets go to {payee}. You’ll be out of the match.</p>
              <div className="modal-actions">
                <button type="button" className="secondary-action" onClick={() => setConfirmBankruptcy(false)}>Keep playing</button>
                <button type="button" className="quit-confirm-button" disabled={!connected} onClick={() => {
                  setConfirmBankruptcy(false);
                  onBankruptcy();
                }}>Confirm bankruptcy</button>
              </div>
            </Modal>, document.body,
          )}
        </>
      ) : (
        <p className="debt-status">
          {reconnectSeconds === null ? `Waiting for ${payer.name} to resolve the payment.`
            : `Waiting for ${payer.name} to reconnect · ${reconnectSeconds}s`}
        </p>
      )}
    </section>
  );
}

export function AuctionPanel({ auction, space, theme, players, player, connected, onBid, onPass }: {
  auction: NonNullable<Room["auction"]>;
  space: NonNullable<Room["board"]>[number];
  theme: ThemeId;
  players: Player[];
  player: Player | undefined;
  connected: boolean;
  onBid: (amount: number) => void;
  onPass: () => void;
}) {
  const [input, setInput] = useState<{ highBid: number; value: string }>();
  const draft = input?.highBid === auction.highBid ? input?.value : undefined;
  const setDraft = (value: string) => setInput({ highBid: auction.highBid, value });
  const leader = players.find((p) => p.id === auction.highBidder);
  const min = Math.max(auction.openingBid, auction.highBid + AUCTION_BID_INCREMENT);
  const max = player?.cash ?? 0;
  const amount = draft === undefined ? min : Number(draft);
  const now = useDeadlineClock(auction.deadline);
  const remaining = Math.min(auction.duration, Math.max(0, auction.deadline - now / 1000));
  const inAuction = !!player && auction.bidders.includes(player.id);
  const leading = !!player && player.id === auction.highBidder;
  const canBid = connected && inAuction && !leading && remaining > 0 && max >= min;
  const step = (delta: number) => setDraft(String(Math.min(max, Math.max(min, (Number.isFinite(amount) ? amount : min) + delta))));

  return (
    <section className={`auction-panel ${player?.quit ? "auction-spectating" : ""}`} aria-label={`Auction for ${space.name}`}>
      <div className="auction-heading">
        <div className="auction-property">
          {theme === "companies" && COMPANY_LOGOS[space.name] && (
            <span className="auction-brand property-brand-mark"><CompanyLogo name={space.name} /></span>
          )}
          <div><span>Property auction</span><h2>{space.name}</h2></div>
        </div>
        <b className="auction-seconds">{Math.ceil(remaining)}s</b>
      </div>
      <progress aria-label="Auction time remaining" max={auction.duration} value={remaining} />
      <div className="auction-current" aria-live="polite">
        <span>{leader ? "Highest bid" : "Minimum opening bid"}</span>
        <strong>{cashLabel(leader ? auction.highBid : auction.openingBid)}</strong>
        <small>{leader ? `${leader.name} is leading · Next bid ${cashLabel(min)}` : "Starts at the listed property price"}</small>
      </div>
      {!player?.quit && <form className="auction-bidding" onSubmit={(event) => {
        event.preventDefault();
        if (canBid && Number.isInteger(amount) && amount >= min && amount <= max) onBid(amount);
      }}>
        <div className="auction-stepper">
          <button type="button" onClick={() => step(-AUCTION_BID_INCREMENT)} disabled={!canBid || amount <= min} aria-label="Decrease bid">−</button>
          <label>
            <span>$</span>
            <input type="number" min={min} max={max} step={1} value={draft ?? min}
              disabled={!canBid} aria-label="Your bid" onChange={(event) => setDraft(event.target.value)} />
          </label>
          <button type="button" onClick={() => step(AUCTION_BID_INCREMENT)} disabled={!canBid || amount >= max} aria-label="Increase bid">+</button>
          <button type="button" className="auction-quick-raise" onClick={() => step(100)} disabled={!canBid || amount >= max} aria-label="Add 100 to your bid">+100</button>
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
