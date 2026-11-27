// backend/routes/expenseRoutes.js
// CRUD routes for expenses (single‑user, no auth)
// All responses are JSON; errors are sent with status 500.

const express = require('express');
const router = express.Router();
const Expense = require('../models/Expense');

// GET /          - Return all expenses sorted by date desc
router.get('/', async (req, res) => {
  try {
    const expenses = await Expense.find().sort({ date: -1 });
    res.json(expenses);
  } catch (err) {
    console.error('GET /expenses error:', err);
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
});

// POST /         - Create a new expense (client supplies _id as UUID)
router.post('/', async (req, res) => {
  try {
    const expense = new Expense(req.body);
    await expense.save();
    res.status(201).json(expense);
  } catch (err) {
    console.error('POST /expenses error:', err);
    res.status(500).json({ error: 'Failed to create expense' });
  }
});

// PUT /:id       - Update an existing expense (by _id)
router.put('/:id', async (req, res) => {
  try {
    const updated = await Expense.findByIdAndUpdate(
      req.params.id,
      { $set: req.body, updatedAt: Date.now() },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Expense not found' });
    res.json(updated);
  } catch (err) {
    console.error('PUT /expenses error:', err);
    res.status(500).json({ error: 'Failed to update expense' });
  }
});

// DELETE /:id    - Delete an expense
router.delete('/:id', async (req, res) => {
  try {
    const del = await Expense.findByIdAndDelete(req.params.id);
    if (!del) return res.status(404).json({ error: 'Expense not found' });
    res.json({ message: 'Deleted', id: req.params.id });
  } catch (err) {
    console.error('DELETE /expenses error:', err);
    res.status(500).json({ error: 'Failed to delete expense' });
  }
});

// POST /sync    - Bulk upsert for offline sync (client sends array of expenses)
// Each expense must contain _id and updatedAt. Server will keep the newest version.
router.post('/sync', async (req, res) => {
  const incoming = req.body; // Expect an array of expense objects
  if (!Array.isArray(incoming)) {
    return res.status(400).json({ error: 'Sync payload must be an array' });
  }
  try {
    const ops = incoming.map((exp) => ({
      updateOne: {
        filter: { _id: exp._id },
        update: { $set: exp },
        upsert: true,
      },
    }));
    await Expense.bulkWrite(ops);
    // Return the fresh list after upsert
    const all = await Expense.find().sort({ date: -1 });
    res.json(all);
  } catch (err) {
    console.error('Sync error:', err);
    res.status(500).json({ error: 'Sync failed' });
  }
});

module.exports = router;
