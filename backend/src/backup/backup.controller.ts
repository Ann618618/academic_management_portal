import { Body, Controller, Delete, ForbiddenException, Get, Param, Post, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '../auth/auth.guard.js';
import { BackupService } from './backup.service.js';

@Controller('backup')
export class BackupController {
  constructor(private readonly backupService: BackupService) {}

  // Restoring a database is the most destructive action in the system, so it is
  // limited to staff here as well: this module must not rely on the UI hiding it.
  private requireStaff(req: any) {
    if (req.user?.UserType !== 'Staff') {
      throw new ForbiddenException('Only staff can manage backups.');
    }
  }

  @Get('policy')
  @UseGuards(AuthGuard)
  policy(@Req() req: any) {
    this.requireStaff(req);
    return { success: true, policy: this.backupService.policy() };
  }

  @Get()
  @UseGuards(AuthGuard)
  list(@Req() req: any) {
    this.requireStaff(req);
    const snapshots = this.backupService.list();
    return { success: true, snapshots, total: snapshots.length };
  }

  @Post()
  @UseGuards(AuthGuard)
  create(@Req() req: any) {
    this.requireStaff(req);
    const snapshot = this.backupService.createSnapshot('manual');
    return { success: true, message: 'Snapshot created.', snapshot };
  }

  @Post(':name/restore')
  @UseGuards(AuthGuard)
  restore(@Req() req: any, @Param('name') name: string, @Body() body: { confirm?: string }) {
    this.requireStaff(req);
    // Restoring replaces every row in the database; a deliberate word must be typed
    // so the action cannot happen by a stray click or a replayed request.
    if (body?.confirm !== 'RESTORE') {
      throw new ForbiddenException('Type RESTORE to confirm that all current data will be replaced.');
    }
    const result = this.backupService.restore(name);
    return { success: true, message: `Restored from ${result.restoredFrom}.`, result };
  }

  @Get(':name/download')
  @UseGuards(AuthGuard)
  download(@Req() req: any, @Param('name') name: string, @Res({ passthrough: true }) response: Response) {
    this.requireStaff(req);
    const stream = this.backupService.downloadStream(name);
    response.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${name}"`,
    });
    return new StreamableFile(stream);
  }

  @Delete(':name')
  @UseGuards(AuthGuard)
  remove(@Req() req: any, @Param('name') name: string) {
    this.requireStaff(req);
    this.backupService.remove(name);
    return { success: true, message: 'Snapshot deleted.' };
  }
}
