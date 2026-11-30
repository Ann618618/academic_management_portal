import { AuthGuard } from './auth.guard.js';
import { RolesGuard } from './roles.guard.js';
import { Global, Module } from '@nestjs/common';

import { TypeOrmModule } from '@nestjs/typeorm';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { JwtService } from '@nestjs/jwt';
// Recreate __dirname for ES Module scope
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
@Global()
@Module({
  imports: [

  ],
  controllers: [AuthController],
  providers: [AuthService, JwtService, AuthGuard, RolesGuard],
  exports: [JwtService, AuthGuard, RolesGuard],
})
export class AuthModule {}
