// Messages deliberately contain no account identifier or credential.
const storageKey = 'resume-session-change';
const changeEvent = 'resume-session-change-event';
// An emergency latch is never completed or recovered in this document.
const emergencyId = 'secure-session-coordination-unavailable';

type Message = {
  id: string;
  phase: 'start' | 'end';
  nonce: string;
  locked?: boolean;
  outcome?: 'logout';
};
let generation = 0;
const pending = new Map<string, boolean>();
const seen = new Set<string>();
const completed = new Set<string>();
let channel: BroadcastChannel | undefined;

export class SessionCoordinationError extends Error {
  constructor() {
    super('Secure session coordination unavailable');
    this.name = 'SessionCoordinationError';
  }
}

function receive(message: Message) {
  if (
    !message ||
    typeof message.id !== 'string' ||
    typeof message.nonce !== 'string' ||
    (message.phase !== 'start' && message.phase !== 'end') ||
    seen.has(message.nonce)
  )
    return;
  if (message.id === emergencyId && message.phase !== 'start') return;
  seen.add(message.nonce);
  if (seen.size > 200) seen.clear();
  if (completed.has(message.id)) return;
  if (message.phase === 'start') {
    pending.set(message.id, message.id !== emergencyId && message.locked === true);
  } else {
    pending.delete(message.id);
    completed.add(message.id);
    if (completed.size > 200) completed.clear();
  }
  generation++;
  window.dispatchEvent(
    new CustomEvent(changeEvent, {
      detail: message.phase === 'end' && message.outcome === 'logout' ? 'logout' : undefined,
    })
  );
}

try {
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(storageKey);
    channel.onmessage = (event: MessageEvent<Message>) => receive(event.data);
  }
} catch {
  // Storage events may still be available.
}
window.addEventListener('storage', (event) => {
  if (event.key !== storageKey || !event.newValue) return;
  try {
    receive(JSON.parse(event.newValue) as Message);
  } catch {
    // Ignore malformed messages.
  }
});

function secureTransitionId(): string {
  const crypto = globalThis.crypto;

  if (!crypto) throw new SessionCoordinationError();
  if (typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID();
    } catch {
      // Some environments expose randomUUID without a usable implementation.
    }
  }
  if (typeof crypto.getRandomValues !== 'function') throw new SessionCoordinationError();
  let bytes: Uint8Array;

  try {
    bytes = crypto.getRandomValues(new Uint8Array(16));
  } catch {
    throw new SessionCoordinationError();
  }

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Best effort only: successful platform calls do not acknowledge receipt by other tabs.
function publish(
  id: string,
  phase: Message['phase'],
  locked: boolean,
  outcome?: Message['outcome']
): boolean {
  const message = { id, phase, locked, nonce: `${id}:${phase}`, ...(outcome && { outcome }) };
  let available = false;

  receive(message);
  try {
    if (channel) {
      channel.postMessage(message);
      available = true;
    }
  } catch {
    // Try storage too.
  }
  if (id === emergencyId) {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Still attempt to publish through storage below.
    }
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(message));
    available = true;
  } catch {
    // A successful BroadcastChannel post may still be available.
  }

  return available;
}

export async function beginSessionChange(): Promise<(outcome?: 'logout') => void> {
  let id: string;

  try {
    id = secureTransitionId();
  } catch (error) {
    // No auth request is sent. Peers that receive this signal fail closed until reload.
    publish(emergencyId, 'start', false);
    throw error;
  }
  let release: (() => void) | undefined;
  let locked = false;

  if (navigator.locks) {
    locked = await new Promise<boolean>((resolve) => {
      void Promise.resolve()
        .then(() =>
          navigator.locks.request(`resume-session-${id}`, async () => {
            await new Promise<void>((done) => {
              release = done;
              resolve(true);
            });
          })
        )
        .catch(() => resolve(false));
    });
  }
  if (!publish(id, 'start', locked)) {
    release?.();
    publish(emergencyId, 'start', false);
    throw new SessionCoordinationError();
  }

  return (outcome) => {
    if (!publish(id, 'end', locked, outcome)) publish(emergencyId, 'start', false);
    release?.();
  };
}

export function sessionGeneration() {
  return generation;
}
export function sessionChangePending() {
  return pending.size > 0;
}
export function emergencySessionPending() {
  return pending.has(emergencyId);
}
export function recheckSession() {
  generation++;
  window.dispatchEvent(new Event(changeEvent));
}
/** A free Web Lock proves that the originating context no longer holds the transition. */
export async function recoverAbandonedSessionChanges() {
  if (!navigator.locks) return;
  await Promise.all(
    [...pending]
      .filter(([, locked]) => locked)
      .map(async ([id]) => {
        try {
          await navigator.locks.request(`resume-session-${id}`, { ifAvailable: true }, (lock) => {
            if (!lock || !pending.has(id)) return;
            pending.delete(id);
            completed.add(id);
            recheckSession();
          });
        } catch {
          // Never assume an unavailable lock service means the transition has finished.
        }
      })
  );
}
export function subscribeSessionChanges(listener: (outcome?: 'logout') => void) {
  const handle = (event: Event) => listener((event as CustomEvent<'logout' | undefined>).detail);

  window.addEventListener(changeEvent, handle);

  return () => window.removeEventListener(changeEvent, handle);
}
