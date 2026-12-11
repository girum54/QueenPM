import { Module, forwardRef } from '@nestjs/common';
import { QueenaiService } from './queenai.service';
import { AiConfirmationController } from '../ai-confirmation/ai-confirmation.controller';
import { TasksModule } from '../tasks/tasks.module';
import { SprintsModule } from '../sprints/sprints.module';
import { ProjectsModule } from '../projects/projects.module';
import { UsersModule } from '../users/users.module';
import { ChannelsModule } from '../channels/channels.module';
import { DatabaseModule } from '../database/database.module';
import { MessagesModule } from '../messages/messages.module';

@Module({
  imports: [
    TasksModule,
    SprintsModule,
    ProjectsModule,
    UsersModule,
    ChannelsModule,
    DatabaseModule,
    // Messages also imports this module (the chat calls Queen AI), hence forwardRef.
    forwardRef(() => MessagesModule),
  ],
  controllers: [AiConfirmationController],
  providers: [QueenaiService],
  exports: [QueenaiService],
})
export class QueenaiModule {}
