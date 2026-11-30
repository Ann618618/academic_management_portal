import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { JWT_SECRET } from './session.js';
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private jwtService: JwtService, private dataSource: DataSource) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = request.cookies?.amp_access_token;
    if (!token) throw new UnauthorizedException('Please sign in.');
    let payload: { User_ID: number };
    try { payload = await this.jwtService.verifyAsync(token, { secret: JWT_SECRET }); }
    catch { throw new UnauthorizedException('Invalid or expired session.'); }
    const [user] = await this.dataSource.query(`SELECT a.Username,u.User_ID,u.Name,u.DID,
      CASE WHEN st.Staff_ID IS NOT NULL THEN 'Staff' WHEN s.Student_ID IS NOT NULL THEN 'Student' ELSE 'Unknown' END AS UserType
      FROM Accounts a JOIN Users u ON a.User_ID=u.User_ID
      LEFT JOIN Students s ON s.User_ID=u.User_ID LEFT JOIN Staffs st ON st.User_ID=u.User_ID WHERE u.User_ID=?`, [payload.User_ID]);
    if (!user || user.UserType === 'Unknown') throw new UnauthorizedException('Account is not active.');
    request.user = user;
    return true;
  }
}
