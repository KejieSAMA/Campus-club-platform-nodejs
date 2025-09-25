const { DataTypes, Model } = require('sequelize');

class ClubMember extends Model {}

function initClubMemberModel(sequelize) {
  ClubMember.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      club_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      role: { type: DataTypes.ENUM('member','manager','owner'), defaultValue: 'member' },
      status: { type: DataTypes.ENUM('pending','approved','rejected'), defaultValue: 'pending' },
      joined_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
    },
    { sequelize, tableName: 'club_members', modelName: 'ClubMember' }
  );
  return ClubMember;
}

module.exports = { initClubMemberModel, ClubMember };


