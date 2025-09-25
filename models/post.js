const { DataTypes, Model } = require('sequelize');

class Post extends Model {}

function initPostModel(sequelize) {
  Post.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      title: { type: DataTypes.STRING(200), allowNull: false },
      content: { type: DataTypes.TEXT, allowNull: false },
      club_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      author_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      status: { type: DataTypes.ENUM('active', 'deleted'), defaultValue: 'active' },
      is_pinned: { type: DataTypes.BOOLEAN, defaultValue: false },
      is_banned: { type: DataTypes.BOOLEAN, defaultValue: false },
      reply_count: { type: DataTypes.INTEGER, defaultValue: 0 },
      view_count: { type: DataTypes.INTEGER, defaultValue: 0 },
      like_count: { type: DataTypes.INTEGER, defaultValue: 0 }
    },
    {
      sequelize,
      tableName: 'posts',
      modelName: 'Post',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at'
    }
  );

  return Post;
}

module.exports = { initPostModel, Post };
