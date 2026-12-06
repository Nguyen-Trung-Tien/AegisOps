export interface PendingCrSummary {
  id: string;
  code: string;
  title: string;
  type: string;
  isRefactorOnly: boolean;
  status: string;
  assetId: string;
  assetCode: string;
  assetStatus: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  createdBy: string;
  createdByName: string;
  createdAt: Date;
}

export interface SpofAlertSummary {
  id: string;
  code: string;
  name: string;
  criticality: string;
  status: string;
  currentDebtHours: string;
  debtCeilingHours: string;
  primaryOwnerId: string;
  primaryOwnerName: string;
  backupOwnerId: string | null;
  lastBackupVerifiedAt: Date | null;
}

export interface DashboardSummary {
  totalDebtHours: string;
  frozenAssetsCount: number;
  spofAssetsCount: number;
  pendingCrsCount: number;
  activeJitGrantsCount: number;
  activeBreakGlassCount: number;
  pendingCrs: PendingCrSummary[];
  spofAlerts: SpofAlertSummary[];
}
