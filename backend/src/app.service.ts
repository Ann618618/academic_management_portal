import { Injectable, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class AppService implements OnModuleInit {
  constructor(private dataSource: DataSource) {}

  // Verify connection when the module starts
  async onModuleInit() {
    if (this.dataSource.isInitialized) {
      await this.dataSource.query('SELECT 1');
    }
  }

  // Execute raw SQL
  async test() {
    return await this.dataSource.query(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';`);
  }
}
