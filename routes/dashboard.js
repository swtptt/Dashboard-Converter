const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const multer = require('multer');
const ExcelJS = require("exceljs");

// Setup multer untuk upload file
const upload = multer({ storage: multer.memoryStorage() });

// Middleware cek login
router.use((req, res, next) => {
    if (!req.session.user) return res.redirect('/login');
    next();
});

// ===============================
// DASHBOARD + DATA
// ===============================
router.get('/', (req, res) => {
    const perPage = 50;
    const page = parseInt(req.query.page) || 1;
    const offset = (page - 1) * perPage;
    const keyword = req.query.q ? req.query.q.trim() : '';

    const searchableColumns = ['ND_INET', 'PLBLCL', 'WITEL', 'STO'];
    let whereClause = '';
    let whereParams = [];

    if (keyword !== '') {
        whereClause = 'WHERE ' + searchableColumns.map(col => `${col} LIKE ?`).join(' OR ');
        whereParams = searchableColumns.map(() => `%${keyword}%`);
    }

    const uploadsQuery = `SELECT DISTINCT uploaded_date FROM parsed_data ORDER BY uploaded_date DESC`;
    const dataQuery = `
        SELECT 
            uploaded_date, ND_INET, PLBLCL, TGL_UKUR, ONU_STATUS, ONU_RX_POWER, FLAG_UKUR,
            REG, CWITEL, WITEL, CDATEL, DATEL, STO, ODP,
            BRANCH_TSEL, REGION_TSEL, AREA_TSEL, SQA_TSEL, NOP_TSEL
        FROM parsed_data
        ${whereClause}
        ORDER BY uploaded_date DESC
        LIMIT ? OFFSET ?
    `;
    const countQuery = `SELECT COUNT(*) as total FROM parsed_data ${whereClause}`;

    db.query(countQuery, whereParams, (err, countResult) => {
        if (err) return res.status(500).send('Gagal menghitung total data');

        const totalData = countResult[0].total;
        const totalPages = Math.ceil(totalData / perPage);

        db.query(dataQuery, [...whereParams, perPage, offset], (err, result) => {
            if (err) return res.status(500).send('Gagal mengambil data');

            db.query(uploadsQuery, [], (err2, uploads) => {
                if (err2) return res.status(500).send('Gagal ambil daftar upload');

                const headers = [
                    "uploaded_date", "ND_INET", "PLBLCL", "TGL_UKUR", "ONU_STATUS", "ONU_RX_POWER", "FLAG_UKUR",
                    "REG", "CWITEL", "WITEL", "CDATEL", "DATEL", "STO", "ODP",
                    "BRANCH_TSEL", "REGION_TSEL", "AREA_TSEL", "SQA_TSEL", "NOP_TSEL"
                ];

                res.render('dashboard', {
                    data: result,
                    headers,
                    uploads,
                    keyword,
                    currentPage: page,
                    totalPages
                });
            });
        });
    });
});

// ===============================
// UPLOAD & PARSING
// ===============================
router.post("/upload", upload.single("file"), (req, res) => {
    if (!req.file) return res.status(400).send("File tidak ditemukan");

    const content = req.file.buffer.toString("utf8");
    const lines = content.split("\n").filter(line => line.trim() !== '');
    if (lines.length < 2) return res.status(400).send("Isi file tidak valid");

    const headers = lines[0].split("|").map(h => h.trim());
    const rows = lines.slice(1).map(line => line.split("|").map(v => v.trim()));

    const filename = req.file.originalname;
    const uploadTime = new Date();

    db.query(
        "INSERT INTO uploads (filename, uploaded_date) VALUES (?, ?)",
        [filename, uploadTime],
        (err, result) => {
            if (err) return res.status(500).send("Gagal menyimpan info upload");

            const upload_id = result.insertId;

            const dataToInsert = rows.map(row => ([
                upload_id,
                uploadTime,
                row[headers.indexOf("uploaded_date")] || null,
                row[headers.indexOf("ND_INET")] || null,
                row[headers.indexOf("PLBLCL")] || null,
                row[headers.indexOf("TGL_UKUR")] || null,
                row[headers.indexOf("ONU_STATUS")] || null,
                row[headers.indexOf("ONU_RX_POWER")] || null,
                row[headers.indexOf("FLAG_UKUR")] || null,
                row[headers.indexOf("REG")] || null,
                row[headers.indexOf("CWITEL")] || null,
                row[headers.indexOf("WITEL")] || null,
                row[headers.indexOf("CDATEL")] || null,
                row[headers.indexOf("DATEL")] || null,
                row[headers.indexOf("STO")] || null,
                row[headers.indexOf("ODP")] || null,
                row[headers.indexOf("BRANCH_TSEL")] || null,
                row[headers.indexOf("REGION_TSEL")] || null,
                row[headers.indexOf("AREA_TSEL")] || null,
                row[headers.indexOf("SQA_TSEL")] || null,
                row[headers.indexOf("NOP_TSEL")] || null,
            ]));

            const sql = `
                INSERT INTO parsed_data (
                    upload_id, uploaded_date,
                    ND_INET, PLBLCL, TGL_UKUR, ONU_STATUS, ONU_RX_POWER, FLAG_UKUR,
                    REG, CWITEL, WITEL, CDATEL, DATEL, STO, ODP,
                    BRANCH_TSEL, REGION_TSEL, AREA_TSEL, SQA_TSEL, NOP_TSEL
                ) VALUES ?
            `;

            db.query(sql, [dataToInsert], (err2) => {
                if (err2) return res.status(500).send("Gagal menyimpan data parsing");
                res.redirect('/dashboard');
            });
        }
    );
});

// ===== Delete Selected Data =====
router.post("/delete-selected", (req, res) => {
    let ids = req.body.ids;
    if (!ids) return res.status(400).send("Tidak ada data yang dipilih");
    if (!Array.isArray(ids)) ids = [ids];

    const placeholders = ids.map(() => "?").join(",");
    const sql = `DELETE FROM parsed_data WHERE id IN (${placeholders})`;

    db.query(sql, ids, (err, result) => {
        if (err) {
            console.error("❌ Error delete:", err);
            return res.status(500).send("Gagal menghapus data");
        }
        console.log(`✅ ${result.affectedRows} row terhapus`);
        res.redirect("/dashboard");
    });
});

// ===== Reset All Data =====
const resetData = async (req, res) => {
    try {
        await db.query('DELETE FROM parsed_data');
        await db.query('ALTER TABLE parsed_data AUTO_INCREMENT = 1');
        await db.query('DELETE FROM uploads');
        await db.query('ALTER TABLE uploads AUTO_INCREMENT = 1');
        console.log('✅ Semua data berhasil di-reset');
        res.redirect('/dashboard');
    } catch (err) {
        console.error('❌ Gagal reset data:', err);
        res.status(500).send('Gagal reset data');
    }
};

router.post('/reset', resetData);

module.exports = router;
