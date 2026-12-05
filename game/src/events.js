// DRIFTLINE — events.js
// Decision cards: wrecks and anomalies ask, and both answers cost something in
// numbers. No free lunch, no vague outcome — every choice prints its price.
import { jumpCost } from './physics.js';
import { stormRefresh } from './storm.js';
export const DECISION_CARDS = {
  wreck: {
    title: 'THE WRECK ANSWERS',
    text: 'The dead ship’s beacon still blinks. Its tanks are full; its crew log is sealed. The Kestrel can only do one thing before the wind turns.',
    options: [
      { n: 1, label: 'SALVAGE THE TANKS', detail: '+40 FUEL · −1 DAY', apply: (s) => { s.fuel = Math.min(s.fuelCap, s.fuel + 40); s.day += 1; s.log.push(`DAY ${s.day} — Salvaged the tanks at ${s.lastSiteName}`); } },
      { n: 2, label: 'LOG THE DEAD', detail: '+120 SCIENCE · −0 FUEL', apply: (s) => { s.science += 120; s.log.push(`DAY ${s.day} — Logged the dead at ${s.lastSiteName}`); } },
    ],
  },
  anomaly: {
    title: 'A SIGNAL WITH NO SOURCE',
    text: 'A signal repeats your own call sign, one second late. Answering it costs fuel. Ignoring it costs the crew’s nerve — and the survey’s nerve is science.',
    options: [
      { n: 1, label: 'ANSWER THE SIGNAL', detail: '−15 FUEL · +90 SCIENCE', apply: (s) => { s.fuel = Math.max(0, s.fuel - 15); s.science += 90; s.log.push(`DAY ${s.day} — Answered the signal`); } },
      { n: 2, label: 'LET IT REPEAT', detail: '+25 FUEL SAVED · +10 SCIENCE', apply: (s) => { s.fuel = Math.min(s.fuelCap, s.fuel + 25); s.science += 10; s.log.push(`DAY ${s.day} — Let the signal repeat`); } },
    ],
  },
};

/** Open the decision card for a wreck landing (anomalies ride on wreck sites). */
export function openDecision(state, site) {
  const card = site.type === 'wreck' ? DECISION_CARDS.wreck : DECISION_CARDS.anomaly;
  state.lastSiteName = site.name;
  state.decision = { ...card, siteId: site.id };
  return state.decision;
}

/** Apply the chosen option (1 or 2) and close the card. */
export function chooseDecision(state, n) {
  if (!state.decision) return false;
  const opt = state.decision.options.find((o) => o.n === n);
  if (!opt) return false;
  const wasCall = !!state.decision.call;
  opt.apply(state);
  state.message = `DECISION — ${opt.label}. ${opt.detail}.`;
  state.decision = null;
  if (wasCall) state.call = null;
  return true;
}

// ---- THE CALLS (v-next+) ------------------------------------------------------
// A distress call rides the same decision card as the wreck: a site calls in
// the clear, and both answers cost something real. ANSWERING burns the fuel
// the run to that site would take — the fuel you get home on — and pays a
// cache. LETTING IT RING dooms the site: the storm reads it early and takes
// it sooner. At most one call every few days, never while another card is
// open, and never on top of a landing already in progress.
export function maybeCall(state, force = false) {
  if (state.call || state.decision || state.over) return null;
  if (state.day < 3) return null;
  if (state.day - (state.lastCallDay ?? -99) < 3) return null;
  if (!force && state.rng.range(0, 1) < 0.45) return null;
  const candidates = state.sector.sites.filter((s) => !s.swallowed && !s.landed && s.type !== 'cradle');
  if (candidates.length === 0) return null;
  const site = candidates[Math.floor(state.rng.range(0, candidates.length)) % candidates.length];
  const cost = jumpCost(state.ship, site);
  if (!force && (cost < 6 || cost > state.fuel * 0.6)) return null;
  const kind = ['science', 'fuel', 'scans'][Math.floor(state.rng.range(0, 3)) % 3];
  const reward = kind === 'science' ? 90 : kind === 'fuel' ? 25 : 3;
  const rewardText = kind === 'science' ? `+${reward} SCIENCE CACHE` : kind === 'fuel' ? `+${reward} FUEL CACHE` : `${reward} FREE SCANS`;
  const call = { siteId: site.id, cost, kind, reward };
  state.call = call;
  state.lastCallDay = state.day;
  state.decision = {
    title: `A CALL FROM ${site.name}`,
    text: `${site.name} is calling in the clear — a crew beacon, an old one, burning its last charge. Answering burns the ${cost} FUEL the run there would take: the fuel you get home on. Letting it ring leaves the site unanswered, and the storm hurries for the unanswered.`,
    siteId: site.id,
    call: true,
    options: [
      {
        n: 1, label: 'ANSWER THE CALL', detail: `−${cost} FUEL · ${rewardText}`,
        apply: (s) => {
          s.fuel = Math.max(0, s.fuel - cost);
          if (kind === 'science') s.science += reward;
          else if (kind === 'fuel') s.fuel = Math.min(s.fuelCap, s.fuel + reward);
          else s.freeScans += reward;
          s.log.push(`DAY ${s.day} — Answered the call from ${site.name} (−${cost} FUEL · ${rewardText})`);
        },
      },
      {
        n: 2, label: 'LET IT RING', detail: 'THE STORM HURRIES FOR THIS SITE',
        apply: (s) => {
          site.doomed = true;
          stormRefresh(s);
          s.log.push(`DAY ${s.day} — Let ${site.name} ring. The storm hurries for it now.`);
        },
      },
    ],
  };
  return call;
}
