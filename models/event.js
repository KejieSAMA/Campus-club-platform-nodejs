const { DataTypes, Model } = require('sequelize');

class Event extends Model {}

function initEventModel(sequelize) {
  Event.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      club_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      title: { type: DataTypes.STRING(200), allowNull: false },
      content: { type: DataTypes.TEXT, allowNull: true },
      start_time: { type: DataTypes.DATE, allowNull: false },
      end_time: { type: DataTypes.DATE, allowNull: false },
      location: { type: DataTypes.STRING(200), allowNull: true },
      cover: { type: DataTypes.STRING(255), allowNull: true },
      status: { type: DataTypes.ENUM('draft','published','closed'), defaultValue: 'published' }
    },
    { sequelize, tableName: 'events', modelName: 'Event' }
  );
  return Event;
}

module.exports = { initEventModel, Event };


