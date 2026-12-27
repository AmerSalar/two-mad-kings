// Plays one headless match between two bots. Shared by every balance tool.
import { Match } from "../../js/engine/match.js";
import { Bot } from "../../js/ai/bot.js";
import { CARDS } from "../../js/data/cards.js";
import { cleanRules } from "../../js/config/matchRules.js";

export const LIMIT_MINUTES = 30;

export function playMatch({ seed, decks, styles, level = "hard", cards = CARDS, castleHp, mode = null, doubleWheat = false }) {
  const rules = cleanRules({ mode, doubleWheat });
  const match = new Match({ seed, decks, cards, castleHp, rules });
  const bots = [0, 1].map((side) => new Bot({ side, level, style: styles[side], seed, rules }));
  const limit = LIMIT_MINUTES * 60 * 20;
  while (!match.over && match.tick < limit) {
    for (const bot of bots) for (const c of bot.think(match)) match.place(bot.side, c.card, c.lane, c.tile);
    match.step();
    match.events.length = 0;
  }
  return {
    winner: match.winner, // 0, 1, "draw" or null when unfinished
    minutes: match.time / 60,
    castles: match.players.map((p) => p.castle),
    stats: match.players.map((p) => p.stats),
  };
}
