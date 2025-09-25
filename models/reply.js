const { DataTypes, Model } = require('sequelize');

class Reply extends Model {}

function initReplyModel(sequelize) {
  Reply.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      content: { type: DataTypes.TEXT, allowNull: false },
      post_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      author_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      parent_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true }, // 父回复ID，支持楼中楼
      status: { type: DataTypes.ENUM('active', 'deleted'), defaultValue: 'active' }
    },
    {
      sequelize,
      tableName: 'replies',
      modelName: 'Reply',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at'
    }
  );

  return Reply;
}

module.exports = { initReplyModel, Reply };
