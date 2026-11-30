import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Body, Controller, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';


import { AuthGuard } from '../auth/auth.guard.js';
import { CourseService } from './course.service.js';

@Controller('course')
export class CourseController {
  constructor(private  courseService: CourseService) {}

  
  @Post('/create')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async createCourse(@Req() req: any,@Body() body: any) {
    // req.user is automatically populated by AuthGuard
    let course= await this.courseService.createCourse(req.user,body);
    if(!course){
      return {
        success: false
    }
  }
    return {
      success: true,
      course: course,
    };
  }



  @Get('/list')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
  async listCourses(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let c= await this.courseService.listCourses();
    if(c.length === 0){
      return {
        success: false,
        courses: []
    }
  }
    return {
      success: true,
      courses: c,
    };
  }



  @Put('/update')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async updateCourse(@Req() req: any,@Body() body: any) {
    // req.user is automatically populated by AuthGuard
    let course= await this.courseService.updateCourse(req.user,body);
   
    return course;
  }




    @Get('/get-teacher/:courseCode')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
  async getTeacher(@Req() req: any,@Param('courseCode') courseCode: string) {
    // req.user is automatically populated by AuthGuard
    let teacher= await this.courseService.getTeacher(courseCode);
    if(teacher.length === 0){
      return {
        success: false,
        teachers: []
    }
  }
    return {
      success: true,
      teachers: teacher,
    };
  }
  @Post('/assign-teachers')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async assignTeachers(@Req() req: any,@Body() body: any) {
    // req.user is automatically populated by AuthGuard
    let insert= await this.courseService.assignTeachers(req.user,body);
    
    return {
      success: true,
      teachers: insert,
    };
  }

  @Get('/get-courses-catalog')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
  async getCoursesCatalog(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let courses = await this.courseService.getCoursesCatalog();
    if (courses.length === 0) {
      return {
        success: false,
        courses: []
      };
    }
    return {
      success: true,
      courses: courses,
    };
  }

}