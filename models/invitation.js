const { DataTypes, Model } = require('sequelize');

class Invitation extends Model {}

function initInvitationModel(sequelize) {
  Invitation.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      club_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      inviter_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      invitee_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      status: { type: DataTypes.ENUM('pending', 'accepted', 'rejected'), defaultValue: 'pending' },
      message: { type: DataTypes.TEXT, allowNull: true },
      created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
    },
    {
      sequelize,
      tableName: 'invitations',
      modelName: 'Invitation',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      indexes: [
        {
          unique: true,
          fields: ['club_id', 'invitee_id']
        }
      ]
    }
  );

  return Invitation;
}

module.exports = { initInvitationModel, Invitation };
