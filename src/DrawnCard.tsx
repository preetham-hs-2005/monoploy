import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { BoardCard, ThemeId } from "./types";
import { SpecialSpaceMark } from "./SpecialSpaceMark";

const revealMs = 520;

export function DrawnCard({ card, theme, playerName, canContinue, connected, onContinue }: {
  card: BoardCard;
  theme: ThemeId;
  playerName: string;
  canContinue: boolean;
  connected: boolean;
  onContinue: () => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const proceed = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const previousFocus = useRef<HTMLElement | null>(null);
  const closing = card.closingAt != null;
  const title = card.deck === "chance" ? "Chance" : "Community Chest";

  useLayoutEffect(() => {
    previousFocus.current = document.activeElement as HTMLElement | null;
    face.current?.focus({ preventScroll: true });
    return () => {
      if (previousFocus.current?.isConnected) previousFocus.current.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    const element = layer.current;
    const viewport = window.visualViewport;
    if (!element || !viewport) return;
    const centerInViewport = () => {
      element.style.left = `${viewport.offsetLeft}px`;
      element.style.top = `${viewport.offsetTop}px`;
      element.style.width = `${viewport.width}px`;
      element.style.height = `${viewport.height}px`;
    };
    centerInViewport();
    viewport.addEventListener("resize", centerInViewport);
    viewport.addEventListener("scroll", centerInViewport);
    return () => {
      viewport.removeEventListener("resize", centerInViewport);
      viewport.removeEventListener("scroll", centerInViewport);
    };
  }, []);

  useLayoutEffect(() => {
    const node = face.current;
    if (!node) return;
    const bounds = layer.current?.getBoundingClientRect();
    const source = document.querySelector(`.board [data-space="${card.space}"]`)?.getBoundingClientRect();
    const target = node.getBoundingClientRect();
    const x = source ? Math.max(bounds?.left ?? 0, Math.min(bounds?.right ?? innerWidth, source.left + source.width / 2)) : target.left + target.width / 2;
    const y = source ? Math.max(bounds?.top ?? 0, Math.min(bounds?.bottom ?? innerHeight, source.top + source.height / 2)) : target.top + target.height / 2;
    const translate = `translate(${x - target.left - target.width / 2}px, ${y - target.top - target.height / 2}px)`;
    const scale = `scale(${(source?.width || target.width * .3) / target.width}, ${(source?.height || target.height * .3) / target.height})`;
    const folded = { transform: `${translate} ${scale}`, opacity: 0, clipPath: "inset(42% 1% 0 1% round 8px)" };
    const flat = { transform: "translate(0, 0) scale(1)", opacity: 1, clipPath: "inset(0 round 12px)" };
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const time = closing ? Math.max(1, card.closingAt! * 1000 - Date.now()) : revealMs;
    const flight = node.animate(reduced ? (closing ? [{opacity: 1}, {opacity: 0}] : [{opacity: 0}, {opacity: 1}])
      : closing ? [flat, folded] : [folded, {...folded, opacity: .85, clipPath: "inset(0 round 8px)", offset: .11}, flat], {
      duration: reduced ? Math.min(time, 110) : time,
      easing: closing ? "cubic-bezier(.5,.07,.83,.58)" : "cubic-bezier(.15,.62,.25,1)",
      fill: "both",
    });
    void flight.finished.then(() => {
      if (!closing) {
        flight.cancel();
        setReady(true);
      }
    }).catch(() => {});
    return () => flight.cancel();
  }, [card.space, card.closingAt, closing]);

  const canClick = canContinue && connected && ready && !closing;
  useLayoutEffect(() => {
    if (canClick) proceed.current?.focus({ preventScroll: true });
  }, [canClick]);
  return createPortal(
    <div ref={layer} className={`draw-card-layer ${closing ? "draw-card-closing" : ""}`} data-board={theme} data-space-kind={card.deck}>
      <div className="draw-card-backdrop" aria-hidden="true" />
      <div className="draw-card" ref={face} role="dialog" aria-modal="true" aria-labelledby="draw-card-title"
        aria-describedby="draw-card-description draw-card-instruction" tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === "Tab") {
            event.preventDefault();
            (canClick ? proceed.current : face.current)?.focus();
          }
        }}>
        <div className="deck-heading">
          <SpecialSpaceMark theme={theme} kind={card.deck} />
          <h2 id="draw-card-title">{title}</h2>
        </div>
        <p id="draw-card-description">{card.description}</p>
        <span id="draw-card-instruction">
          {closing ? "Returning to the board…" : canContinue ? "Click card to continue" : `Waiting for ${playerName} to continue`}
        </span>
        {canContinue && <button className="draw-card-hit" type="button" ref={proceed} disabled={!canClick} onClick={onContinue}
          aria-label={`Continue ${title} card`} />}
      </div>
    </div>,
    document.body,
  );
}
