/**
 * 参数 Schema 验证器
 * 基于 JSON Schema 验证参数
 */

import { PropertySchema, ParameterSchema } from './parser';
import { logger } from '../config/index';

export interface ValidationError {
    field: string;
    message: string;
    code: string;
}

export interface ValidationResult {
    valid: boolean;
    errors: ValidationError[];
}

/**
 * 验证参数值是否符合 Schema 定义
 */
export function validateParams(params: Record<string, any>, schema: ParameterSchema): ValidationResult {
    const errors: ValidationError[] = [];
    
    try {
        // 验证必需字段
        if (schema.required) {
            for (const field of schema.required) {
                if (params[field] === undefined || params[field] === null) {
                    errors.push({
                        field,
                        message: `字段 "${field}" 是必需的`,
                        code: 'REQUIRED_FIELD_MISSING'
                    });
                }
            }
        }
        
        // 验证每个字段
        for (const [field, value] of Object.entries(params)) {
            const fieldSchema = schema.properties[field];
            
            if (!fieldSchema) {
                // 字段不在 Schema 中定义，跳过（允许额外字段）
                continue;
            }
            
            // 验证字段值
            const fieldErrors = validateValue(value, fieldSchema, field);
            errors.push(...fieldErrors);
        }
        
        return {
            valid: errors.length === 0,
            errors
        };
    } catch (error: any) {
        logger.error('参数验证失败', { error: error.message });
        return {
            valid: false,
            errors: [{
                field: '_global',
                message: `验证过程出错: ${error.message}`,
                code: 'VALIDATION_ERROR'
            }]
        };
    }
}

/**
 * 验证单个值是否符合 PropertySchema
 */
function validateValue(value: any, schema: PropertySchema, fieldPath: string): ValidationError[] {
    const errors: ValidationError[] = [];
    
    // null/undefined 检查
    if (value === null || value === undefined) {
        return errors; // 必需字段检查在上层处理
    }
    
    // 类型验证
    const typeError = validateType(value, schema, fieldPath);
    if (typeError) {
        errors.push(typeError);
        return errors; // 类型错误后不再继续验证
    }
    
    // 根据类型进行具体验证
    switch (schema.type) {
        case 'string':
            errors.push(...validateString(value, schema, fieldPath));
            break;
        case 'number':
        case 'integer':
            errors.push(...validateNumber(value, schema, fieldPath));
            break;
        case 'boolean':
            // 布尔类型只需类型检查
            break;
        case 'array':
            errors.push(...validateArray(value, schema, fieldPath));
            break;
        case 'object':
            errors.push(...validateObject(value, schema, fieldPath));
            break;
        case 'enum':
            errors.push(...validateEnum(value, schema, fieldPath));
            break;
    }
    
    return errors;
}

/**
 * 验证类型
 */
function validateType(value: any, schema: PropertySchema, fieldPath: string): ValidationError | null {
    const actualType = typeof value;
    
    switch (schema.type) {
        case 'string':
            if (actualType !== 'string') {
                return {
                    field: fieldPath,
                    message: `字段 "${fieldPath}" 应该是字符串类型，实际是 ${actualType}`,
                    code: 'TYPE_MISMATCH'
                };
            }
            break;
        case 'number':
        case 'integer':
            if (actualType !== 'number') {
                return {
                    field: fieldPath,
                    message: `字段 "${fieldPath}" 应该是数字类型，实际是 ${actualType}`,
                    code: 'TYPE_MISMATCH'
                };
            }
            if (schema.type === 'integer' && !Number.isInteger(value)) {
                return {
                    field: fieldPath,
                    message: `字段 "${fieldPath}" 应该是整数`,
                    code: 'NOT_INTEGER'
                };
            }
            break;
        case 'boolean':
            if (actualType !== 'boolean') {
                return {
                    field: fieldPath,
                    message: `字段 "${fieldPath}" 应该是布尔类型，实际是 ${actualType}`,
                    code: 'TYPE_MISMATCH'
                };
            }
            break;
        case 'array':
            if (!Array.isArray(value)) {
                return {
                    field: fieldPath,
                    message: `字段 "${fieldPath}" 应该是数组类型`,
                    code: 'TYPE_MISMATCH'
                };
            }
            break;
        case 'object':
            if (actualType !== 'object' || Array.isArray(value)) {
                return {
                    field: fieldPath,
                    message: `字段 "${fieldPath}" 应该是对象类型`,
                    code: 'TYPE_MISMATCH'
                };
            }
            break;
        case 'enum':
            // 枚举类型在 validateEnum 中验证
            break;
    }
    
    return null;
}

/**
 * 验证字符串
 */
