const fs = require("fs");

// Map of NUMBER -> {CORRECT, scores} for TKP questions missing SCOREs in batch-091
const fixes = {
  9036: { corr:"C", A:2, B:1, C:5, D:1, E:2 },
  9055: { corr:"C", A:1, B:2, C:5, D:1, E:2 },
  9057: { corr:"B", A:1, B:5, C:2, D:2, E:1 },
  9058: { corr:"B", A:1, B:5, C:1, D:2, E:2 },
  9059: { corr:"B", A:2, B:5, C:3, D:1, E:4 },
  9060: { corr:"B", A:1, B:5, C:1, D:1, E:1 },
  9061: { corr:"B", A:1, B:5, C:1, D:2, E:1 },
  9062: { corr:"C", A:2, B:3, C:5, D:1, E:1 },
  9063: { corr:"B", A:1, B:5, C:1, D:1, E:1 },
  9064: { corr:"B", A:1, B:5, C:1, D:2, E:2 },
  9065: { corr:"B", A:1, B:5, C:3, D:1, E:3 },
  9066: { corr:"B", A:1, B:5, C:2, D:1, E:1 },
  9067: { corr:"B", A:1, B:5, C:2, D:1, E:1 },
  9068: { corr:"C", A:1, B:3, C:5, D:1, E:2 },
  9069: { corr:"B", A:1, B:5, C:2, D:1, E:1 },
  9070: { corr:"C", A:2, B:2, C:5, D:1, E:3 },
  9081: { corr:"C", A:1, B:2, C:5, D:2, E:1 },
  9082: { corr:"B", A:1, B:5, C:3, D:1, E:2 },
  9083: { corr:"B", A:1, B:5, C:3, D:1, E:2 },
  9084: { corr:"B", A:1, B:5, C:3, D:1, E:2 },
  9085: { corr:"B", A:1, B:5, C:1, D:2, E:1 },
  9086: { corr:"B", A:1, B:5, C:2, D:1, E:1 },
  9087: { corr:"B", A:1, B:5, C:1, D:1, E:1 },
  9088: { corr:"B", A:1, B:5, C:1, D:1, E:1 },
  9089: { corr:"B", A:1, B:5, C:1, D:2, E:1 },
  9090: { corr:"C", A:2, B:2, C:5, D:1, E:3 },
  9091: { corr:"B", A:2, B:5, C:1, D:2, E:3 },
  9092: { corr:"B", A:1, B:5, C:2, D:1, E:1 },
  9093: { corr:"C", A:1, B:3, C:5, D:1, E:2 },
  9094: { corr:"C", A:1, B:1, C:5, D:1, E:1 },
};

let txt = fs.readFileSync("hots-batches/hots/batch-091.txt", "utf8");
const blocks = txt.trim().split(/\r?\n---\r?\n/);

const fixed = blocks.map(blk => {
  const num = Number((blk.match(/^NUMBER:\s*(\d+)/m) || [])[1]);
  const type = (blk.match(/^TYPE:\s*(\w+)/m) || [])[1];
  if (type === "TKP" && fixes[num]) {
    const f = fixes[num];
    // Remove POINTS line if present
    let b = blk.replace(/^POINTS:\s*5\n/m, "");
    // Check if SCORE fields exist
    if (!b.match(/^SCORE_A:/m)) {
      // Insert SCORE fields before EXPLANATION line
      const scoreBlock = `SCORE_A: ${f.A}\nSCORE_B: ${f.B}\nSCORE_C: ${f.C}\nSCORE_D: ${f.D}\nSCORE_E: ${f.E}\n`;
      b = b.replace(/^(EXPLANATION:)/m, scoreBlock + "$1");
    }
    return b;
  }
  return blk;
});

fs.writeFileSync("hots-batches/hots/batch-091.txt", fixed.join("\n---\n"));
console.log("Fixed batch-091.txt");
