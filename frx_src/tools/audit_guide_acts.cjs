const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const g = fs.readFileSync(path.join(root, 'engine/guide.js'), 'utf8');
const sa = fs.readFileSync(path.join(root, 'ui/sceneActions.js'), 'utf8');
const fnStart = sa.indexOf('function guideAction(');
const fnEnd = sa.indexOf('FRX.UIScene.guideAction = guideAction');
const fnBody = sa.slice(fnStart, fnEnd);
const cases = new Set([...fnBody.matchAll(/case\s+'([^']+)'/g)].map(m => m[1]));
const acts = new Map();
for (const m of g.matchAll(/act:\s*['"]([^'"]+)['"]/g)) {
  acts.set(m[1], (acts.get(m[1]) || 0) + 1);
}
console.log('guideAction 支持的 case (' + cases.size + '):', [...cases].sort().join(', '));
const missing = [...acts.entries()].filter(([k]) => !cases.has(k));
console.log('\nguide.js 中引用但 guideAction 不支持的 act（走 default 弹“你自己拿主意”）:');
const lines = g.split('\n');
missing.forEach(([k, n]) => {
  const hitLines = [];
  lines.forEach((l, i) => { if (l.includes("act: '" + k + "'") || l.includes('act: "' + k + '"')) hitLines.push((i + 1) + ': ' + l.trim().slice(0, 110)); });
  console.log('act=' + k + ' (共' + n + '次):');
  hitLines.forEach(h => console.log('   行' + h));
});
