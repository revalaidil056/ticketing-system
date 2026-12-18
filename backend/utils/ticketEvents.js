const { EventEmitter } = require('events');

const events = new EventEmitter();
events.setMaxListeners(0);

function publishTicketUpdate(ticketId) {
  events.emit(String(ticketId));
}

function subscribeToTicket(ticketId, listener) {
  const key = String(ticketId);
  events.on(key, listener);
  return () => events.off(key, listener);
}

module.exports = { publishTicketUpdate, subscribeToTicket };
