// Run all test suites
console.log('====================================================');
console.log('       G-Bro PPG Web Application Test Runner        ');
console.log('====================================================\n');

try {
  console.log('--- 1. Running Compiler Tests ---');
  require('./compiler.test.js');

  console.log('\n--- 2. Running Virtual Board & GVM Tests ---');
  require('./virtual_board.test.js');

  console.log('\n--- 3. Running Database & AI Tests ---');
  require('./server_features.test.js');

  console.log('\n--- 4. Running Public Assets & PWA Tests ---');
  require('./mock_http.test.js');

  console.log('\n--- 5. Running Desktop View Optimization & Responsive Tests ---');
  require('./desktop_responsive.test.js');
} catch (e) {
  console.error('\n❌ Test suite failed:', e);
  process.exit(1);
}
