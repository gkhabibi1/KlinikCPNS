const fs = require("fs");
const pad = process.argv[2] || "091";
const path = `hots-batches/hots/batch-${pad}.txt`;
if (!fs.existsSync(path)) { console.log(`MISSING: batch-${pad}`); process.exit(1); }
const txt = fs.readFileSync(path, "utf8");
const blocks = txt.trim().split(/\r?\n---\r?\n/);
const errs = [];
if (blocks.length !== 100) errs.push(`count=${blocks.length}`);
for (const blk of blocks) {
  const num = (blk.match(/^NUMBER:\s*(\d+)/m) || [])[1];
  const type = (blk.match(/^TYPE:\s*(\w+)/m) || [])[1];
  const diff = Number((blk.match(/^DIFFICULTY:\s*(\d+)/m) || [])[1]);
  const corr = (blk.match(/^CORRECT:\s*([A-E])/m) || [])[1];
  const pts = Number((blk.match(/^POINTS:\s*(\d+)/m) || [])[1]);
  const exp = (blk.match(/^EXPLANATION:\s*(.+)/m) || [])[1];
  const ver = (blk.match(/^VERIFIED:\s*(.+)/m) || [])[1];
  if (!num) errs.push("missing NUMBER");
  if (diff !== 4 && diff !== 5) errs.push(`#${num} diff=${diff}`);
  if (!corr) errs.push(`#${num} no CORRECT`);
  if (!exp) errs.push(`#${num} no EXPLANATION`);
  if (ver !== "BENAR") errs.push(`#${num} VERIFIED=${ver}`);
  for (const k of ["A","B","C","D","E"]) {
    if (!blk.match(new RegExp(`^${k}\\. .+`, "m"))) errs.push(`#${num} no opt ${k}`);
  }
  if (type === "TKP") {
    for (const k of ["A","B","C","D","E"]) {
      const s = Number((blk.match(new RegExp(`^SCORE_${k}:\\s*(\\d+)`, "m")) || [])[1]);
      if (!s) errs.push(`#${num} no SCORE_${k}`);
    }
    const sc = Number((blk.match(new RegExp(`^SCORE_${corr}:\\s*(\\d+)`, "m")) || [])[1]);
    if (sc !== 5) errs.push(`#${num} SCORE_${corr}=${sc}!=5`);
  } else {
    if (pts !== 5) errs.push(`#${num} POINTS=${pts}`);
  }
}
const svgCount = (txt.match(/<svg/g) || []).length;
console.log(`batch-${pad}: count=${blocks.length} svg=${svgCount} errs=${errs.length}`, errs.slice(0,10));
