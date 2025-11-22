const http = require('http');

const req = http.get('http://localhost:4000/api/products', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    const products = JSON.parse(data);
    console.log('✅ API Working!');
    console.log('Total products:', products.length);
    if (products.length > 0) {
      console.log('Sample product:', JSON.stringify(products[0], null, 2));
    }
    process.exit(0);
  });
});

req.on('error', (err) => {
  console.error('❌ API Error:', err.message);
  process.exit(1);
});

setTimeout(() => {
  console.error('❌ Request timeout');
  process.exit(1);
}, 5000);
