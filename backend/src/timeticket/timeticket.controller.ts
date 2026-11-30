import {Body,Controller,Delete,Get,Post,Req,UseGuards} from '@nestjs/common';
import {AuthGuard} from '../auth/auth.guard.js';import {RolesGuard} from '../auth/roles.guard.js';import {Roles} from '../auth/roles.decorator.js';
import {TimeticketService} from './timeticket.service.js';
@Controller('timeticket') @UseGuards(AuthGuard,RolesGuard)
export class TimeticketController {
 constructor(private readonly service:TimeticketService) {}
 @Post('issue') @Roles('Staff') async issue(@Req() req:any,@Body() body:any) {const ids=await this.service.issue(req.user,body);return {success:true,issuedCount:ids.length,studentIds:ids};}
 @Delete('delete-all') @Roles('Staff') async deleteAll() {return this.service.deleteAll();}
 @Get('my-timetickets') @Roles('Student') async mine(@Req() req:any) {return {success:true,tickets:await this.service.getMyTimeTickets(req.user)};}
}
