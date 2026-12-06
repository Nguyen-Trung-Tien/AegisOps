import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { FIREWALL_REPOSITORY } from './application/ports/firewall.repository.port';
import {
  CreateInterruptUseCase,
  EndFocusSessionUseCase,
  FlagAbuseUseCase,
  GetMyFocusStatusUseCase,
  ListInterruptsUseCase,
  ListMemberFocusStatusesUseCase,
  StartFocusSessionUseCase,
  UpdateInterruptStatusUseCase,
} from './application/use-cases/firewall.use-cases';
import { DrizzleFirewallRepository } from './infrastructure/drizzle-firewall.repository';
import {
  FIREWALL_QUEUE,
  FirewallWorker,
} from './infrastructure/firewall.worker';
import { FirewallController } from './presentation/firewall.controller';

@Module({
  imports: [
    BullModule.registerQueue({
      name: FIREWALL_QUEUE,
    }),
  ],
  controllers: [FirewallController],
  providers: [
    {
      provide: FIREWALL_REPOSITORY,
      useClass: DrizzleFirewallRepository,
    },
    GetMyFocusStatusUseCase,
    ListMemberFocusStatusesUseCase,
    StartFocusSessionUseCase,
    EndFocusSessionUseCase,
    ListInterruptsUseCase,
    CreateInterruptUseCase,
    UpdateInterruptStatusUseCase,
    FlagAbuseUseCase,
    FirewallWorker,
  ],
})
export class FirewallModule {}
