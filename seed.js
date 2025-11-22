const db = require('./db');

const items = [
  { name: 'Apple iPhone 14', unit: 'pcs', category: 'Electronics', brand: 'Apple', stock: 10, status: 'active', image: '' },
  { name: 'Banana (kg)', unit: 'kg', category: 'Groceries', brand: 'FreshFarm', stock: 0, status: 'active', image: '' },
  { name: 'Samsung Galaxy S21', unit: 'pcs', category: 'Electronics', brand: 'Samsung', stock: 5, status: 'active', image: '' }
];

function insertAll() {
  let i = 0;
  items.forEach(item => {
    db.get('SELECT id FROM products WHERE LOWER(name)=LOWER(?)', [item.name], (err, row) => {
      if (err) return console.error('DB check error', err);
      if (row) {
        console.log('Already exists:', item.name);
      } else {
        db.run('INSERT INTO products (name, unit, category, brand, stock, status, image) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [item.name, item.unit, item.category, item.brand, item.stock, item.status, item.image], function(err2) {
            if (err2) console.error('Insert error', err2);
            else console.log('Inserted', item.name);
        });
      }
      i++;
      if (i === items.length) setTimeout(() => process.exit(0), 300);
    });
  });
}

insertAll();
