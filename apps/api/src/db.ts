import { PrismaClient } from '@prisma/client';
import { config } from './config';

// Ensure the datasource URL is set even without a .env file.
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = config.databaseUrl;
}

export const prisma = new PrismaClient();
