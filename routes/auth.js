// routes/auth.js
const express = require('express');
const router = express.Router();

// Login page
router.get('/login', (req, res) => {
    res.render('login', { error: null });
});

// Login POST
router.post('/login', (req, res) => {
    const { username, password } = req.body;
    if (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD &&
        username === process.env.ADMIN_USERNAME && password === process.env.ADMIN_PASSWORD) {
        req.session.user = username;
        return res.redirect('/'); // langsung ke dashboard
    } else {
        return res.render('login', { error: 'Username atau password salah' });
    }
});

// Logout
router.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/login');
});

module.exports = router;
