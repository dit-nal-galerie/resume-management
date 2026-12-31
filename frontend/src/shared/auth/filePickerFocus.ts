// A picker return is indistinguishable from some other focus changes. This
// exception is deliberately one-shot and bounded; it never suppresses a
// delivered session-change notification.
const maximumPickerMs = 60_000;
const completionGraceMs = 500;
let picker: { input: HTMLInputElement; deadline: number; timer: number } | undefined;

export function clearFilePickerFocus(input?: HTMLInputElement) {
  if (!picker || (input && picker.input !== input)) return;
  window.clearTimeout(picker.timer);
  picker = undefined;
}

export function startFilePicker(input: HTMLInputElement) {
  clearFilePickerFocus();
  picker = {
    input,
    deadline: Date.now() + maximumPickerMs,
    timer: window.setTimeout(() => clearFilePickerFocus(input), maximumPickerMs),
  };
}

export function finishFilePicker(input: HTMLInputElement) {
  if (!picker || picker.input !== input) return;
  window.clearTimeout(picker.timer);
  picker.deadline = Math.min(picker.deadline, Date.now() + completionGraceMs);
  picker.timer = window.setTimeout(() => clearFilePickerFocus(input), completionGraceMs);
}

export function consumeFilePickerFocus() {
  const active = picker;

  clearFilePickerFocus();

  return !!active && active.input.isConnected && Date.now() < active.deadline;
}
