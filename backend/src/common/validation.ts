import { BadRequestException } from '@nestjs/common';
export const GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F'] as const;
export function positiveId(value: unknown, label='ID'): number {
  if ((typeof value!=='number' && typeof value!=='string') || !/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value)<=0) throw new BadRequestException(label+' must be a positive integer.');
  return Number(value);
}
export function utcDateTime(value: unknown): string {
  // Explicit zone is mandatory for new API inputs. SQLite's canonical TEXT uses UTC.
  if (typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value)) throw new BadRequestException('Date/time must include an explicit timezone.');
  const date=new Date(value);
  isoDate(value.slice(0,10));
  const parts=value.slice(11).match(/^(\d{2}):(\d{2})(?::(\d{2}))?/)!;
  if (Number(parts[1])>23 || Number(parts[2])>59 || Number(parts[3]??0)>59) throw new BadRequestException('Invalid time.');
  if (!Number.isFinite(date.getTime())) throw new BadRequestException('Invalid date/time.');
  return date.toISOString().slice(0,19).replace('T',' ');
}
export function isoDate(value: unknown, label='Date'): string {
  if (typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value+'T00:00:00Z')) || new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value) throw new BadRequestException(label+' must be a valid YYYY-MM-DD date.');
  return value;
}
