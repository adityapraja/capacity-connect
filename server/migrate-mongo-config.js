import 'dotenv/config';

const config = {
  mongodb: {
    url: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/capacity_connect',
    options: {},
  },
  migrationsDir: 'migrations',
  changelogCollectionName: 'changelog',
  migrationFileExtension: '.js',
  useFileHash: false,
  moduleSystem: 'esm',
};

export default config;
