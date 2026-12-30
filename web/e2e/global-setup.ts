import { execSync } from 'node:child_process';
import path from 'node:path';
import { apiEnv } from '../playwright.config';

export default function globalSetup() {
  execSync('npx prisma migrate deploy', {
    cwd: path.join(__dirname, '../../api'),
    env: { ...process.env, DATABASE_URL: apiEnv.DATABASE_URL },
    stdio: 'inherit',
  });
}
