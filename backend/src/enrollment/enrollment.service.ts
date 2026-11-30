import { Injectable, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { asyncScheduler } from 'rxjs';
import { DataSource } from 'typeorm';

@Injectable()
export class EnrollmentService {

  constructor(private dataSource: DataSource) { }

  async getStudentNotEnrollMajor() {
   let query = `SELECT 
    s.Student_ID,
    u.Name,
    u.Email,
    u.HKID
FROM Students s
JOIN Users u ON s.User_ID = u.User_ID
WHERE NOT EXISTS (
    SELECT 1 
    FROM Programme_Major_Enrollments pe
    JOIN Major_Programmes mp ON pe.Programme_Code = mp.Programme_Code
    WHERE pe.Student_ID = s.Student_ID AND pe.Status = 'ENROLLED'
);`
    return await this.dataSource.query(query);
  }


  async assignMajor(studentId: string, majorId: string) {
    let query = `INSERT INTO Programme_Major_Enrollments (Student_ID, Programme_Code,Enroll_DT) VALUES (?, ?, CURRENT_DATE);`;
    return await this.dataSource.query(query, [studentId, majorId]);
  }
  async assignMinor(studentId: string, minorId: string) {
    //if no major enrollment, then cannot enroll in minor
    let query1=`SELECT * FROM Programme_Major_Enrollments WHERE Student_ID=? AND Status='ENROLLED';`;
    let result= await this.dataSource.query(query1,[studentId]);
    if (result.length === 0) {
      return null; // Student has no major enrollment
    }
    let query2 = `INSERT INTO Programme_Minor_Enrollments (Student_ID, Programme_Code,Enroll_DT) VALUES (?, ?, CURRENT_DATE);`;
    return await this.dataSource.query(query2, [studentId, minorId]);
  }


  async getStudentNotEnrollMinor() {
   let query = `SELECT 
    s.Student_ID,
    u.Name,
    u.Email,
    u.HKID
FROM Students s
JOIN Users u ON s.User_ID = u.User_ID
WHERE NOT EXISTS (
    SELECT 1 
    FROM Programme_Minor_Enrollments pe
    JOIN Minor_Programmes mp ON pe.Programme_Code = mp.Programme_Code
    WHERE pe.Student_ID = s.Student_ID AND pe.Status = 'ENROLLED'
);`
    return await this.dataSource.query(query);
  }


async getStudentsByProgramme(programmeCode: string) {
  let query = `
    SELECT Student_ID FROM Programme_Major_Enrollments WHERE Programme_Code = ?
    UNION
    SELECT Student_ID FROM Programme_Minor_Enrollments WHERE Programme_Code = ?
  `;

  return await this.dataSource.query(query, [programmeCode, programmeCode]);
}

async getMyEnrolledCourse(user:any){
  let query = `SELECT * From Students WHERE User_ID = ?`;
  let student = await this.dataSource.query(query, [user.User_ID]);
  let myStudentID = student[0].Student_ID;
  let cgpa=student[0].CGPA;
  let query2 = `SELECT * FROM Course_Enrollments 
  JOIN Courses ON Course_Enrollments.Course_Code = Courses.Course_Code
  WHERE Student_ID = ?`;
  let myEnrolledCourses = await this.dataSource.query(query2, [myStudentID]);
  return { cgpa, courses: myEnrolledCourses };
}

async getMyEnrolledProgrammes(user: any) {
  let query = `SELECT Student_ID FROM Students WHERE User_ID = ?`;
  let student = await this.dataSource.query(query, [user.User_ID]);

  // Return null if no student profile exists for this user
  if (!student || student.length === 0) {
    return null;
  }

  let myStudentID = student[0].Student_ID;

  let query2 = `
    SELECT 
      Programme_Major_Enrollments.Programme_Code AS Programme_Code,
      Programmes.Title,
      Programmes.Credits_Required,
      Major_Programmes.Normative_Duration_Years,
      Major_Programmes.Max_Duration_Years,
      Major_Programmes.Degree_Awarded,
      'Major' AS Programme_Type
    FROM Programme_Major_Enrollments
    JOIN Programmes ON Programme_Major_Enrollments.Programme_Code = Programmes.Programme_Code
    JOIN Major_Programmes ON Programme_Major_Enrollments.Programme_Code = Major_Programmes.Programme_Code
    WHERE Student_ID = ? AND Programme_Major_Enrollments.Status='ENROLLED'

    UNION ALL

    SELECT 
      Programme_Minor_Enrollments.Programme_Code AS Programme_Code,
      Programmes.Title,
      Programmes.Credits_Required,
      NULL AS Normative_Duration_Years,
      NULL AS Max_Duration_Years,
      NULL AS Degree_Awarded,
      'Minor' AS Programme_Type
    FROM Programme_Minor_Enrollments 
    JOIN Programmes ON Programme_Minor_Enrollments.Programme_Code = Programmes.Programme_Code
    JOIN Minor_Programmes ON Programme_Minor_Enrollments.Programme_Code = Minor_Programmes.Programme_Code
    WHERE Student_ID = ? AND Programme_Minor_Enrollments.Status='ENROLLED'
  `;

  let myEnrolledCourses = await this.dataSource.query(query2, [myStudentID, myStudentID]);

  // Return null if no major or minor programmes were found
  return myEnrolledCourses.length > 0 ? myEnrolledCourses : null;
}

async enrollCourses(user: any, registeredCourses: unknown, deregisteredCourses: unknown) {
  const parse=(value: unknown): string[] => {
    if (!Array.isArray(value) || value.length>200 || value.some(c=>typeof c!=='string' || !/^[A-Z0-9_-]{1,30}$/.test(c))) throw new BadRequestException('Course codes must be an array of valid codes.');
    if (new Set(value).size!==value.length) throw new BadRequestException('Duplicate course codes are not allowed.');
    return value;
  };
  const register=parse(registeredCourses), deregister=parse(deregisteredCourses);
  if (register.some(code=>deregister.includes(code))) throw new BadRequestException('A course cannot be registered and deregistered together.');
  return this.dataSource.transaction(async manager => {
    const [student]=await manager.query('SELECT Student_ID FROM Students WHERE User_ID=?',[user.User_ID]);
    if (!student) throw new NotFoundException('Student profile not found.');
    const sid=student.Student_ID;
    const now=new Date().toISOString().slice(0,19).replace('T',' ');
    const tickets=await manager.query('SELECT 1 FROM Time_Tickets WHERE Holder_Student_ID=? AND From_DT<=? AND To_DT>? LIMIT 1',[sid,now,now]);
    if (!tickets.length) throw new BadRequestException('No active registration time ticket.');
    const current=await manager.query('SELECT ce.Course_Code,ce.Grade,c.Credits FROM Course_Enrollments ce JOIN Courses c USING(Course_Code) WHERE ce.Student_ID=?',[sid]);
    for (const code of deregister) {
      const row=current.find((c:any)=>c.Course_Code===code);
      if (!row) throw new BadRequestException('You are not enrolled in '+code+'.');
      if (row.Grade!==null) throw new BadRequestException('Published grades must be preserved; '+code+' cannot be deregistered.');
    }
    let finalCredits=current.filter((c:any)=>!deregister.includes(c.Course_Code)).reduce((n:number,c:any)=>n+c.Credits,0);
    for (const code of register) {
      if (current.some((c:any)=>c.Course_Code===code)) throw new ConflictException('Already enrolled in '+code+'.');
      const [course]=await manager.query("SELECT Credits FROM Courses WHERE Course_Code=? AND Status='ACTIVE'",[code]);
      if (!course) throw new BadRequestException('Course '+code+' is not active or does not exist.');
      const eligible=await manager.query(`SELECT 1 FROM Programme_Major_Enrollments e JOIN Major_Programmes_Courses pc USING(Programme_Code) JOIN Programmes p USING(Programme_Code)
        WHERE e.Student_ID=? AND e.Status='ENROLLED' AND p.Status='ACTIVE' AND pc.Course_Code=?
        UNION SELECT 1 FROM Programme_Minor_Enrollments e JOIN Minor_Programmes_Courses pc USING(Programme_Code) JOIN Programmes p USING(Programme_Code)
        WHERE e.Student_ID=? AND e.Status='ENROLLED' AND p.Status='ACTIVE' AND pc.Course_Code=?`,[sid,code,sid,code]);
      if (!eligible.length) throw new BadRequestException(code+' is not available to your active programmes.');
      finalCredits+=course.Credits;
    }
    const approved=await manager.query("SELECT 1 FROM Credit_Overload_Requests WHERE Submitted_Student_ID=? AND Status='APPROVED' LIMIT 1",[sid]);
    const limit=approved.length?21:18;
    if (finalCredits>limit) throw new BadRequestException('The final enrollment exceeds your '+limit+' credit limit.');
    for (const code of deregister) await manager.query('DELETE FROM Course_Enrollments WHERE Student_ID=? AND Course_Code=? AND Grade IS NULL',[sid,code]);
    for (const code of register) await manager.query('INSERT INTO Course_Enrollments(Student_ID,Course_Code,Enroll_DT) VALUES(?,?,CURRENT_DATE)',[sid,code]);
    return {success:true,message:'Registration updated.',credits:finalCredits,creditLimit:limit};
  });
}
}
