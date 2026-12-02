const Notification = require('../models/Notification');

const create = async (userId, type, title, message, entityType, entityId) => {
  try {
    await Notification.create({ userId, type, title, message, entityType, entityId });
  } catch (err) {
    console.error('Notification creation failed:', err.message);
  }
};

module.exports = { create };
