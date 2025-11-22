const express = require('express');
const router = express.Router();
const multer = require('multer');
const csv = require('csv-parser');
const fs = require('fs');
const { body, validationResult } = require('express-validator');

const db = require('../db');

const upload = multer({ dest: pathForUploads() });

function pathForUploads() {
  const p = require('path');
  const dir = p.join(__dirname, '..', 'uploads');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir);
  return dir;
}

// ============ SPECIFIC ROUTES (defined first) ============

// GET /api/products/search?name=abc
router.get('/search', (req, res) => {
  const { name } = req.query;
  if (!name) return res.json([]);
  const q = `%${name.toLowerCase()}%`;
  db.all('SELECT * FROM products WHERE LOWER(name) LIKE ? COLLATE NOCASE', [q], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// GET /api/products/export - return CSV of all products
router.get('/export', (req, res) => {
  db.all('SELECT * FROM products', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });

    const headers = ['id', 'name', 'unit', 'category', 'brand', 'stock', 'status', 'image'];
    const csvRows = [headers.join(',')];
    rows.forEach((r) => {
      const vals = headers.map(h => {
        const v = r[h] === null || r[h] === undefined ? '' : String(r[h]);
        // Escape double quotes and wrap fields containing commas
        if (v.includes(',') || v.includes('\"') || v.includes('\n')) {
          return '"' + v.replace(/"/g, '""') + '"';
        }
        return v;
      });
      csvRows.push(vals.join(','));
    });

    const csvData = csvRows.join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="products.csv"');
    res.status(200).send(csvData);
  });
});

// POST /api/products/import (CSV upload)
router.post('/import', upload.single('csvFile'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'CSV file is required (field name: csvFile)' });
  const filePath = req.file.path;
  const results = [];
  const added = [];
  const skipped = [];
  const duplicates = [];

  fs.createReadStream(filePath)
    .pipe(csv())
    .on('data', (data) => results.push(data))
    .on('end', () => {
      let processed = 0;
      if (results.length === 0) {
        fs.unlinkSync(filePath);
        return res.json({ added: 0, skipped: 0, duplicates: [] });
      }

      results.forEach((row) => {
        const name = (row.name || '').trim();
        const unit = row.unit || null;
        const category = row.category || null;
        const brand = row.brand || null;
        const stock = parseInt(row.stock) || 0;
        const status = row.status || null;
        const image = row.image || null;

        if (!name) {
          skipped.push(row);
          processed++;
          if (processed === results.length) finish();
          return;
        }

        db.get('SELECT id FROM products WHERE LOWER(name)=LOWER(?)', [name], (err, existing) => {
          if (err) {
            skipped.push(row);
            console.error(err);
            processed++;
            if (processed === results.length) finish();
            return;
          }

          if (existing) {
            duplicates.push({ name, existingId: existing.id });
            processed++;
            if (processed === results.length) finish();
          } else {
            db.run('INSERT INTO products (name, unit, category, brand, stock, status, image) VALUES (?, ?, ?, ?, ?, ?, ?)',
              [name, unit, category, brand, stock, status, image], function (err2) {
                if (err2) {
                  skipped.push({ ...row, error: err2.message });
                } else {
                  added.push({ id: this.lastID, name });
                }
                processed++;
                if (processed === results.length) finish();
              });
          }
        });
      });

      function finish() {
        try { fs.unlinkSync(filePath); } catch (e) {}
        res.json({ added: added.length, skipped: skipped.length, duplicates });
      }
    });
});

// ============ PARAMETERIZED ROUTES (defined after specific routes) ============

