const express = require('express');
const router = express.Router();

const authRoutes = require('./auth');
const dashboardRoutes = require('./dashboard');

// Root -> cek login
router.get('/', (req, res) => {
  if (!req.session.loggedIn) {
    return res.redirect('/login');
  }
  res.redirect('/dashboard');
});

// Gunakan routes
router.use('/', authRoutes);
router.use('/dashboard', dashboardRoutes);

module.exports = router;
