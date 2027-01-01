import { beginSessionChange, emergencySessionPending } from '../sessionChanges';

it('fails closed if both coordination transports fail when the transition ends', async () => {
  const finish = await beginSessionChange();
  const write = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('storage blocked');
  });

  finish();
  expect(emergencySessionPending()).toBe(true);
  write.mockRestore();
});
