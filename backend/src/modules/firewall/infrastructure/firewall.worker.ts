import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Job } from 'bullmq';
import nodemailer from 'nodemailer';
import { DOMAIN_EVENTS } from '@/modules/events/domain/workspace-events.types';
import {
  FIREWALL_REPOSITORY,
  type FirewallRepositoryPort,
} from '../application/ports/firewall.repository.port';
import {
  type DigestBatchEmailProps,
  renderDigestBatchEmail,
} from './digest-batch.email';

export const FIREWALL_QUEUE = 'firewall';

export const FIREWALL_JOB_NAMES = {
  EXPIRE_FOCUS: 'expire-focus',
  SEND_DIGEST_EMAIL: 'send-digest-email',
} as const;

export interface ExpireFocusJobData {
  readonly sessionId: string;
  readonly workspaceId: string;
  readonly userId: string;
}

export interface SendDigestEmailJobData {
  readonly workspaceId: string;
  readonly recipientEmail: string;
  readonly emailProps: DigestBatchEmailProps;
}

@Injectable()
@Processor(FIREWALL_QUEUE)
export class FirewallWorker extends WorkerHost {
  private readonly logger = new Logger(FirewallWorker.name);

  constructor(
    @Inject(FIREWALL_REPOSITORY)
    private readonly repo: FirewallRepositoryPort,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {
    super();
  }

  async process(
    job: Job<ExpireFocusJobData | SendDigestEmailJobData>,
  ): Promise<unknown> {
    switch (job.name) {
      case FIREWALL_JOB_NAMES.EXPIRE_FOCUS: {
        const data = job.data as ExpireFocusJobData;
        const result = await this.repo.endFocusSession({
          workspaceId: data.workspaceId,
          userId: data.userId,
          sessionId: data.sessionId,
          actorId: null,
          requestId: `job_${job.id ?? 'expire-focus'}`,
        });

        if (result.session) {
          this.logger.log({
            msg: 'Expired Deep Work focus session & flushed digest',
            jobId: job.id,
            sessionId: result.session.id,
            flushedCount: result.flushedInterrupts.length,
          });

          this.eventEmitter.emit(DOMAIN_EVENTS.SSE_WORKSPACE, {
            workspaceId: data.workspaceId,
            type: 'digest.delivered',
            payload: {
              userId: data.userId,
              sessionId: result.session.id,
              count: result.flushedInterrupts.length,
            },
          });

          if (result.flushedInterrupts.length > 0 && result.userEmail) {
            await this.sendDigestEmail({
              workspaceId: data.workspaceId,
              recipientEmail: result.userEmail,
              emailProps: {
                recipientName: result.userFullName,
                endedAtIso: new Date().toISOString(),
                items: result.flushedInterrupts.map((item) => ({
                  id: item.id,
                  senderName: item.senderName,
                  priority: item.priority,
                  title: item.title,
                  contextUrl: item.contextUrl,
                  createdAtIso: item.createdAt.toISOString(),
                })),
              },
            });
          }
        }
        return {
          ended: Boolean(result.session),
          flushedCount: result.flushedInterrupts.length,
        };
      }

      case FIREWALL_JOB_NAMES.SEND_DIGEST_EMAIL: {
        const data = job.data as SendDigestEmailJobData;
        await this.sendDigestEmail(data);
        return { sent: true };
      }

      default:
        return { ignored: true };
    }
  }

  private async sendDigestEmail(data: SendDigestEmailJobData): Promise<void> {
    const smtpHost = this.configService.get<string>('SMTP_HOST') ?? 'localhost';
    const smtpPort = this.configService.get<number>('SMTP_PORT') ?? 1025;
    const smtpFrom =
      this.configService.get<string>('SMTP_FROM') ?? 'aegisops@local.dev';

    const { html, text } = await renderDigestBatchEmail(data.emailProps);
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: false,
    });

    await transporter.sendMail({
      from: smtpFrom,
      to: data.recipientEmail,
      subject: `[AegisOps Digest] ${data.emailProps.items.length} request(s) from your Deep Work session`,
      html,
      text,
    });
  }
}
