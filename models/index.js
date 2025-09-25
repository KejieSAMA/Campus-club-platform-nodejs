const { Sequelize } = require('sequelize');
const config = require('../config');
const { initUserModel, User } = require('./user');
const { initClubModel, Club } = require('./club');
const { initClubMemberModel, ClubMember } = require('./clubMember');
const { initEventModel, Event } = require('./event');
const { initEventSignupModel, EventSignup } = require('./eventSignup');
const { initMessageModel, Message } = require('./message');
const { initPostModel, Post } = require('./post');
const { initReplyModel, Reply } = require('./reply');
const { initFavoriteModel, Favorite } = require('./favorite');
const { initLikeModel, Like } = require('./like');
const { initInvitationModel, Invitation } = require('./invitation');

const sequelize = new Sequelize(
  config.db.database,
  config.db.username,
  config.db.password,
  {
    host: config.db.host,
    port: config.db.port,
    dialect: config.db.dialect,
    logging: config.db.logging,
    define: {
      underscored: true,
      freezeTableName: true
    }
  }
);

async function initDatabaseConnection() {
  await sequelize.authenticate();
  initUserModel(sequelize);
  initClubModel(sequelize);
  initClubMemberModel(sequelize);
  initEventModel(sequelize);
  initEventSignupModel(sequelize);
  initMessageModel(sequelize);
  initPostModel(sequelize);
  initReplyModel(sequelize);
  initFavoriteModel(sequelize);
  initLikeModel(sequelize);
  initInvitationModel(sequelize);

  // 基础关联 - 只保留核心功能需要的关联
  Club.belongsTo(User, { foreignKey: 'owner_id', as: 'owner' });
  User.hasMany(Club, { foreignKey: 'owner_id', as: 'ownedClubs' });
  
  Club.hasMany(Event, { foreignKey: 'club_id' });
  Event.belongsTo(Club, { foreignKey: 'club_id' });
  
  User.hasMany(EventSignup, { foreignKey: 'user_id' });
  EventSignup.belongsTo(User, { foreignKey: 'user_id' });
  Event.hasMany(EventSignup, { foreignKey: 'event_id' });
  EventSignup.belongsTo(Event, { foreignKey: 'event_id' });
  
  User.hasMany(Message, { foreignKey: 'user_id', as: 'messages' });
  Message.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  
  // 重新启用必要的关联
  Club.hasMany(ClubMember, { foreignKey: 'club_id', as: 'members' });
  ClubMember.belongsTo(Club, { foreignKey: 'club_id', as: 'club' });
  User.hasMany(ClubMember, { foreignKey: 'user_id', as: 'memberships' });
  ClubMember.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  
  Club.hasMany(Invitation, { foreignKey: 'club_id', as: 'invitations' });
  Invitation.belongsTo(Club, { foreignKey: 'club_id', as: 'club' });
  User.hasMany(Invitation, { foreignKey: 'inviter_id', as: 'sentInvitations' });
  Invitation.belongsTo(User, { foreignKey: 'inviter_id', as: 'inviter' });
  User.hasMany(Invitation, { foreignKey: 'invitee_id', as: 'receivedInvitations' });
  Invitation.belongsTo(User, { foreignKey: 'invitee_id', as: 'invitee' });
  
  // 启用所有必要的关联
  Club.hasMany(Post, { foreignKey: 'club_id' });
  Post.belongsTo(Club, { foreignKey: 'club_id', as: 'club' });
  User.hasMany(Post, { foreignKey: 'author_id', as: 'posts' });
  Post.belongsTo(User, { foreignKey: 'author_id', as: 'author' });
  
  Post.hasMany(Reply, { foreignKey: 'post_id' });
  Reply.belongsTo(Post, { foreignKey: 'post_id' });
  User.hasMany(Reply, { foreignKey: 'author_id', as: 'replies' });
  Reply.belongsTo(User, { foreignKey: 'author_id', as: 'author' });
  
  Reply.hasMany(Reply, { foreignKey: 'parent_id', as: 'children' });
  Reply.belongsTo(Reply, { foreignKey: 'parent_id', as: 'parent' });
  
  User.hasMany(Favorite, { foreignKey: 'user_id', as: 'favorites' });
  Favorite.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  Post.hasMany(Favorite, { foreignKey: 'post_id', as: 'favorites' });
  Favorite.belongsTo(Post, { foreignKey: 'post_id', as: 'post' });
  
  User.hasMany(Like, { foreignKey: 'user_id', as: 'likes' });
  Like.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  Post.hasMany(Like, { foreignKey: 'post_id', as: 'likes' });
  Like.belongsTo(Post, { foreignKey: 'post_id', as: 'post' });
  
  // 开发环境自动对齐表结构，新增/修改列（生产环境建议使用迁移脚本）
  // 使用保守的同步设置，只添加缺失的列，不修改现有结构
  await sequelize.sync({ force: false, alter: false });
}

module.exports = {
  sequelize,
  initDatabaseConnection,
  User,
  Club,
  ClubMember,
  Event,
  EventSignup,
  Message,
  Post,
  Reply,
  Favorite,
  Like,
  Invitation
};


