const { DataTypes, Model } = require('sequelize');

class EventSignup extends Model {}

function initEventSignupModel(sequelize) {
  EventSignup.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      event_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      status: { type: DataTypes.ENUM('pending','approved','rejected','cancelled'), defaultValue: 'pending' }
    },
    { sequelize, tableName: 'event_signups', modelName: 'EventSignup' }
  );
  return EventSignup;
}

module.exports = { initEventSignupModel, EventSignup };


