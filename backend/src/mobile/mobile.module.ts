import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { MobileController } from './mobile.controller';
import { MobileService } from './mobile.service';

@Module({
  imports: [DatabaseModule],
  controllers: [MobileController],
  providers: [MobileService],
})
export class MobileModule {}
