import fs from 'node:fs';

const orig = fs.readFileSync('server/src/tests/securityHardening.original.txt', 'utf8');
const curr = fs.readFileSync('server/src/tests/securityHardening.test.js', 'utf8');

function getTests(src) {
  const lines = src.split('\n');
  const tests = [];
  lines.forEach((l) => {
    const m = l.match(/test\(['"](.+?)['"]/);
    if (m) tests.push(m[1]);
  });
  return tests;
}

const origTests = getTests(orig);
const currTests = getTests(curr);

console.log('Original test count in securityHardening:', origTests.length);
console.log('Current test count in securityHardening:', currTests.length);

console.log('\n--- In Original but NOT in Current (securityHardening) ---');
origTests.forEach((t) => {
  if (!currTests.includes(t)) console.log('- ' + t);
});

console.log('\n--- In Current but NOT in Original (securityHardening) ---');
currTests.forEach((t) => {
  if (!origTests.includes(t)) console.log('+ ' + t);
});
