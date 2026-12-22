import { Module } from '@nestjs/common';
import { GroupPolicy } from './group.policy.js';
import { GroupsController } from './groups.controller.js';
import { GroupsService } from './groups.service.js';
import { MembersService } from './members.service.js';

@Module({
  controllers: [GroupsController],
  providers: [GroupsService, MembersService, GroupPolicy],
  exports: [GroupsService],
})
export class GroupsModule {}
