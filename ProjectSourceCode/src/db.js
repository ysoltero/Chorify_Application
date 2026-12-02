const pgp = require('pg-promise')();

const dbConfig = {
  host: process.env.POSTGRES_HOST || 'localhost',
  port: Number(process.env.POSTGRES_PORT) || 5432,
  database: process.env.POSTGRES_DB || 'chorify',
  user: process.env.POSTGRES_USER || 'chorify',
  password: process.env.POSTGRES_PASSWORD || 'chorify_dev_password',
};

const db = pgp(dbConfig);

module.exports = db;