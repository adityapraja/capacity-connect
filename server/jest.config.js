export default {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['**/src/**/*.test.js', '**/tests/**/*.test.js'],
  verbose: true,
  setupFilesAfterEnv: ['<rootDir>/tests/setup.js'],
  testTimeout: 10000,
};
