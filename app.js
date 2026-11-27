const express = require('express');
const session = require('express-session');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const expressLayouts = require('express-ejs-layouts');
const { parseFile } = require('./utils/parser');
const { Parser } = require('json2csv');
const db = require('./utils/db');

const requiredConfig = ['ADMIN_USERNAME', 'ADMIN_PASSWORD', 'SESSION_SECRET'];
const missingConfig = requiredConfig.filter(name => !process.env[name]);
if (missingConfig.length > 0) {
  throw new Error(`Missing required environment variables: ${missingConfig.join(', ')}`);
}

const app = express();
const upload = multer({ dest: 'uploads/' });

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({ secret: process.env.SESSION_SECRET, resave: false, saveUninitialized: true }));
app.use(expressLayouts);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('layout', 'layout');

// Auth middleware
function requireLogin(req, res, next) {
  if (!req.session.loggedIn) return res.redirect('/login');
  next();
}

// === LOGIN ===
app.get('/login', (req, res) => res.render('login', { error: null, title: 'Login' }));
app.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (username === process.env.ADMIN_USERNAME && password === process.env.ADMIN_PASSWORD) {
    req.session.loggedIn = true;
    return res.redirect('/');
  }
  res.render('login', { error: '❌ Username atau password salah!', title: 'Login' });
});
app.get('/logout', (req, res) => req.session.destroy(() => res.redirect('/login')));

// === DASHBOARD ===
app.get('/', requireLogin, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM parsed_data ORDER BY uploaded_date DESC');
    const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    const page = parseInt(req.query.page) || 1;
    const perPage = 50;
    const searchField = req.query.field;
    const searchQuery = req.query.q?.toLowerCase() || '';

    let filteredData = rows;
    if (searchField && searchQuery) {
      filteredData = rows.filter(row =>
        row[searchField]?.toString().toLowerCase().includes(searchQuery)
      );
    }

    const totalData = filteredData.length;
    const totalPages = Math.ceil(totalData / perPage);
    const start = (page - 1) * perPage;
    const paginatedData = filteredData.slice(start, start + perPage);

    res.render('dashboard', {
      title: 'Dashboard',
      headers,
      data: paginatedData,
      currentPage: page,
      totalPages,
      selectedField: searchField,
      searchQuery: req.query.q || '',
      totalData,
      startIndex: start + 1,
      endIndex: Math.min(start + paginatedData.length, totalData)
    });
  } catch (err) {
    console.error('❌ Error load dashboard:', err);
    res.status(500).send('❌ Gagal load dashboard.');
  }
});

// === UPLOAD TXT ===
app.post('/upload', requireLogin, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).send('Pilih file yang akan diunggah.');

  const filePath = req.file.path;
  try {
    const newParsed = parseFile(filePath, req.file.originalname);
    if (newParsed.headers.length === 0 || newParsed.data.length === 0) {
      return res.status(400).send('File kosong atau tidak memiliki data untuk diproses.');
    }

    fs.unlinkSync(filePath);

    for (const row of newParsed.data) {
      const cols = Object.keys(row);
      const vals = Object.values(row);
      const placeholders = cols.map(() => '?').join(', ');
      const safeCols = cols.map(col => `\`${col.replace(/`/g, '``')}\``).join(', ');
      await db.query(`INSERT INTO parsed_data (${safeCols}) VALUES (${placeholders})`, vals);
    }

    res.redirect('/');
  } catch (err) {
    console.error('❌ Parsing error:', err);
    const status = err.code === 'UNSUPPORTED_FILE_TYPE' ? 400 : 500;
    res.status(status).send(status === 400 ? err.message : '❌ Gagal memproses file.');
  } finally {
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch (cleanupError) {
        console.error('❌ Gagal menghapus file upload sementara:', cleanupError);
      }
    }
  }
});

// === DELETE SELECTED ===
app.post('/delete-selected', requireLogin, async (req, res) => {
  try {
    let ids = req.body.ids;
    if (!ids) return res.redirect('/');
    if (!Array.isArray(ids)) ids = [ids];
    await db.query('DELETE FROM parsed_data WHERE id IN (?)', [ids]);
    console.log(`✅ ${ids.length} data berhasil dihapus`);
    res.redirect('/');
  } catch (err) {
    console.error('❌ Error delete:', err);
    res.status(500).send('❌ Gagal hapus data');
  }
});

// === DOWNLOAD CSV ===
app.get('/download', requireLogin, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM parsed_data ORDER BY uploaded_date DESC');
    if (!rows.length) return res.redirect('/');
    const parser = new Parser();
    const csv = parser.parse(rows);
    res.header('Content-Type', 'text/csv');
    res.attachment('cleaned_data.csv');
    res.send(csv);
  } catch (err) {
    console.error('❌ Error download CSV:', err);
    res.status(500).send('❌ Gagal download CSV');
  }
});

// === RESET ALL DATA ===
app.post('/reset', requireLogin, async (req, res) => {
  try {
    await db.query('DELETE FROM parsed_data');
    await db.query('ALTER TABLE parsed_data AUTO_INCREMENT = 1');
    await db.query('DELETE FROM uploads');
    await db.query('ALTER TABLE uploads AUTO_INCREMENT = 1');
    console.log('✅ Semua data berhasil di-reset');
    res.redirect('/');
  } catch (err) {
    console.error('❌ Gagal reset data:', err);
    res.status(500).send('❌ Gagal reset data');
  }
});

// === START SERVER ===
app.listen(3003, '0.0.0.0', () => {
  const interfaces = os.networkInterfaces();
  const localIP = Object.values(interfaces).flat().find(i => i.family === 'IPv4' && !i.internal)?.address;
  console.log('✅ Server running at:');
  console.log('   • Local:   http://localhost:3003');
  if (localIP) console.log(`   • Network: http://${localIP}:3003`);
});
