export const DEFAULT_STARTING_CASH = 15_000;
export const GO_SALARY = 2_000;
export const JAIL_BAIL = 500;
export const AUCTION_BID_INCREMENT = 10;

export function money(amount: number) {
  return `$${amount.toLocaleString()}`;
}
