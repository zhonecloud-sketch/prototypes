const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const test = require("node:test");

const html = readFileSync(join(__dirname, "..", "index.html"), "utf8");
const source = html.match(/<script id="equation-engine">([\s\S]*?)<\/script>/)[1];
const load = new Function("globalThis", source + "\nreturn globalThis.EquationEngine;");
const generator = load({});
const target = "lgamma(abs(x) + phi) + cos(pi * floor(phi * x)) * atanh(0.9 * sin(tau * e * x))"
  + " + pi * exp(-square(square(pi) * (x - (phi - 1))))";

function fitCsv(formula, bounds, count, mode, seed, noise=0, operatorSet="core") {
  const equation = generator.parseEquation(formula);
  const input = equation.inputs[0];
  const data = generator.generate(equation, new Map([[input, bounds]]), count, mode, seed, noise);
  // An independent finder receives only two numeric columns and their headers.
  const finder = load({});
  const csv = finder.read(generator.write(data, "csv"), "observations.csv");
  for (const step of finder.search(csv,{operatorSet})) {
    if (step.final) {
      const fitted = finder.parseEquation(step.model.equation);
      const errorAt = x => fitted.compute({[input]:x}) - equation.compute({[input]:x});
      const [lo, hi] = bounds;
      const errors = Array.from({length:2001}, (_,i) => errorAt(lo + (hi-lo)*(i+0.5)/2001));
      return {model:step.model, detail:step.detail, errorAt, rmse:Math.sqrt(errors.reduce((s,e)=>s+e*e,0)/errors.length)};
    }
  }
  assert.fail("Search ended without a selection");
}

test("Coverage resolves a scaled Gaussian's width and samples its center and flanks", () => {
  const phi = (1+Math.sqrt(5))/2, center = phi-1, width = 1/(Math.PI**2);
  const bounds = new Map([["x", [-3,3]]]);
  for (const expression of [target, "exp(-pi^4 * (x - (phi-1))^2)"]) {
    const plan = generator.samplingPlan(generator.parseEquation(expression), bounds);
    assert.ok(plan.rows >= 5*6/width);
    for (const x of [center, center-width, center+width]) {
      assert.ok(plan.probes.some(([v])=>Math.abs(v-x)<1e-12), "missing probe at "+x);
    }
  }
});

test("blind CSV recovery reproduces the reported curve, including the floor transitions", () => {
  const result = fitCsv(target, [-3,3], undefined, "coverage", 42);
  assert.equal(result.model.fitLabel, "Matches held-out data");
  assert.ok(result.model.selectionRMSE < 1e-10);
  assert.ok(result.rmse < 1e-10);
  const phi = (1+Math.sqrt(5))/2;
  for (let k=-4; k<=4; k++) {
    for (const offset of [-1e-9,0,1e-9]) assert.ok(Math.abs(result.errorAt(k/phi+offset)) < 1e-10);
  }
});

test("joint fitting learns different constants and phase from irregular samples", () => {
  const changed = "signal = 0.5*lgamma(abs(t)+2.35) - 1.7*cos(pi*floor(1.31*t))*atanh(0.76*sin(14.8*t+0.2))"
    + " + 2.5*exp(-square(7.1*(t+0.32))) + 0.18";
  const result = fitCsv(changed, [-4,4], 500, "random", 64);
  assert.ok(result.model.selectionRMSE < 1e-9);
  assert.ok(result.rmse < 1e-9);
});

test("the same search can select two peaks without a trend or an oscillator", () => {
  const result = fitCsv("2+3*exp(-square(3*(x+0.7)))+4*exp(-square(6*(x-1.1)))", [-3,3], 150, "random", 23);
  assert.ok(result.rmse < 1e-10);
});

test("noise yields an approximate fit with a measured validation error", () => {
  const result = fitCsv(target, [-3,3], 300, "random", 42, 0.02);
  assert.equal(result.model.fitLabel, "Approximate fit");
  assert.ok(result.model.selectionRMSE > 0.01 && result.model.selectionRMSE < 0.04);
  assert.ok(result.rmse < 0.02);
});

