/**
 * Schema 到 Zod 的自动转换器
 * 将 JSON Schema 格式的参数定义转换为 Zod 验证 schema
 */

import { z } from 'zod';
import { PropertySchema, ParameterSchema } from './parser';
import { logger } from '../config/index';

/**
 * 将 ParameterSchema 转换为 Zod schema
 */
export function schemaToZod(schema: ParameterSchema): z.ZodObject<any> {
    const shape: Record<string, z.ZodTypeAny> = {};
    
    for (const [key, propSchema] of Object.entries(schema.properties)) {
        let zodSchema = propertyToZod(propSchema, key);
        
        // 处理必需字段
        const isRequired = schema.required?.includes(key);
        if (!isRequired) {
            zodSchema = zodSchema.optional();
        }
        
        shape[key] = zodSchema;
    }
    
    return z.object(shape);
}

/**
 * 将 PropertySchema 转换为 Zod schema
 */
function propertyToZod(schema: PropertySchema, fieldName: string): z.ZodTypeAny {
    let zodSchema: z.ZodTypeAny;
    
    switch (schema.type) {
        case 'string':
            zodSchema = createStringSchema(schema, fieldName);
            break;
        case 'number':
            zodSchema = createNumberSchema(schema, fieldName, false);
            break;
        case 'integer':
            zodSchema = createNumberSchema(schema, fieldName, true);
            break;
        case 'boolean':
            zodSchema = z.boolean();
            if (schema.description) {
                zodSchema = zodSchema.describe(schema.description);
            }
            break;
        case 'array':
            zodSchema = createArraySchema(schema, fieldName);
            break;
        case 'object':
            zodSchema = createObjectSchema(schema, fieldName);
            break;
        case 'enum':
            zodSchema = createEnumSchema(schema, fieldName);
            break;
        default:
            logger.warn(`未知的 schema 类型: ${schema.type}，使用 any`);
            zodSchema = z.any();
    }
    
    // 添加默认值
    if (schema.default !== undefined) {
        zodSchema = zodSchema.default(schema.default);
    }
    
    return zodSchema;
}

/**
 * 创建字符串 Zod schema
 */
function createStringSchema(schema: PropertySchema, fieldName: string): z.ZodString {
    let zodSchema = z.string();
    
    // 最小长度
    if (schema.minLength !== undefined) {
        zodSchema = zodSchema.min(schema.minLength, {
            message: `${fieldName} 长度不能小于 ${schema.minLength}`
        });
    }
    
    // 最大长度
    if (schema.maxLength !== undefined) {
        zodSchema = zodSchema.max(schema.maxLength, {
            message: `${fieldName} 长度不能大于 ${schema.maxLength}`
        });
    }
    
    // 正则模式
    if (schema.pattern) {
        zodSchema = zodSchema.regex(new RegExp(schema.pattern), {
            message: `${fieldName} 不符合模式 ${schema.pattern}`
        });
    }
    
    // 格式验证
    if (schema.format) {
        switch (schema.format) {
            case 'email':
                zodSchema = zodSchema.email({
                    message: `${fieldName} 不是有效的邮箱地址`
                });
                break;
            case 'uri':
            case 'url':
                zodSchema = zodSchema.url({
                    message: `${fieldName} 不是有效的 URL`
                });
                break;
            case 'uuid':
                zodSchema = zodSchema.uuid({
                    message: `${fieldName} 不是有效的 UUID`
                });
                break;
            case 'date':
            case 'date-time':
                zodSchema = zodSchema.datetime({
                    message: `${fieldName} 不是有效的日期时间格式`
                });
                break;
        }
    }
    
    // 添加描述
    if (schema.description || schema.title) {
        const desc = schema.title ? `${schema.title}: ${schema.description || ''}` : schema.description;
        zodSchema = zodSchema.describe(desc!);
    }
    
    return zodSchema;
}

/**
 * 创建数字 Zod schema
 */
