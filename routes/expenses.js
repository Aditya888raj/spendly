const express = require('express');
const Expense = require('../models/Expense');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();
router.use(authMiddleware);

// Only these fields can be set from the request
function pickFields(body) {
  const { title, amount, category, date } = body;
  return { title, amount, category, date };
}

// Receipt handling: add a new one, remove the old one, or leave it alone
function receiptFields(body) {
  if (body.removeReceipt === true) {
    return { receipt: '', hasReceipt: false };
  }
  if (typeof body.receipt === 'string' && body.receipt) {
    const ok = /^data:image\/jpeg;base64,/.test(body.receipt);
    if (!ok || body.receipt.length > 600000) {
      throw new Error('Receipt image is invalid or too large');
    }
    return { receipt: body.receipt, hasReceipt: true };
  }
  return {};
}

// Never send the big image back in normal responses
function clean(doc) {
  const obj = doc.toObject();
  delete obj.receipt;
  return obj;
}

// GET /api/expenses -> this user's expenses (without images)
router.get('/', async (req, res) => {
  try {
    const expenses = await Expense.find({ user: req.userId }).sort({ date: -1 });
    res.json(expenses);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/expenses/:id/receipt -> the receipt image of one expense
router.get('/:id/receipt', async (req, res) => {
  try {
    const expense = await Expense.findOne({ _id: req.params.id, user: req.userId }).select('+receipt');
    if (!expense || !expense.receipt) {
      return res.status(404).json({ message: 'No receipt found' });
    }
    res.json({ receipt: expense.receipt });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// POST /api/expenses -> add one
router.post('/', async (req, res) => {
  try {
    const expense = await Expense.create({
      ...pickFields(req.body),
      ...receiptFields(req.body),
      user: req.userId,
    });
    res.status(201).json(clean(expense));
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// PUT /api/expenses/:id -> edit one
router.put('/:id', async (req, res) => {
  try {
    const expense = await Expense.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      { ...pickFields(req.body), ...receiptFields(req.body) },
      { returnDocument: 'after', runValidators: true }
    );
    if (!expense) return res.status(404).json({ message: 'Expense not found' });
    res.json(clean(expense));
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE /api/expenses/:id -> delete one
router.delete('/:id', async (req, res) => {
  try {
    const expense = await Expense.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!expense) return res.status(404).json({ message: 'Expense not found' });
    res.json({ message: 'Expense deleted' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;