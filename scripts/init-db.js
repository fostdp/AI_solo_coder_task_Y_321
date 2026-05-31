const { initDatabase, save } = require('../server/db');

console.log('正在初始化数据库...\n');

initDatabase().then(() => {
    console.log('✅ 数据库初始化成功');
    console.log('\n默认秤具已创建:');
    console.log('  1. 标准杆秤 - 量程5kg');
    console.log('  2. 大秤 - 量程15kg');
    console.log('  3. 精密小秤 - 量程2kg');
    console.log('  4. 战国铜衡 - 量程1kg');
    console.log('  5. 汉代铁权 - 量程10kg');
    console.log('  6. 唐代戥秤 - 量程1.5kg');
    console.log('  7. 宋代等臂 - 量程3kg');
    console.log('  8. 明清官秤 - 量程8kg');
    console.log('  9. 盐商巨秤 - 量程30kg');
    console.log('  10. 药店厘秤 - 量程0.5kg');
    console.log('  11. 集市牙秤 - 量程12kg');
    console.log('  12. 漕运粮秤 - 量程25kg');
    save();
    console.log('\n🎉 初始化完成');
    process.exit(0);
}).catch(err => {
    console.error('❌ 初始化失败:', err.message);
    process.exit(1);
});