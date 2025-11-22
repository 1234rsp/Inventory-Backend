const { spawn } = require('child_process');
const http = require('http');

console.log('🚀 Starting backend server...');
const server = spawn('node', ['server.js'], { cwd: __dirname, stdio: 'inherit' });

server.on('error', (err) => {
  console.error('Server spawn error:', err);
  process.exit(1);
});

// Give server time to start
setTimeout(() => {
  console.log('\n🧪 Testing API...');
  
  const req = http.get('http://localhost:4000/api/products', (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      try {
        const products = JSON.parse(data);
        console.log('✅ API Working!');
        console.log('Status:', res.statusCode);
        console.log('Total products:', products.length);
        if (products.length > 0) {
          console.log('First product:', JSON.stringify(products[0], null, 2).substring(0, 300));
        }
      } catch (e) {
        console.error('Parse error:', e.message);
        console.log('Raw response:', data.substring(0, 200));
      }
      server.kill();
      process.exit(0);
    });
  });
  
  req.on('error', (err) => {
    console.error('❌ Request Error:', err.message);
    server.kill();
    process.exit(1);
  });
  
  req.setTimeout(5000, () => {
    console.error('❌ Request timeout');
    server.kill();
    process.exit(1);
  });
}, 2000);
