import type {
  AssetStatus,
  TechDebtStatus,
} from '@/infrastructure/database/schema';

export const TECH_DEBT_REPOSITORY = Symbol('TECH_DEBT_REPOSITORY');

export interface TechDebtRecord {
  id: string;
  workspaceId: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  assetStatus: AssetStatus;
  assetDebtCeilingHours: string;
  title: string;
  description: string;
  prUrl: string;
  principalHours: string;
  weeklyInterestRate: string;
  accruedHours: string;
  status: TechDebtStatus;
  createdBy: string;
  createdByName: string;
  approvedPayoffBy: string | null;
  refactorPrUrl: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DebtInterestLogRecord {
  id: string;
  debtEntryId: string;
  weekIndex: number;
  previousHours: string;
  interestAdded: string;
  newTotalHours: string;
  calculatedAt: Date;
}

export interface ListTechDebtsFilter {
  workspaceId: string;
  assetId?: string;
  status?: TechDebtStatus;
  search?: string;
  page: number;
  limit: number;
}

export interface CreateTechDebtInput {
  workspaceId: string;
  assetId: string;
  title: string;
  description: string;
  prUrl: string;
  principalHours: string;
  weeklyInterestRate: string;
  actorId: string;
  requestId: string;
}

export interface CreateTechDebtResult {
  entry: TechDebtRecord;
  assetFrozenEvent: {
    workspaceId: string;
    assetId: string;
    assetCode: string;
    currentDebtHours: string;
    debtCeilingHours: string;
  } | null;
}

export interface SubmitPayoffPrInput {
  workspaceId: string;
  debtId: string;
  refactorPrUrl: string;
  version: number;
  actorId: string;
  requestId: string;
}

export interface ApprovePayoffInput {
  workspaceId: string;
  debtId: string;
  refactorPrUrl?: string;
  version: number;
  actorId: string;
  requestId: string;
}

export interface WaiveDebtInput {
  workspaceId: string;
  debtId: string;
  reason?: string;
  version: number;
  actorId: string;
  requestId: string;
}

export interface PayoffOrWaiveResult {
  entry: TechDebtRecord;
  assetUnfrozenEvent: {
    workspaceId: string;
    assetId: string;
    assetCode: string;
    currentDebtHours: string;
    debtCeilingHours: string;
  } | null;
}

export interface CompoundWorkspaceResult {
  workspaceId: string;
  entriesCompounded: number;
  frozenAssets: Array<{
    workspaceId: string;
    assetId: string;
    assetCode: string;
    currentDebtHours: string;
    debtCeilingHours: string;
  }>;
}

export interface TechDebtRepositoryPort {
  list(filter: ListTechDebtsFilter): Promise<{
    items: TechDebtRecord[];
    totalItems: number;
  }>;
  findById(workspaceId: string, debtId: string): Promise<TechDebtRecord | null>;
  listInterestLogs(
    workspaceId: string,
    debtId: string,
  ): Promise<DebtInterestLogRecord[]>;
  createAndEvaluateCeiling(
    input: CreateTechDebtInput,
  ): Promise<CreateTechDebtResult>;
  submitPayoffPr(input: SubmitPayoffPrInput): Promise<TechDebtRecord>;
  approvePayoffAndEvaluateCeiling(
    input: ApprovePayoffInput,
  ): Promise<PayoffOrWaiveResult>;
  waiveAndEvaluateCeiling(input: WaiveDebtInput): Promise<PayoffOrWaiveResult>;
  compoundWorkspaceInterest(params: {
    workspaceId: string;
    weekIndex?: number;
    requestId?: string;
  }): Promise<CompoundWorkspaceResult>;
  listActiveWorkspaceIds(): Promise<string[]>;
}
