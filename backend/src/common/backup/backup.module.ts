import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { BackupService } from './backup.service';
import { AlertingModule } from '../alerting/alerting.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    AlertingModule,
  ],
  providers: [BackupService],
  exports: [BackupService],
})
export class BackupModule {}
