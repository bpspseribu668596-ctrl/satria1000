const express = require("express");
const mysql = require("mysql2/promise");
const cors = require("cors");
const path = require("path");
const dotenv = require("dotenv");
const jwt = require("jsonwebtoken");

dotenv.config({ path: path.join(__dirname, ".env") });

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
// Set limits high to allow for base64 encoded signatures and files
app.use(express.json({ limit: "50mb" })); 
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Create connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// --- AUTENTIKASI JWT ---
const JWT_SECRET = process.env.JWT_SECRET || "si_ismed_dev_secret_ganti_di_env";
const TOKEN_EXPIRES = "12h";

function signToken(user, role) {
  return jwt.sign({ id: user.id, username: user.username, role }, JWT_SECRET, {
    expiresIn: TOKEN_EXPIRES,
  });
}

// Middleware: semua route setelah ini wajib membawa header
// "Authorization: Bearer <token>" yang diterbitkan saat login.
function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "Tidak terautentikasi. Silakan login." });
  }
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    return res
      .status(401)
      .json({ error: "Sesi tidak valid atau kedaluwarsa. Silakan login kembali." });
  }
}

// --- DATABASE INITIALIZATION ---
async function initializeDatabase() {
  const tables = [
    `CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nip VARCHAR(255) NOT NULL,
      username VARCHAR(255) NOT NULL,
      name VARCHAR(255) NOT NULL,
      password_hash VARCHAR(255),
      role TEXT,
      bagian VARCHAR(255),
      signature LONGTEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS atk_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      item_code VARCHAR(255),
      name VARCHAR(255) NOT NULL,
      unit VARCHAR(50),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS requests (
      id INT AUTO_INCREMENT PRIMARY KEY,
      document_number VARCHAR(255),
      requester_id INT,
      items LONGTEXT,
      status VARCHAR(50),
      submission_date VARCHAR(50),
      document_date VARCHAR(50),
      book_date VARCHAR(50),
      submission_location VARCHAR(255),
      fungsi_bagian VARCHAR(255),
      requester_signature LONGTEXT,
      requester_notes TEXT,
      verifier_id INT,
      verification_date VARCHAR(50),
      verifier_signature LONGTEXT,
      verification_notes TEXT,
      supervisor_id INT,
      approval_date VARCHAR(50),
      supervisor_signature LONGTEXT,
      approval_notes TEXT,
      rejection_reason TEXT,
      rejected_by INT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS purchases (
      id INT AUTO_INCREMENT PRIMARY KEY,
      document_number VARCHAR(255),
      purchase_date VARCHAR(50),
      document_date VARCHAR(50),
      book_date VARCHAR(50),
      vendor_name VARCHAR(255),
      total_amount DECIMAL(15, 2),
      receipt_file LONGTEXT,
      receipt_filename VARCHAR(255),
      notes TEXT,
      created_by INT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS purchase_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      purchase_id INT,
      item_name VARCHAR(255),
      quantity DECIMAL(15, 2),
      unit VARCHAR(50),
      unit_price DECIMAL(15, 2),
      total DECIMAL(15, 2)
    )`,
    `CREATE TABLE IF NOT EXISTS atk_requests (
      id INT AUTO_INCREMENT PRIMARY KEY,
      document_number VARCHAR(255),
      requester_id INT,
      reason TEXT,
      reference_link TEXT,
      fungsi_bagian VARCHAR(255),
      status VARCHAR(50),
      reviewed_by INT,
      reviewed_at VARCHAR(50),
      review_notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS atk_request_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      request_id INT,
      item_name VARCHAR(255),
      category VARCHAR(255),
      unit VARCHAR(50),
      quantity DECIMAL(15, 2),
      is_new_item BOOLEAN,
      final_item_name VARCHAR(255),
      atk_item_id INT
    )`,
    `CREATE TABLE IF NOT EXISTS settings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      org_name VARCHAR(255),
      logo_url TEXT,
      budget_year VARCHAR(50),
      doc_format VARCHAR(255),
      whatsapp_number VARCHAR(50),
      official_name VARCHAR(255),
      official_nip VARCHAR(255),
      official_job VARCHAR(255),
      address TEXT,
      city VARCHAR(255)
    )`,
    `CREATE TABLE IF NOT EXISTS initial_balances (
      id INT AUTO_INCREMENT PRIMARY KEY,
      item_name VARCHAR(255),
      unit VARCHAR(50),
      quantity DECIMAL(15, 2),
      unit_price DECIMAL(15, 2),
      year INT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS stock_opnames (
      id INT AUTO_INCREMENT PRIMARY KEY,
      item_name VARCHAR(255),
      unit VARCHAR(50),
      system_quantity DECIMAL(15, 2),
      actual_quantity DECIMAL(15, 2),
      difference DECIMAL(15, 2),
      month INT,
      year INT,
      notes TEXT,
      created_by INT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS transfer_masuk (
      id INT AUTO_INCREMENT PRIMARY KEY,
      document_number VARCHAR(255),
      transfer_date VARCHAR(50),
      document_date VARCHAR(50),
      book_date VARCHAR(50),
      source_satker VARCHAR(255),
      total_amount DECIMAL(15, 2),
      bast_file LONGTEXT,
      bast_filename VARCHAR(255),
      notes TEXT,
      created_by INT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS transfer_masuk_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      transfer_id INT,
      item_name VARCHAR(255),
      quantity DECIMAL(15, 2),
      unit VARCHAR(50),
      unit_price DECIMAL(15, 2),
      total DECIMAL(15, 2)
    )`,
    `CREATE TABLE IF NOT EXISTS transfer_keluar (
      id INT AUTO_INCREMENT PRIMARY KEY,
      document_number VARCHAR(255),
      transfer_date VARCHAR(50),
      document_date VARCHAR(50),
      book_date VARCHAR(50),
      destination_satker VARCHAR(255),
      total_amount DECIMAL(15, 2),
      bast_file LONGTEXT,
      bast_filename VARCHAR(255),
      notes TEXT,
      created_by INT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS transfer_keluar_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      transfer_id INT,
      item_name VARCHAR(255),
      quantity DECIMAL(15, 2),
      unit VARCHAR(50),
      unit_price DECIMAL(15, 2),
      total DECIMAL(15, 2)
    )`
  ];

  // Helper function for adding columns if missing
  async function addColumnIfNotExists(table, column, type) {
    try {
      const [cols] = await pool.query(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [column]);
      if (cols.length === 0) {
        await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${type}`);
        console.log(`Added column ${column} to ${table}`);
      }
    } catch (err) {
      console.error(`Error checking/adding column ${column} in ${table}:`, err.message);
    }
  }

  try {
    for (const sql of tables) {
      await pool.query(sql);
    }

    // Auto-migration for existing databases
    await addColumnIfNotExists("requests", "document_date", "VARCHAR(50)");
    await addColumnIfNotExists("requests", "book_date", "VARCHAR(50)");
    await addColumnIfNotExists("purchases", "document_date", "VARCHAR(50)");
    await addColumnIfNotExists("purchases", "book_date", "VARCHAR(50)");
    await addColumnIfNotExists("transfer_masuk", "document_date", "VARCHAR(50)");
    await addColumnIfNotExists("transfer_masuk", "book_date", "VARCHAR(50)");
    await addColumnIfNotExists("transfer_keluar", "document_date", "VARCHAR(50)");
    await addColumnIfNotExists("transfer_keluar", "book_date", "VARCHAR(50)");
    await addColumnIfNotExists("users", "signature", "LONGTEXT");
    await addColumnIfNotExists("users", "bagian", "VARCHAR(255)");
    // Backfill bagian from work_unit for existing rows
    await pool.query(`UPDATE users SET bagian = work_unit WHERE (bagian IS NULL OR bagian = '') AND work_unit IS NOT NULL AND work_unit != ''`).catch(() => {});
    // ATK Requests: two-stage review columns
    await addColumnIfNotExists("atk_requests", "operator_id", "INT");
    await addColumnIfNotExists("atk_requests", "operator_notes", "TEXT");
    await addColumnIfNotExists("atk_requests", "operator_checked_at", "VARCHAR(50)");
    await addColumnIfNotExists("atk_requests", "estimated_ready_date", "VARCHAR(50)");
    await addColumnIfNotExists("atk_requests", "revision_notes", "TEXT");
    // Delivery (penyerahan) columns
    await addColumnIfNotExists("requests", "delivered_by", "INT");
    await addColumnIfNotExists("requests", "delivered_at", "VARCHAR(50)");

    // Backfill empty document_date and book_date from existing dates
    await pool.query(`UPDATE requests SET document_date = submission_date WHERE (document_date IS NULL OR document_date = '') AND submission_date IS NOT NULL`).catch(() => {});
    await pool.query(`UPDATE requests SET book_date = submission_date WHERE (book_date IS NULL OR book_date = '') AND submission_date IS NOT NULL`).catch(() => {});
    await pool.query(`UPDATE purchases SET document_date = purchase_date WHERE (document_date IS NULL OR document_date = '') AND purchase_date IS NOT NULL`).catch(() => {});
    await pool.query(`UPDATE purchases SET book_date = purchase_date WHERE (book_date IS NULL OR book_date = '') AND purchase_date IS NOT NULL`).catch(() => {});
    await pool.query(`UPDATE transfer_masuk SET document_date = transfer_date WHERE (document_date IS NULL OR document_date = '') AND transfer_date IS NOT NULL`).catch(() => {});
    await pool.query(`UPDATE transfer_masuk SET book_date = transfer_date WHERE (book_date IS NULL OR book_date = '') AND transfer_date IS NOT NULL`).catch(() => {});
    await pool.query(`UPDATE transfer_keluar SET document_date = transfer_date WHERE (document_date IS NULL OR document_date = '') AND transfer_date IS NOT NULL`).catch(() => {});
    await pool.query(`UPDATE transfer_keluar SET book_date = transfer_date WHERE (book_date IS NULL OR book_date = '') AND transfer_date IS NOT NULL`).catch(() => {});

    console.log("Database tables initialized successfully!");

    // Seed default users if table is empty
    const [rows] = await pool.query("SELECT COUNT(*) as count FROM users");
    if (rows[0].count === 0) {
      const defaultUsers = [
        { nip: "xxx.1",   username: "alfhonso",   name: "Alfhonso Triantoro",        password_hash: "admin123",    role: '["admin"]',    bagian: "Subbagian Umum" },
        { nip: "xxx.2",   username: "taufan",     name: "Muhammad Taufan",           password_hash: "kasubbag123", role: '["kasubbag"]', bagian: "Subbagian Umum" },
        { nip: "xxx.3",   username: "irvan",      name: "Muchamad Irvan",            password_hash: "operator123", role: '["operator"]', bagian: "Subbagian Umum" },
        { nip: "user001", username: "partomuan",  name: "Partomuan Hutapea",         password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Sosial" },
        { nip: "user002", username: "akmal",      name: "Akmal",                     password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Produksi" },
        { nip: "user003", username: "lukman",     name: "Lukman Hakim",              password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Distribusi" },
        { nip: "user004", username: "rahma",      name: "Mohamad Rahma Wahyudi",     password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Nerwilis" },
        { nip: "user005", username: "hendrik",    name: "Hendrik",                   password_hash: "user123",     role: '["user"]',     bagian: "Subbagian Umum" },
        { nip: "user006", username: "khuzaimah",  name: "Khuzaimah Putri",           password_hash: "user123",     role: '["user"]',     bagian: "Fungsi IPDS" },
        { nip: "user007", username: "azwir",      name: "Azwir",                     password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Sosial" },
        { nip: "user008", username: "ikah",       name: "Ikah Atikah",               password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Distribusi" },
        { nip: "user009", username: "idris",      name: "Mohamad Idris",             password_hash: "user123",     role: '["user"]',     bagian: "Fungsi IPDS" },
        { nip: "user010", username: "loria",      name: "Loria Sara Paais",          password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Nerwilis" },
        { nip: "user011", username: "citra",      name: "Citra Baskoro",             password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Produksi" },
        { nip: "user012", username: "rizki",      name: "Rizki Hadiman",             password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Sosial" },
        { nip: "user013", username: "marwan",     name: "Marwan Wahyudin",           password_hash: "user123",     role: '["user"]',     bagian: "Fungsi IPDS" },
        { nip: "user014", username: "devi",       name: "Devi Yanti",                password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Nerwilis" },
        { nip: "user015", username: "fauzan",     name: "Fauzan Jodie Aldrian",      password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Produksi" },
        { nip: "user016", username: "triutami",   name: "Tri Utami",                 password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Distribusi" },
        { nip: "user017", username: "rafii",      name: "Muhammad Rafii Al Muflih",  password_hash: "user123",     role: '["user"]',     bagian: "Fungsi Sosial" },
      ];

      for (const u of defaultUsers) {
        await pool.query(
          "INSERT INTO users (nip, username, name, password_hash, role, bagian) VALUES (?, ?, ?, ?, ?, ?)",
          [u.nip, u.username, u.name, u.password_hash, u.role, u.bagian]
        );
      }
      console.log(`Seeded ${defaultUsers.length} default users.`);
    }

    // --- ROLE MIGRATION: Migrate old roles to new roles ---
    // pegawai         → user
    // verifikator     → operator
    // penanggungjawab → kasubbag
    const [existingUsers] = await pool.query("SELECT id, role FROM users");
    for (const u of existingUsers) {
      let roleArr = u.role;
      try {
        if (typeof roleArr === 'string') roleArr = JSON.parse(roleArr);
      } catch(e) {
        roleArr = [roleArr];
      }
      if (!Array.isArray(roleArr)) roleArr = [roleArr];

      const oldRoles = ['pegawai', 'verifikator', 'penanggungjawab'];
      const hasOldRole = roleArr.some(r => oldRoles.includes(r));
      if (!hasOldRole) continue; // already migrated, skip

      const newRoles = roleArr.map(r => {
        if (r === 'pegawai') return 'user';
        if (r === 'verifikator') return 'operator';
        if (r === 'penanggungjawab') return 'kasubbag';
        return r; // keep 'admin' and 'operator' as-is
      });
      // Deduplicate in case user had both 'operator' and 'verifikator'
      const deduped = [...new Set(newRoles)];
      await pool.query("UPDATE users SET role = ? WHERE id = ?", [JSON.stringify(deduped), u.id]);
      console.log(`Migrated roles for user id=${u.id}: ${JSON.stringify(roleArr)} → ${JSON.stringify(deduped)}`);
    }
    console.log("Role migration check complete.");

    // --- STATUS MIGRATION: alur berakhir di 'approved', status 'diserahkan' dihapus ---
    await pool.query(`UPDATE requests SET status = 'approved' WHERE status = 'diserahkan'`);
    console.log("Migrated 'diserahkan' requests to 'approved'.");

  } catch (error) {
    console.error("Database initialization error:", error);
  }
}

// Test connection and initialize — retry sampai MySQL siap
async function connectWithRetry(maxRetries = 15, delayMs = 3000) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const conn = await pool.getConnection();
      console.log("Connected to MySQL database!");
      conn.release();
      await initializeDatabase();
      return;
    } catch (err) {
      console.error(`Database connection attempt ${attempt}/${maxRetries} failed:`, err.message);
      if (attempt < maxRetries) {
        console.log(`Retrying in ${delayMs / 1000}s...`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
      } else {
        console.error("Could not connect to database after all retries. Exiting.");
        process.exit(1);
      }
    }
  }
}

connectWithRetry();

// --- AUTH ROUTE ---
app.post(["/api/login", "/login"], async (req, res) => {
  const { username, password } = req.body;
  try {
    const [users] = await pool.query("SELECT * FROM users WHERE username = ? OR nip = ?", [username, username]);
    if (users.length === 0) return res.status(401).json({ error: "Username tidak ditemukan" });

    const user = users[0];
    
    // Check password. If password_hash is NULL (like in our initial seed), allow fallback password 'admin123'
    let isValid = false;
    if (!user.password_hash) {
       // if no password in db yet, let's accept "admin123" for safety fallback
       if (password === 'admin123') isValid = true;
    } else if (password === user.password_hash) {
       // we are doing simple string match for this migration phase 
       isValid = true;
    }

    // TODO: In the future, we will use bcrypt here:
    // await bcrypt.compare(password, user.password_hash);

    if (!isValid) return res.status(401).json({ error: "Username atau password salah." });

    // Parse role safely
    let role = user.role;
    try {
      if (typeof role === 'string') role = JSON.parse(role);
    } catch(e) {
      role = [role]; // fallback to array
    }

    const authUser = {
      id: user.id,
      nip: user.nip,
      username: String(user.username || user.nip),
      name: user.name,
      role: role,
      bagian: user.bagian,
      created_at: user.created_at,
    };

    // Terbitkan token JWT — dipakai client untuk semua request berikutnya
    const token = signToken(user, role);

    res.json({ user: authUser, token });
  } catch (error) {
    console.error("Login Error:", error);
    res.status(500).json({ error: "Server error" });
  }
});

// --- CHANGE PASSWORD ROUTE (wajib token, user diambil dari token) ---
app.post(["/api/auth/change-password", "/auth/change-password"], requireAuth, async (req, res) => {
  // Identitas diambil dari token — tidak bisa mengubah password orang lain
  const userId = req.user.id;
  const { oldPassword, newPassword } = req.body;
  try {
    const [users] = await pool.query("SELECT * FROM users WHERE id = ?", [userId]);
    if (users.length === 0) return res.status(404).json({ error: "User tidak ditemukan" });

    const user = users[0];
    
    // Check old password
    let isValid = false;
    if (!user.password_hash) {
      if (oldPassword === 'admin123') isValid = true;
    } else if (oldPassword === user.password_hash) {
      isValid = true;
    }

    if (!isValid) return res.status(401).json({ error: "Password lama salah" });

    // Update password
    await pool.query("UPDATE users SET password_hash = ? WHERE id = ?", [newPassword, userId]);
    
    res.json({ success: true, message: "Password berhasil diubah" });
  } catch (error) {
    console.error("Change Password Error:", error);
    res.status(500).json({ error: "Server error" });
  }
});


// --- ENDPOINT PUBLIK (tanpa login) ---
// Dipakai halaman verifikasi QR code (/verify/request/:id dan /verify/stock-card/:id).
// Hanya mengembalikan data yang perlu ditampilkan — kolom sensitif (password_hash,
// signature, dll.) tidak diikutsertakan.

// Verifikasi dokumen permintaan ATK
app.get(["/api/public/verify/request/:id", "/public/verify/request/:id"], async (req, res) => {
  try {
    const id = req.params.id;
    if (!/^\d+$/.test(id)) return res.status(400).json({ error: "ID tidak valid" });

    const [[request]] = await pool.query(
      `SELECT id, document_number, requester_id, items, status,
              submission_date, document_date, book_date,
              submission_location, fungsi_bagian,
              requester_notes, verifier_id, verification_date, verification_notes,
              supervisor_id, approval_date, approval_notes,
              rejection_reason, delivered_by, delivered_at, created_at
       FROM requests WHERE id = ?`,
      [id]
    );
    if (!request) return res.status(404).json({ error: "Dokumen tidak ditemukan" });

    // Parse items JSON
    if (request.items && typeof request.items === "string") {
      try { request.items = JSON.parse(request.items); } catch {}
    }

    // Data user yang dibutuhkan halaman verifikasi (nama + nip saja, tanpa password/signature)
    const [users] = await pool.query(
      "SELECT id, nip, name, bagian FROM users"
    );

    // Settings organisasi
    const [[settings]] = await pool.query("SELECT * FROM settings WHERE id = 1");

    res.json({ request, users: users || [], settings: settings || null });
  } catch (err) {
    console.error("Public verify request error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Verifikasi kartu kendali stok (FIFO)
app.get(["/api/public/verify/stock-card/:itemId", "/public/verify/stock-card/:itemId"], async (req, res) => {
  try {
    const itemId = req.params.itemId;
    if (!/^\d+$/.test(itemId)) return res.status(400).json({ error: "ID tidak valid" });

    const [[item]] = await pool.query(
      "SELECT id, item_code, name, unit FROM atk_items WHERE id = ?",
      [itemId]
    );
    if (!item) return res.status(404).json({ error: "Barang tidak ditemukan" });

    const [[settings]] = await pool.query("SELECT * FROM settings WHERE id = 1");

    const [initial_balances] = await pool.query("SELECT * FROM initial_balances");
    const [purchases] = await pool.query(
      "SELECT id, document_number, purchase_date, document_date, book_date FROM purchases"
    );
    const [purchase_items] = await pool.query("SELECT * FROM purchase_items");
    const [atk_requests] = await pool.query(
      "SELECT id, document_number, requester_id, status, created_at FROM atk_requests WHERE status = 'approved'"
    );
    const [atk_request_items] = await pool.query("SELECT * FROM atk_request_items");
    const [requests] = await pool.query(
      `SELECT id, document_number, requester_id, items, status,
              submission_date, document_date, book_date, fungsi_bagian, created_at
       FROM requests WHERE status IN ('approved', 'diserahkan')`
    );
    const [transfer_masuk] = await pool.query(
      "SELECT id, document_number, transfer_date, document_date, book_date, source_satker FROM transfer_masuk"
    );
    const [transfer_masuk_items] = await pool.query("SELECT * FROM transfer_masuk_items");
    const [transfer_keluar] = await pool.query(
      "SELECT id, document_number, transfer_date, document_date, book_date, destination_satker FROM transfer_keluar"
    );
    const [transfer_keluar_items] = await pool.query("SELECT * FROM transfer_keluar_items");
    const [users] = await pool.query("SELECT id, name, bagian FROM users");

    // Parse items JSON untuk requests
    requests.forEach(r => {
      if (r.items && typeof r.items === "string") {
        try { r.items = JSON.parse(r.items); } catch {}
      }
    });

    res.json({
      item,
      settings: settings || null,
      initial_balances,
      purchases,
      purchase_items,
      atk_requests,
      atk_request_items,
      requests,
      transfer_masuk,
      transfer_masuk_items,
      transfer_keluar,
      transfer_keluar_items,
      users,
    });
  } catch (err) {
    console.error("Public verify stock-card error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// --- BACKUP DATABASE (admin only) ---
app.get(["/api/admin/backup-db", "/admin/backup-db"], requireAuth, async (req, res) => {
  let role = req.user.role;
  if (!Array.isArray(role)) {
    try { role = JSON.parse(role); } catch { role = [role]; }
  }
  if (!role.includes("admin")) {
    return res.status(403).json({ error: "Akses ditolak. Hanya admin yang dapat melakukan backup." });
  }

  try {
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
    const filename  = `backup_si-ismed_${timestamp}.sql`;

    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    const dbName = process.env.DB_NAME || "";
    let dump = `-- SI-ISMED Database Backup\n-- Generated: ${new Date().toISOString()}\n-- Database: ${dbName}\n\nSET FOREIGN_KEY_CHECKS=0;\n\n`;

    // Ambil semua tabel
    const [tables] = await pool.query("SHOW TABLES");
    const tableKey = Object.keys(tables[0])[0]; // "Tables_in_<dbname>"

    for (const row of tables) {
      const tableName = row[tableKey];

      // DDL: CREATE TABLE
      const [[createRow]] = await pool.query(`SHOW CREATE TABLE \`${tableName}\``);
      const createSQL = createRow["Create Table"];
      dump += `-- Table: ${tableName}\nDROP TABLE IF EXISTS \`${tableName}\`;\n${createSQL};\n\n`;

      // Data: INSERT rows
      const [rows] = await pool.query(`SELECT * FROM \`${tableName}\``);
      if (rows.length > 0) {
        const cols = Object.keys(rows[0]).map(c => `\`${c}\``).join(", ");
        const values = rows.map(r =>
          "(" + Object.values(r).map(v => {
            if (v === null || v === undefined) return "NULL";
            if (typeof v === "number") return v;
            if (v instanceof Date) return `'${v.toISOString().slice(0, 19).replace("T", " ")}'`;
            return `'${String(v).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "\\n").replace(/\r/g, "\\r")}'`;
          }).join(", ") + ")"
        ).join(",\n");
        dump += `INSERT INTO \`${tableName}\` (${cols}) VALUES\n${values};\n\n`;
      }
    }

    dump += `SET FOREIGN_KEY_CHECKS=1;\n`;

    res.send(dump);
  } catch (err) {
    console.error("Backup error:", err);
    if (!res.headersSent) {
      res.status(500).json({ error: "Gagal backup: " + err.message });
    }
  }
});

