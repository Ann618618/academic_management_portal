import {Controller,ForbiddenException,Get,NotFoundException,Param,Req,Res,UseGuards} from '@nestjs/common';
import type {Response} from 'express';
import {DataSource} from 'typeorm';
import {resolve,sep} from 'node:path';
import {existsSync} from 'node:fs';
import {AuthGuard} from '../auth/auth.guard.js';
import {UPLOAD_ROOT} from '../database/paths.js';
@Controller('uploads') @UseGuards(AuthGuard)
export class FilesController {
 constructor(private readonly source:DataSource) {}
 @Get(':kind/:filename')
 async download(@Param('kind') kind:string,@Param('filename') name:string,@Req() req:any,@Res() res:Response) {
   // Department images remain available to signed-in users, without exposing
   // the private request upload directories as a static tree.
   if (kind==='dept' && /^[a-zA-Z0-9_-]+\.(jpg|jpeg|png)$/i.test(name)) {
     const [department]=await this.source.query('SELECT 1 FROM Departments WHERE Photo_Path=?',['dept/'+name]);
     const photo=resolve(UPLOAD_ROOT,'dept',name);
     if (!department || !existsSync(photo)) throw new NotFoundException('Image not found.');
     res.setHeader('X-Content-Type-Options','nosniff');res.sendFile(photo);return;
   }
   if (!['mitigation','overload'].includes(kind) || !/^[a-zA-Z0-9_.-]+$/.test(name)) throw new NotFoundException();
   const table=kind==='mitigation'?'Mitigation_Requests':'Credit_Overload_Requests';
   const [file]=await this.source.query('SELECT s.User_ID FROM '+table+' r JOIN Students s ON s.Student_ID=r.Submitted_Student_ID WHERE r.File_Path=? LIMIT 1',['uploads/'+kind+'/'+name]);
   if (!file) throw new NotFoundException('File not found.');
   if (req.user.UserType!=='Staff' && req.user.User_ID!==file.User_ID) throw new ForbiddenException('This document belongs to another student.');
   const target=resolve(UPLOAD_ROOT,kind,name);
   if (!target.startsWith(UPLOAD_ROOT+sep) || !existsSync(target)) throw new NotFoundException('File not found.');
   res.setHeader('X-Content-Type-Options','nosniff');res.download(target,name);
 }
}
