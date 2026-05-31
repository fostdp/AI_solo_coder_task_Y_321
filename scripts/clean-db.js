const fs = require('fs');
const path = require('path');

const DB_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DB_DIR, 'steelyard.db');

console.log('正在清理数据库...');

if (fs.existsSync(DB_PATH)) {
    fs.unlinkSync(DB_PATH);
    console.log('✅ 数据库文件已删除');
} else {
    console.log('ℹ️  数据库文件不存在');
}

console.log('\n清理完成。下次启动时将自动创建新数据库。');