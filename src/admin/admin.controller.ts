import {
  Controller, Get, Patch, Param, Query,
  UseGuards, ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../users/entities/user.entity';
import { TransactionType, TransactionStatus } from '../transactions/entities/transaction.entity';

@ApiTags('Admin')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @ApiOperation({ summary: '[ADMIN] Platform analytics and stats' })
  getDashboard() {
    return this.adminService.getDashboardStats();
  }

  @Get('wallets/overview')
  @ApiOperation({ summary: '[ADMIN] Total holdings per currency across all wallets' })
  getWalletOverview() {
    return this.adminService.getWalletOverview();
  }

  @Get('users')
  @ApiOperation({ summary: '[ADMIN] List all users' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  getAllUsers(@Query('page') page = 1, @Query('limit') limit = 20) {
    return this.adminService.getAllUsers(page, limit);
  }

  @Get('users/:id')
  @ApiOperation({ summary: '[ADMIN] Get user details and wallet' })
  @ApiParam({ name: 'id', type: 'string' })
  getUserById(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getUserById(id);
  }

  @Patch('users/:id/suspend')
  @ApiOperation({ summary: '[ADMIN] Suspend a user account' })
  @ApiParam({ name: 'id', type: 'string' })
  suspendUser(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.suspendUser(id);
  }

  @Patch('users/:id/activate')
  @ApiOperation({ summary: '[ADMIN] Reactivate a suspended user' })
  @ApiParam({ name: 'id', type: 'string' })
  activateUser(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.activateUser(id);
  }

  @Patch('users/:id/promote')
  @ApiOperation({ summary: '[ADMIN] Promote user to admin role' })
  @ApiParam({ name: 'id', type: 'string' })
  promoteToAdmin(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.promoteToAdmin(id);
  }

  @Get('transactions')
  @ApiOperation({ summary: '[ADMIN] All transactions across all users' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'type', enum: TransactionType, required: false })
  @ApiQuery({ name: 'status', enum: TransactionStatus, required: false })
  getAllTransactions(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('type') type?: TransactionType,
    @Query('status') status?: TransactionStatus,
  ) {
    return this.adminService.getAllTransactions(page, limit, type, status);
  }
}