// Copy for the Nora chat (owner-approved brief, 2026-12-21). Whole sentences only.

export const NORA_TITLE = 'Nora';
export const NORA_GREETING =
  'Hi, I’m Nora, Bookhushly’s assistant. Ask me about bookings, payments or your account. I can’t see your bookings, but I can get you to a person who can.';
export const NORA_LABEL = 'Nora';
export const AGENT_LABEL = 'Bookhushly support';
export const TALK_TO_PERSON = 'Talk to a person';
/** Sent through the route when there's no conversation yet, to create one for the handoff. */
export const HANDOFF_MESSAGE = 'I’d like to talk to a person';
export const WAITING_LINE = 'Waiting for a person. Replies appear here.';
export const HUMAN_LINE = 'You’re talking to Bookhushly support';
export const CLOSED_LINE = 'This chat was closed. Send a message to start a new one.';
export const LIMIT_LINE = 'You can send more in an hour, or talk to a person.';
export const NORA_UNREACHABLE = 'Couldn’t reach Nora. Try again.';
export const SUPPORT_UNREACHABLE = 'Couldn’t reach support. Try again.';
export const NOT_SENT = 'Not sent';
export const TRY_AGAIN = 'Try again';
export const LIVE_PAUSED = 'Live updates paused';
export const TYPING = 'Nora is typing…';
/** Said by VoiceOver (no ellipsis read out). */
export const TYPING_SPOKEN = 'Nora is typing';
export const COMPOSER_LABEL = 'Message';
export const COMPOSER_PLACEHOLDER = 'Ask Nora a question';
export const SEND = 'Send';
export const LOAD_FAILED_TITLE = 'Couldn’t load your chat';
export const LOAD_FAILED_MESSAGE = 'Check your connection and try again.';
export const SIGNED_OUT_HEADING = 'Sign in to chat with Nora';
export const CHAT_WITH_NORA = 'Chat with Nora';
export const NEED_HELP = 'Need help?';
/** The website's published support line (Contact, Help, Terms and Privacy). */
export const SUPPORT_PHONE = '02013309098';
export const CALL_SUPPORT = 'Call 0201 330 9098';
/** On a button, where the number doesn't fit. */
export const CALL_SUPPORT_SHORT = 'Call support';
export const SUPPORT_EMAIL = 'support@bookhushly.com';
export const EMAIL_SUPPORT = `Or email ${SUPPORT_EMAIL}`;
/** Under the greeting, and above the composer until the first message is sent. */
export const AI_NOTICE =
  'Replies come from an AI assistant. Don’t share card details or passwords.';
/** Asked once, before the first chat. */
export const CONSENT_TITLE = 'Before you chat with Nora';
// Both are true of the web's chat route: the model call goes through PostHog's wrapper, which keeps
// the text against the account (`lib/posthog-server.js`, `privacyMode: false`).
export const CONSENT_LINES = [
  'Nora is an AI assistant. What you write in the chat is sent to two companies outside Bookhushly: our AI provider, which writes the answers, and our analytics provider, which keeps a record of the chat.',
  'Don’t share card details, passwords or your NIN. You can ask for a person in the chat at any time.',
];
export const CONSENT_AGREE = 'Agree and chat';
export const EMAIL_INSTEAD = 'Email us instead';
export const sendingLabel = (text: string) => `Sending: ${text}`;
export const noraSaid = (text: string) => `${NORA_LABEL}: ${text}`;
export const supportSaid = (text: string) => `${AGENT_LABEL}: ${text}`;
export const AI_PROVIDER_NOTE = 'Chats with Nora go to our AI provider and our analytics provider.';
export const HELP_CENTRE = 'Help centre';
/** A message to a person that wasn't stored because the chat went back to Nora. */
export const CHAT_CHANGED = 'This chat is back with Nora. Try again to ask her.';
/** Nora is switched off on the server (`feature_off`): above the composer. */
export const OFF_LINE = 'Nora isn’t answering right now. You can still talk to a person.';
/** The status line while a person has the chat, when the server names them. */
export const helpingLine = (name: string) => `${name} from Bookhushly is helping you.`;
