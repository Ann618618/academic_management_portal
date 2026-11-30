import { Module } from '@nestjs/common';

import {   ProgrammeService} from './programme.service.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { AuthModule } from '../auth/auth.module.js';
import { JwtService } from '@nestjs/jwt';
import {  ProgrammeController } from './programme.controller.js';
// Recreate __dirname for ES Module scope
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
@Module({
  imports: [

    AuthModule,
  ],
  controllers: [ProgrammeController],
  providers: [ProgrammeService,JwtService],
})
export class ProgrammeModule {}
