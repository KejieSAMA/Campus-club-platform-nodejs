const { DataTypes, Model } = require('sequelize');

class User extends Model {}

function initUserModel(sequelize) {
  User.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      openid: { type: DataTypes.STRING(64), allowNull: true },
      username: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      nickname: { type: DataTypes.STRING(50), allowNull: true },
      password: { type: DataTypes.STRING(100), allowNull: false },
      avatar: { type: DataTypes.STRING(255), allowNull: true },
      role: { type: DataTypes.ENUM('student','teacher','admin'), defaultValue: 'student' },
      signature: { type: DataTypes.STRING(255), allowNull: true },
      gender: { type: DataTypes.ENUM('male','female','other','unknown'), defaultValue: 'unknown' },
      birthdate: { type: DataTypes.DATEONLY, allowNull: true },
      status: { type: DataTypes.ENUM('active', 'banned'), defaultValue: 'active', allowNull: false },
      bannedAt: { type: DataTypes.DATE, allowNull: true },
      banReason: { type: DataTypes.TEXT, allowNull: true }
    },
    {
      sequelize,
      tableName: 'users',
      modelName: 'User'
    }
  );

  return User;
}

module.exports = { initUserModel, User };


