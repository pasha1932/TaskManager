import { prisma } from '../shared/db.js';
import { logger } from '../shared/logger.js';

const DAY_MS = 24 * 60 * 60 * 1000;
export const KEEP_REVOKED_DAYS = 30;

export async function cleanupRefreshTokens(now = new Date()) {
  const { count } = await prisma.refreshToken.deleteMany({
    where: {
      OR: [
        { expiresAt: { lt: now } },
        { revokedAt: { lt: new Date(now.getTime() - KEEP_REVOKED_DAYS * DAY_MS) } },
      ],
    },
  });
  logger.info({ count }, 'refresh tokens cleaned up');
  return { count };
}
