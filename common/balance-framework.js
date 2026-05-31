class LeverModel {
    constructor(config) {
        const valid = LeverModel.validateConfig(config);
        if (!valid.ok) {
            console.warn('LeverModel 参数警告:', valid.warnings);
        }
        this.fulcrum_position = Math.max(1, Math.min(config.fulcrum_position || 20, config.beam_length ? config.beam_length - 1 : 99));
        this.beam_length = Math.max(10, config.beam_length || 100);
        this.counterweight_weight = Math.max(0.01, config.counterweight_weight || 0.5);
        this.beam_mass = Math.max(0.01, config.beam_mass || 0.3);
    }

    static validateConfig(config) {
        const warnings = [];
        if (!config) return { ok: false, warnings: ['配置不能为空'] };
        if (config.fulcrum_position <= 0) warnings.push('提纽位置必须大于0');
        if (config.beam_length && config.fulcrum_position >= config.beam_length) {
            warnings.push('提纽位置必须小于杆长');
        }
        if (config.counterweight_weight <= 0) warnings.push('秤砣重量必须大于0');
        if (config.beam_mass <= 0) warnings.push('杆重必须大于0');
        return { ok: warnings.length === 0, warnings };
    }

    getBeamCOG() {
        return (this.beam_length / 2) - this.fulcrum_position;
    }

    getForceArmL() {
        return this.fulcrum_position;
    }

    getTorques(item_weight, cw_position) {
        const L_item = this.getForceArmL();
        const L_cw = cw_position;
        const beam_cog = this.getBeamCOG();
        return {
            torque_item: item_weight * L_item,
            torque_cw: this.counterweight_weight * L_cw,
            torque_beam: this.beam_mass * beam_cog
        };
    }

    getNetTorque(item_weight, cw_position, effective_L_item, effective_L_cw) {
        const L_item = effective_L_item !== undefined ? effective_L_item : this.getForceArmL();
        const L_cw = effective_L_cw !== undefined ? effective_L_cw : cw_position;
        const beam_cog = this.getBeamCOG();
        const t_item = item_weight * L_item;
        const t_cw = this.counterweight_weight * L_cw;
        const t_beam = this.beam_mass * beam_cog;
        return t_item - t_cw - t_beam;
    }

    isBalanced(net_torque, threshold) {
        return Math.abs(net_torque) < threshold;
    }

    getBalancedPosition(item_weight) {
        const L_item = this.getForceArmL();
        const beam_cog = this.getBeamCOG();
        if (L_item <= 0) return 0;
        const torque_beam = this.beam_mass * beam_cog;
        if (this.counterweight_weight <= 0) return 0;
        return (item_weight * L_item - torque_beam) / this.counterweight_weight;
    }

    getMeasuredWeight(cw_position) {
        const L_item = this.getForceArmL();
        if (L_item <= 0) return 0;
        const beam_cog = this.getBeamCOG();
        const torque_beam = this.beam_mass * beam_cog;
        return (this.counterweight_weight * cw_position + torque_beam) / L_item;
    }

    getSensitivity() {
        const L_item = this.getForceArmL();
        return L_item > 0 ? (this.counterweight_weight * 0.01) / L_item : 0;
    }
}

class GraduationModel {
    constructor(config) {
        const valid = GraduationModel.validateConfig(config);
        if (!valid.ok) {
            console.warn('GraduationModel 参数警告:', valid.warnings);
        }
        this.graduation_count = Math.max(2, Math.min(config.graduation_count || 10, 100));
        this.fulcrum_position = Math.max(1, config.fulcrum_position || 20);
        this.beam_length = Math.max(10, config.beam_length || 100);
        this.max_capacity = Math.max(0.1, config.max_capacity || 5);
        this.counterweight_weight = Math.max(0.01, config.counterweight_weight || 0.5);
        this.PARALLAX_BASE = 0.02;
    }

    static validateConfig(config) {
        const warnings = [];
        if (!config) return { ok: false, warnings: ['配置不能为空'] };
        if (config.graduation_count < 2) warnings.push('刻度数至少为2');
        if (config.graduation_count > 100) warnings.push('刻度数建议不超过100');
        if (config.max_capacity <= 0) warnings.push('量程必须大于0');
        return { ok: warnings.length === 0, warnings };
    }

    getSpacing() {
        return (this.beam_length - this.fulcrum_position) / this.graduation_count;
    }

    getMarks() {
        const spacing = this.getSpacing();
        const marks = [];
        for (let i = 0; i <= this.graduation_count; i++) {
            const weight = (i / this.graduation_count) * this.max_capacity;
            const position = i * spacing;
            marks.push({ index: i, position, weight });
        }
        return marks;
    }

