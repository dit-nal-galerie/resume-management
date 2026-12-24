import { act, renderHook } from '@testing-library/react';
import { useStatusSelection } from '../useStatusSelection';

it('retains the open snapshot through updates and captures a fresh baseline on reopening', () => {
  const { result, rerender } = renderHook(
    ({ open, id, status }) => useStatusSelection(open, id, status),
    { initialProps: { open: true, id: 1, status: 1 } }
  );

  act(() => result.current.setSelectedState(3));
  rerender({ open: true, id: 1, status: 2 });
  expect(result.current.baseline).toBe(1);
  expect(result.current.selectedState).toBe(3);
  rerender({ open: false, id: 1, status: 2 });
  rerender({ open: true, id: 1, status: 2 });
  expect(result.current.baseline).toBe(2);
  expect(result.current.selectedState).toBe(2);
  rerender({ open: true, id: 2, status: 4 });
  expect(result.current.baseline).toBe(4);
  expect(result.current.selectedState).toBe(4);
});
