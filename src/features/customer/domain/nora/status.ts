// A support conversation's status as the screen shows it.

export const CONVERSATION_STATUSES = ['bot', 'pending_human', 'active_human', 'resolved'] as const;
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];

/** bot: Nora answers · waiting: handed off, no agent yet · human: an agent has it · closed. */
export type ChatPhase = 'bot' | 'waiting' | 'human' | 'closed';

/** `null`: no conversation yet, which Nora answers. */
export function phaseOf(status: ConversationStatus | null): ChatPhase {
  switch (status) {
    case null:
    case 'bot':
      return 'bot';
    case 'pending_human':
      return 'waiting';
    case 'active_human':
      return 'human';
    case 'resolved':
      return 'closed';
  }
}

/**
 * Where a message goes. With a person, straight into the conversation so the bot never answers
 * over the agent; closed sends through the route, which starts a new conversation.
 */
export function sendsVia(phase: ChatPhase): 'route' | 'insert' {
  switch (phase) {
    case 'bot':
    case 'closed':
      return 'route';
    case 'waiting':
    case 'human':
      return 'insert';
  }
}

export function canHandOff(phase: ChatPhase): boolean {
  return phase === 'bot';
}