test("Full search finishes when constant refinement changes expression shape", () => {
  const formula = "cos(x+1.3)*sin(x-0.9)*exp(x/5.1)";
  const result = fitCsv(formula, [-4,4], 70, "random", 19, 0, "full");
  assert.ok(result.rmse < 0.05);
  const peaks = fitCsv("2+3*exp(-square(3*(x+0.7)))+4*exp(-square(6*(x-1.1)))", [-3,3], 150, "random", 23, 0, "full");
  assert.ok(peaks.rmse < 1e-10);
});

test("the Core symbolic vocabulary excludes modulo", () => {
  const equation = generator.parseEquation("x % 2");
  const data = generator.generate(equation, new Map([["x", [-4,4]]]), 80, "coverage", 42);
  let symbolic = 0;
  for (const step of generator.search(data, {operatorSet:"core"})) {
    if (step.phase !== "Symbolic") continue;
    symbolic++;
    assert.doesNotMatch(step.model.equation, /%/);
  }
  assert.ok(symbolic > 0);
});

test("the search recovers a sinusoid with a quadratic phase", () => {
  const result = fitCsv("sin(7.8*x^2+0.31)", [-3,3], 500, "random", 42);
  assert.ok(result.model.selectionRMSE < 1e-10);
  assert.ok(result.rmse < 1e-10);
});

