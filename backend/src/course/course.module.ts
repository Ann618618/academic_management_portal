import { Module } from '@nestjs/common';

import {  CourseService} from './course.service.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { AuthModule } from '../auth/auth.module.js';
import { JwtService } from '@nestjs/jwt';
import { CourseController } from './course.controller.js';
// Recreate __dirname for ES Module scope
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
@Module({
  imports: [

    AuthModule,
  ],
  controllers: [CourseController],
  providers: [CourseService,JwtService],
})
export class CourseModule {}
