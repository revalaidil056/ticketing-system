const { EventEmitter } = require('events');

const events = new EventEmitter();
events.setMaxListeners(0);
const internalEvents = new EventEmitter();
internalEvents.setMaxListeners(0);

function publishTicketUpdate(ticketId, internalEvent) {
  events.emit(String(ticketId));
  if (internalEvent) {
    internalEvents.emit('ticket', {
      type: internalEvent.type,
      ticket_id: Number(ticketId),
      needs_reply: Boolean(internalEvent.needs_reply)
    });
  }
}

function subscribeToTicket(ticketId, listener) {
  const key = String(ticketId);
  events.on(key, listener);
  return () => events.off(key, listener);
}

function subscribeToInternalTicketEvents(listener) {
  internalEvents.on('ticket', listener);
  return () => internalEvents.off('ticket', listener);
}

module.exports = { publishTicketUpdate, subscribeToTicket, subscribeToInternalTicketEvents };
