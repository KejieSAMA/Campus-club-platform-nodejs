const { initDatabaseConnection, User } = require('../models');
const { hashPassword } = require('../utils/password');

async function main() {
  try {
    await initDatabaseConnection();
    const existed = await User.findOne({ where: { username: 'admin' } });
    if (existed) {
      console.log('Admin user already exists. Skip.');
      process.exit(0);
    }
    const password = await hashPassword('admin123');
    await User.create({ username: 'admin', nickname: '管理员', password, role: 'admin' });
    console.log('Admin user created: username=admin, password=admin123');
    process.exit(0);
  } catch (e) {
    console.error('Failed to seed admin:', e);
    process.exit(1);
  }
}

main();


