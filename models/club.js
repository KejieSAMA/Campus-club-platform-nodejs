const { DataTypes, Model } = require('sequelize');

class Club extends Model {}

function initClubModel(sequelize) {
  Club.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      name: { type: DataTypes.STRING(100), allowNull: false, unique: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      cover: { type: DataTypes.STRING(255), allowNull: true },
      owner_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
      status: { type: DataTypes.ENUM('pending','approved','rejected','banned'), defaultValue: 'approved' },
      apply_reason: { type: DataTypes.TEXT, allowNull: true },
      bannedAt: { type: DataTypes.DATE, allowNull: true },
      banReason: { type: DataTypes.TEXT, allowNull: true }
    },
    { sequelize, tableName: 'clubs', modelName: 'Club' }
  );
  return Club;
}

module.exports = { initClubModel, Club };


