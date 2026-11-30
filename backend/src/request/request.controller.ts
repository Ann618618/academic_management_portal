import { BadRequestException } from '@nestjs/common';
import {mkdirSync} from 'node:fs';
import {UPLOAD_ROOT} from '../database/paths.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Body, Controller, Get, Param, Post, Put, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';


import { AuthGuard } from '../auth/auth.guard.js';
import { RequestService } from './request.service.js';
import { FileInterceptor } from '@nestjs/platform-express/multer/interceptors/index.js';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
export class SubmitMitigationDto {
  requestType: string;
  assessmentDate: string;
  reason: string;
  courseCode: string;
}
mkdirSync(join(UPLOAD_ROOT,'mitigation'),{recursive:true});
mkdirSync(join(UPLOAD_ROOT,'overload'),{recursive:true});
const uploadPolicy = { limits:{fileSize:5*1024*1024}, fileFilter: (_req:any,file:any,cb:any)=>{
  const types:Record<string,string>={'.pdf':'application/pdf','.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg'};
  if (types[extname(file.originalname).toLowerCase()]!==file.mimetype) return cb(new BadRequestException('Upload a PDF, DOCX, PNG or JPEG file (maximum 5 MB).'),false);
  cb(null,true);
}};
@Controller('request')
export class RequestController {
  constructor(private requestService: RequestService) { }





  @Post('/submit-mitigation')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
  @UseInterceptors(
    FileInterceptor('supportingDocument', {
      ...uploadPolicy,
      storage: diskStorage({
        // Define the target directory relative to the process execution root
        destination: join(UPLOAD_ROOT,'mitigation'),

        // Custom filename generation to prevent file overwrites
        filename: (req, file, callback) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          const filename = `${file.fieldname}-${uniqueSuffix}${ext}`;
          callback(null, filename);
        },
      }),
    }),
  )
@Roles('Student')
  async submitMitigation(@Req() req: any, @Body() body: SubmitMitigationDto,
    @UploadedFile() file?: any) {
    // Output: { requestType: 'MITIGATION', assessmentDate: '2010-10-10', reason: 'sick', courseCode: 'CS101' }

    let res = await this.requestService.submitMitigationRequest(req.user, body.assessmentDate, body.reason, body.courseCode, file ? 'uploads/mitigation/'+file.filename : undefined);

    return res;
  }



    @Get('/my-mitigation')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Student')
  async getMyMitigationRequests(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let requests= await this.requestService.getMyMitigationRequests(req.user);

    if(requests.length === 0){
      return {
        success: false,
        requests: []
    }
  }
    return {
      success: true,
     requests: requests,
    };
  }

    @Get('/all-mitigation')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async getAllMitigationRequests(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let requests= await this.requestService.getAllMitigationRequests(req.user);

    if(requests.length === 0){
      return {
        success: false,
        requests: []
    }
  }
    return {
      success: true,
     requests: requests,
    };
  }


  


  @Post('/submit-overload')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
  @UseInterceptors(
    FileInterceptor('supportingDocument', {
      ...uploadPolicy,
      storage: diskStorage({
        // Define the target directory relative to the process execution root
        destination: join(UPLOAD_ROOT,'overload'),

        // Custom filename generation to prevent file overwrites
        filename: (req, file, callback) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          const filename = `${file.fieldname}-${uniqueSuffix}${ext}`;
          callback(null, filename);
        },
      }),
    }),
  )
@Roles('Student')
  async submitOverload(@Req() req: any, @Body() body: SubmitMitigationDto,
    @UploadedFile() file?: any) {
    // Output: { requestType: 'OVERLOAD',reason: 'sick'}

    let res = await this.requestService.submitOverloadRequest(req.user, body.reason,  file ? 'uploads/overload/'+file.filename : undefined);

    return res;
  }



    @Get('/my-overload')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Student')
  async getMyOverloadRequests(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let requests= await this.requestService.getMyOverloadRequests(req.user);

    if(requests.length === 0){
      return {
        success: false,
        requests: []
    }
  }
    return {
      success: true,
     requests: requests,
    };
  }

  
    @Get('/all-overload')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async getAllOverloadRequests(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let requests= await this.requestService.getAllOverloadRequests(req.user);

    if(requests.length === 0){
      return {
        success: false,
        requests: []
    }
  }
    return {
      success: true,
     requests: requests,
    };
  }


  
  @Post('/process-mitigation')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async processMitigation(@Req() req: any, @Body() body: any) {

    let res = await this.requestService.processMitigationRequest(req.user, body.requestId, body.status);

    return res;
  }
  @Post('/process-overload')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Staff')
  async processOverload(@Req() req: any, @Body() body: any){

    let res = await this.requestService.processOverloadRequest(req.user, body.requestId, body.status);

    return res;
  }


    @Get('/is-approved-overload')
  @UseGuards(AuthGuard, RolesGuard) // Blocks request if not logged in
@Roles('Student')
  async getIsApprovedOverload(@Req() req: any) {
    // req.user is automatically populated by AuthGuard
    let isApproved= await this.requestService.getIsApprovedOverload(req.user);

    return {
      success: true,
     isApproved: isApproved,
  };
}


}