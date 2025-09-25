const { DataTypes, Model } = require('sequelize');

class Like extends Model {}

function initLikeModel(sequelize) {
  Like.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      post_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
    },
    {
      sequelize,
      tableName: 'likes',
      modelName: 'Like',
      indexes: [
        {
          unique: true,
          fields: ['user_id', 'post_id']
        }
      ]
    }
  );

  return Like;
}

module.exports = { initLikeModel, Like };
