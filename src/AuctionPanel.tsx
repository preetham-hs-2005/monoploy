import { useState } from "react";
import type { Room } from "./types";

const dollars = (amount: number) => `$${amount.toLocaleString()}`;

function auctionInfo(room: Room) {
  const auction = room.auction!;
  const space = room.board![auction.space];
  const minimum =
    auction.minimumBid ??
    Math.max(space.price || 0, (Math.floor(auction.highBid / 10) + 1) * 10);
  const bidder = room.players.find(
    (player) => player.id === room.currentPlayerId,
  );
  const leader = room.players.find(
    (player) => player.id === auction.highBidder,
  );
  return { auction, space, minimum, bidder, leader };
}

export function AuctionNotice({
  room,
  playerId,
  send,
}: {
  room: Room;
  playerId: string;
  send: (action: string, values?: Record<string, unknown>) => void;
}) {
  if (!room.auction || room.phase !== "auction") return null;
  const { auction, space, minimum, bidder, leader } = auctionInfo(room);
  return (
    <section
      className="auction-notice"
      role="status"
      aria-label="Auction announcement"
    >
      <div className="auction-notice-heading">
        <span>⚑ AUCTION IN PROGRESS</span>
        <b>{space.name}</b>
      </div>
      <p>
        {leader
          ? `${leader.name} leads at ${dollars(auction.highBid)}`
          : `Opening bid ${dollars(space.price || 0)}`}{" "}
        · <b>Next bid {dollars(minimum)}</b>
      </p>
      <small>
        {bidder?.name} is bidding · $10 multiples · Everyone can take part
      </small>
      {room.currentPlayerId === playerId && (
        <div className="auction-quick-actions">
          <button
            disabled={
              (room.players.find((player) => player.id === playerId)?.cash ||
                0) < minimum
            }
            onClick={() => send("bid", { amount: minimum })}
          >
            Bid {dollars(minimum)}
          </button>
          <button onClick={() => send("pass_bid")}>Pass auction</button>
        </div>
      )}
    </section>
  );
}

export function AuctionPanel({
  room,
  playerId,
  send,
}: {
  room: Room;
  playerId: string;
  send: (action: string, values?: Record<string, unknown>) => void;
}) {
  const [amount, setAmount] = useState(0);
  const { auction, space, minimum, bidder, leader } = auctionInfo(room);
  const me = room.players.find((player) => player.id === playerId);
  const myBid = room.currentPlayerId === playerId;
  const offer = Math.max(minimum, amount || minimum);
  const valid =
    Number.isInteger(offer) && offer % 10 === 0 && offer <= (me?.cash || 0);
  return (
    <section className="auction-panel" aria-label="Live auction">
      <div className="eyebrow">LIVE AUCTION · OPEN TO THE TABLE</div>
      <h2>{space.name}</h2>
      <dl className="auction-figures">
        <div>
          <dt>Property value</dt>
          <dd>{dollars(space.price || 0)}</dd>
        </div>
        <div>
          <dt>Highest bid</dt>
          <dd>
            {auction.highBidder ? dollars(auction.highBid) : "No bids yet"}
          </dd>
        </div>
        <div>
          <dt>Minimum next bid</dt>
          <dd>{dollars(minimum)}</dd>
        </div>
      </dl>
      <p>
        {leader ? `${leader.name} has the highest bid. ` : ""}
        {myBid
          ? "Your chance to bid or pass."
          : `${bidder?.name} is choosing a bid.`}
      </p>
      {myBid ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (valid) {
              send("bid", { amount: offer });
              setAmount(0);
            }
          }}
        >
          <label htmlFor="auction-bid">Your bid · $10 multiples</label>
          <div className="auction-bid-picker">
            <button
              type="button"
              aria-label="Decrease bid by $10"
              disabled={offer <= minimum}
              onClick={() => setAmount(offer - 10)}
            >
              −10
            </button>
            <input
              id="auction-bid"
              type="number"
              min={minimum}
              step={10}
              inputMode="numeric"
              value={offer}
              onChange={(event) => setAmount(Number(event.target.value))}
            />
            <button
              type="button"
              aria-label="Increase bid by $10"
              disabled={offer + 10 > (me?.cash || 0)}
              onClick={() => setAmount(offer + 10)}
            >
              +10
            </button>
          </div>
          <button
            className="primary-button auction-bid-submit"
            type="submit"
            disabled={!valid}
          >
            BID {dollars(offer)}
          </button>
          {offer > (me?.cash || 0) && (
            <p className="muted">
              You need {dollars(minimum)} to enter this auction.
            </p>
          )}
          <button
            className="text-button"
            type="button"
            onClick={() => {
              send("pass_bid");
              setAmount(0);
            }}
          >
            Pass · leave this auction
          </button>
        </form>
      ) : (
        <p className="auction-waiting">
          {auction.highBidder === playerId
            ? "You’re leading. Others can raise or pass."
            : auction.bidders.includes(playerId)
              ? "You’ll be able to bid when your name is called."
              : "You’ve passed. Watch the result here."}
        </p>
      )}
      <small>
        Bidding continues until everyone else passes. Passing is final for this
        auction.
      </small>
    </section>
  );
}
