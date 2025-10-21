const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

// Initialize SQLite Database
const db = new sqlite3.Database('./cad_database.db', (err) => {
    if (err) {
        console.error('Error opening database:', err.message);
    } else {
        console.log('Connected to the CAD database.');
        initializeDatabase();
    }
});

// Create tables
function initializeDatabase() {
    db.run(`CREATE TABLE IF NOT EXISTS civilians (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        game_nick TEXT UNIQUE NOT NULL,
        first_name TEXT,
        last_name TEXT,
        date_of_birth TEXT,
        gender TEXT,
        address TEXT,
        phone_number TEXT,
        license_status TEXT DEFAULT 'Valid',
        notes TEXT,
        is_bolo INTEGER DEFAULT 0,
        bolo_reason TEXT,
        warning_flags TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`, (err) => {
        if (!err) {
            // Add missing columns to existing tables (migration)
            db.run(`ALTER TABLE civilians ADD COLUMN is_bolo INTEGER DEFAULT 0`, () => {});
            db.run(`ALTER TABLE civilians ADD COLUMN bolo_reason TEXT`, () => {});
            db.run(`ALTER TABLE civilians ADD COLUMN warning_flags TEXT`, () => {});
        }
    });

    db.run(`CREATE TABLE IF NOT EXISTS criminal_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        civilian_id INTEGER NOT NULL,
        record_number TEXT UNIQUE NOT NULL,
        incident_date TEXT NOT NULL,
        incident_time TEXT,
        location TEXT,
        arresting_officer TEXT,
        department TEXT,
        charges TEXT NOT NULL,
        narrative TEXT,
        status TEXT DEFAULT 'Active',
        flags TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (civilian_id) REFERENCES civilians(id) ON DELETE CASCADE
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS vehicles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        civilian_id INTEGER,
        plate TEXT UNIQUE NOT NULL,
        model TEXT NOT NULL,
        color TEXT,
        registration_status TEXT DEFAULT 'Valid',
        insurance_status TEXT DEFAULT 'Valid',
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (civilian_id) REFERENCES civilians(id) ON DELETE SET NULL
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS citations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        civilian_id INTEGER NOT NULL,
        citation_number TEXT UNIQUE NOT NULL,
        citation_date TEXT NOT NULL,
        citation_time TEXT,
        location TEXT,
        issuing_officer TEXT,
        department TEXT,
        violation TEXT NOT NULL,
        fine_amount REAL,
        notes TEXT,
        status TEXT DEFAULT 'Unpaid',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (civilian_id) REFERENCES civilians(id) ON DELETE CASCADE
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS bolos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        civilian_id INTEGER NOT NULL,
        bolo_number TEXT UNIQUE NOT NULL,
        reason TEXT NOT NULL,
        description TEXT,
        last_known_location TEXT,
        issuing_officer TEXT,
        department TEXT,
        priority TEXT DEFAULT 'Medium',
        status TEXT DEFAULT 'Active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (civilian_id) REFERENCES civilians(id) ON DELETE CASCADE
    )`);

    console.log('Database tables initialized.');
}

// ==================== CIVILIAN ROUTES ====================

// Get all civilians
app.get('/api/civilians', (req, res) => {
    const search = req.query.search || '';
    const query = `SELECT * FROM civilians WHERE game_nick LIKE ? OR first_name LIKE ? OR last_name LIKE ? ORDER BY game_nick`;
    
    db.all(query, [`%${search}%`, `%${search}%`, `%${search}%`], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            res.json(rows);
        }
    });
});

// Get civilian by ID
app.get('/api/civilians/:id', (req, res) => {
    db.get('SELECT * FROM civilians WHERE id = ?', [req.params.id], (err, row) => {
        if (err) {
            res.status(500).json({ error: err.message });
        } else if (!row) {
            res.status(404).json({ error: 'Civilian not found' });
        } else {
            res.json(row);
        }
    });
});

// Search civilian by game nick
app.get('/api/civilians/search/:gameNick', (req, res) => {
    db.get('SELECT * FROM civilians WHERE game_nick = ?', [req.params.gameNick], (err, row) => {
        if (err) {
            res.status(500).json({ error: err.message });
        } else if (!row) {
            res.status(404).json({ error: 'Civilian not found' });
        } else {
            res.json(row);
        }
    });
});

