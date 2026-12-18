const faqModel = require('../models/faqModel');

exports.list = async (req, res) => {
  const { search = '', category = '' } = req.query;
  if (typeof search !== 'string' || search.length > 200 ||
      typeof category !== 'string' || category.length > 100) {
    return res.status(400).json({ success: false, message: 'Filter FAQ tidak valid' });
  }
  try {
    const data = await faqModel.listFaqs({ search: search.trim(), category: category.trim() });
    res.json({ success: true, data });
  } catch (error) {
    console.error('Error listing FAQs:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil panduan bantuan' });
  }
};
