// DRIFTLINE — events.js
// Decision cards: wrecks and anomalies ask, and both answers cost something in
// numbers. No free lunch, no vague outcome — every choice prints its price.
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
  opt.apply(state);
  state.message = `DECISION — ${opt.label}. ${opt.detail}.`;
  state.decision = null;
  return true;
}
