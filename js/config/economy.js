// The match starts with exactly the cost of one Farmer [LOCKED]; the amount is read
// from the Farmer card itself, so the two can never drift apart.
export const ECONOMY = Object.freeze({ starterCard: "farmer" });

export const DECK = Object.freeze({ economy: 1, defence: 6, offence: 6 }); // [LOCKED]