// Add new civilian
app.post('/api/civilians', (req, res) => {
    const { game_nick, first_name, last_name, date_of_birth, gender, address, phone_number, license_status, notes, is_bolo, bolo_reason, warning_flags } = req.body;
    
    if (!game_nick) {
        return res.status(400).json({ error: 'Game nick is required' });
    }

    const query = `INSERT INTO civilians (game_nick, first_name, last_name, date_of_birth, gender, address, phone_number, license_status, notes, is_bolo, bolo_reason, warning_flags) 
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    
    db.run(query, [game_nick, first_name, last_name, date_of_birth, gender, address, phone_number, license_status, notes, is_bolo || 0, bolo_reason, warning_flags], function(err) {
        if (err) {
            if (err.message.includes('UNIQUE constraint failed')) {
                res.status(400).json({ error: 'Game nick already exists' });
            } else {
                res.status(500).json({ error: err.message });
            }
        } else {
            res.json({ id: this.lastID, message: 'Civilian added successfully' });
        }
    });
});

// Update civilian
app.put('/api/civilians/:id', (req, res) => {
    const { game_nick, first_name, last_name, date_of_birth, gender, address, phone_number, license_status, notes, is_bolo, bolo_reason, warning_flags } = req.body;
    
    const query = `UPDATE civilians SET game_nick = ?, first_name = ?, last_name = ?, date_of_birth = ?, 
                   gender = ?, address = ?, phone_number = ?, license_status = ?, notes = ?, 
                   is_bolo = ?, bolo_reason = ?, warning_flags = ?,
                   updated_at = CURRENT_TIMESTAMP WHERE id = ?`;
    
    db.run(query, [game_nick, first_name, last_name, date_of_birth, gender, address, phone_number, license_status, notes, is_bolo || 0, bolo_reason, warning_flags, req.params.id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else if (this.changes === 0) {
            res.status(404).json({ error: 'Civilian not found' });
        } else {
            res.json({ message: 'Civilian updated successfully' });
        }
    });
});

// Delete civilian
app.delete('/api/civilians/:id', (req, res) => {
    db.run('DELETE FROM civilians WHERE id = ?', [req.params.id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else if (this.changes === 0) {
            res.status(404).json({ error: 'Civilian not found' });
        } else {
            res.json({ message: 'Civilian deleted successfully' });
        }
    });
});

// ==================== CRIMINAL RECORDS ROUTES ====================

// Get all criminal records for a civilian
app.get('/api/civilians/:id/records', (req, res) => {
    db.all('SELECT * FROM criminal_records WHERE civilian_id = ? ORDER BY incident_date DESC', [req.params.id], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            res.json(rows);
        }
    });
});

// Get all criminal records (with civilian info)
app.get('/api/records', (req, res) => {
    const query = `SELECT cr.*, c.game_nick, c.first_name, c.last_name 
                   FROM criminal_records cr 
                   JOIN civilians c ON cr.civilian_id = c.id 
                   ORDER BY cr.incident_date DESC`;
    
    db.all(query, [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            res.json(rows);
        }
    });
});

// Get single criminal record
app.get('/api/records/:id', (req, res) => {
    const query = `SELECT cr.*, c.game_nick, c.first_name, c.last_name 
                   FROM criminal_records cr 
                   JOIN civilians c ON cr.civilian_id = c.id 
                   WHERE cr.id = ?`;
    
    db.get(query, [req.params.id], (err, row) => {
        if (err) {
            res.status(500).json({ error: err.message });
        } else if (!row) {
            res.status(404).json({ error: 'Record not found' });
        } else {
            res.json(row);
        }
    });
});

// Add new criminal record
app.post('/api/records', (req, res) => {
    const { civilian_id, incident_date, incident_time, location, arresting_officer, department, charges, narrative, status, flags } = req.body;
    
    if (!civilian_id || !incident_date || !charges) {
        return res.status(400).json({ error: 'Civilian ID, incident date, and charges are required' });
    }

    // Generate record number
    const recordNumber = `REC-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const query = `INSERT INTO criminal_records (civilian_id, record_number, incident_date, incident_time, location, 
                   arresting_officer, department, charges, narrative, status, flags) 
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    
    db.run(query, [civilian_id, recordNumber, incident_date, incident_time, location, arresting_officer, department, charges, narrative, status, flags], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            res.json({ id: this.lastID, record_number: recordNumber, message: 'Criminal record added successfully' });
        }
    });
});

// Update criminal record
app.put('/api/records/:id', (req, res) => {
    const { incident_date, incident_time, location, arresting_officer, department, charges, narrative, status, flags } = req.body;
    
    const query = `UPDATE criminal_records SET incident_date = ?, incident_time = ?, location = ?, 
                   arresting_officer = ?, department = ?, charges = ?, narrative = ?, status = ?, flags = ?, 
                   updated_at = CURRENT_TIMESTAMP WHERE id = ?`;
    
    db.run(query, [incident_date, incident_time, location, arresting_officer, department, charges, narrative, status, flags, req.params.id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else if (this.changes === 0) {
            res.status(404).json({ error: 'Record not found' });
        } else {
            res.json({ message: 'Criminal record updated successfully' });
        }
    });
});

// Delete criminal record
app.delete('/api/records/:id', (req, res) => {
    db.run('DELETE FROM criminal_records WHERE id = ?', [req.params.id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else if (this.changes === 0) {
            res.status(404).json({ error: 'Record not found' });
        } else {
            res.json({ message: 'Criminal record deleted successfully' });
        }
    });
});

// ==================== VEHICLE ROUTES ====================

// Get all vehicles
app.get('/api/vehicles', (req, res) => {
    const query = `SELECT v.*, c.game_nick, c.first_name, c.last_name 
                   FROM vehicles v 
                   LEFT JOIN civilians c ON v.civilian_id = c.id 
                   ORDER BY v.plate`;
    
    db.all(query, [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            res.json(rows);
        }
    });
});

// Add new vehicle
app.post('/api/vehicles', (req, res) => {
    const { civilian_id, plate, model, color, registration_status, insurance_status, notes } = req.body;
    
    if (!plate || !model) {
        return res.status(400).json({ error: 'Plate and model are required' });
    }

    const query = `INSERT INTO vehicles (civilian_id, plate, model, color, registration_status, insurance_status, notes) 
                   VALUES (?, ?, ?, ?, ?, ?, ?)`;
    
    db.run(query, [civilian_id, plate, model, color, registration_status, insurance_status, notes], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            res.json({ id: this.lastID, message: 'Vehicle added successfully' });
        }
    });
});

// ==================== CITATIONS ROUTES ====================

// Get all citations
app.get('/api/citations', (req, res) => {
    const query = `SELECT ct.*, c.game_nick, c.first_name, c.last_name 
                   FROM citations ct 
                   JOIN civilians c ON ct.civilian_id = c.id 
                   ORDER BY ct.citation_date DESC`;
    
    db.all(query, [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            res.json(rows);
        }
    });
});

// Get citations for a civilian
app.get('/api/civilians/:id/citations', (req, res) => {
    db.all('SELECT * FROM citations WHERE civilian_id = ? ORDER BY citation_date DESC', [req.params.id], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            res.json(rows);
        }
    });
});

// Add new citation
app.post('/api/citations', (req, res) => {
    const { civilian_id, citation_date, citation_time, location, issuing_officer, department, violation, fine_amount, notes, status } = req.body;
    
    if (!civilian_id || !citation_date || !violation) {
        return res.status(400).json({ error: 'Civilian ID, citation date, and violation are required' });
    }

    const citationNumber = `CIT-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const query = `INSERT INTO citations (civilian_id, citation_number, citation_date, citation_time, location, 
                   issuing_officer, department, violation, fine_amount, notes, status) 
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    
    db.run(query, [civilian_id, citationNumber, citation_date, citation_time, location, issuing_officer, department, violation, fine_amount, notes, status], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            res.json({ id: this.lastID, citation_number: citationNumber, message: 'Citation added successfully' });
        }
    });
});

// Update citation
app.put('/api/citations/:id', (req, res) => {
    const { citation_date, citation_time, location, issuing_officer, department, violation, fine_amount, notes, status } = req.body;
    
    const query = `UPDATE citations SET citation_date = ?, citation_time = ?, location = ?, 
                   issuing_officer = ?, department = ?, violation = ?, fine_amount = ?, notes = ?, status = ?, 
                   updated_at = CURRENT_TIMESTAMP WHERE id = ?`;
    
    db.run(query, [citation_date, citation_time, location, issuing_officer, department, violation, fine_amount, notes, status, req.params.id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else if (this.changes === 0) {
            res.status(404).json({ error: 'Citation not found' });
        } else {
            res.json({ message: 'Citation updated successfully' });
        }
    });
});

// Delete citation
app.delete('/api/citations/:id', (req, res) => {
    db.run('DELETE FROM citations WHERE id = ?', [req.params.id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else if (this.changes === 0) {
            res.status(404).json({ error: 'Citation not found' });
        } else {
            res.json({ message: 'Citation deleted successfully' });
        }
    });
});

// ==================== BOLO ROUTES ====================

// Get all BOLOs
app.get('/api/bolos', (req, res) => {
    const query = `SELECT b.*, c.game_nick, c.first_name, c.last_name 
                   FROM bolos b 
                   JOIN civilians c ON b.civilian_id = c.id 
                   WHERE b.status = 'Active'
                   ORDER BY b.priority DESC, b.created_at DESC`;
    
    db.all(query, [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            res.json(rows);
        }
    });
});

// Get BOLOs for a civilian
app.get('/api/civilians/:id/bolos', (req, res) => {
    db.all('SELECT * FROM bolos WHERE civilian_id = ? ORDER BY created_at DESC', [req.params.id], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            res.json(rows);
        }
    });
});

// Add new BOLO
app.post('/api/bolos', (req, res) => {
    const { civilian_id, reason, description, last_known_location, issuing_officer, department, priority, status } = req.body;
    
    if (!civilian_id || !reason) {
        return res.status(400).json({ error: 'Civilian ID and reason are required' });
    }

    const boloNumber = `BOLO-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const query = `INSERT INTO bolos (civilian_id, bolo_number, reason, description, last_known_location, 
                   issuing_officer, department, priority, status) 
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    
    db.run(query, [civilian_id, boloNumber, reason, description, last_known_location, issuing_officer, department, priority, status], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else {
            // Update civilian BOLO status
            db.run('UPDATE civilians SET is_bolo = 1, bolo_reason = ? WHERE id = ?', [reason, civilian_id]);
            res.json({ id: this.lastID, bolo_number: boloNumber, message: 'BOLO added successfully' });
        }
    });
});

// Update BOLO
app.put('/api/bolos/:id', (req, res) => {
    const { reason, description, last_known_location, issuing_officer, department, priority, status } = req.body;
    
    const query = `UPDATE bolos SET reason = ?, description = ?, last_known_location = ?, 
                   issuing_officer = ?, department = ?, priority = ?, status = ?, 
                   updated_at = CURRENT_TIMESTAMP WHERE id = ?`;
    
    db.run(query, [reason, description, last_known_location, issuing_officer, department, priority, status, req.params.id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else if (this.changes === 0) {
            res.status(404).json({ error: 'BOLO not found' });
        } else {
            res.json({ message: 'BOLO updated successfully' });
        }
    });
});

// Delete BOLO
app.delete('/api/bolos/:id', (req, res) => {
    db.run('DELETE FROM bolos WHERE id = ?', [req.params.id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
        } else if (this.changes === 0) {
            res.status(404).json({ error: 'BOLO not found' });
        } else {
            res.json({ message: 'BOLO deleted successfully' });
        }
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`Sonoran CAD Replica server running on http://localhost:${PORT}`);
});

// Graceful shutdown
process.on('SIGINT', () => {
    db.close((err) => {
        if (err) {
            console.error(err.message);
        }
        console.log('Database connection closed.');
        process.exit(0);
    });
});
