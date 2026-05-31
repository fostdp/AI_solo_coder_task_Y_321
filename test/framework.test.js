const { LeverModel, GraduationModel, DeformationModel, AncientBalance } = require('../common/balance-framework.js');

console.log('========================================');
console.log('  古代衡器框架单元测试');
console.log('========================================\n');

let passed = 0;
let failed = 0;

function test(name, fn) {
    try {
        fn();
        console.log(`✅ ${name}`);
        passed++;
    } catch (e) {
        console.log(`❌ ${name}: ${e.message}`);
        failed++;
    }
}

function assert(condition, message) {
    if (!condition) throw new Error(message || '断言失败');
}

function assertApprox(actual, expected, tolerance, message) {
    const diff = Math.abs(actual - expected);
    if (diff > tolerance) {
        throw new Error(message || `期望值 ${expected}, 实际值 ${actual}, 误差 ${diff} > ${tolerance}`);
    }
}

console.log('--- LeverModel 测试 ---');

test('杠杆力矩平衡计算', () => {
    const lever = new LeverModel({
        beam_length: 100,
        fulcrum_position: 20,
        counterweight_weight: 0.5,
        beam_mass: 0.3
    });
    const torques = lever.getTorques(2, 62);
    const net = lever.getNetTorque(2, 62);
    assertApprox(torques.torque_item, 40, 0.01, '物重力矩应为40');
    assertApprox(torques.torque_cw, 31, 0.01, '砣重力矩应为31');
});

test('平衡位置计算', () => {
    const lever = new LeverModel({
        beam_length: 100,
        fulcrum_position: 20,
        counterweight_weight: 0.5,
        beam_mass: 0.3
    });
    const pos = lever.getBalancedPosition(2);
    const net = lever.getNetTorque(2, pos);
    assertApprox(net, 0, 0.01, '平衡位置净力矩应为0');
});

test('感量计算', () => {
    const lever = new LeverModel({
        beam_length: 100,
        fulcrum_position: 20,
        counterweight_weight: 0.5,
        beam_mass: 0.3
    });
    const sens = lever.getSensitivity();
    assert(sens > 0, '感量应为正数');
});

test('杠杆参数校验', () => {
    const result = LeverModel.validateConfig({
        fulcrum_position: -5,
        beam_length: 100,
        counterweight_weight: -1,
        beam_mass: 0
    });
    assert(!result.ok, '无效参数应返回校验失败');
    assert(result.warnings.length >= 3, '应有至少3条警告');
});

console.log('\n--- GraduationModel 测试 ---');

test('刻度间距计算', () => {
    const grad = new GraduationModel({
        beam_length: 100,
        fulcrum_position: 20,
        graduation_count: 10,
        max_capacity: 5,
        counterweight_weight: 0.5
    });
    const spacing = grad.getSpacing();
    assertApprox(spacing, 8, 0.01, '刻度间距应为8cm');
});

test('视差误差-刻度间距关联', () => {
    const grad1 = new GraduationModel({
        beam_length: 100,
        fulcrum_position: 20,
        graduation_count: 5,
        max_capacity: 5,
        counterweight_weight: 0.5
    });
    const grad2 = new GraduationModel({
        beam_length: 100,
        fulcrum_position: 20,
        graduation_count: 50,
        max_capacity: 5,
        counterweight_weight: 0.5
    });
    const error1 = grad1.getParallaxError(2);
    const error2 = grad2.getParallaxError(2);
    assert(error1 < error2, '刻度越密，视差误差应越大');
});

test('刻度生成', () => {
    const grad = new GraduationModel({
        beam_length: 100,
        fulcrum_position: 20,
        graduation_count: 10,
        max_capacity: 5,
        counterweight_weight: 0.5
    });
    const marks = grad.getMarks();
    assert(marks.length === 11, '应有11条刻度线（含起点）');
    assertApprox(marks[0].weight, 0, 0.01, '起点刻度应为0');
    assertApprox(marks[10].weight, 5, 0.01, '终点刻度应为5');
});

test('刻度参数自动限制', () => {
    const grad = new GraduationModel({
        graduation_count: 1,
        max_capacity: -1
    });
    assert(grad.graduation_count >= 2, '刻度数应自动限制为>=2');
    assert(grad.max_capacity > 0, '量程应自动转为正数');
});

console.log('\n--- DeformationModel 测试 ---');

test('挠度计算-重载非线性', () => {
    const def = new DeformationModel({
        beam_elasticity: 2000,
        beam_mass: 0.3,
        beam_length: 100,
        fulcrum_position: 20
    });
    const result1 = def.calculate(1, 0.5, 30);
    const result2 = def.calculate(4, 0.5, 140);
    const ratio1 = result1.deflection_right / 1;
    const ratio2 = result2.deflection_right / 4;
    assert(ratio2 > ratio1, '重载时挠度增长比例应更大（三次方效应）');
});

test('有效力臂修正', () => {
    const def = new DeformationModel({
        beam_elasticity: 1000,
        beam_mass: 0.3,
        beam_length: 100,
        fulcrum_position: 20
    });
    const result = def.calculate(5, 0.5, 80);
    assert(result.effective_L_item < 20, '有效力臂应小于原长');
    assert(result.effective_L_cw < 80, '有效力臂应小于原长');
});

test('变形参数自动限制', () => {
    const def = new DeformationModel({
        beam_elasticity: 50
    });
    assert(def.elastic_modulus >= 100, '刚度应自动限制为>=100');
});

console.log('\n--- AncientBalance 集成测试 ---');

