import type { Logger } from 'pino';
import type { Membership } from '../generated/prisma/client.js';
import type { LoadedTask } from '../modules/tasks/tasks.service.js';
export type CurrentMembership = Pick<Membership, 'userId' | 'workspaceId' | 'role'>;
declare global {
  namespace Express {
    interface Locals {
      userId: string;
      membership: CurrentMembership;
      task: LoadedTask;
      requestId: string;
      log: Logger
    }
  }
}

export {};
