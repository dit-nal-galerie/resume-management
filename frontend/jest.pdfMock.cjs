module.exports = {
  GlobalWorkerOptions: {},
  getDocument: () => ({
    promise: Promise.reject(new Error('PDF.js is mocked')),
    destroy: () => {},
  }),
};
