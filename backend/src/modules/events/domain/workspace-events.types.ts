export const DOMAIN_EVENTS = {
  CR_APPROVED: 'CR_APPROVED',
  CR_DEPLOYED: 'CR_DEPLOYED',
  CR_ROLLED_BACK: 'CR_ROLLED_BACK',
  SSE_WORKSPACE: 'sse.workspace',
} as const;

export interface CrApprovedEvent {
  readonly workspaceId: string;
  readonly crId: string;
  readonly crCode: string;
  readonly assetId: string;
  readonly userId: string;
  readonly scheduledStart: Date;
  readonly scheduledEnd: Date;
  readonly actorId: string;
  readonly requestId: string;
}

export interface CrTerminatedEvent {
  readonly workspaceId: string;
  readonly crId: string;
  readonly status: 'DEPLOYED' | 'ROLLED_BACK';
  readonly actorId: string;
  readonly requestId: string;
}

export type WorkspaceSseEventType =
  | 'jit.break_glass'
  | 'jit.revoked'
  | 'jit.activated'
  | 'jit.expired'
  | 'asset.frozen'
  | 'firewall.override'
  | 'firewall.interrupt'
  | 'digest.delivered';

export interface WorkspaceSseEvent {
  readonly workspaceId: string;
  readonly type: WorkspaceSseEventType;
  readonly payload: Record<string, unknown>;
}
