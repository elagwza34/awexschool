export const messagesPath = "/messages";

const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function conversationSelection({ thread, ticket }: { thread?: unknown; ticket?: unknown }) {
  const validThread = typeof thread === "string" && uuidPattern.test(thread) ? thread.toLowerCase() : undefined;
  const validTicket = typeof ticket === "string" && uuidPattern.test(ticket) ? ticket.toLowerCase() : undefined;
  return validTicket ? { thread: undefined, ticket: validTicket } : { thread: validThread, ticket: undefined };
}

export function conversationHref(query: Parameters<typeof conversationSelection>[0]) {
  const { thread, ticket } = conversationSelection(query);
  return ticket ? `${messagesPath}?ticket=${ticket}` : thread ? `${messagesPath}?thread=${thread}` : messagesPath;
}
