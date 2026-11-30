import { GRADES, positiveId } from '../common/validation.js';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
export interface GradeEntry {
  student_id: number | string;
  grade: string | number | null;
}

export interface ReleaseGradesDto {
  course_code: string;
  grades: GradeEntry[];
}
@Injectable()
export class TeachService {
  constructor(private readonly dataSource: DataSource) {}

async getMyTeachingCourses(user: any): Promise<any[]> {
  const staff = await this.dataSource.query(
    'SELECT Staff_ID FROM Staffs WHERE User_ID = ?',
    [user.User_ID]
  );
  
  const staffId = staff[0]?.Staff_ID;
  if (!staffId) {
    throw new Error('Staff record not found for the logged-in user.');
  }

  // SQLite query using JSON functions to group students into an array per course
  const courses: any[] = await this.dataSource.query(
    `SELECT 
      c.Course_Code,
      c.Credits,
      c.Name,
      t.Staff_ID,
      COALESCE(
        json_group_array(
          json_object(
            'Student_ID', s.Student_ID,
            'Name', u.Name,
            'Email', u.Email,
            'Grade', ce.Grade,
            'Enroll_DT', ce.Enroll_DT
          )
        ) FILTER (WHERE s.Student_ID IS NOT NULL),
        '[]'
      ) AS Students
    FROM Teach t
    JOIN Courses c ON t.Course_Code = c.Course_Code
    LEFT JOIN Course_Enrollments ce ON c.Course_Code = ce.Course_Code
    LEFT JOIN Students s ON ce.Student_ID = s.Student_ID
    LEFT JOIN Users u ON s.User_ID = u.User_ID
    WHERE t.Staff_ID = ?
    GROUP BY c.Course_Code`,
    [staffId]
  );

  // Parse the JSON string into native JS arrays
  return courses.map(course => ({
    ...course,
    Students: JSON.parse(course.Students)
  }));
}

async releaseGrades(userId:number|string, body:ReleaseGradesDto):Promise<any> {
  if (!body || typeof body.course_code!=='string' || !Array.isArray(body.grades) || !body.grades.length || body.grades.length>500) throw new BadRequestException('Select a course and 1 to 500 grade changes.');
  const entries=body.grades.map(entry=>{
    if (!entry || typeof entry!=='object') throw new BadRequestException('Each grade change must be an object.');
    const id=positiveId(entry.student_id,'Student ID');
    const grade=entry.grade===null ? null : typeof entry.grade==='string' ? entry.grade.trim().toUpperCase() : '';
    if (grade!==null && !(GRADES as readonly string[]).includes(grade)) throw new BadRequestException('Invalid grade for student '+id+'.');
    return {id,grade};
  });
  if (new Set(entries.map(e=>e.id)).size!==entries.length) throw new BadRequestException('Duplicate student entries.');
  return this.dataSource.transaction(async manager=>{
    const [staff]=await manager.query('SELECT Staff_ID FROM Staffs WHERE User_ID=?',[userId]);
    if (!staff) throw new ForbiddenException('Staff access required.');
    if (!(await manager.query('SELECT 1 FROM Teach WHERE Staff_ID=? AND Course_Code=?',[staff.Staff_ID,body.course_code])).length) throw new ForbiddenException('You are not assigned to this course.');
    for (const entry of entries) {
      const [row]=await manager.query('SELECT Grade FROM Course_Enrollments WHERE Student_ID=? AND Course_Code=?',[entry.id,body.course_code]);
      if (!row) throw new BadRequestException('Student '+entry.id+' is not enrolled in this course.');
      if (row.Grade!==null && entry.grade===null) throw new BadRequestException('A published grade cannot be cleared.');
    }
    for (const entry of entries) await manager.query('UPDATE Course_Enrollments SET Grade=? WHERE Student_ID=? AND Course_Code=?',[entry.grade,entry.id,body.course_code]);
    return {success:true,message:'Grades published. Students can view them immediately.',updated:entries.length};
  });
}
}
