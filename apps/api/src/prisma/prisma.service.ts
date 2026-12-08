import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

export type Tx = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    await this.$connect();
    // Prisma connects to MongoDB lazily, so $connect() succeeds even when no server is up.
    // Ping once to report the real state. Don't block startup: the API recovers when MongoDB starts.
    try {
      await this.$runCommandRaw({ ping: 1 });
      this.logger.log('Connected to MongoDB');
    } catch {
      this.logger.warn(
        'MongoDB is not reachable. Start it with `npm run db` (from the repo root), then retry. Requests will fail until it is up.',
      );
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Next value of a named, atomically incremented sequence (MRNs, invoice numbers).
   * Retries once if two requests race to create the counter document.
   */
  async nextSequence(name: string, client: Tx | PrismaClient = this): Promise<number> {
    const run = () =>
      client.counter.upsert({
        where: { id: name },
        create: { id: name, seq: 1 },
        update: { seq: { increment: 1 } },
      });
    try {
      return (await run()).seq;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return (await run()).seq;
      throw e;
    }
  }

  /**
   * Writes a lock document inside a transaction. Two concurrent transactions that
   * touch the same lock conflict in MongoDB, so one of them aborts (P2034) instead
   * of both passing a read-then-write check such as double-booking detection.
   */
  async lock(tx: Tx, key: string) {
    await tx.counter.upsert({
      where: { id: `lock:${key}` },
      create: { id: `lock:${key}`, seq: 1 },
      update: { seq: { increment: 1 } },
    });
  }
}
