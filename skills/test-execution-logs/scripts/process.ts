/**
 * 执行日志测试处理函数
 */

export interface TestInput {
  steps?: number;
  delay?: number;
  shouldFail?: boolean;
}

export interface TestOutput {
  success: boolean;
  message: string;
  stepsCompleted: number;
  totalTime: number;
  timestamp: string;
}

/**
 * 延迟函数
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * 处理函数
 */
export async function execute(input: TestInput): Promise<TestOutput> {
  console.log('[执行日志测试] 开始处理', input);

  const steps = input.steps || 5;
  const delay = input.delay || 100;
  const shouldFail = input.shouldFail || false;

  console.log('[执行日志测试] 配置参数', {
    steps,
    delay,
    shouldFail,
  });

  const startTime = Date.now();
  let stepsCompleted = 0;

  try {
    for (let i = 1; i <= steps; i++) {
      console.log(`[执行日志测试] 执行步骤 ${i}/${steps}`);

      // 模拟一些处理
      await sleep(delay);

      // 在第 3 步时模拟失败
      if (shouldFail && i === 3) {
        console.error('[执行日志测试] 模拟失败');
        throw new Error('模拟的执行失败');
      }

      stepsCompleted++;
      console.log(`[执行日志测试] 步骤 ${i} 完成`);
    }

    const totalTime = Date.now() - startTime;

    console.log('[执行日志测试] 所有步骤完成', {
      stepsCompleted,
      totalTime: `${totalTime}ms`,
    });

    return {
      success: true,
      message: `成功完成 ${stepsCompleted} 个步骤`,
      stepsCompleted,
      totalTime,
      timestamp: new Date().toISOString(),
    };
  } catch (error: any) {
    const totalTime = Date.now() - startTime;

    console.error('[执行日志测试] 处理失败', {
      error: error.message,
      stepsCompleted,
      totalTime: `${totalTime}ms`,
    });

    return {
      success: false,
      message: `失败: ${error.message}`,
      stepsCompleted,
      totalTime,
      timestamp: new Date().toISOString(),
    };
  }
}
