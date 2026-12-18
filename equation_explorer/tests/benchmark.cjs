// Run with node tests/benchmark.cjs [path to another Equation Explorer HTML file].
// Each run uses the same seeds and independent generator and finder instances.
const {readFileSync} = require("node:fs");
const {join} = require("node:path");

const html = readFileSync(process.argv[2] || join(__dirname, "..", "index.html"), "utf8");
const source = html.match(/<script id="equation-engine">([\s\S]*?)<\/script>/)[1];
const load = new Function("globalThis", source + "\nreturn globalThis.EquationEngine;");
const generator = load({});
const cases = [
  ...require("./regression-cases.json"),
  {formula:"1.3*sin(2.7*x+0.4) - 0.6*log(1+x^2) + 0.3*x + 1"},
  {formula:"sin(2.5*x)+0.8*log(1+x^2)-0.4*abs(x-0.5)+0.1"},
  {formula:"2.1*sin(1.3*x+0.7*t)+t*x-0.1"},
  {formula:"sin(x)*cos(y) + 0.4*x*y+0.2*sqrt(abs(z))"},
  {formula:"0.75*erf(1.25*x-0.33) + 2.1*sinc(3.4*x)+0.2", operatorSet:"full"},
  {formula:"1.7*relu(t+0.45)-0.85*relu(t-1.13)+2", operatorSet:"full"},
  {formula:"2.4*floor(1.3*x+0.7)+0.16*x+1", operatorSet:"full"},
  {formula:"(2+0.5*x-0.3*x^2)/(1+0.7*x^2)"},
  {formula:"sin(x^2+0.2)*cos(3*x)+0.1*x"},
  {formula:"exp(-abs(x))*sin(3*x)+0.1"},
  {formula:"1.7*sin(3.4*x+0.1)+0.5*cos(6.3*x-0.4)+0.25*x^2-1.3"},
  {formula:"0.6*x^3 -1.8*x^2+0.5*x+1.1*sin(4.7*x)+1"},
  {formula:"1.25*sin(2.7*x - 0.4)*cos(1.5*t+0.3)+0.4"},
  {formula:"log(1+abs(x)) + sqrt(abs(t)) + sin(x*t)"},
  {formula:"3.7 * exp(-0.6*x) * cos(2.3*x+0.2) + 0.4"},
  {formula:"0.3*x^3 + sin(2*x)+log(1+x^2)+exp(-abs(x))"},
  {formula:"clamp(1.5*x+0.8,-1.3,1.9)", operatorSet:"full"},
  {formula:"asinh(1.3*x)+atan(2*x-0.3)+0.1", operatorSet:"full"},
  {formula:"2*softplus(1.8*x-0.4)-0.8*x+0.2", operatorSet:"full"},
  {formula:"sin(3*x)*cos(2*x)+exp(-x^2)"},
  {formula:"1.5*abs(x-0.34)+0.2*x^2+0.4"},
  {formula:"2*sqrt(x+3.5)+0.3*sin(2.5*x)"},
  {formula:"0.7*log(1+x^2)+0.3*exp(-square(t))+sin(x*t)"},
  {formula:"0.45*sin(2.3*x+0.15)*exp(-0.25*x)+1.2*cos(3.5*x-0.3)-0.4*x"},
  {formula:"lgamma(abs(x)+1.7)+0.4*sin(1.3*x)+0.5*erf(2*x)", operatorSet:"full"},
  {formula:"1.5*log(2+x^2)+0.7*exp(-0.4*x^2)*sin(3.1*x+0.45)"},
  {formula:"0.35*sin(2*pi*x)+0.75*cos(pi*t)+x*t+atan(z)"},
  {formula:"sin(2*x+0.75)*cos(1.25*x-0.2) + 0.75*log(1+abs(x))"},
];

function measure({formula, operatorSet="core"}) {
  const truth = generator.parseEquation(formula);
  const bounds = new Map(truth.inputs.map(name=>[name,[-3,3]]));
  const sample = generator.generate(truth,bounds,180,"random",42);
  const finder = load({});
  const data = finder.read(generator.write(sample,"csv"),"points.csv");
  let model;
  for (const step of finder.search(data,{operatorSet})) {
    if (step.final) model = step.model;
  }
  const prediction = finder.parseEquation(model.equation);
  const fresh = generator.generate(truth,bounds,1500,"random",123);
  const observed = fresh.rows.map(row=>row.at(-1));
  const mean = observed.reduce((a,b)=>a+b,0)/observed.length;
  const errors = fresh.rows.map((row,i)=>{
    const point = Object.fromEntries(truth.inputs.map((name,j)=>[name,row[j]]));
    return prediction.compute(point)-observed[i];
  });
  return Math.hypot(...errors)/Math.hypot(...observed.map(v=>v-mean));
}

console.log("RMSE / target standard deviation on 1,500 fresh points per equation");
const scores = cases.map(example=>{
  const error = measure(example);
  console.log(error.toExponential(4), example.formula);
  return error;
});
for (const limit of [1e-8,0.01,0.05]) {
  console.log(scores.filter(v=>v<limit).length+"/"+scores.length+" below "+limit);
}