test("a fitted step reports the observed bounds on its transition", () => {
  const result = fitCsv("step(x-0.37)", [-2,2], 300, "random", 42, 0, "full");
  assert.match(result.model.equation, /step\(/);
  assert.match(result.detail, /brackets the threshold in x between/);
  assert.ok(result.model.selectionRMSE < 1e-10);
});

test("a Gaussian of several inputs stays finite between observations", () => {
  const equation = generator.parseEquation("out = exp(-square(3.7*(x-1.35*t-0.41)))");
  const data = generator.generate(equation, new Map([["x", [-2,2]], ["t", [-2,2]]]), 500, "random", 42);
  const final = [...generator.search(data)].at(-1);
  assert.ok(final.final);
  assert.ok(final.model.selectionRMSE < 1e-10);
  const fit = generator.parseEquation(final.model.equation);
  for (const point of [{x:0.41,t:0}, {x:0.3,t:0}, {x:0,t:0.7}]) {
    assert.ok(Math.abs(fit.compute(point)-equation.compute(point)) < 1e-10);
  }
});

test("range checks disclose a pole in an otherwise exact fit", () => {
  const result = fitCsv("1/x", [-2,2], 20, "sequential", 42);
  assert.ok(result.model.selectionRMSE < 1e-10);
  assert.match(result.detail, /undefined at x = 0 within the input bounds/);
});

test("automatic bounds and sampling support all 21 inputs through CSV, JSON, and search", () => {
  const names = Array.from({length:21}, (_, i) => "v" + (i+1));
  const equation = generator.parseEquation("out = " + names.map((name, i) => (i+1) + "*" + name).join("+"));
  const ranges = generator.recommendedRanges(equation);
  assert.deepEqual([...ranges.keys()], names);
  assert.ok([...ranges.values()].every(([low, high]) => Number.isFinite(high-low) && low<high));
  const plan = generator.samplingPlan(equation, ranges);
  assert.equal(plan.parameters, 22);
  assert.ok(plan.rows >= 110);
  assert.ok(generator.samplingPlan(equation, ranges, 0.1).rows > plan.rows);
  const generated = generator.generate(equation, undefined, undefined, "coverage", 42);
  assert.equal(generated.rows.length, plan.rows);
  for (const format of ["csv","json"]) {
    const data = generator.read(generator.write(generated, format), "observations." + format);
    assert.deepEqual(data.inputs, names);
    assert.ok(data.rows.every(row=>row.length===22));
    const final = [...generator.search(data)].at(-1);
    assert.ok(final.final);
    assert.ok(final.model.selectionRMSE < 1e-10);
    assert.equal(generator.parseEquation(final.model.equation).inputs.length, 21);
  }
  assert.throws(() => generator.parseEquation("out = " + [...names, "v22"].join(" + ")), /up to 21 inputs/);
});

test("coverage probes both sides of a boundary that misses the center slices", () => {
  const equation = generator.parseEquation("step(x+t-1.8)");
  const bounds = new Map([["x", [0,1]], ["t", [0,1]]]);
  const {probes} = generator.samplingPlan(equation, bounds);
  for (const direction of [-1,1]) {
    assert.ok(probes.some(([x,t]) => {
      const distance = direction*(x+t-1.8);
      return distance>0 && distance<2e-6;
    }));
  }
});

function independentFit(formula, {noise=0, count=180, seed=42, operatorSet="core", cooperative=false, auto=false}={}) {
  const original = generator.parseEquation(formula);
  const bounds = auto ? generator.recommendedRanges(original) : new Map(original.inputs.map(name=>[name,[-3,3]]));
  const sample = auto ? generator.generate(original,undefined,undefined,"coverage",seed,noise)
    : generator.generate(original,bounds,count,"random",seed,noise);
  const finder = load({});
  const observations = finder.read(generator.write(sample,"csv"),"measurements.csv");
  let selection;
  for (const step of finder.search(observations,{operatorSet,cooperative})) {
    if (step === finder.SEARCH_SLICE) continue;
    if (step.final) selection = step.model;
  }
  assert.ok(selection);
  const recovered = finder.parseEquation(selection.equation);
  assert.equal(recovered.result, original.result);
  const fresh = generator.generate(original,bounds,1000,"random",179,0);
  const errors = fresh.rows.map(row=>{
    const point = Object.fromEntries(original.inputs.map((name,i)=>[name,row[i]]));
    return recovered.compute(point)-row.at(-1);
  });
  return {selection, error:Math.hypot(...errors)/Math.sqrt(errors.length)};
}

for (const {description,formula,operatorSet} of require("./regression-cases.json")) {
  test("numeric CSV recovery of "+description, () => {
    const {selection,error} = independentFit(formula,{operatorSet});
    assert.ok(selection.selectionRMSE < 1e-9,selection.equation);
    assert.ok(error < 1e-9,selection.equation);
  });
}

test("piecewise regression learns a clipped affine function in cooperative mode", () => {
  const {selection,error} = independentFit("clamp(1.5*x+0.8,-1.3,1.9)", {operatorSet:"piecewise",cooperative:true});
  assert.ok(error < 1e-9,selection.equation);
});

test("mixed noisy inputs generalize to fresh observations", () => {
  const {selection,error} = independentFit("exp(-0.35*t)*sin(2.1*x+0.4) + 0.2*t^2",{count:260,noise:0.03});
  assert.equal(selection.fitLabel,"Approximate fit");
  assert.ok(selection.selectionRMSE > 0.015 && selection.selectionRMSE < 0.055,selection.equation);
  assert.ok(error < 0.02,selection.equation);
});

test("a learned staircase reports uncertainty between observed jumps", () => {
  const source = generator.parseEquation("2.4*floor(1.3*x+0.7)+0.16*x+1");
  const sample = generator.generate(source,new Map([["x",[-3,3]]]),180,"random",42);
  const finder = load({});
  const data = finder.read(generator.write(sample,"json"),"points.json");
  const result = [...finder.search(data,{operatorSet:"piecewise"})].at(-1);
  assert.ok(result.model.selectionRMSE < 1e-9,result.model.equation);
  assert.match(result.detail,/step locations are estimates/);
});

test("the same observation stays on one side of the validation split", () => {
  const finder = load({});
  const rows = ["x,z,y"];
  for (let x=-5;x<=5;x++) for (let i=0;i<2;i++) rows.push([x,1,x*x+i].join(","));
  const data = finder.read(rows.join("\n"),"repeats.csv");
  const held = new Set(finder.search(data).next().value.heldOut);
  assert.ok(held.size>0 && held.size<data.rows.length);
  for (let i=0;i<data.rows.length;i+=2) assert.equal(held.has(i),held.has(i+1));
});

test("automatic coverage resolves fast product phases and jumps on a smooth trend", () => {
  for (const formula of ["sin(1.5*x*t+0.3)+cos(0.5*x)+0.3*t", "0.35*floor(1.7*x)+sin(2.3*x+0.5)"]) {
    const {selection,error} = independentFit(formula,{
      auto:true, seed:16, operatorSet:formula.includes("floor") ? "piecewise" : "core",
    });
    assert.ok(error < 1e-9,selection.equation);
  }
});

test("check an entered equation on all rows without fitting or assuming input order", () => {
  const data = generator.read("v,u,spare,score\n0,1,9,11\n1,2,3,23\n-1,3,5,28","measurements.csv");
  const model = generator.checkEquation(data,"score = 1e1 \\* u + 2 * v").model;
  const {all,validation,predictions} = model.summary;
  assert.deepEqual([...predictions],[10,22,28]);
  assert.equal(all.rounded,1);
  assert.equal(all.maximum,1);
  assert.equal(all.mae,2/3);
  assert.ok(Math.abs(all.rmse-Math.sqrt(2/3)) < 1e-12);
  assert.ok(Math.abs(all.r2-(1-2/((11-62/3)**2+(23-62/3)**2+(28-62/3)**2))) < 1e-12);
  assert.equal(validation,null);
  assert.equal(model.chart.kind,"agreement");
  assert.throws(()=>generator.checkEquation(data,"z = 2*u"),/result column/);
  assert.throws(()=>generator.checkEquation(data,"u + other"),/Unknown input/);
  assert.throws(()=>generator.checkEquation(data,"1/(u-2)"),/data row 2/);
  assert.throws(()=>generator.checkEquation(data,""),/Enter an equation/);
});

test("fit summaries distinguish a small gain, a loss, and a constant target", () => {
  const sample = generator.read("x,y\n-1,-1\n1,1","values.csv");
  const weak = generator.checkEquation(sample,"0.04*x").model.summary;
  assert.equal(weak.verdict,"Weak fit");
  assert.ok(Math.abs(weak.all.gain-0.04)<1e-12);
  assert.equal(weak.all.rounded,0);
  const worse = generator.checkEquation(sample,"-x").model.summary;
  assert.equal(worse.all.r2,-3);
  assert.equal(worse.tone,"poor");
  const constant = generator.read("x,y\n-1,0.5\n1,0.5","values.csv");
  const exact = generator.checkEquation(constant,"0.5").model.summary;
  assert.equal(exact.all.r2,null);
  assert.equal(exact.all.gain,null);
  assert.equal(exact.all.rounded,null);
  assert.equal(exact.all.rmse,0);
  assert.equal(exact.verdict,"Matches the data");
  assert.equal(generator.checkEquation(constant,"0").model.summary.tone,"poor");
});

test("prediction downloads preserve codes and source order with unique headers", () => {
  const data = generator.read("prediction,error,code\n1,0222,0002\n2,0333,0001","codes.csv");
  const summary = generator.checkEquation(data,"prediction+0.25").model.summary;
  const csv = generator.predictionsCSV(data,summary);
  assert.deepEqual(csv.trim().split("\r\n"),[
    "prediction,error,code,prediction_,error_,absolute_error,rounded_prediction",
    "1,0222,0002,1.25,-0.75,0.75,0001", "2,0333,0001,2.25,1.25,1.25,0002"
  ]);
});

test("validation compares the pre-refit winner against the training mean only", () => {
  const finder = load({});
  const data = finder.read("x,y\n0,1\n1,2\n2,4\n3,4\n4,5\n5,6","sample.csv");
  const steps = [...finder.search(data)];
  const final = steps.at(-1).model;
  const {all,validation} = final.summary;
  assert.equal(validation.rows,1);
  assert.ok(Math.abs(validation.mean-18/5)<1e-12);
  assert.ok(Math.abs(validation.baseline-0.4)<1e-12);
  assert.equal(validation.rmse,final.selectionRMSE);
  assert.equal(all.rows,6);
  assert.ok(Math.abs(all.mean-22/6)<1e-12);
  assert.deepEqual(all,finder.checkEquation(data,final.equation).model.summary.all);
  const tiny = finder.read("x,y\n0,0\n1,1\n2,2","tiny.csv");
  const result = [...finder.search(tiny)].at(-1).model.summary;
  assert.equal(result.validation,null);
  assert.equal(result.verdict,"Training fit only");
});
