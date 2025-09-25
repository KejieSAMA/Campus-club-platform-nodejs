const { DataTypes, Model } = require('sequelize');

class Favorite extends Model {}

function initFavoriteModel(sequelize) {
  Favorite.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      post_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
    },
    {
      sequelize,
      tableName: 'favorites',
      modelName: 'Favorite',
      indexes: [
        {
          unique: true,
          fields: ['user_id', 'post_id']
        }
      ]
    }
  );

  return Favorite;
}

module.exports = { initFavoriteModel, Favorite };
