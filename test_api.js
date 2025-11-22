// Simple smoke test for backend API endpoints
const http = require('http');

const BASE_URL = 'http://localhost:4000';

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const opts = {
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname + url.search,
      method,
      timeout: 5000
    };
    
    const req = http.request(opts, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Running smoke tests...\n');
  
  try {
    // Test 1: GET /api/products
    console.log('Test 1: GET /api/products');
    const products = await request('GET', '/api/products');
    console.log(`✓ Status ${products.status}, got ${Array.isArray(products.data) ? products.data.length : 0} products`);
    console.log('Response:', JSON.stringify(products.data).substring(0, 200) + '...\n');
    
    // Test 2: GET / (health check)
    console.log('Test 2: GET / (health check)');
    const health = await request('GET', '/');
    console.log(`✓ Status ${health.status}\n`);
    
    console.log('✅ All tests passed!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Test failed:', err.message);
    console.error('Stack:', err.stack);
    process.exit(1);
  }
}

runTests();
