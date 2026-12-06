import { Global, Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export const DRIZZLE_DB = Symbol('DRIZZLE_DB');
export const POSTGRES_CLIENT = Symbol('POSTGRES_CLIENT');
export type DrizzleDb = PostgresJsDatabase<typeof schema>;

@Global()
@Module({
  providers: [
    {
      provide: POSTGRES_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): postgres.Sql => {
        const url = config.getOrThrow<string>('DATABASE_URL');
        return postgres(url, {
          max: 10,
          idle_timeout: 20,
        });
      },
    },
    {
      provide: DRIZZLE_DB,
      inject: [POSTGRES_CLIENT],
      useFactory: (client: postgres.Sql): DrizzleDb => {
        return drizzle(client, { schema });
      },
    },
  ],
  exports: [DRIZZLE_DB, POSTGRES_CLIENT],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor(
    @Inject(POSTGRES_CLIENT) private readonly client: postgres.Sql,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await this.client.end();
  }
}
