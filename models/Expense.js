const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    category: {
      type: String,
      required: true,
      enum: ['Food', 'Travel', 'Shopping', 'Bills', 'Entertainment', 'Books', 'Health', 'Other'],
    },
    date: { type: String, required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    receipt: { type: String, default: '', select: false }, // image, not loaded in lists
    hasReceipt: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Expense', expenseSchema);