    getParallaxFactor() {
        const spacing = this.getSpacing();
        return Math.max(0.1, 1 / Math.sqrt(spacing));
    }

    getParallaxError(measured_weight) {
        const factor = this.getParallaxFactor();
        return this.PARALLAX_BASE * factor * (measured_weight || 0.1);
    }

    getBalancedThreshold(base_threshold) {
        const factor = this.getParallaxFactor();
        return base_threshold * (1 + this.PARALLAX_BASE * factor * 0.5);
    }

    getMinimumReadable() {
        const spacing = this.getSpacing();
        const L = this.fulcrum_position;
        const base_sens = L > 0 ? (this.counterweight_weight * 0.01) / L : 0;
        return spacing * (base_sens + this.PARALLAX_BASE * this.getParallaxFactor() * 0.1) * 2;
    }

    getDivisionValue() {
        return this.max_capacity / this.graduation_count;
    }

    getReadingError(weight) {
        const spacing = this.getSpacing();
        const factor = this.getParallaxFactor();
        const division = this.getDivisionValue();
        return this.PARALLAX_BASE * factor * weight * 0.5;
    }
}

class DeformationModel {
    constructor(config) {
        const valid = DeformationModel.validateConfig(config);
        if (!valid.ok) {
            console.warn('DeformationModel 参数警告:', valid.warnings);
        }
        this.elastic_modulus = Math.max(100, config.beam_elasticity || 10000);
        this.beam_mass = Math.max(0.01, config.beam_mass || 0.3);
        this.beam_length = Math.max(10, config.beam_length || 100);
        this.fulcrum_position = Math.max(1, config.fulcrum_position || 20);
        this.DEFLECTION_FACTOR = 0.01;
    }

    static validateConfig(config) {
        const warnings = [];
        if (!config) return { ok: false, warnings: ['配置不能为空'] };
        if (config.beam_elasticity < 100) warnings.push('杆刚度建议不小于100');
        if (config.beam_elasticity > 100000) warnings.push('杆刚度过大，变形效果不明显');
        return { ok: warnings.length === 0, warnings };
    }

    getMomentOfInertia() {
        return (this.beam_mass * this.beam_length) / 12;
    }

    getLoadFactor(item_weight, base_load) {
        return Math.min(item_weight / Math.max(base_load, 1), 2);
    }

    getDeflection(weight, length, item_weight) {
        const I = this.getMomentOfInertia();
        const load_factor = this.getLoadFactor(item_weight, 5);
        return (weight * Math.pow(length, 3)) / (3 * this.elastic_modulus * I) * load_factor;
    }

    getEffectiveLength(length, deflection) {
        return length * (1 - this.DEFLECTION_FACTOR * (deflection / Math.max(length, 1)));
    }

    calculate(item_weight, cw_weight, cw_position) {
        const L_item = this.fulcrum_position;
        const L_cw = cw_position;
        const deflection_left = this.getDeflection(item_weight, L_item, item_weight);
        const deflection_right = this.getDeflection(cw_weight, L_cw, item_weight);
        const total_deflection = deflection_left - deflection_right;
        const effective_L_item = this.getEffectiveLength(L_item, deflection_left);
        const effective_L_cw = this.getEffectiveLength(L_cw, deflection_right);
        return {
            deflection_left,
            deflection_right,
            total_deflection,
            effective_L_item,
            effective_L_cw
        };
    }

    getDeflectionError(total_deflection, measured_weight) {
        return total_deflection * 0.01 * measured_weight;
    }
}

class AncientBalance {
    constructor(config) {
        const valid = AncientBalance.validateConfig(config);
        if (!valid.ok) {
            console.warn('AncientBalance 参数警告:', valid.warnings);
        }
        this.config = { ...config };
        this.lever = new LeverModel(config);
        this.graduation = new GraduationModel(config);
        this.deformation = new DeformationModel(config);
    }

    static validateConfig(config) {
        const warnings = [];
        if (!config) return { ok: false, warnings: ['配置不能为空'] };
        const leverValid = LeverModel.validateConfig(config);
        const gradValid = GraduationModel.validateConfig(config);
        const defValid = DeformationModel.validateConfig(config);
        warnings.push(...leverValid.warnings, ...gradValid.warnings, ...defValid.warnings);
        return { ok: warnings.length === 0, warnings };
    }

    updateConfig(newConfig) {
        const valid = AncientBalance.validateConfig(newConfig);
        if (!valid.ok) {
            console.warn('AncientBalance 更新参数警告:', valid.warnings);
        }
        this.config = { ...this.config, ...newConfig };
        this.lever = new LeverModel(this.config);
        this.graduation = new GraduationModel(this.config);
        this.deformation = new DeformationModel(this.config);
    }

