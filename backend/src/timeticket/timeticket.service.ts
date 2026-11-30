import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { positiveId, utcDateTime } from '../common/validation.js';
@Injectable()
export class TimeticketService {
 constructor(private dataSource: DataSource) {}
 async issue(user:any, body:any) {
   const from=utcDateTime(body.from_date_time), to=utcDateTime(body.to_date_time);
   if (from>=to) throw new BadRequestException('The end must be after the start.');
   if (!Array.isArray(body.student_ids) || !body.student_ids.length || body.student_ids.length>500) throw new BadRequestException('Select 1 to 500 students.');
   const ids=body.student_ids.map((id:unknown)=>positiveId(id,'Student ID'));
   if (new Set(ids).size!==ids.length) throw new BadRequestException('Duplicate student IDs.');
   return this.dataSource.transaction(async manager=>{
     const [staff]=await manager.query('SELECT Staff_ID FROM Staffs WHERE User_ID=?',[user.User_ID]);
     if (!staff) throw new ForbiddenException('Staff access required.');
     for (const id of ids) {
       const rows=await manager.query('SELECT 1 FROM Students WHERE Student_ID=?',[id]);
       if (!rows.length) throw new NotFoundException('Student '+id+' does not exist.');
       await manager.query('INSERT INTO Time_Tickets(From_DT,To_DT,Holder_Student_ID,Issued_DT,Issued_Staff_ID) VALUES(?,?,?,CURRENT_TIMESTAMP,?)',[from,to,id,staff.Staff_ID]);
     }
     return ids;
   });
 }
 async deleteAll() { await this.dataSource.query('DELETE FROM Time_Tickets');return {success:true}; }
 async getMyTimeTickets(user:any) {
   const [student]=await this.dataSource.query('SELECT Student_ID FROM Students WHERE User_ID=?',[user.User_ID]);
   if (!student) throw new NotFoundException('Student not found.');
   const rows=await this.dataSource.query('SELECT * FROM Time_Tickets WHERE Holder_Student_ID=? ORDER BY From_DT',[student.Student_ID]);
   const now=new Date().toISOString().slice(0,19).replace('T',' ');
   return rows.map((row:any)=>({...row,isActive:row.From_DT<=now && now<row.To_DT,From_DT:row.From_DT.replace(' ','T')+'Z',To_DT:row.To_DT.replace(' ','T')+'Z'}));
 }
}
