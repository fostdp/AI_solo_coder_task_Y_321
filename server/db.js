const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'data', 'steelyard.db');
let db = null;

async function initDatabase() {
    const SQL = await initSqlJs();
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(DB_PATH)) {
        const buffer = fs.readFileSync(DB_PATH);
        db = new SQL.Database(buffer);
    } else {
        db = new SQL.Database();
    }

    db.run(`
        CREATE TABLE IF NOT EXISTS scales (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL DEFAULT '默认杆秤',
            beam_length REAL NOT NULL DEFAULT 100,
            fulcrum_position REAL NOT NULL DEFAULT 20,
            counterweight_weight REAL NOT NULL DEFAULT 0.5,
            max_capacity REAL NOT NULL DEFAULT 5,
            beam_mass REAL NOT NULL DEFAULT 0.3,
            created_at TEXT DEFAULT (datetime('now','localtime'))
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scale_id INTEGER,
            item_weight REAL NOT NULL,
            counterweight_position REAL NOT NULL,
            measured_weight REAL NOT NULL,
            accuracy REAL NOT NULL,
            sensitivity REAL NOT NULL,
            beam_angle REAL NOT NULL DEFAULT 0,
            is_balanced INTEGER NOT NULL DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now','localtime')),
            FOREIGN KEY (scale_id) REFERENCES scales(id)
        )
    `);

    try { db.run('ALTER TABLE scales ADD COLUMN graduation_count INTEGER DEFAULT 10') } catch(e) {}
    try { db.run('ALTER TABLE scales ADD COLUMN beam_elasticity REAL DEFAULT 10000') } catch(e) {}

    try { db.run('ALTER TABLE snapshots ADD COLUMN parallax_error REAL DEFAULT 0') } catch(e) {}
    try { db.run('ALTER TABLE snapshots ADD COLUMN deflection_error REAL DEFAULT 0') } catch(e) {}
    try { db.run('ALTER TABLE snapshots ADD COLUMN abs_error REAL DEFAULT 0') } catch(e) {}
    try { db.run('ALTER TABLE snapshots ADD COLUMN scale_spacing REAL DEFAULT 0') } catch(e) {}
    try { db.run('ALTER TABLE snapshots ADD COLUMN net_torque REAL DEFAULT 0') } catch(e) {}

    db.run(`
        CREATE TABLE IF NOT EXISTS error_curves (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scale_id INTEGER,
            name TEXT NOT NULL DEFAULT '误差曲线',
            curve_data TEXT NOT NULL,
            max_error REAL NOT NULL DEFAULT 0,
            avg_error REAL NOT NULL DEFAULT 0,
            nonlinearity REAL NOT NULL DEFAULT 0,
            full_scale_error REAL NOT NULL DEFAULT 0,
            scale_spacing REAL NOT NULL DEFAULT 0,
            graduation_count INTEGER NOT NULL DEFAULT 0,
            beam_elasticity REAL NOT NULL DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now','localtime')),
            FOREIGN KEY (scale_id) REFERENCES scales(id)
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS graduation_specs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scale_id INTEGER,
            graduation_count INTEGER NOT NULL DEFAULT 0,
            scale_spacing REAL NOT NULL DEFAULT 0,
            division_value REAL NOT NULL DEFAULT 0,
            min_readable REAL NOT NULL DEFAULT 0,
            max_capacity REAL NOT NULL DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now','localtime')),
            FOREIGN KEY (scale_id) REFERENCES scales(id)
        )
    `);

    const row = db.exec("SELECT COUNT(*) as cnt FROM scales");
    if (row[0].values[0][0] === 0) {
        db.run(`INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES ('标准杆秤', 100, 20, 0.5, 5, 0.3, 10, 10000)`);
        db.run(`INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES ('大秤', 150, 30, 1.0, 15, 0.6, 15, 8000)`);
        db.run(`INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES ('精密小秤', 80, 15, 0.25, 2, 0.15, 20, 12000)`);
        db.run(`INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES ('战国铜衡', 60, 30, 0.1, 1, 0.08, 8, 15000)`);
        db.run(`INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES ('汉代铁权', 120, 25, 0.8, 10, 0.5, 12, 9000)`);
        db.run(`INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES ('唐代戥秤', 70, 12, 0.15, 1.5, 0.1, 25, 14000)`);
        db.run(`INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES ('宋代等臂', 90, 45, 0.3, 3, 0.25, 16, 11000)`);
        db.run(`INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES ('明清官秤', 110, 22, 0.6, 8, 0.4, 14, 9500)`);
        db.run(`INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES ('盐商巨秤', 200, 40, 2.0, 30, 1.0, 20, 6000)`);
        db.run(`INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES ('药店厘秤', 50, 10, 0.05, 0.5, 0.05, 30, 18000)`);
        db.run(`INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES ('集市牙秤', 130, 28, 0.7, 12, 0.55, 13, 8500)`);
        db.run(`INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES ('漕运粮秤', 180, 35, 1.5, 25, 0.8, 18, 7000)`);
    }

    save();
    return db;
}

function save() {
    if (db) {
        const data = db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(DB_PATH, buffer);
    }
}

function getDb() {
    return db;
}

module.exports = { initDatabase, getDb, save };
