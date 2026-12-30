import {
  clearFilePickerFocus,
  consumeFilePickerFocus,
  finishFilePicker,
  startFilePicker,
} from '../filePickerFocus';

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  clearFilePickerFocus();
  document.body.replaceChildren();
  jest.useRealTimers();
});

it('consumes only one focus and never suppresses a later focus', () => {
  const input = document.createElement('input');

  document.body.append(input);
  startFilePicker(input);
  expect(consumeFilePickerFocus()).toBe(true);
  expect(consumeFilePickerFocus()).toBe(false);
});

it('expires without a return and after a completion without focus', () => {
  const input = document.createElement('input');

  document.body.append(input);
  startFilePicker(input);
  jest.advanceTimersByTime(60_000);
  expect(consumeFilePickerFocus()).toBe(false);
  startFilePicker(input);
  finishFilePicker(input);
  jest.advanceTimersByTime(500);
  expect(consumeFilePickerFocus()).toBe(false);
});

it('does not consume focus after the picker is disconnected or invalidated', () => {
  const input = document.createElement('input');

  document.body.append(input);
  startFilePicker(input);
  input.remove();
  expect(consumeFilePickerFocus()).toBe(false);
  document.body.append(input);
  startFilePicker(input);
  clearFilePickerFocus();
  expect(consumeFilePickerFocus()).toBe(false);
});
