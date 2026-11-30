import { Module } from '@nestjs/common';
import {  ProfileController } from './profile.controller.js';
import {  ProfileService } from './profile.service.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { AuthModule } from '../auth/auth.module.js';
import { JwtService } from '@nestjs/jwt';
// Recreate __dirname for ES Module scope
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
@Module({
  imports: [

    AuthModule,
  ],
  controllers: [ProfileController],
  providers: [ProfileService,JwtService],
})
export class ProfileModule {}