// --- GENERIC CRUD ROUTES (wajib login) ---
app.use(requireAuth);

// GET All
app.get(["/api/:table", "/:table"], async (req, res) => {
  try {
    const table = req.params.table;
    if (!table.match(/^[a-zA-Z0-9_-]+$/)) return res.status(400).json({error: "Invalid table name"});
    
    const [rows] = await pool.query(`SELECT * FROM \`${table}\` ORDER BY id DESC`);
    
    // parse JSON fields
    rows.forEach(r => {
      if (r.items && typeof r.items === 'string' && r.items.startsWith('[')) {
        try { r.items = JSON.parse(r.items); } catch(e){}
      }
      if (r.role && typeof r.role === 'string' && r.role.startsWith('[')) {
        try { r.role = JSON.parse(r.role); } catch(e){}
      }
    });

    res.json(rows);
  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') return res.json([]);
    res.status(500).json({ error: error.message });
  }
});

// GET One
app.get(["/api/:table/:id", "/:table/:id"], async (req, res) => {
  try {
    const table = req.params.table;
    if (!table.match(/^[a-zA-Z0-9_-]+$/)) return res.status(400).json({error: "Invalid table name"});

    const [rows] = await pool.query(`SELECT * FROM \`${table}\` WHERE id = ?`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Not found" });
    
    let row = rows[0];
    if (row.items && typeof row.items === 'string' && row.items.startsWith('[')) {
        try { row.items = JSON.parse(row.items); } catch(e){}
    }
    res.json(row);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST Bulk (Create Multiple)
app.post(["/api/:table/bulk", "/:table/bulk"], async (req, res) => {
  try {
    const table = req.params.table;
    if (!table.match(/^[a-zA-Z0-9_-]+$/)) return res.status(400).json({error: "Invalid table name"});

    const items = req.body;
    if (!Array.isArray(items)) return res.status(400).json({error: "Data must be an array"});

    if (items.length === 0) return res.json({success: true, count: 0});

    // Handle JSON stringify for each item
    const processedItems = items.map(item => {
      const data = { ...item };
      delete data.id;
      if (data.items && typeof data.items !== 'string') data.items = JSON.stringify(data.items);
      if (data.role && typeof data.role !== 'string') data.role = JSON.stringify(data.role);
      
      // Convert ISO dates to MySQL format
      for (const key in data) {
         if (typeof data[key] === 'string' && data[key].match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)) {
           data[key] = data[key].slice(0, 19).replace('T', ' ');
         }
      }
      return data;
    });

    const keys = Object.keys(processedItems[0]);
    const values = processedItems.map(item => keys.map(key => item[key]));

    const [result] = await pool.query(
      `INSERT INTO \`${table}\` (\`${keys.join('`,`')}\`) VALUES ?`,
      [values]
    );

    res.status(201).json({ success: true, count: result.affectedRows });
  } catch (error) {
    console.error(`POST Bulk /api/${req.params.table} Error:`, error);
    res.status(500).json({ error: error.message });
  }
});

// POST (Create)
app.post(["/api/:table", "/:table"], async (req, res) => {
  try {
    const table = req.params.table;
    if (!table.match(/^[a-zA-Z0-9_-]+$/)) return res.status(400).json({error: "Invalid table name"});

    const data = { ...req.body };
    delete data.id; // ensure we dont force insert an ID if it's auto increment
    
    // Handle JSON stringify for specific fields like items or role
    if (data.items && typeof data.items !== 'string') data.items = JSON.stringify(data.items);
    if (data.role && typeof data.role !== 'string') data.role = JSON.stringify(data.role);

    // Convert ISO dates to MySQL format
    for (const key in data) {
      if (typeof data[key] === 'string' && data[key].match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)) {
        data[key] = data[key].slice(0, 19).replace('T', ' ');
      }
    }

    // Filter out undefined keys
    const filteredData = Object.fromEntries(Object.entries(data).filter(([_, v]) => v !== undefined));

    const [result] = await pool.query(`INSERT INTO \`${table}\` SET ?`, filteredData);
    res.status(201).json({ id: result.insertId, ...data });
  } catch (error) {
    console.error(`POST /api/${req.params.table} Error:`, error);
    res.status(500).json({ error: error.message });
  }
});

// PUT (Update)
app.put(["/api/:table/:id", "/:table/:id"], async (req, res) => {
  try {
    const table = req.params.table;
    if (!table.match(/^[a-zA-Z0-9_]+$/)) return res.status(400).json({error: "Invalid table name"});

    const data = { ...req.body };
    delete data.id; // Never update the ID

    if (data.items && typeof data.items !== 'string') data.items = JSON.stringify(data.items);
    if (data.role && typeof data.role !== 'string') data.role = JSON.stringify(data.role);

    // Convert ISO dates to MySQL format
    for (const key in data) {
      if (typeof data[key] === 'string' && data[key].match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)) {
        data[key] = data[key].slice(0, 19).replace('T', ' ');
      }
    }

    const filteredData = Object.fromEntries(Object.entries(data).filter(([_, v]) => v !== undefined));

    await pool.query(`UPDATE \`${table}\` SET ? WHERE id = ?`, [filteredData, req.params.id]);
    res.json({ id: parseInt(req.params.id), ...req.body });
  } catch (error) {
    console.error(`PUT /api/${req.params.table} Error:`, error);
    res.status(500).json({ error: error.message });
  }
});

// DELETE
app.delete(["/api/:table/:id", "/:table/:id"], async (req, res) => {
  try {
    const table = req.params.table;
    if (!table.match(/^[a-zA-Z0-9_]+$/)) return res.status(400).json({error: "Invalid table name"});

    await pool.query(`DELETE FROM \`${table}\` WHERE id = ?`, [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