test('完整计算流程', () => {
    const balance = new AncientBalance({
        beam_length: 100,
        fulcrum_position: 20,
        counterweight_weight: 0.5,
        beam_mass: 0.3,
        max_capacity: 5,
        graduation_count: 10,
        beam_elasticity: 10000
    });
    const result = balance.calculate(2, 62);
    assert('net_torque' in result, '应返回净力矩');
    assert('beam_angle' in result, '应返回梁角');
    assert('is_balanced' in result, '应返回平衡状态');
    assert('measured_weight' in result, '应返回测量重量');
    assert('accuracy' in result, '应返回精度');
    assert('parallax_error' in result, '应返回视差误差');
    assert('deflection_error' in result, '应返回变形误差');
    assert('scale_spacing' in result, '应返回刻度间距');
});

test('误差曲线生成', () => {
    const balance = new AncientBalance({
        beam_length: 100,
        fulcrum_position: 20,
        counterweight_weight: 0.5,
        beam_mass: 0.3,
        max_capacity: 5,
        graduation_count: 10,
        beam_elasticity: 10000
    });
    const curve = balance.getErrorCurve(5, 5);
    assert(curve.curve.length === 6, '应有6个采样点');
    assert('max_error' in curve, '应返回最大误差');
    assert('avg_error' in curve, '应返回平均误差');
    assert('nonlinearity' in curve, '应返回非线性度');
    assert('full_scale_error' in curve, '应返回满量程误差');
});

test('技术规格获取', () => {
    const balance = new AncientBalance({
        beam_length: 100,
        fulcrum_position: 20,
        counterweight_weight: 0.5,
        beam_mass: 0.3,
        max_capacity: 5,
        graduation_count: 10,
        beam_elasticity: 10000
    });
    const specs = balance.getScaleSpecs();
    assert('max_capacity' in specs, '应返回量程');
    assert('division_value' in specs, '应返回分度值');
    assert('scale_spacing' in specs, '应返回刻度间距');
    assert('min_readable' in specs, '应返回最小可读重量');
});

test('刻度影响视差误差', () => {
    const b1 = new AncientBalance({
        beam_length: 100, fulcrum_position: 20, counterweight_weight: 0.5,
        beam_mass: 0.3, max_capacity: 5, graduation_count: 5, beam_elasticity: 10000
    });
    const b2 = new AncientBalance({
        beam_length: 100, fulcrum_position: 20, counterweight_weight: 0.5,
        beam_mass: 0.3, max_capacity: 5, graduation_count: 50, beam_elasticity: 10000
    });
    const c1 = b1.getErrorCurve(5, 10);
    const c2 = b2.getErrorCurve(5, 10);
    const avgParallax1 = c1.curve.reduce((s, p) => s + p.parallax_error, 0) / c1.curve.length;
    const avgParallax2 = c2.curve.reduce((s, p) => s + p.parallax_error, 0) / c2.curve.length;
    assert(avgParallax2 > avgParallax1, '刻度越密，平均视差误差应越大');
});

test('刚度影响非线性', () => {
    const b1 = new AncientBalance({
        beam_length: 100, fulcrum_position: 20, counterweight_weight: 0.5,
        beam_mass: 0.3, max_capacity: 5, graduation_count: 10, beam_elasticity: 20000
    });
    const b2 = new AncientBalance({
        beam_length: 100, fulcrum_position: 20, counterweight_weight: 0.5,
        beam_mass: 0.3, max_capacity: 5, graduation_count: 10, beam_elasticity: 2000
    });
    const c1 = b1.getErrorCurve(5, 10);
    const c2 = b2.getErrorCurve(5, 10);
    assert(c2.nonlinearity > c1.nonlinearity, '刚度越低，非线性度应越高');
});

test('配置更新', () => {
    const balance = new AncientBalance({
        beam_length: 100,
        fulcrum_position: 20,
        counterweight_weight: 0.5,
        beam_mass: 0.3,
        max_capacity: 5,
        graduation_count: 10,
        beam_elasticity: 10000
    });
    balance.updateConfig({
        graduation_count: 20,
        beam_elasticity: 5000
    });
    const result = balance.calculate(2, 62);
    assert(result.scale_spacing === (100 - 20) / 20, '更新后刻度间距应正确');
});

console.log('\n--- 参数边界测试 ---');

test('零重量计算', () => {
    const balance = new AncientBalance({
        beam_length: 100,
        fulcrum_position: 20,
        counterweight_weight: 0.5,
        beam_mass: 0.3,
        max_capacity: 5,
        graduation_count: 10,
        beam_elasticity: 10000
    });
    const result = balance.calculate(0, 0);
    assert(isFinite(result.accuracy), '精度应为有限值');
    assert(isFinite(result.abs_error), '绝对误差应为有限值');
});

test('极端参数稳定性', () => {
    const balance = new AncientBalance({
        beam_length: 50,
        fulcrum_position: 5,
        counterweight_weight: 0.05,
        beam_mass: 0.05,
        max_capacity: 0.5,
        graduation_count: 50,
        beam_elasticity: 100
    });
    const result = balance.calculate(0.1, 5);
    assert(isFinite(result.net_torque), '净力矩应为有限值');
    assert(isFinite(result.beam_angle), '梁角应为有限值');
    assert(isFinite(result.measured_weight), '测量重量应为有限值');
});

console.log('\n========================================');
console.log(`  测试完成: ${passed} 通过, ${failed} 失败`);
console.log('========================================');

process.exit(failed > 0 ? 1 : 0);