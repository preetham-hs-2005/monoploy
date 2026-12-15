import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { LiveTradeOffer, TradeSummary } from "./GamePanels";
import { displayPlayerColor } from "./motion";
import { tradeStatusLabel } from "./types";
import type { Room, Trade, TradeAction } from "./types";

const categories = [
  ["Purchase", "property", /\b(?:bought|wins|won) .+ for \$[\d,]+\.$/i],
  ["Auction", "auction", /^(?:Auction started|Bidding restarted|No bids for)\b|\b(?:bids \$[\d,]+ for|passes on the auction)\b/i],
  ["Trade", "trade", /\b(?:offered a trade to|completed a trade|declined .+['’]s trade|trade offer was|withdrew .*?trade offer|pending trade involving)\b/i],
  ["Cash", "cash", /\b(?:pays|paid(?: [^$]{1,30})?|owes|collected|settled the debt for) \$[\d,]+|\b(?:unmortgaged|mortgaged|sold|built)\b/i],
  ["Board", "move", /\b(?:landed on|is moving|drew|sent to Jail|visiting Jail|stays in Jail|leaves Jail|took a breather)\b/i],
  ["Turn", "turn", /(?:['’]s turn\.|rolled doubles and goes again\.|rolls first\.|timer expired\b)/i],
] as const;

function describe(message: string) {
  const category = categories.find(([, , pattern]) => pattern.test(message));
  return category ? { label: category[0], color: category[1] } : { label: "Table", color: "table" };
}

const nearBottom = (view: HTMLElement) => view.scrollHeight - view.clientHeight - view.scrollTop <= 24;

export function GameLog({ room, selfId, locked, onDeals, onTradeAction }: {
  room: Room;
  selfId: string;
  locked: boolean;
  onDeals: () => void;
  onTradeAction: (action: TradeAction, trade: Trade) => void;
}) {
  const scrollView = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const latest = room.lastAction || room.log.at(-1) || "Your table is ready.";
  const entries = room.log.at(-1) === latest ? room.log : [...room.log, latest];
  const repeats = new Map<string, number>();
  const selfIndex = room.players.findIndex((player) => player.id === selfId);
  const ownColor = selfIndex < 0 ? undefined : displayPlayerColor(room.players[selfIndex].color, selfIndex);
  const involvesMe = (trade?: Trade | null) => trade?.fromId === selfId || trade?.toId === selfId;
  const pending = room.pendingTrade;
  const pendingIndex = pending?.id ? room.logTradeIds?.indexOf(pending.id) ?? -1 : -1;
  const history = new Map(room.deals?.filter((trade) => trade.id).map((trade) => [trade.id, trade]));
  const liveOffer = pending && <LiveTradeOffer trade={pending} room={room} selfId={selfId} locked={locked} onAction={onTradeAction} />;
  function showOffer() {
    const offer = scrollView.current?.querySelector<HTMLElement>("[data-live-trade]");
    offer?.scrollIntoView({ block: "nearest" });
    offer?.focus({ preventScroll: true });
  }

  function jumpToLatest() {
    const view = scrollView.current;
    if (!view) return;
    follow.current = true;
    view.scrollTop = view.scrollHeight;
    setShowJump(false);
  }

  useLayoutEffect(() => {
    const view = scrollView.current;
    if (!view) return;
    const stayAtBottom = () => {
      if (follow.current) view.scrollTop = view.scrollHeight;
    };
    stayAtBottom();
    const sizing = new ResizeObserver(stayAtBottom);
    sizing.observe(view);
    return () => sizing.disconnect();
  }, [room.log, latest]);

  return (
    <section className="live-table-feed" id="table-activity" aria-labelledby="game-log-heading" style={{ "--own-event-color": ownColor } as CSSProperties}>
      <header className="feed-header">
        <h2 id="game-log-heading">Game log</h2>
        <div className="feed-header-actions">
          {pending && (
            <button type="button" className={`feed-deals feed-live-offer ${pending.toId === selfId ? "offer-for-you" : ""}`} onClick={showOffer}>
              <i aria-hidden="true" />
              {pending.toId === selfId ? "Offer for you" : "Live offer"}
            </button>
          )}
          <button type="button" className="feed-deals" onClick={onDeals}>Deals</button>
        </div>
      </header>
      <div className="feed-scroll" tabIndex={0} aria-label="Scroll through game log" ref={scrollView} onScroll={(event) => {
        const following = nearBottom(event.currentTarget);
        follow.current = following;
        setShowJump(!following);
      }}>
        <ol className="feed-entries">
          {pending && pendingIndex < 0 && (
            <li className="feed-entry has-live-offer" data-tone="trade" data-mine={involvesMe(pending) || undefined}>
              <div className="feed-entry-heading"><span>Trade offered</span><span className="feed-trade-state">Open</span></div>
              <p>{room.players.find((p) => p.id === pending.fromId)?.name} offered a trade to {room.players.find((p) => p.id === pending.toId)?.name}.</p>
              {liveOffer}
            </li>
          )}
          {entries.map((message, index) => {
            const count = (repeats.get(message) || 0) + 1;
            repeats.set(message, count);
            const newest = index === entries.length - 1;
            const tradeId = room.logTradeIds?.[index];
            const isOpenOffer = !!pending && index === pendingIndex;
            const deal = tradeId ? history.get(tradeId) : undefined;
            const { label, color } = describe(message);
            const status = deal?.status;
            const isMine = room.logPlayerIds?.[index]?.ids.includes(selfId)
              || (index >= room.log.length && room.lastActionPlayerId === selfId)
              || involvesMe(isOpenOffer ? pending : deal);
            return (
              <li key={`${message}-${count}`} className={`feed-entry${newest ? " is-latest" : ""}${isOpenOffer ? " has-live-offer" : ""}`} data-tone={tradeId ? "trade" : color} data-mine={isMine || undefined}>
                <div className="feed-entry-heading">
                  <span>{isOpenOffer ? "Trade offered" : tradeId ? "Trade" : label}</span>
                  <span className="feed-entry-tags">
                    {isOpenOffer && <span className="feed-trade-state">Open</span>}
                    {status && <span className="feed-trade-state" data-status={status}>{tradeStatusLabel[status]}</span>}
                    {newest && <span className="feed-latest-label">Latest</span>}
                  </span>
                </div>
                <p>{message}</p>
                {isOpenOffer && liveOffer}
                {deal && (
                  <details className="feed-trade-details">
                    <summary>View offer</summary>
                    <TradeSummary trade={deal} room={room} />
                  </details>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      {showJump && (
        <button type="button" className="feed-jump" onClick={jumpToLatest}>↓ Jump to latest</button>
      )}
      <span className="feed-sr-only" role="status">{latest}</span>
    </section>
  );
}
