import { Module } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthModule } from '../auth/auth.module.js';
import { BackupController } from './backup.controller.js';
import { BackupService } from './backup.service.js';

@Module({
  imports: [AuthModule],
  controllers: [BackupController],
  providers: [BackupService, JwtService],
})
export class BackupModule {}
