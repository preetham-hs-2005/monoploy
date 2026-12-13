import { useLayoutEffect, useRef, useState } from "react";
import { TradeSummary } from "./GamePanels";
import type { Room } from "./types";

const categories = [
  ["Purchase", "property", /\b(?:bought|wins|won) .+ for \$\d+\.$/i],
  ["Auction", "auction", /^(?:Auction started|Bidding restarted|No bids for)\b|\b(?:bids \$\d+ for|passes on the auction)\b/i],
  ["Trade", "trade", /\b(?:offered a trade to|completed a trade|declined .+['’]s trade|trade offer was|pending trade involving)\b/i],
  ["Cash", "cash", /\b(?:pays|paid(?: [^$]{1,30})?|owes|collected|settled the debt for) \$\d+|\b(?:unmortgaged|mortgaged|sold|built)\b/i],
  ["Board", "move", /\b(?:landed on|is moving|drew|sent to Jail|visiting Jail|stays in Jail|leaves Jail|took a breather)\b/i],
  ["Turn", "turn", /(?:['’]s turn\.|rolled doubles and goes again\.|rolls first\.|timer expired\b)/i],
] as const;

function describe(message: string) {
  const category = categories.find(([, , pattern]) => pattern.test(message));
  return category ? { label: category[0], color: category[1] } : { label: "Table", color: "table" };
}

const nearBottom = (view: HTMLElement) => view.scrollHeight - view.clientHeight - view.scrollTop <= 24;

export function GameLog({ room, selfId, onDeals, onWithdraw }: {
  room: Room;
  selfId: string;
  onDeals: () => void;
  onWithdraw: () => void;
}) {
  const scrollView = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const latest = room.lastAction || room.log.at(-1) || "Your table is ready.";
  const entries = room.log.at(-1) === latest ? room.log : [...room.log, latest];
  const repeats = new Map<string, number>();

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
    <section className="live-table-feed" id="table-activity" aria-labelledby="game-log-heading" tabIndex={-1}>
      <header className="feed-header">
        <h2 id="game-log-heading">Game log</h2>
        <button className="feed-deals" onClick={onDeals}>
          {room.pendingTrade && <i aria-hidden="true" />}
          Deals{room.pendingTrade && <span className="feed-sr-only">, offer pending</span>}
        </button>
      </header>
      {room.pendingTrade && (
        <details className="pending-table-deal">
          <summary>Offer pending</summary>
          <TradeSummary trade={room.pendingTrade} room={room} />
          {room.pendingTrade.fromId === selfId && (
            <button className="text-button" onClick={onWithdraw}>Withdraw offer</button>
          )}
        </details>
      )}
      <div className="feed-scroll" tabIndex={0} aria-label="Scroll through game log" ref={scrollView} onScroll={(event) => {
        const following = nearBottom(event.currentTarget);
        follow.current = following;
        setShowJump(!following);
      }}>
        <ol className="feed-entries">
          {entries.map((message, index) => {
            const count = (repeats.get(message) || 0) + 1;
            repeats.set(message, count);
            const newest = index === entries.length - 1;
            const { label, color } = describe(message);
            return (
              <li key={`${message}-${count}`} className={`feed-entry${newest ? " is-latest" : ""}`} data-tone={color}>
                <div className="feed-entry-heading">
                  <span>{label}</span>
                  {newest && <span className="feed-latest-label">Latest</span>}
                </div>
                <p>{message}</p>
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
