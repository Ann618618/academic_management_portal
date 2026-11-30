import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Body, Controller, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';


import { AuthGuard } from '../auth/auth.guard.js';
import {  ProgrammeService } from './programme.service.js';

@Controller('programme')
export class ProgrammeController {
  constructor(private  programmeService: ProgrammeService) {}


  @Get('all-programmes-with-included-courses')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
  async getAllProgrammeWithIncludedCourses(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let prog= await this.programmeService.getAllProgrammeWithIncludedCourses();

    return {
      success: true,
      programme: prog,
    };
  }


  
  @Get('all-major-programmes')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
  async getMajProgramme(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let prog= await this.programmeService.getAllMajorProgramme();

    return {
      success: true,
      programme: prog,
    };
  }


    @Get('all-minor-programmes')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
  async getMinProgramme(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let prog= await this.programmeService.getAllMinorProgramme();

    return {
      success: true,
      programme: prog,
    };
  }


  @Post('/create')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async createProgamme(@Req() req: any,@Body() body: any) {
    // req.user is automatically populated by AuthGuard
    let p= await this.programmeService.createProgramme(req.user,body);
 
    return p;
  }

  @Put('/update')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async updateProgramme(@Req() req: any,@Body() body: any) {
    // req.user is automatically populated by AuthGuard
    let p= await this.programmeService.updateProgramme(req.user,body);
 
    return p;
  }


      @Get('syllabus/:programmeCode')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
  async getCourseSyllabus(@Req() req: any, @Param('programmeCode') programmeCode: string) {
    // req.user is automatically populated by AuthGuard
    let courses= await this.programmeService.getSyllabus(programmeCode);

    return {
      success: true,
      courses: courses,
    };
  }

}