import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import {
  TECH_DEBT_REPOSITORY,
  type TechDebtRepositoryPort,
} from '../application/ports/tech-debt.repository.port';
import { CompoundWorkspaceInterestUseCase } from '../application/use-cases/tech-debt.use-cases';

export const COMPOUNDING_INTEREST_QUEUE = 'compounding-interest';

export interface CompoundingJobData {
  workspaceId?: string;
  weekIndex?: number;
  requestId?: string;
}

function getIsoWeekKey(date: Date): string {
  const utc = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

@Processor(COMPOUNDING_INTEREST_QUEUE)
@Injectable()
export class CompoundingInterestWorker
  extends WorkerHost
  implements OnModuleInit
{
  private readonly logger = new Logger(CompoundingInterestWorker.name);

  constructor(
    @InjectQueue(COMPOUNDING_INTEREST_QUEUE)
    private readonly queue: Queue<CompoundingJobData>,
    @Inject(TECH_DEBT_REPOSITORY)
    private readonly repo: TechDebtRepositoryPort,
    private readonly compoundWorkspace: CompoundWorkspaceInterestUseCase,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.queue.upsertJobScheduler(
        'weekly-compounding-interest',
        { pattern: '0 0 * * 1', tz: 'UTC' },
        {
          name: 'compound-all-workspaces',
          data: {},
        },
      );
    } catch (error) {
      this.logger.warn(
        `Could not register BullMQ repeatable schedule (Redis may be offline in test): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async process(job: Job<CompoundingJobData>): Promise<void> {
    const isoWeek = getIsoWeekKey(new Date());
    const targetWorkspaces = job.data.workspaceId
      ? [job.data.workspaceId]
      : await this.repo.listActiveWorkspaceIds();

    for (const workspaceId of targetWorkspaces) {
      const idempotentKey = `interest-calc-${workspaceId}-${isoWeek}`;
      this.logger.log({
        msg: 'Running compounding interest calculation',
        jobId: job.id,
        idempotentKey,
        workspaceId,
      });

      await this.compoundWorkspace.execute({
        workspaceId,
        weekIndex: job.data.weekIndex,
        requestId: job.data.requestId ?? idempotentKey,
      });
    }
  }

  async runNowForWorkspace(params: {
    workspaceId: string;
    weekIndex?: number;
    requestId?: string;
  }) {
    return this.compoundWorkspace.execute(params);
  }
}
