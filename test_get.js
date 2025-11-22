const http = require('http');
http.get('http://localhost:4000/api/products', res => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => { console.log(d); process.exit(0); });
}).on('error', e => { console.error('ERR', e); process.exit(1); });
