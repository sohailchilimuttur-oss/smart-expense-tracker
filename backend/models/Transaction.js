const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  _id: { type: String, required: true }, // Client-supplied UUID
  name: { type: String, required: true, trim: true },
  amount: { type: Number, required: true, min: 0 },
  type: { type: String, required: true, enum: ['expense', 'income'], default: 'expense' },
  category: {
    type: String,
    required: true,
    enum: ['Food', 'Travel', 'Shopping', 'Education', 'Bills', 'Health', 'Entertainment', 'Salary', 'Freelance', 'Investment', 'Gift', 'Other']
  },
  date: { type: String, required: true }, // Store as YYYY-MM-DD string
  updatedAt: { type: Number, default: Date.now },
  deleted: { type: Boolean, default: false } // Soft delete for sync
});

transactionSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Transaction', transactionSchema);
