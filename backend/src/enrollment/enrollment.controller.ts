import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Body, Controller, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';


import { AuthGuard } from '../auth/auth.guard.js';
import { EnrollmentService } from './enrollment.service.js';

@Controller('enrollment')
export class EnrollmentController {
  constructor(private enrollmentService: EnrollmentService) { }


  @Get('student-not-enroll-major')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async getStudentNotEnrollMajor(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let students = await this.enrollmentService.getStudentNotEnrollMajor();


    return {
      success: true,
      students: students,
    };
  }



  @Get('student-not-enroll-minor')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async getStudentNotEnrollMinor(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let students = await this.enrollmentService.getStudentNotEnrollMinor();


    return {
      success: true,
      students: students,
    };
  }
  @Post('assign-major')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async assignMajor(@Req() req: any, @Body() body: { studentId: string; majorId: string }) {
    // req.user is automatically populated by AuthGuard
    let enroll = await this.enrollmentService.assignMajor(body.studentId, body.majorId);


    return {
      success: true,
      enrollment: enroll,
    };
  }
  @Post('assign-minor')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async assignMinor(@Req() req: any, @Body() body: { studentId: string; minorId: string }) {
    // req.user is automatically populated by AuthGuard
    let enroll = await this.enrollmentService.assignMinor(body.studentId, body.minorId);
    if (!enroll) {
      return {
        success: false,
        message: 'Student has no major enrollment',
      };
    }

    return {
      success: true,
      enrollment: enroll,
    };
  }

    @Get('/get-students/:programmeCode/')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async getStudentsByProgramme(@Param('programmeCode') programmeCode: string) {
    let students = await this.enrollmentService.getStudentsByProgramme(programmeCode);
   
    return students.length > 0
      ? {
          success: true,
          students: students,
        }
      : {
          success: false,
          message: 'No students found for the given programme code',
          students: [],
        };
    
  }


  @Get('my-enrolled-courses')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Student')
  async getMyEnrolledCourse(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let courses= await this.enrollmentService.getMyEnrolledCourse(req.user);


    return {
      success: true,
      courses: courses.courses,
      cgpa: courses.cgpa,
    };
  }


    @Get('my-enrolled-programmes')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Student')
  async getMyEnrolledProgrammes(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let programmes = await this.enrollmentService.getMyEnrolledProgrammes(req.user);

    return {
      success: true,
      programmes: programmes,
    };
  }



    @Post('enroll-courses')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Student')
  async enrollCourses(@Req() req: any, @Body() body: { register: string[]; deregister: string[] }) {
    // req.user is automatically populated by AuthGuard
    let result = await this.enrollmentService.enrollCourses(req.user, body.register, body.deregister);

    return result;
  }

  
  



}