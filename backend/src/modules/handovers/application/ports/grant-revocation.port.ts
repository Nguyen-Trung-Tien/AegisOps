export const GRANT_REVOCATION_PORT = Symbol('GRANT_REVOCATION_PORT');

export interface GrantRevocationContext {
  workspaceId: string;
  assetId: string;
  userId: string;
  actorId: string;
  requestId: string;
  tx: unknown;
}

export interface GrantRevocationPort {
  revokeActiveGrantsForAssetAndUser(
    context: GrantRevocationContext,
  ): Promise<number>;
}
