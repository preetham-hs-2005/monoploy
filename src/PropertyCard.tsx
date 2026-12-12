import type { Space } from "./types";
import { GROUP_COLORS } from "./types";
import { rentText } from "./rent";

export function Buildings({
  level,
  className = "",
}: {
  level: number;
  className?: string;
}) {
  return (
    <span
      className={`building-models ${className}`}
      aria-label={level === 5 ? "1 hotel" : `${level} houses`}
    >
      {Array.from({ length: level === 5 ? 1 : Math.min(4, level) }, (_, i) => (
        <svg
          key={i}
          viewBox={level === 5 ? "0 0 26 24" : "0 0 24 24"}
          aria-hidden="true"
        >
          {level === 5 ? (
            <>
              <path
                d="M3 7 13 1l10 6v15H3Z"
                fill="#d84949"
                stroke="#fff"
                strokeWidth="1.4"
              />
              <path
                d="M7 9h3v3H7Zm9 0h3v3h-3ZM7 15h3v3H7Zm9 0h3v3h-3Z"
                fill="#fff6d9"
              />
              <path d="M11 17h4v5h-4Z" fill="#753e3a" />
            </>
          ) : (
            <>
              <path
                d="m2 11 10-9 10 9v11H2Z"
                fill="#2a9a65"
                stroke="#fff"
                strokeWidth="1.5"
              />
              <path
                d="m1 11 11-10 11 10"
                fill="none"
                stroke="#eaffef"
                strokeWidth="2"
              />
              <path d="M10 15h5v7h-5Z" fill="#16593c" />
              <path d="M5 12h4v4H5Z" fill="#fff8d6" />
            </>
          )}
        </svg>
      ))}
    </span>
  );
}

export function PropertyCard({
  space,
  level,
  owner,
  mortgaged,
}: {
  space: Space;
  level: number;
  owner?: string;
  mortgaged: boolean;
}) {
  if (!space.price) return null;
  const current = rentText(space);
  const rows =
    space.type === "company"
      ? [
          ["Base rent", space.rents?.[0]],
          ["Complete color set", space.setRent],
          ...[1, 2, 3, 4].map((n) => [
            `${n} ${n === 1 ? "house" : "houses"}`,
            space.rents?.[n],
          ]),
          ["Hotel", space.rents?.[5]],
        ]
      : space.type === "railroad"
        ? [1, 2, 3, 4].map((n) => [
            `${n} ${n === 1 ? "transport" : "transports"} owned`,
            space.rents?.[n - 1],
          ])
        : [];
  return (
    <section
      className="title-deed"
      aria-label={`${space.name} property card`}
      style={
        {
          "--deed-color":
            GROUP_COLORS[space.group || ""] || space.color || "#738b9f",
        } as React.CSSProperties
      }
    >
      <header>
        <span>TITLE DEED</span>
        <h3>{space.name}</h3>
      </header>
      <div className="deed-owner">
        <small>OWNER</small>
        <b>{owner || "Unowned · Bank"}</b>
      </div>
      <div className={`deed-current-rent ${mortgaged ? "deed-mortgaged" : ""}`}>
        <span>
          {mortgaged
            ? "MORTGAGED · NO RENT"
            : owner
              ? "RENT ON LANDING"
              : "PROPERTY VALUE"}
        </span>
        <strong>{owner ? current : `$${space.price.toLocaleString()}`}</strong>
      </div>
      {space.type === "company" && (
        <div className="deed-development">
          <Buildings level={level} />
          <span>
            {level === 5
              ? "1 hotel"
              : level
                ? `${level} ${level === 1 ? "house" : "houses"}`
                : "No buildings yet"}
          </span>
        </div>
      )}
      {rows.length > 0 && (
        <table className="rent-schedule">
          <caption>Rent schedule</caption>
          <tbody>
            {rows.map(([label, amount], i) => {
              const active =
                !mortgaged &&
                (space.type === "company"
                  ? level > 0
                    ? i === level + 1
                    : i ===
                      (owner && space.currentRent === space.setRent ? 1 : 0)
                  : amount === space.currentRent);
              return (
                <tr key={label} className={active ? "current-rent-row" : ""}>
                  <th scope="row">{label}</th>
                  <td>
                    {typeof amount === "number"
                      ? `$${amount.toLocaleString()}`
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {space.type === "utility" && (
        <div className="utility-rents">
          <p>
            <b>One utility:</b> 4 × dice total
          </p>
          <p>
            <b>Both utilities:</b> 10 × dice total
          </p>
        </div>
      )}
      <dl className="deed-costs">
        <div>
          <dt>Purchase price</dt>
          <dd>${space.price}</dd>
        </div>
        {space.buildCost && (
          <>
            <div>
              <dt>Each house</dt>
              <dd>${space.buildCost}</dd>
            </div>
            <div>
              <dt>Hotel upgrade</dt>
              <dd>${space.buildCost} + 4 houses</dd>
            </div>
          </>
        )}
        <div>
          <dt>Mortgage value</dt>
          <dd>${space.mortgageValue ?? space.price / 2}</dd>
        </div>
      </dl>
    </section>
  );
}
