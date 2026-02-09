/**
 * 测试技能（已更新）
 */

export interface Params {
  message: string;
}

export async function execute(params: Params): Promise<any> {
  console.log('执行技能:', params.message);
  
  return {
    success: true,
    message: '执行成功',
    input: params.message,
  };
}
