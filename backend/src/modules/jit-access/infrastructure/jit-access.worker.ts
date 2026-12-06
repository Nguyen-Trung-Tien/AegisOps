import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Job } from 'bullmq';
import nodemailer from 'nodemailer';
import { DOMAIN_EVENTS } from '@/modules/events/domain/workspace-events.types';
import {
  JIT_ACCESS_REPOSITORY,
  type JitAccessRepositoryPort,
} from '../application/ports/jit-access.repository.port';
import {
  type BreakGlassAlertEmailProps,
  renderBreakGlassAlertEmail,
} from './break-glass-alert.email';

export const JIT_ACCESS_QUEUE = 'jit-access';

export const JIT_JOB_NAMES = {
  ACTIVATE_GRANT: 'activate-grant',
  EXPIRE_GRANT: 'expire-grant',
  SEND_BREAK_GLASS_EMAIL: 'send-break-glass-email',
} as const;

export interface GrantLifecycleJobData {
  readonly grantId: string;
  readonly workspaceId: string;
}

export interface SendBreakGlassEmailJobData {
  readonly workspaceId: string;
  readonly recipients: ReadonlyArray<{ email: string; fullName: string }>;
  readonly emailProps: BreakGlassAlertEmailProps;
}

@Injectable()
@Processor(JIT_ACCESS_QUEUE)
export class JitAccessWorker extends WorkerHost {
  private readonly logger = new Logger(JitAccessWorker.name);

  constructor(
    @Inject(JIT_ACCESS_REPOSITORY)
    private readonly repo: JitAccessRepositoryPort,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {
    super();
  }

  async process(
    job: Job<GrantLifecycleJobData | SendBreakGlassEmailJobData>,
  ): Promise<unknown> {
    switch (job.name) {
      case JIT_JOB_NAMES.ACTIVATE_GRANT: {
        const data = job.data as GrantLifecycleJobData;
        const activated = await this.repo.activateScheduledGrant(data.grantId);
        if (activated) {
          this.logger.log({
            msg: 'Activated scheduled JIT grant',
            jobId: job.id,
            grantId: activated.id,
          });
          this.eventEmitter.emit(DOMAIN_EVENTS.SSE_WORKSPACE, {
            workspaceId: activated.workspaceId,
            type: 'jit.activated',
            payload: {
              grantId: activated.id,
              userId: activated.userId,
              assetCode: activated.assetCode,
            },
          });
        }
        return { activated: Boolean(activated) };
      }

      case JIT_JOB_NAMES.EXPIRE_GRANT: {
        const data = job.data as GrantLifecycleJobData;
        const expired = await this.repo.expireActiveGrant(data.grantId);
        if (expired) {
          this.logger.log({
            msg: 'Expired active JIT grant',
            jobId: job.id,
            grantId: expired.id,
          });
          this.eventEmitter.emit(DOMAIN_EVENTS.SSE_WORKSPACE, {
            workspaceId: expired.workspaceId,
            type: 'jit.expired',
            payload: {
              grantId: expired.id,
              userId: expired.userId,
              assetCode: expired.assetCode,
            },
          });
        }
        return { expired: Boolean(expired) };
      }

      case JIT_JOB_NAMES.SEND_BREAK_GLASS_EMAIL: {
        const data = job.data as SendBreakGlassEmailJobData;
        if (data.recipients.length === 0) {
          return { sent: 0 };
        }
        const host = this.configService.get<string>('SMTP_HOST') ?? 'localhost';
        const port = this.configService.get<number>('SMTP_PORT') ?? 1025;
        const from =
          this.configService.get<string>('MAIL_FROM') ??
          'noreply@aegisops.local';

        const transporter = nodemailer.createTransport({
          host,
          port,
          secure: false,
        });

        const { html, text } = await renderBreakGlassAlertEmail(data.emailProps);
        await transporter.sendMail({
          from,
          to: data.recipients.map((r) => r.email).join(', '),
          subject: `[AEGISOPS ALERT] Break-Glass ADMIN Access on ${data.emailProps.assetCode}`,
          html,
          text,
        });

        this.logger.log({
          msg: 'Sent Break-Glass alert email',
          jobId: job.id,
          recipientCount: data.recipients.length,
        });
        return { sent: data.recipients.length };
      }

      default:
        return null;
    }
  }
}
