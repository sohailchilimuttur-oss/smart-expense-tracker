const express = require('express');
const router = express.Router();
const Transaction = require('../models/Transaction');

// GET / - all non-deleted transactions
router.get('/', async (req, res) => {
  try {
    const txns = await Transaction.find({ deleted: { $ne: true } }).sort({ date: -1 });
    res.json(txns);
  } catch (err) {
    console.error('GET /transactions error:', err);
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

// POST / - create a new transaction
router.post('/', async (req, res) => {
  try {
    const data = req.body;
    // Support both field names for backward compat
    const name = data.name || data.title || '';
    const txn = new Transaction({
      _id: data._id || data.id || require('crypto').randomUUID(),
      name,
      amount: data.amount,
      type: data.type || 'expense',
      category: data.category || 'Other',
      date: data.date || new Date().toISOString().slice(0, 10),
      updatedAt: data.updatedAt || Date.now()
    });
    await txn.save();
    res.status(201).json(txn);
  } catch (err) {
    // Duplicate key — already exists, that's fine for sync
    if (err.code === 11000) {
      const existing = await Transaction.findById(req.body._id || req.body.id);
      return res.status(200).json(existing);
    }
    console.error('POST error:', err);
    res.status(500).json({ error: 'Failed to create transaction' });
  }
});

// PUT /:id - update
router.put('/:id', async (req, res) => {
  try {
    const data = req.body;
    const name = data.name || data.title;
    const updateObj = { updatedAt: Date.now() };
    if (name !== undefined) updateObj.name = name;
    if (data.amount !== undefined) updateObj.amount = data.amount;
    if (data.type !== undefined) updateObj.type = data.type;
    if (data.category !== undefined) updateObj.category = data.category;
    if (data.date !== undefined) updateObj.date = data.date;
    
    const updated = await Transaction.findByIdAndUpdate(
      req.params.id,
      { $set: updateObj },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: 'Transaction not found' });
    res.json(updated);
  } catch (err) {
    console.error('PUT error:', err);
    res.status(500).json({ error: 'Failed to update' });
  }
});

// DELETE /:id - soft delete
router.delete('/:id', async (req, res) => {
  try {
    const del = await Transaction.findByIdAndUpdate(
      req.params.id,
      { $set: { deleted: true, updatedAt: Date.now() } },
      { new: true }
    );
    if (!del) return res.status(404).json({ error: 'Not found' });
    res.json({ message: 'Deleted', id: req.params.id });
  } catch (err) {
    console.error('DELETE error:', err);
    res.status(500).json({ error: 'Failed to delete' });
  }
});

// POST /sync - receive array of transactions from offline client, upsert all
router.post('/sync', async (req, res) => {
  const incoming = req.body;
  if (!Array.isArray(incoming)) {
    return res.status(400).json({ error: 'Sync payload must be an array' });
  }
  try {
    const ops = incoming.map(txn => {
      const id = txn._id || txn.id;
      const name = txn.name || txn.title || '';
      return {
        updateOne: {
          filter: { _id: id },
          update: {
            $set: {
              _id: id,
              name,
              amount: txn.amount,
              type: txn.type || 'expense',
              category: txn.category || 'Other',
              date: txn.date,
              updatedAt: txn.updatedAt || Date.now(),
              deleted: txn.deleted || false
            }
          },
          upsert: true
        }
      };
    });
    if (ops.length > 0) await Transaction.bulkWrite(ops);
    const all = await Transaction.find({ deleted: { $ne: true } }).sort({ date: -1 });
    res.json(all);
  } catch (err) {
    console.error('Sync error:', err);
    res.status(500).json({ error: 'Sync failed' });
  }
});

module.exports = router;
