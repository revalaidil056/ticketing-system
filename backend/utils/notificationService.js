const notificationModel = require('../models/notificationModel');

async function notifyUsers(userIds, notification, actorId) {
  const recipients = [...new Set(userIds
    .filter((userId) => userId !== null && userId !== undefined)
    .map(String))]
    .filter((userId) => userId !== String(actorId));

  for (const userId of recipients) {
    try {
      await notificationModel.createForUser({ ...notification, userId });
    } catch (error) {
      console.error(
        `Notification insert failed for user ${userId}, ticket ${notification.ticketId}:`,
        error.message
      );
    }
  }
}

module.exports = { notifyUsers };
