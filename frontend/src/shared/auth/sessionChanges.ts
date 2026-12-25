// Messages deliberately contain no account identifier or credential.
const storageKey = 'resume-session-change';
const changeEvent = 'resume-session-change-event';

type Message = { id: string; phase: 'start' | 'end'; nonce: string; locked?: boolean };
let generation = 0;
const pending = new Map<string, boolean>();
const seen = new Set<string>();
const completed = new Set<string>();
let channel: BroadcastChannel | undefined;

function receive(message: Message) {
  if (
    !message ||
    typeof message.id !== 'string' ||
    typeof message.nonce !== 'string' ||
    (message.phase !== 'start' && message.phase !== 'end') ||
    seen.has(message.nonce)
  )
    return;
  seen.add(message.nonce);
  if (seen.size > 200) seen.clear();
  if (completed.has(message.id)) return;
  if (message.phase === 'start') {
    pending.set(message.id, message.locked === true);
  } else {
    pending.delete(message.id);
    completed.add(message.id);
    if (completed.size > 200) completed.clear();
  }
  generation++;
  window.dispatchEvent(new Event(changeEvent));
}

try {
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(storageKey);
    channel.onmessage = (event: MessageEvent<Message>) => receive(event.data);
  }
} catch {
  // Storage events and focus revalidation remain available.
}
window.addEventListener('storage', (event) => {
  if (event.key !== storageKey || !event.newValue) return;
  try {
    receive(JSON.parse(event.newValue) as Message);
  } catch {
    // Ignore malformed messages.
  }
});

function publish(id: string, phase: Message['phase'], locked: boolean) {
  const message = { id, phase, locked, nonce: `${Date.now()}-${Math.random()}` };

  receive(message);
  try {
    channel?.postMessage(message);
  } catch {
    /* focus is the fallback */
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(message));
  } catch {
    /* focus is the fallback */
  }
}

export async function beginSessionChange(): Promise<() => void> {
  const id = `${Date.now()}-${Math.random()}`;
  let release: (() => void) | undefined;
  let locked = false;

  if (navigator.locks) {
    locked = await new Promise<boolean>((resolve) => {
      try {
        void navigator.locks
          .request(`resume-session-${id}`, async () => {
            await new Promise<void>((done) => {
              release = done;
              resolve(true);
            });
          })
          .catch(() => resolve(false));
      } catch {
        resolve(false);
      }
    });
  }
  publish(id, 'start', locked);

  return () => {
    publish(id, 'end', locked);
    release?.();
  };
}

export function sessionGeneration() {
  return generation;
}
export function sessionChangePending() {
  return pending.size > 0;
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
export function subscribeSessionChanges(listener: () => void) {
  window.addEventListener(changeEvent, listener);

  return () => window.removeEventListener(changeEvent, listener);
}
