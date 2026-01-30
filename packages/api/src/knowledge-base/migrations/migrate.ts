/**
 * 知识库管理模块数据库迁移工具
 * 用于管理和执行数据库迁移脚本
 */

import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { Pool } from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

interface Migration {
  version: string;
  filename: string;
  sql: string;
}

interface MigrationRecord {
  version: string;
  filename: string;
  executed_at: Date;
}

export class KnowledgeBaseMigrator {
  private pool: Pool;
  private migrationsDir: string;

  constructor(pool: Pool) {
    this.pool = pool;
    this.migrationsDir = __dirname;
  }

  /**
   * 初始化迁移表
   */
  async initMigrationTable(): Promise<void> {
    const sql = `
      CREATE TABLE IF NOT EXISTS knowledge_base_migrations (
        id SERIAL PRIMARY KEY,
        version VARCHAR(50) NOT NULL UNIQUE,
        filename VARCHAR(255) NOT NULL,
        executed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `;
    
    await this.pool.query(sql);
    console.log('✅ 迁移表初始化完成');
  }

  /**
   * 获取所有迁移文件
   */
  private getMigrationFiles(): Migration[] {
    const files = readdirSync(this.migrationsDir)
      .filter(file => file.endsWith('.sql') && file.match(/^\d{3}_/))
      .sort();

    return files.map(filename => {
      const version = filename.split('_')[0];
      const sql = readFileSync(join(this.migrationsDir, filename), 'utf-8');
      return { version, filename, sql };
    });
  }

  /**
   * 获取已执行的迁移记录
   */
  private async getExecutedMigrations(): Promise<MigrationRecord[]> {
    try {
      const result = await this.pool.query(
        'SELECT version, filename, executed_at FROM knowledge_base_migrations ORDER BY version'
      );
      return result.rows;
    } catch (error) {
      // 如果表不存在，返回空数组
      return [];
    }
  }

  /**
   * 执行单个迁移
   */
  private async executeMigration(migration: Migration): Promise<void> {
    const client = await this.pool.connect();
    
    try {
      await client.query('BEGIN');
      
      // 执行迁移SQL
      await client.query(migration.sql);
      
      // 记录迁移执行
      await client.query(
        'INSERT INTO knowledge_base_migrations (version, filename) VALUES ($1, $2)',
        [migration.version, migration.filename]
      );
      
      await client.query('COMMIT');
      console.log(`✅ 迁移 ${migration.filename} 执行成功`);
    } catch (error) {
      await client.query('ROLLBACK');
      console.error(`❌ 迁移 ${migration.filename} 执行失败:`, error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * 执行所有待执行的迁移
   */
  async migrate(): Promise<void> {
    console.log('🚀 开始执行知识库管理模块数据库迁移...');
    
    // 初始化迁移表
    await this.initMigrationTable();
    
    // 获取所有迁移文件和已执行的迁移
    const allMigrations = this.getMigrationFiles();
    const executedMigrations = await this.getExecutedMigrations();
    const executedVersions = new Set(executedMigrations.map(m => m.version));
    
    // 找出待执行的迁移
    const pendingMigrations = allMigrations.filter(
      migration => !executedVersions.has(migration.version)
    );
    
    if (pendingMigrations.length === 0) {
      console.log('✅ 所有迁移都已执行，无需更新');
      return;
    }
    
    console.log(`📋 发现 ${pendingMigrations.length} 个待执行的迁移:`);
    pendingMigrations.forEach(m => console.log(`  - ${m.filename}`));
    
    // 执行待执行的迁移
    for (const migration of pendingMigrations) {
      await this.executeMigration(migration);
    }
    
    console.log('🎉 所有迁移执行完成！');
  }

  /**
   * 检查迁移状态
   */
  async status(): Promise<void> {
    console.log('📊 知识库管理模块迁移状态:');
    
    try {
      const allMigrations = this.getMigrationFiles();
      const executedMigrations = await this.getExecutedMigrations();
      const executedVersions = new Set(executedMigrations.map(m => m.version));
      
      console.log('\n迁移文件状态:');
      allMigrations.forEach(migration => {
        const status = executedVersions.has(migration.version) ? '✅ 已执行' : '⏳ 待执行';
        console.log(`  ${migration.filename}: ${status}`);
      });
      
      if (executedMigrations.length > 0) {
        console.log('\n已执行的迁移:');
        executedMigrations.forEach(record => {
          console.log(`  ${record.filename} - ${record.executed_at.toISOString()}`);
        });
      }
    } catch (error) {
      console.error('❌ 获取迁移状态失败:', error);
    }
  }

  /**
   * 回滚最后一个迁移（危险操作，仅用于开发环境）
   */
  async rollback(): Promise<void> {
    console.warn('⚠️  警告: 回滚操作可能导致数据丢失！');
    
    const executedMigrations = await this.getExecutedMigrations();
    if (executedMigrations.length === 0) {
      console.log('ℹ️  没有可回滚的迁移');
      return;
    }
    
    const lastMigration = executedMigrations[executedMigrations.length - 1];
    console.log(`🔄 准备回滚迁移: ${lastMigration.filename}`);
    
    // 注意：这里只是删除迁移记录，不执行实际的回滚SQL
    // 实际的回滚需要手动编写回滚脚本
    await this.pool.query(
      'DELETE FROM knowledge_base_migrations WHERE version = $1',
      [lastMigration.version]
    );
    
    console.log(`✅ 迁移记录 ${lastMigration.filename} 已回滚`);
    console.log('⚠️  注意: 请手动执行相应的回滚SQL脚本');
  }
}

/**
 * 创建数据库连接池
 */
export function createDatabasePool(): Pool {
  const databaseUrl = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/personnel_db';
  
  return new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  });
}

/**
 * 命令行接口
 */
if (import.meta.main) {
  const command = process.argv[2] || 'migrate';
  const pool = createDatabasePool();
  const migrator = new KnowledgeBaseMigrator(pool);
  
  try {
    switch (command) {
      case 'migrate':
        await migrator.migrate();
        break;
      case 'status':
        await migrator.status();
        break;
      case 'rollback':
        await migrator.rollback();
        break;
      default:
        console.log('用法: bun run migrate.ts [migrate|status|rollback]');
        console.log('  migrate  - 执行所有待执行的迁移');
        console.log('  status   - 查看迁移状态');
        console.log('  rollback - 回滚最后一个迁移');
    }
  } catch (error) {
    console.error('❌ 迁移操作失败:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}