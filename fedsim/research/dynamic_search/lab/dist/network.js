// FedSim neural policy. All inputs come from the visible meeting and past actions.
(function (root) {
  'use strict';
  const moves = ['cut-50','cut-25','hold','hike-25','hike-50'];
  const answers = ['say-ease','say-steady','say-tighten','no-comment'];
  const news = ['open','quiet','oil','oil2','boom','minister','crash'];
  const width = 10, stride = 31;
  function decide(w, month, inflation, jobs, trust, rate, event, delta, prior) {
    const p = (inflation-2)/2, u = jobs-4.5, t = (trust-70)/30;
    const r = (rate-4.5)/2, time = (month-6.5)/6;
    let move = w[0], guidance = w[1], silent = w[2];
    for (let i=3; i<w.length; i+=stride) {
      // Eight dense inputs, one of seven news items and one of twelve meetings.
      const x = w[i] + w[i+1]*p + w[i+2]*u + w[i+3]*t + w[i+4]*r
        + w[i+5]*time + w[i+6]*delta*2 + w[i+7]*prior
        + w[i+8]*(prior===2) + w[i+9+event] + w[i+15+month];
      const h = Math.max(x,.05*x);
      move += h*w[i+28];
      guidance += h*w[i+29];
      silent += h*w[i+30];
    }
    const bound = month<=2 ? 1 : 2;
    const step = Math.max(-bound,-rate*4,Math.min(bound,(12-rate)*4,Math.round(move)));
    const press = silent>.5 ? 3 : guidance<-.5 ? 0 : guidance>.5 ? 2 : 1;
    return 4*(step+2) + press;
  }
  const net = {moves, answers, news, decide, size:3+width*stride};
  if (typeof module!=='undefined') module.exports = net;
  else root.FedNetwork = net;
})(globalThis);
