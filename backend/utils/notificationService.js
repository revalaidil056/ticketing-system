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

async function notifyPendingValidationSummary() {
  try {
    await notificationModel.upsertPendingValidationSummary();
  } catch (error) {
    console.error('Pending validation summary notification failed:', error.message);
  }
}

async function notifyReporterReply({ ticketId, ticketNumber, reporterName, assignedTo }) {
  try {
    const assignedUser = assignedTo ? await notificationModel.getActiveUser(assignedTo) : null;
    const recipients = assignedUser
      ? [assignedUser]
      : await notificationModel.listActiveAdmins();
    const name = String(reporterName || '').trim() || 'Pelapor';
    const message = `${name} membalas ${ticketNumber} (pesan terbaru)`;
    for (const recipient of recipients) {
      await notificationModel.upsertReporterReply({
        userId: recipient.id,
        ticketId,
        title: 'Balasan pelapor',
        message,
        targetUrl: `/tickets/${ticketId}`
      });
    }
  } catch (error) {
    console.error(`Reporter reply notification failed for ticket ${ticketId}:`, error.message);
  }
}

module.exports = { notifyUsers, notifyPendingValidationSummary, notifyReporterReply };
