const mysql = require('../utils/db');
const iconv = require('iconv-lite');
const ExcelJS = require("exceljs");

// ===== Upload TXT =====
exports.upload = async (req, res) => {
  if (!req.file) return res.redirect('/?error=No file uploaded');

  try {
    const fileContent = iconv.decode(req.file.buffer, 'utf-8');
    const lines = fileContent.split('\n').map(l => l.trim()).filter(Boolean);

    if (lines.length < 2) return res.status(400).send('File kosong atau format tidak sesuai.');

    const headers = lines[0].split('|').map(h => h.trim());
    const rows = lines.slice(1).map(line => line.split('|').map(v => v.trim()));

    const [uploadResult] = await mysql.query(
      'INSERT INTO uploads (filename) VALUES (?)',
      [req.file.originalname]
    );
    const uploadId = uploadResult.insertId;

    const insertQuery = `
      INSERT INTO parsed_data (upload_id, ${headers.map(h => '`' + h + '`').join(', ')})
      VALUES ?
    `;
    const values = rows.map(row => [uploadId, ...row]);
    await mysql.query(insertQuery, [values]);

    res.redirect('/');
  } catch (err) {
    console.error('Upload processing failed:', err);
    res.status(500).send('Upload processing failed.');
  }
};

// ===== Dashboard =====
exports.dashboard = async (req, res) => {
  try {
    const [allData] = await mysql.query(`
      SELECT p.*, u.filename, u.uploaded_at
      FROM parsed_data p
      JOIN uploads u ON p.upload_id = u.id
      ORDER BY p.id DESC
    `);

    const headers = allData.length > 0 ? Object.keys(allData[0]).filter(k => k !== 'id') : [];

    let filteredData = allData;
    const selectedField = req.query.field || '';
    const searchQuery = req.query.q || '';

    if (selectedField && searchQuery) {
      filteredData = allData.filter(row =>
        row[selectedField]?.toString().toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    const perPage = 50;
    const currentPage = parseInt(req.query.page) || 1;
    const totalData = filteredData.length;
    const totalPages = Math.ceil(totalData / perPage);
    const startIndex = (currentPage - 1) * perPage + 1;
    const endIndex = Math.min(currentPage * perPage, totalData);

    const pageData = filteredData.slice((currentPage - 1) * perPage, currentPage * perPage);

    res.render('dashboard', {
      data: pageData,
      headers,
      selectedField,
      searchQuery,
      startIndex,
      endIndex,
      totalData,
      totalPages,
      currentPage
    });
  } catch (err) {
    console.error('Failed to load dashboard:', err);
    res.status(500).send('Failed to load dashboard.');
  }
};

// ===== Delete Selected Data =====
exports.deleteSelected = async (req, res) => {
  try {
    let ids = req.body.ids;
    if (!ids || ids.length === 0) return res.redirect('/dashboard?error=No data selected');
    if (!Array.isArray(ids)) ids = [ids];

    await mysql.query('DELETE FROM parsed_data WHERE id IN (?)', [ids]);
    console.log(`✅ Berhasil hapus ${ids.length} data`);
    res.redirect('/dashboard');
  } catch (err) {
    console.error('❌ Failed to delete selected data:', err);
    res.status(500).send('Failed to delete selected data.');
  }
};

// ===== Download CSV =====
exports.downloadCSV = async (req, res) => {
  try {
    const [results] = await mysql.query("SELECT * FROM parsed_data");
    if (results.length === 0) return res.status(200).send("No data available");

    const headers = Object.keys(results[0]).join(",");
    const rows = results.map(row => Object.values(row).join(",")).join("\n");
    const csv = headers + "\n" + rows;

    res.setHeader("Content-Disposition", "attachment; filename=data.csv");
    res.setHeader("Content-Type", "text/csv");
    res.send(csv);
  } catch (err) {
    console.error(err);
    res.status(500).send("Database error");
  }
};

// ===== Reset All Data =====
exports.resetData = async (req, res) => {
  try {
    await mysql.query('DELETE FROM parsed_data');
    await mysql.query('ALTER TABLE parsed_data AUTO_INCREMENT = 1');

    await mysql.query('DELETE FROM uploads');
    await mysql.query('ALTER TABLE uploads AUTO_INCREMENT = 1');

    res.redirect('/dashboard');
  } catch (err) {
    console.error('Error reset data:', err);
    res.status(500).send('Gagal mereset data');
  }
};