    calculate(item_weight, cw_position) {
        const W_item = item_weight;
        const W_cw = this.config.counterweight_weight;
        const L_item = this.config.fulcrum_position;
        const L_cw = cw_position;
        const def_result = this.deformation.calculate(W_item, W_cw, L_cw);
        const net_torque = this.lever.getNetTorque(W_item, L_cw, def_result.effective_L_item, def_result.effective_L_cw);
        const torqueScale = Math.max(W_cw * (this.config.beam_length - this.config.fulcrum_position), 0.5);
        const maxAngle = 30;
        let beam_angle = (net_torque / torqueScale) * maxAngle;
        beam_angle = Math.max(-maxAngle, Math.min(maxAngle, beam_angle));
        const raw_measured = this.lever.getMeasuredWeight(L_cw);
        const parallax_error = this.graduation.getParallaxError(raw_measured);
        const deflection_error = Math.abs(this.deformation.getDeflectionError(def_result.total_deflection, raw_measured));
        const measured_weight = raw_measured * (1 + this.graduation.getParallaxFactor() * 0.5 * this.graduation.PARALLAX_BASE) + deflection_error * Math.sign(def_result.total_deflection || 0);
        const abs_error = Math.abs(measured_weight - W_item);
        const relative_error = W_item > 0 ? abs_error / W_item : 0;
        const accuracy = Math.max(0, (1 - relative_error) * 100);
        const base_sensitivity = this.lever.getSensitivity();
        const sensitivity = base_sensitivity + this.graduation.getParallaxFactor() * 0.1 * this.graduation.PARALLAX_BASE;
        const base_threshold = 0.03 * torqueScale / maxAngle;
        const balanced_threshold = this.graduation.getBalancedThreshold(base_threshold);
        const is_balanced = this.lever.isBalanced(net_torque, balanced_threshold);
        const torques = this.lever.getTorques(W_item, L_cw);
        return {
            net_torque,
            beam_angle,
            is_balanced,
            measured_weight,
            accuracy,
            sensitivity,
            torque_item: torques.torque_item,
            torque_cw: torques.torque_cw,
            torque_beam: torques.torque_beam,
            parallax_error,
            deflection_error,
            deflection_left: def_result.deflection_left,
            deflection_right: def_result.deflection_right,
            total_deflection: def_result.total_deflection,
            scale_spacing: this.graduation.getSpacing(),
            min_readable: this.graduation.getMinimumReadable(),
            division_value: this.graduation.getDivisionValue(),
            max_error: parallax_error + deflection_error,
            abs_error,
            effective_L_item: def_result.effective_L_item,
            effective_L_cw: def_result.effective_L_cw,
            balanced_position: this.lever.getBalancedPosition(W_item)
        };
    }

    getErrorCurve(max_weight, points) {
        const n = points || 20;
        const curve = [];
        for (let i = 0; i <= n; i++) {
            const W_item = (i / n) * max_weight;
            const needed_cw_pos = this.lever.getBalancedPosition(W_item);
            const result = this.calculate(W_item, needed_cw_pos);
            curve.push({
                weight: W_item,
                measured: result.measured_weight,
                abs_error: result.abs_error,
                relative_error: result.relative_error || (W_item > 0 ? (result.abs_error / W_item) * 100 : 0),
                parallax_error: result.parallax_error,
                deflection_error: result.deflection_error,
                cw_position: needed_cw_pos
            });
        }
        const nonlinearity = curve.reduce((max, p, i, arr) => {
            if (i === 0 || i === arr.length - 1) return max;
            const linear = arr[0].abs_error + (arr[arr.length - 1].abs_error - arr[0].abs_error) * (i / (arr.length - 1));
            return Math.max(max, Math.abs(p.abs_error - linear));
        }, 0);
        return {
            curve,
            max_error: Math.max(...curve.map(p => p.abs_error)),
            avg_error: curve.reduce((s, p) => s + p.abs_error, 0) / curve.length,
            nonlinearity,
            full_scale_error: max_weight > 0 ? (Math.max(...curve.map(p => p.abs_error)) / max_weight) * 100 : 0
        };
    }

    getGraduationMarks() {
        return this.graduation.getMarks();
    }

    getScaleSpecs() {
        return {
            max_capacity: this.config.max_capacity,
            division_value: this.graduation.getDivisionValue(),
            scale_spacing: this.graduation.getSpacing(),
            min_readable: this.graduation.getMinimumReadable(),
            theoretical_sensitivity: this.lever.getSensitivity(),
            practical_sensitivity: this.calculate(0.01, 0).sensitivity,
            beam_stiffness: this.deformation.elastic_modulus,
            graduation_count: this.config.graduation_count
        };
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { LeverModel, GraduationModel, DeformationModel, AncientBalance };
}