// GET /api/products/:id/history
router.get('/:id/history', (req, res) => {
  const { id } = req.params;
  db.all('SELECT * FROM inventory_logs WHERE product_id = ? ORDER BY timestamp DESC', [id], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// GET /api/products/:id/history
router.get('/:id/history', (req, res) => {
  const { id } = req.params;
  db.all('SELECT * FROM inventory_logs WHERE product_id = ? ORDER BY timestamp DESC', [id], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// PUT /api/products/:id
router.put('/:id',
  body('name').notEmpty().withMessage('Name is required'),
  body('stock').isInt({ min: 0 }).withMessage('Stock must be a number >= 0'),
  (req, res) => {
    const { id } = req.params;
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { name, unit, category, brand, stock, status, image } = req.body;

    db.get('SELECT * FROM products WHERE id = ?', [id], (err, existing) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!existing) return res.status(404).json({ error: 'Product not found' });

      // Check unique name (case-insensitive) excluding current id
      db.get('SELECT id FROM products WHERE LOWER(name)=LOWER(?) AND id != ?', [name, id], (err2, row) => {
        if (err2) return res.status(500).json({ error: err2.message });
        if (row) return res.status(400).json({ error: 'Product name already exists' });

        // Insert inventory log if stock changed
        const oldStock = existing.stock || 0;
        if (oldStock !== parseInt(stock)) {
          db.run('INSERT INTO inventory_logs (product_id, old_stock, new_stock, changed_by, timestamp) VALUES (?, ?, ?, ?, ?)',
            [id, oldStock, stock, 'admin', new Date().toISOString()], (err3) => {
              if (err3) console.error('Failed to insert inventory log', err3);
            });
        }

        // Update product
        db.run(
          'UPDATE products SET name = ?, unit = ?, category = ?, brand = ?, stock = ?, status = ?, image = ? WHERE id = ?',
          [name, unit, category, brand, stock, status, image, id],
          function (err4) {
            if (err4) return res.status(500).json({ error: err4.message });
            db.get('SELECT * FROM products WHERE id = ?', [id], (err5, updated) => {
              if (err5) return res.status(500).json({ error: err5.message });
              res.json(updated);
            });
          }
        );
      });
    });
  }
);

// DELETE /api/products/:id
router.delete('/:id', (req, res) => {
  const { id } = req.params;
  db.get('SELECT * FROM products WHERE id = ?', [id], (err, existing) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!existing) return res.status(404).json({ error: 'Product not found' });

    db.run('DELETE FROM products WHERE id = ?', [id], (err2) => {
      if (err2) return res.status(500).json({ error: err2.message });
      res.json({ message: 'Product deleted' });
    });
  });
});

// ============ GENERIC ROUTES (defined last) ============

// POST /api/products - create new product
router.post('/',
  body('name').notEmpty().withMessage('Name is required'),
  body('stock').isInt({ min: 0 }).withMessage('Stock must be a number >= 0'),
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { name, unit, category, brand, stock, status, image } = req.body;

    // Check unique name (case-insensitive)
    db.get('SELECT id FROM products WHERE LOWER(name)=LOWER(?)', [name], (err, existing) => {
      if (err) return res.status(500).json({ error: err.message });
      if (existing) return res.status(400).json({ error: 'Product name already exists' });

      db.run('INSERT INTO products (name, unit, category, brand, stock, status, image) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [name, unit, category, brand, stock, status, image], function (err2) {
          if (err2) return res.status(500).json({ error: err2.message });
          db.get('SELECT * FROM products WHERE id = ?', [this.lastID], (err3, product) => {
            if (err3) return res.status(500).json({ error: err3.message });
            res.status(201).json(product);
          });
        });
    });
  }
);

// GET /api/products - list all products (optional query params handled minimally)
router.get('/', (req, res) => {
  const { category, page, limit, sort, order } = req.query;
  let sql = 'SELECT * FROM products';
  const params = [];

  if (category) {
    sql += ' WHERE category = ?';
    params.push(category);
  }

  if (sort) {
    const ord = order && order.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    sql += ` ORDER BY ${sort} ${ord}`;
  }

  if (page && limit) {
    const offset = (parseInt(page) - 1) * parseInt(limit);
    sql += ` LIMIT ${limit} OFFSET ${offset}`;
  }

  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

module.exports = router;
