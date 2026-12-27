/* SkySim • zhone. Apply one legal action at a time to the local game. */
(function (root) {
  'use strict';
  const P = typeof module !== 'undefined' ? require('./policy.js') : root.SkyPolicy;
  function check(ok, error) { if (!ok) throw Error(error); }
  class Session {
    constructor(api, rules, seed, plan) {
      this.api = api;
      this.rules = rules;
      this.seed = seed;
      this.plan = plan;
      this.count = 0;
      this.trust = 6;
      this.history = [];
      this.end = null;
      this.read();
    }
    read() {
      const s = this.api.state(), status = this.api.status();
      check(s.tier === 3 && s.days === 16 && s.target === 24 && s.seed === this.seed,
        'This game does not match the selected replay.');
      const i = Math.floor(this.count/2), sky = this.count % 2 === 1;
      check(s.turn === this.count && s.history.length === i && s.day === i+1 && s.trust === this.trust,
        'The game changed outside SkySim. Restart the replay.');
      if (status !== 'playing') {
        check(!sky && i === this.plan.rows.length && status === (this.plan.won ? 'won' : 'lost')
          && s.hits === this.plan.flags && s.trust === this.plan.trust, 'The final result changed.');
        this.next = null;
        this.end = {status,trust:s.trust,flags:s.hits,temps:this.history.filter(r=>r.temp===r.tact).length,
          grandpa:s.gHits, days:i, count:this.count};
        return;
      }
      const row = this.plan.rows[i];
      check(row && s.stage === (sky ? 'sky' : 'temp') && s.ptemp === (sky ? row.choice.temp : null),
        'Unexpected action order. Restart this replay.');
      const view = P.observe(this.rules,s);
      check(Object.keys(view).every(k => view[k] === row.view[k]) && s.ev[i+2].big === row.big,
        'The evening readings have changed. Autoplay stopped.');
      const chosen = !row.edited && this.plan.strategy === 'clues' ? P.clues(view) : row.choice;
      check(P.validChoice(chosen) && chosen.temp === row.choice.temp && chosen.sky === row.choice.sky,
        'The forecast has changed. Autoplay stopped.');
      const id = sky ? 'fly-'+chosen.sky : chosen.temp === 'same' ? 'wait' : 'temp-'+chosen.temp;
      this.next = {row,id,sky};
    }
    step() {
      check(!this.end,'The season has finished.');
      const intended = this.next;
      this.read();
      check(this.next && intended.id === this.next.id,'The current action changed.');
      check(this.api.legalActions().some(a => a.id === intended.id),'This action is unavailable.');
      check(this.api.step(intended.id),'The game rejected the action.');
      this.count++;
      if (intended.sky) {
        const row = intended.row, result = this.api.state().history.at(-1);
        check(result && result.day === row.day+1 && result.fc === row.choice.sky &&
          result.temp === row.choice.temp && result.act === row.actual.sky && result.tact === row.actual.temp &&
          result.trust === row.after && result.delta === row.delta && result.big === row.big,
          'The result differs from the plan. Autoplay stopped.');
        this.trust = result.trust;
        this.history.push(result);
      }
      this.read();
    }
  }
  if (typeof module !== 'undefined') module.exports = Session;
  else root.SkySession = Session;
})(globalThis);