function validateString(value: string, schema: PropertySchema, fieldPath: string): ValidationError[] {
    const errors: ValidationError[] = [];
    
    // 最小长度
    if (schema.minLength !== undefined && value.length < schema.minLength) {
        errors.push({
            field: fieldPath,
            message: `字段 "${fieldPath}" 长度不能小于 ${schema.minLength}`,
            code: 'MIN_LENGTH'
        });
    }
    
    // 最大长度
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
        errors.push({
            field: fieldPath,
            message: `字段 "${fieldPath}" 长度不能大于 ${schema.maxLength}`,
            code: 'MAX_LENGTH'
        });
    }
    
    // 正则模式
    if (schema.pattern) {
        const regex = new RegExp(schema.pattern);
        if (!regex.test(value)) {
            errors.push({
                field: fieldPath,
                message: `字段 "${fieldPath}" 不符合模式 ${schema.pattern}`,
                code: 'PATTERN_MISMATCH'
            });
        }
    }
    
    // 格式验证
    if (schema.format) {
        const formatError = validateFormat(value, schema.format, fieldPath);
        if (formatError) {
            errors.push(formatError);
        }
    }
    
    return errors;
}

/**
 * 验证格式
 */
function validateFormat(value: string, format: string, fieldPath: string): ValidationError | null {
    switch (format) {
        case 'email':
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                return {
                    field: fieldPath,
                    message: `字段 "${fieldPath}" 不是有效的邮箱地址`,
                    code: 'INVALID_EMAIL'
                };
            }
            break;
        case 'uri':
            try {
                new URL(value);
            } catch {
                return {
                    field: fieldPath,
                    message: `字段 "${fieldPath}" 不是有效的 URI`,
                    code: 'INVALID_URI'
                };
            }
            break;
        case 'uuid':
            if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
                return {
                    field: fieldPath,
                    message: `字段 "${fieldPath}" 不是有效的 UUID`,
                    code: 'INVALID_UUID'
                };
            }
            break;
        case 'date':
        case 'date-time':
            if (isNaN(Date.parse(value))) {
                return {
                    field: fieldPath,
                    message: `字段 "${fieldPath}" 不是有效的日期格式`,
                    code: 'INVALID_DATE'
                };
            }
            break;
    }
    
    return null;
}

/**
 * 验证数字
 */
function validateNumber(value: number, schema: PropertySchema, fieldPath: string): ValidationError[] {
    const errors: ValidationError[] = [];
    
    // 最小值
    if (schema.minimum !== undefined && value < schema.minimum) {
        errors.push({
            field: fieldPath,
            message: `字段 "${fieldPath}" 不能小于 ${schema.minimum}`,
            code: 'MIN_VALUE'
        });
    }
    
    // 最大值
    if (schema.maximum !== undefined && value > schema.maximum) {
        errors.push({
            field: fieldPath,
            message: `字段 "${fieldPath}" 不能大于 ${schema.maximum}`,
            code: 'MAX_VALUE'
        });
    }
    
    // 倍数
    if (schema.multipleOf !== undefined && value % schema.multipleOf !== 0) {
        errors.push({
            field: fieldPath,
            message: `字段 "${fieldPath}" 必须是 ${schema.multipleOf} 的倍数`,
            code: 'MULTIPLE_OF'
        });
    }
    
    return errors;
}

/**
 * 验证数组
 */
function validateArray(value: any[], schema: PropertySchema, fieldPath: string): ValidationError[] {
    const errors: ValidationError[] = [];
    
    // 最小项数
    if (schema.minItems !== undefined && value.length < schema.minItems) {
        errors.push({
            field: fieldPath,
            message: `字段 "${fieldPath}" 至少需要 ${schema.minItems} 个元素`,
            code: 'MIN_ITEMS'
        });
    }
    
    // 最大项数
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
        errors.push({
            field: fieldPath,
            message: `字段 "${fieldPath}" 最多允许 ${schema.maxItems} 个元素`,
            code: 'MAX_ITEMS'
        });
    }
    
    // 唯一性
    if (schema.uniqueItems) {
        const uniqueValues = new Set(value.map(v => JSON.stringify(v)));
        if (uniqueValues.size !== value.length) {
            errors.push({
                field: fieldPath,
                message: `字段 "${fieldPath}" 的元素必须唯一`,
                code: 'UNIQUE_ITEMS'
            });
        }
    }
    
    // 验证每个元素
    if (schema.items) {
        value.forEach((item, index) => {
            const itemErrors = validateValue(item, schema.items!, `${fieldPath}[${index}]`);
            errors.push(...itemErrors);
        });
    }
    
    return errors;
}

/**
 * 验证对象
 */
function validateObject(value: Record<string, any>, schema: PropertySchema, fieldPath: string): ValidationError[] {
    const errors: ValidationError[] = [];
    
    // 验证嵌套属性
    if (schema.properties) {
        for (const [key, propSchema] of Object.entries(schema.properties)) {
            if (value[key] !== undefined) {
                const propErrors = validateValue(value[key], propSchema, `${fieldPath}.${key}`);
                errors.push(...propErrors);
            }
        }
    }
    
    return errors;
}

/**
 * 验证枚举
 */
function validateEnum(value: any, schema: PropertySchema, fieldPath: string): ValidationError[] {
    const errors: ValidationError[] = [];
    
    if (schema.enum && !schema.enum.includes(value)) {
        errors.push({
            field: fieldPath,
            message: `字段 "${fieldPath}" 必须是以下值之一: ${schema.enum.join(', ')}`,
            code: 'ENUM_MISMATCH'
        });
    }
    
    return errors;
}
