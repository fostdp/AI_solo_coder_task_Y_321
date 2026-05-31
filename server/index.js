const express = require('express');
const path = require('path');
const { initDatabase, getDb, save } = require('./db');
const { AncientBalance } = require('../common/balance-framework.js');

const app = express();
const PORT = 3090;

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/common', express.static(path.join(__dirname, '..', 'common')));

app.get('/api/scales', (req, res) => {
    try {
        const db = getDb();
        const result = db.exec('SELECT * FROM scales ORDER BY id');
        if (result.length > 0) {
            const cols = result[0].columns;
            const rows = result[0].values.map(r => {
                const obj = {};
                cols.forEach((c, i) => obj[c] = r[i]);
                return obj;
            });
            res.json(rows);
        } else {
            res.json([]);
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/scales/:id', (req, res) => {
    try {
        const db = getDb();
        const result = db.exec('SELECT * FROM scales WHERE id = ?', [req.params.id]);
        if (result.length > 0 && result[0].values.length > 0) {
            const cols = result[0].columns;
            const obj = {};
            cols.forEach((c, i) => obj[c] = result[0].values[0][i]);
            res.json(obj);
        } else {
            res.status(404).json({ error: '未找到该秤具' });
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/scales', (req, res) => {
    try {
        const db = getDb();
        const { name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity } = req.body;
        db.run(
            'INSERT INTO scales (name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [name || '新杆秤', beam_length || 100, fulcrum_position || 20, counterweight_weight || 0.5, max_capacity || 5, beam_mass || 0.3, graduation_count || 10, beam_elasticity || 10000]
        );
        save();
        const result = db.exec('SELECT MAX(id) as id FROM scales');
        res.json({ id: result[0].values[0][0], message: '秤具创建成功' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.put('/api/scales/:id', (req, res) => {
    try {
        const db = getDb();
        const { name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity } = req.body;
        db.run(
            'UPDATE scales SET name=?, beam_length=?, fulcrum_position=?, counterweight_weight=?, max_capacity=?, beam_mass=?, graduation_count=?, beam_elasticity=? WHERE id=?',
            [name, beam_length, fulcrum_position, counterweight_weight, max_capacity, beam_mass, graduation_count, beam_elasticity, req.params.id]
        );
        save();
        res.json({ message: '秤具更新成功' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.delete('/api/scales/:id', (req, res) => {
    try {
        const db = getDb();
        db.run('DELETE FROM scales WHERE id = ?', [req.params.id]);
        db.run('DELETE FROM snapshots WHERE scale_id = ?', [req.params.id]);
        save();
        res.json({ message: '秤具删除成功' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/snapshots', (req, res) => {
    try {
        const db = getDb();
        const scaleId = req.query.scale_id;
        let sql = 'SELECT * FROM snapshots';
        let params = [];
        if (scaleId) {
            sql += ' WHERE scale_id = ?';
            params.push(scaleId);
        }
        sql += ' ORDER BY created_at DESC LIMIT 50';
        const result = db.exec(sql, params);
        if (result.length > 0) {
            const cols = result[0].columns;
            const rows = result[0].values.map(r => {
                const obj = {};
                cols.forEach((c, i) => obj[c] = r[i]);
                return obj;
            });
            res.json(rows);
        } else {
            res.json([]);
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/snapshots', (req, res) => {
    try {
        const db = getDb();
        const { scale_id, item_weight, counterweight_position, measured_weight, accuracy, sensitivity, beam_angle, is_balanced, parallax_error, deflection_error, abs_error, scale_spacing, net_torque } = req.body;
        db.run(
            'INSERT INTO snapshots (scale_id, item_weight, counterweight_position, measured_weight, accuracy, sensitivity, beam_angle, is_balanced, parallax_error, deflection_error, abs_error, scale_spacing, net_torque) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [scale_id, item_weight, counterweight_position, measured_weight, accuracy, sensitivity, beam_angle, is_balanced ? 1 : 0, parallax_error || 0, deflection_error || 0, abs_error || 0, scale_spacing || 0, net_torque || 0]
        );
        save();
        const result = db.exec('SELECT MAX(id) as id FROM snapshots');
        res.json({ id: result[0].values[0][0], message: '快照保存成功' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.delete('/api/snapshots/:id', (req, res) => {
    try {
        const db = getDb();
        db.run('DELETE FROM snapshots WHERE id = ?', [req.params.id]);
        save();
        res.json({ message: '快照删除成功' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/calculate', (req, res) => {
    try {
        const balance = new AncientBalance(req.body);
        const result = balance.calculate(req.body.item_weight, req.body.counterweight_position);
        res.json(result);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/error-curve', (req, res) => {
    try {
        const balance = new AncientBalance(req.body);
        const result = balance.getErrorCurve(req.body.max_capacity, req.body.points || 20);
        res.json(result);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/specs', (req, res) => {
    try {
        const balance = new AncientBalance(req.body);
        const specs = balance.getScaleSpecs();
        res.json(specs);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/graduation', (req, res) => {
    try {
        const balance = new AncientBalance({
            beam_length: parseFloat(req.query.beam_length) || 100,
            fulcrum_position: parseFloat(req.query.fulcrum_position) || 20,
            graduation_count: parseInt(req.query.graduation_count) || 10,
            max_capacity: parseFloat(req.query.max_capacity) || 5,
            counterweight_weight: parseFloat(req.query.counterweight_weight) || 0.5,
            beam_mass: parseFloat(req.query.beam_mass) || 0.3,
            beam_elasticity: parseFloat(req.query.beam_elasticity) || 10000
        });
        const marks = balance.getGraduationMarks();
        res.json(marks);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/error-curves', (req, res) => {
    try {
        const db = getDb();
        const { scale_id, name, curve_data, max_error, avg_error, nonlinearity, full_scale_error, scale_spacing, graduation_count, beam_elasticity } = req.body;
        db.run(
            'INSERT INTO error_curves (scale_id, name, curve_data, max_error, avg_error, nonlinearity, full_scale_error, scale_spacing, graduation_count, beam_elasticity) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [scale_id, name || '误差曲线', JSON.stringify(curve_data), max_error, avg_error, nonlinearity, full_scale_error, scale_spacing, graduation_count, beam_elasticity]
        );
        save();
        const result = db.exec('SELECT MAX(id) as id FROM error_curves');
        res.json({ id: result[0].values[0][0], message: '误差曲线已保存' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/error-curves', (req, res) => {
    try {
        const db = getDb();
        const scaleId = req.query.scale_id;
        let sql = 'SELECT * FROM error_curves';
        let params = [];
        if (scaleId) {
            sql += ' WHERE scale_id = ?';
            params.push(scaleId);
        }
        sql += ' ORDER BY created_at DESC LIMIT 20';
        const result = db.exec(sql, params);
        if (result.length > 0) {
            const cols = result[0].columns;
            const rows = result[0].values.map(r => {
                const obj = {};
                cols.forEach((c, i) => obj[c] = r[i]);
                return obj;
            });
            rows.forEach(r => {
                if (typeof r.curve_data === 'string') {
                    try { r.curve_data = JSON.parse(r.curve_data) } catch(e) {}
                }
            });
            res.json(rows);
        } else {
            res.json([]);
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/error-curves/:id', (req, res) => {
    try {
        const db = getDb();
        const result = db.exec('SELECT * FROM error_curves WHERE id = ?', [req.params.id]);
        if (result.length > 0 && result[0].values.length > 0) {
            const cols = result[0].columns;
            const obj = {};
            cols.forEach((c, i) => obj[c] = result[0].values[0][i]);
            if (typeof obj.curve_data === 'string') {
                try { obj.curve_data = JSON.parse(obj.curve_data) } catch(e) {}
            }
            res.json(obj);
        } else {
            res.status(404).json({ error: '未找到该曲线' });
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.delete('/api/error-curves/:id', (req, res) => {
    try {
        const db = getDb();
        db.run('DELETE FROM error_curves WHERE id = ?', [req.params.id]);
        save();
        res.json({ message: '曲线已删除' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/graduation-specs', (req, res) => {
    try {
        const db = getDb();
        const { scale_id, graduation_count, scale_spacing, division_value, min_readable, max_capacity } = req.body;
        db.run(
            'INSERT INTO graduation_specs (scale_id, graduation_count, scale_spacing, division_value, min_readable, max_capacity) VALUES (?, ?, ?, ?, ?, ?)',
            [scale_id, graduation_count, scale_spacing, division_value, min_readable, max_capacity]
        );
        save();
        const result = db.exec('SELECT MAX(id) as id FROM graduation_specs');
        res.json({ id: result[0].values[0][0], message: '刻度规范已保存' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/graduation-specs', (req, res) => {
    try {
        const db = getDb();
        const scaleId = req.query.scale_id;
        let sql = 'SELECT * FROM graduation_specs';
        let params = [];
        if (scaleId) {
            sql += ' WHERE scale_id = ?';
            params.push(scaleId);
        }
        sql += ' ORDER BY created_at DESC LIMIT 20';
        const result = db.exec(sql, params);
        if (result.length > 0) {
            const cols = result[0].columns;
            const rows = result[0].values.map(r => {
                const obj = {};
                cols.forEach((c, i) => obj[c] = r[i]);
                return obj;
            });
            res.json(rows);
        } else {
            res.json([]);
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/accuracy-analysis', (req, res) => {
    try {
        const { baseConfig, compareParams } = req.body;
        const config = { ...baseConfig };
        const results = [];
        const defaultGraduations = [5, 10, 20, 30, 50];
        const defaultElasticities = [2000, 5000, 10000, 20000];
        const graduations = compareParams?.graduations || defaultGraduations;
        const elasticities = compareParams?.elasticities || defaultElasticities;
        for (const grad of graduations) {
            config.graduation_count = grad;
            const balance = new AncientBalance(config);
            const curve = balance.getErrorCurve(config.max_capacity, 10);
            results.push({
                type: 'graduation',
                param: grad,
                scale_spacing: (config.beam_length - config.fulcrum_position) / grad,
                max_error: curve.max_error,
                avg_error: curve.avg_error,
                nonlinearity: curve.nonlinearity,
                full_scale_error: curve.full_scale_error
            });
        }
        for (const elas of elasticities) {
            config.beam_elasticity = elas;
            config.graduation_count = baseConfig.graduation_count || 10;
            const balance = new AncientBalance(config);
            const curve = balance.getErrorCurve(config.max_capacity, 10);
            results.push({
                type: 'elasticity',
                param: elas,
                max_error: curve.max_error,
                avg_error: curve.avg_error,
                nonlinearity: curve.nonlinearity,
                full_scale_error: curve.full_scale_error
            });
        }
        res.json({
            base_config: baseConfig,
            comparisons: results,
            graduation_results: results.filter(r => r.type === 'graduation'),
            elasticity_results: results.filter(r => r.type === 'elasticity')
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/scale-specs/:id', (req, res) => {
    try {
        const db = getDb();
        const result = db.exec('SELECT * FROM scales WHERE id = ?', [req.params.id]);
        if (result.length > 0 && result[0].values.length > 0) {
            const cols = result[0].columns;
            const obj = {};
            cols.forEach((c, i) => obj[c] = result[0].values[0][i]);
            const balance = new AncientBalance(obj);
            const specs = balance.getScaleSpecs();
            const errorCurve = balance.getErrorCurve(obj.max_capacity, 10);
            res.json({
                scale: obj,
                specs,
                error_summary: {
                    max_error: errorCurve.max_error,
                    avg_error: errorCurve.avg_error,
                    nonlinearity: errorCurve.nonlinearity,
                    full_scale_error: errorCurve.full_scale_error
                }
            });
        } else {
            res.status(404).json({ error: '未找到该秤具' });
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

initDatabase().then(() => {
    app.listen(PORT, () => {
        console.log(`古代杆秤模拟服务器已启动: http://localhost:${PORT}`);
    });
}).catch(err => {
    console.error('数据库初始化失败:', err);
    process.exit(1);
});