function createNumberSchema(schema: PropertySchema, fieldName: string, isInteger: boolean): z.ZodNumber {
    let zodSchema = z.number();
    
    // 整数验证
    if (isInteger) {
        zodSchema = zodSchema.int({
            message: `${fieldName} 必须是整数`
        });
    }
    
    // 最小值
    if (schema.minimum !== undefined) {
        zodSchema = zodSchema.min(schema.minimum, {
            message: `${fieldName} 不能小于 ${schema.minimum}`
        });
    }
    
    // 最大值
    if (schema.maximum !== undefined) {
        zodSchema = zodSchema.max(schema.maximum, {
            message: `${fieldName} 不能大于 ${schema.maximum}`
        });
    }
    
    // 倍数
    if (schema.multipleOf !== undefined) {
        zodSchema = zodSchema.multipleOf(schema.multipleOf, {
            message: `${fieldName} 必须是 ${schema.multipleOf} 的倍数`
        });
    }
    
    // 添加描述
    if (schema.description || schema.title) {
        const desc = schema.title ? `${schema.title}: ${schema.description || ''}` : schema.description;
        zodSchema = zodSchema.describe(desc!);
    }
    
    return zodSchema;
}

/**
 * 创建数组 Zod schema
 */
function createArraySchema(schema: PropertySchema, fieldName: string): z.ZodArray<any> {
    // 元素 schema
    let itemSchema: z.ZodTypeAny = z.any();
    if (schema.items) {
        itemSchema = propertyToZod(schema.items, `${fieldName}[]`);
    }
    
    let zodSchema = z.array(itemSchema);
    
    // 最小项数
    if (schema.minItems !== undefined) {
        zodSchema = zodSchema.min(schema.minItems, {
            message: `${fieldName} 至少需要 ${schema.minItems} 个元素`
        });
    }
    
    // 最大项数
    if (schema.maxItems !== undefined) {
        zodSchema = zodSchema.max(schema.maxItems, {
            message: `${fieldName} 最多允许 ${schema.maxItems} 个元素`
        });
    }
    
    // 添加描述
    if (schema.description || schema.title) {
        const desc = schema.title ? `${schema.title}: ${schema.description || ''}` : schema.description;
        zodSchema = zodSchema.describe(desc!);
    }
    
    return zodSchema;
}

/**
 * 创建对象 Zod schema
 */
function createObjectSchema(schema: PropertySchema, fieldName: string): z.ZodObject<any> | z.ZodRecord<any> {
    // 如果有定义 properties，创建具体的对象 schema
    if (schema.properties) {
        const shape: Record<string, z.ZodTypeAny> = {};
        
        for (const [key, propSchema] of Object.entries(schema.properties)) {
            shape[key] = propertyToZod(propSchema, `${fieldName}.${key}`);
        }
        
        let zodSchema = z.object(shape);
        
        // 添加描述
        if (schema.description || schema.title) {
            const desc = schema.title ? `${schema.title}: ${schema.description || ''}` : schema.description;
            zodSchema = zodSchema.describe(desc!);
        }
        
        return zodSchema;
    }
    
    // 否则创建通用的 record schema
    let zodSchema = z.record(z.any());
    
    // 添加描述
    if (schema.description || schema.title) {
        const desc = schema.title ? `${schema.title}: ${schema.description || ''}` : schema.description;
        zodSchema = zodSchema.describe(desc!);
    }
    
    return zodSchema;
}

/**
 * 创建枚举 Zod schema
 */
function createEnumSchema(schema: PropertySchema, fieldName: string): z.ZodEnum<any> {
    if (!schema.enum || schema.enum.length === 0) {
        throw new Error(`枚举类型必须定义 enum 值: ${fieldName}`);
    }
    
    // Zod 的 enum 需要至少两个值
    if (schema.enum.length === 1) {
        logger.warn(`枚举 ${fieldName} 只有一个值，将使用 literal`);
        return z.literal(schema.enum[0]) as any;
    }
    
    let zodSchema = z.enum(schema.enum as [string, ...string[]]);
    
    // 添加描述
    if (schema.description || schema.title) {
        const desc = schema.title ? `${schema.title}: ${schema.description || ''}` : schema.description;
        zodSchema = zodSchema.describe(desc!);
    }
    
    return zodSchema;
}

/**
 * 从 Skill 元数据生成 Zod schema（带回退）
 */
export function generateZodSchemaForSkill(skillId: string, paramSchema?: ParameterSchema): z.ZodObject<any> {
    // 如果有参数 Schema，使用自动转换
    if (paramSchema) {
        try {
            logger.debug(`为技能 ${skillId} 生成 Zod schema（基于参数 Schema）`);
            return schemaToZod(paramSchema);
        } catch (error: any) {
            logger.error(`转换参数 Schema 失败，使用默认 schema`, {
                skillId,
                error: error.message
            });
        }
    }
    
    // 回退到默认 schema
    logger.debug(`为技能 ${skillId} 使用默认 Zod schema`);
    return z.object({
        input: z.any().optional().describe('输入参数')
    });
}
